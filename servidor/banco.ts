import { DatabaseSync } from 'node:sqlite'
import type { Liga, Negocio, Ordens, Relatorio } from '../motor/tipos.ts'
import { SEM_NOME } from '../motor/tecnicos.ts'
import type { ChaveRegras } from '../motor/regras.ts'
import type { ChaveEpoca } from '../motor/dados.ts'
import type { Agenda } from './agenda.ts'
import type { AoVivo, Ritmo } from './aovivo.ts'

export interface Sala {
  codigo: string
  nome: string
  regras: ChaveRegras
  mundo: string // 'TODOS' ou 'BRA+ARG'
  epoca: ChaveEpoca // de quando sao os elencos
  agenda: Agenda
  ritmo: Ritmo
  fase: 'inscricao' | 'jogando' | 'aovivo'
  prazo: number | null
  liga: Liga | null
}
export interface Tecnico { id: number; codigo: string; contaId: number; nome: string; dono: boolean; amigo: number | null; saiu: boolean } // amigo: a posicao em Liga.amigos; saiu: a conta foi apagada
export interface Contato { amigo: number | null; nome: string; email: string | null; celular: string | null; avisos: boolean }
export interface Conta { id: number; nome: string; email: string | null; celular: string | null; senha: string; confirmado: boolean; avisos: boolean; criada: number } // confirmado: a pessoa abriu o link que foi para o e-mail
export interface Convite { id: number; codigo: string; nome: string; email: string | null; celular: string | null; expira: number; contaId: number | null; usado: boolean }

const SAIU = `(c.email IS NOT NULL AND c.email LIKE 'apagada-%@invalido') saiu` // como esquecerConta deixa a conta; ninguem consegue cadastrar um endereco assim

/** Todo o acesso ao SQLite. Para trocar de banco, e so este arquivo. */
export class Banco {
  #db: DatabaseSync

  constructor(arquivo: string) {
    this.#db = new DatabaseSync(arquivo)
    this.#db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS salas (
        codigo TEXT PRIMARY KEY, nome TEXT NOT NULL, regras TEXT NOT NULL, mundo TEXT NOT NULL, epoca TEXT NOT NULL DEFAULT '97', agenda TEXT NOT NULL, ritmo TEXT NOT NULL, fase TEXT NOT NULL, prazo INTEGER, liga TEXT
      ) STRICT;
      CREATE TABLE IF NOT EXISTS contas (
        id INTEGER PRIMARY KEY, nome TEXT NOT NULL, email TEXT UNIQUE, celular TEXT UNIQUE, senha TEXT NOT NULL, confirmado INTEGER NOT NULL DEFAULT 1, avisos INTEGER NOT NULL DEFAULT 1, criada INTEGER NOT NULL,
        CHECK (email IS NOT NULL OR celular IS NOT NULL)
      ) STRICT;
      -- sessoes, convites e redefinicoes guardam so o resumo da chave: quem ler o banco nao entra
      CREATE TABLE IF NOT EXISTS sessoes (chave TEXT PRIMARY KEY, conta_id INTEGER NOT NULL REFERENCES contas, expira INTEGER NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS redefinicoes (chave TEXT PRIMARY KEY, conta_id INTEGER NOT NULL REFERENCES contas, expira INTEGER NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS confirmacoes (chave TEXT PRIMARY KEY, conta_id INTEGER NOT NULL REFERENCES contas, expira INTEGER NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS convites (
        id INTEGER PRIMARY KEY, chave TEXT NOT NULL UNIQUE, codigo TEXT REFERENCES salas, nome TEXT NOT NULL, email TEXT, celular TEXT,
        expira INTEGER NOT NULL, conta_id INTEGER REFERENCES contas, usado INTEGER NOT NULL DEFAULT 0
      ) STRICT;
      CREATE TABLE IF NOT EXISTS tecnicos (
        id INTEGER PRIMARY KEY, codigo TEXT NOT NULL REFERENCES salas, conta_id INTEGER NOT NULL REFERENCES contas,
        dono INTEGER NOT NULL, amigo INTEGER, UNIQUE (codigo, conta_id)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS ordens (
        codigo TEXT NOT NULL REFERENCES salas, clube_id INTEGER NOT NULL, turno INTEGER NOT NULL, ordens TEXT NOT NULL, quando INTEGER NOT NULL,
        PRIMARY KEY (codigo, clube_id, turno)
      ) STRICT;
      -- a rodada em andamento; some quando ela acaba
      CREATE TABLE IF NOT EXISTS aovivo (codigo TEXT PRIMARY KEY REFERENCES salas, acorda INTEGER NOT NULL, estado TEXT NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS rodadas (
        codigo TEXT NOT NULL REFERENCES salas, turno INTEGER NOT NULL, nome TEXT NOT NULL, temporada INTEGER NOT NULL, semente TEXT NOT NULL,
        quando INTEGER NOT NULL, relatorio TEXT NOT NULL,
        PRIMARY KEY (codigo, turno)
      ) STRICT;
      -- medicao de uso (medicao.ts). Sem chave estrangeira; apagada a conta, o evento fica sem dono
      CREATE TABLE IF NOT EXISTS eventos (id INTEGER PRIMARY KEY, quando INTEGER NOT NULL, nome TEXT NOT NULL, conta_id INTEGER, codigo TEXT, turno INTEGER, dados TEXT, unico TEXT UNIQUE) STRICT;
      CREATE INDEX IF NOT EXISTS eventos_quando ON eventos (quando);
      CREATE TRIGGER IF NOT EXISTS eventos_sem_dono AFTER DELETE ON contas BEGIN UPDATE eventos SET conta_id = NULL, unico = NULL WHERE conta_id = old.id; END;
    `)
    // bancos de antes dos elencos de 1999
    if (!this.#db.prepare(`SELECT 1 FROM pragma_table_info('salas') WHERE name = 'epoca'`).get()) this.#db.exec(`ALTER TABLE salas ADD COLUMN epoca TEXT NOT NULL DEFAULT '97'`)
    // bancos de antes do cadastro aberto: contas vinham de convite, e so algumas criavam ligas
    if (this.#db.prepare(`SELECT 1 FROM pragma_table_info('contas') WHERE name = 'organiza'`).get()) this.junto(() => this.#db.exec(`
      ALTER TABLE contas DROP COLUMN organiza;
      ALTER TABLE contas ADD COLUMN confirmado INTEGER NOT NULL DEFAULT 1;
      DELETE FROM convites WHERE codigo IS NULL;
    `))
    this.junto(() => this.#recuperarDancas())
  }

  /** Ligas de antes do historico de tecnicos: as trocas saem das noticias guardadas, e quem estava sem nome ganha um. */
  #recuperarDancas() {
    for (const r of this.#db.prepare(`SELECT codigo, liga FROM salas WHERE liga IS NOT NULL AND liga ->> '$.dancas' IS NULL`).all()) {
      const liga = JSON.parse(r.liga as string) as Liga
      for (const x of liga.clubes) x.tecnico ||= SEM_NOME
      for (const x of liga.livres) x.nome ||= SEM_NOME
      liga.dancas = this.#db.prepare('SELECT relatorio FROM rodadas WHERE codigo = ? ORDER BY turno DESC').all(r.codigo!).flatMap((x) => {
        const { temporada, nome, noticias } = JSON.parse(x.relatorio as string) as Relatorio
        return noticias.filter((n) => / demite | não respondeu aos convites/.test(n)).map((n) => ({ temporada, rodada: nome, texto: n.replace(' demite .', ` demite ${SEM_NOME}.`).replace('.  assume', `. ${SEM_NOME} assume`) }))
      })
      this.#db.prepare('UPDATE salas SET liga = ? WHERE codigo = ?').run(JSON.stringify(liga), r.codigo!)
    }
  }

  /** Tudo ou nada. */
  junto<T>(f: () => T): T {
    this.#db.exec('BEGIN IMMEDIATE')
    try {
      const r = f()
      this.#db.exec('COMMIT')
      return r
    } catch (e) {
      this.#db.exec('ROLLBACK')
      throw e
    }
  }

  sala(codigo: string): Sala | null {
    const r = this.#db.prepare('SELECT * FROM salas WHERE codigo = ?').get(codigo) as Record<string, string | number | null> | undefined
    return r ? { codigo, nome: r.nome as string, regras: r.regras as ChaveRegras, mundo: r.mundo as string, epoca: r.epoca as ChaveEpoca, agenda: JSON.parse(r.agenda as string), ritmo: JSON.parse(r.ritmo as string), fase: r.fase as Sala['fase'], prazo: r.prazo as number | null, liga: r.liga ? JSON.parse(r.liga as string) : null } : null
  }

  gravarSala(s: Sala) {
    this.#db.prepare(`INSERT INTO salas (codigo, nome, regras, mundo, epoca, agenda, ritmo, fase, prazo, liga) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (codigo) DO UPDATE SET nome = excluded.nome, agenda = excluded.agenda, ritmo = excluded.ritmo, fase = excluded.fase, prazo = excluded.prazo, liga = excluded.liga`)
      .run(s.codigo, s.nome, s.regras, s.mundo, s.epoca, JSON.stringify(s.agenda), JSON.stringify(s.ritmo), s.fase, s.prazo, s.liga && JSON.stringify(s.liga))
  }

  vencidas(agora: number): string[] {
    return this.#db.prepare(`SELECT codigo FROM salas WHERE fase = 'jogando' AND prazo <= ?`).all(agora).map((r) => r.codigo as string)
  }

  #tecnico = (r: Record<string, unknown>): Tecnico => ({
    id: r.id as number, codigo: r.codigo as string, contaId: r.conta_id as number, nome: r.nome as string, dono: r.dono === 1, amigo: r.amigo as number | null, saiu: r.saiu === 1,
  })
  tecnicos(codigo: string): Tecnico[] {
    return this.#db.prepare(`SELECT t.*, c.nome, ${SAIU} FROM tecnicos t JOIN contas c ON c.id = t.conta_id WHERE t.codigo = ? ORDER BY t.id`).all(codigo).map(this.#tecnico)
  }
  daConta(conta: number): Tecnico[] {
    return this.#db.prepare(`SELECT t.*, c.nome, ${SAIU} FROM tecnicos t JOIN contas c ON c.id = t.conta_id WHERE t.conta_id = ? ORDER BY t.id DESC`).all(conta).map(this.#tecnico)
  }
  novoTecnico(t: Omit<Tecnico, 'id' | 'amigo' | 'nome' | 'saiu'>) {
    this.#db.prepare('INSERT INTO tecnicos (codigo, conta_id, dono) VALUES (?, ?, ?)').run(t.codigo, t.contaId, t.dono ? 1 : 0)
  }
  numerar(id: number, amigo: number) {
    this.#db.prepare('UPDATE tecnicos SET amigo = ? WHERE id = ?').run(amigo, id)
  }
  /** Para avisar. E-mail que ninguem confirmou fica de fora: pode ser de outra pessoa. */
  contatos(codigo: string): Contato[] {
    return this.#db.prepare('SELECT t.amigo, c.nome, iif(c.confirmado, c.email, NULL) email, c.celular, c.avisos FROM tecnicos t JOIN contas c ON c.id = t.conta_id WHERE t.codigo = ? ORDER BY t.id').all(codigo)
      .map((r) => ({ amigo: r.amigo as number | null, nome: r.nome as string, email: r.email as string | null, celular: r.celular as string | null, avisos: r.avisos === 1 }))
  }

  aoVivo(codigo: string): AoVivo | null {
    const r = this.#db.prepare('SELECT estado FROM aovivo WHERE codigo = ?').get(codigo)
    return r ? JSON.parse(r.estado as string) : null
  }
  gravarAoVivo(codigo: string, acorda: number, v: AoVivo) {
    this.#db.prepare('INSERT OR REPLACE INTO aovivo VALUES (?, ?, ?)').run(codigo, Math.ceil(acorda), JSON.stringify(v))
  }
  apagarAoVivo(codigo: string) { this.#db.prepare('DELETE FROM aovivo WHERE codigo = ?').run(codigo) }
  paraAcordar(agora: number): string[] {
    return this.#db.prepare('SELECT codigo FROM aovivo WHERE acorda <= ?').all(agora).map((r) => r.codigo as string)
  }

  gravarOrdens(codigo: string, clubeId: number, turno: number, o: Ordens, quando: number) {
    this.#db.prepare('INSERT OR REPLACE INTO ordens VALUES (?, ?, ?, ?, ?)').run(codigo, clubeId, turno, JSON.stringify(o), quando)
  }
  esquecerOrdens(codigo: string, clubeId: number, turno: number) {
    this.#db.prepare('DELETE FROM ordens WHERE codigo = ? AND clube_id = ? AND turno = ?').run(codigo, clubeId, turno)
  }
  ordens(codigo: string, turno: number): Map<number, Ordens> {
    return new Map(this.#db.prepare('SELECT clube_id, ordens FROM ordens WHERE codigo = ? AND turno = ? ORDER BY clube_id').all(codigo, turno).map((r) => [r.clube_id as number, JSON.parse(r.ordens as string)]))
  }

  gravarRodada(codigo: string, turno: number, semente: string, quando: number, r: Relatorio) {
    this.#db.prepare('INSERT INTO rodadas VALUES (?, ?, ?, ?, ?, ?, ?)').run(codigo, turno, r.nome, r.temporada, semente, quando, JSON.stringify(r))
  }
  rodadas(codigo: string) {
    return this.#db.prepare('SELECT turno, nome, temporada, quando FROM rodadas WHERE codigo = ? ORDER BY turno DESC').all(codigo) as unknown as { turno: number; nome: string; temporada: number; quando: number }[]
  }
  negocios(codigo: string, temporada: number): { turno: number; nome: string; negocios: Negocio[] }[] {
    return this.#db.prepare(`SELECT turno, nome, relatorio ->> '$.negocios' AS negocios FROM rodadas WHERE codigo = ? AND temporada = ? ORDER BY turno DESC`).all(codigo, temporada)
      .map((r) => ({ turno: r.turno as number, nome: r.nome as string, negocios: JSON.parse(r.negocios as string) }))
  }
  relatorio(codigo: string, turno: number): Relatorio | null {
    const r = this.#db.prepare('SELECT relatorio FROM rodadas WHERE codigo = ? AND turno = ?').get(codigo, turno)
    return r ? JSON.parse(r.relatorio as string) : null
  }

  // ---------------------------------------------------------------- contas

  #conta = (r: Record<string, unknown>): Conta => ({
    id: r.id as number, nome: r.nome as string, email: r.email as string | null, celular: r.celular as string | null, senha: r.senha as string, confirmado: r.confirmado === 1, avisos: r.avisos === 1, criada: r.criada as number,
  })
  conta(id: number): Conta {
    return this.#conta(this.#db.prepare('SELECT * FROM contas WHERE id = ?').get(id)!)
  }
  contaPor(login: string): Conta | null {
    const r = this.#db.prepare('SELECT * FROM contas WHERE email = ? OR celular = ?').get(login, login)
    return r ? this.#conta(r) : null
  }
  novaConta(c: Omit<Conta, 'id' | 'avisos'>): number {
    return Number(this.#db.prepare('INSERT INTO contas (nome, email, celular, senha, confirmado, criada) VALUES (?, ?, ?, ?, ?, ?)').run(c.nome, c.email, c.celular, c.senha, c.confirmado ? 1 : 0, c.criada).lastInsertRowid)
  }
  querAvisos(conta: number, sim: boolean) {
    this.#db.prepare('UPDATE contas SET avisos = ? WHERE id = ?').run(sim ? 1 : 0, conta)
  }
  trocarSenha(conta: number, senha: string) {
    this.#db.prepare('UPDATE contas SET senha = ? WHERE id = ?').run(senha, conta)
    this.#db.prepare('DELETE FROM sessoes WHERE conta_id = ?').run(conta)
    this.#db.prepare('DELETE FROM redefinicoes WHERE conta_id = ?').run(conta)
  }

  novaSessao(chave: string, conta: number, expira: number) {
    this.#db.prepare('INSERT INTO sessoes VALUES (?, ?, ?)').run(chave, conta, expira)
  }
  contaDaSessao(chave: string, agora: number): Conta | null {
    const r = this.#db.prepare('SELECT c.* FROM sessoes s JOIN contas c ON c.id = s.conta_id WHERE s.chave = ? AND s.expira > ?').get(chave, agora)
    return r ? this.#conta(r) : null
  }
  fecharSessao(chave: string) {
    this.#db.prepare('DELETE FROM sessoes WHERE chave = ?').run(chave)
  }
  novaRedefinicao(chave: string, conta: number, expira: number) {
    this.#db.prepare('INSERT INTO redefinicoes VALUES (?, ?, ?)').run(chave, conta, expira)
  }
  usarRedefinicao(chave: string, agora: number): number | null {
    return (this.#db.prepare('DELETE FROM redefinicoes WHERE chave = ? AND expira > ? RETURNING conta_id').get(chave, agora)?.conta_id as number | undefined) ?? null
  }
  novaConfirmacao(chave: string, conta: number, expira: number) {
    this.#db.prepare('INSERT INTO confirmacoes VALUES (?, ?, ?)').run(chave, conta, expira)
  }
  usarConfirmacao(chave: string, agora: number): number | null {
    return (this.#db.prepare('DELETE FROM confirmacoes WHERE chave = ? AND expira > ? RETURNING conta_id').get(chave, agora)?.conta_id as number | undefined) ?? null
  }
  /** Tira tudo o que identifica a pessoa. A linha fica, vazia, porque as ligas dos outros contam com ela; nelas, o tecnico vira `nome`. */
  esquecerConta(conta: number, nome: string, senha: string) {
    this.junto(() => {
      // so a palavra inteira: "Ana" nao pode estragar "Santana"
      const antigo = new RegExp(`(?<![\\p{L}\\p{N}])${this.conta(conta).nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'gu')
      for (const t of this.daConta(conta)) {
        const s = this.sala(t.codigo)
        if (!s?.liga || t.amigo === null) continue
        s.liga.amigos[t.amigo].nome = nome
        for (const c of s.liga.clubes) if (c.amigo === t.amigo) c.tecnico = nome
        for (const d of s.liga.dancas ?? []) d.texto = d.texto.replace(antigo, nome)
        this.gravarSala(s)
        for (const r of this.#db.prepare('SELECT turno, relatorio FROM rodadas WHERE codigo = ?').all(t.codigo)) {
          const rel = JSON.parse(r.relatorio as string) as Relatorio
          rel.noticias = rel.noticias.map((n) => n.replace(antigo, nome))
          this.#db.prepare('UPDATE rodadas SET relatorio = ? WHERE codigo = ? AND turno = ?').run(JSON.stringify(rel), t.codigo, r.turno!)
        }
      }
      this.trocarSenha(conta, senha)
      for (const q of ['UPDATE eventos SET conta_id = NULL, unico = NULL WHERE conta_id = ?', 'DELETE FROM confirmacoes WHERE conta_id = ?', `UPDATE convites SET nome = '', email = NULL, celular = NULL WHERE conta_id = ?`]) this.#db.prepare(q).run(conta)
      this.#db.prepare('UPDATE contas SET nome = ?, email = ?, celular = NULL, confirmado = 0, avisos = 0 WHERE id = ?').run(nome, `apagada-${conta}@invalido`, conta)
    })
  }
  confirmar(conta: number) {
    this.#db.prepare('UPDATE contas SET confirmado = 1 WHERE id = ?').run(conta)
    this.#db.prepare('DELETE FROM confirmacoes WHERE conta_id = ?').run(conta)
  }
  /** Tira o que ja venceu. */
  limpar(agora: number) {
    for (const t of ['sessoes', 'redefinicoes', 'confirmacoes']) this.#db.prepare(`DELETE FROM ${t} WHERE expira <= ?`).run(agora)
    // convite usado, ou vencido ha um mes, nao precisa mais do contato da pessoa
    this.#db.prepare(`UPDATE convites SET nome = '', email = NULL, celular = NULL WHERE nome <> '' AND (usado = 1 OR expira <= ?)`).run(agora - 30 * 24 * 3600_000)
    // a medicao fica 13 meses; se apagar falhar, o servidor segue
    try { this.#db.prepare('DELETE FROM eventos WHERE quando <= ?').run(agora - 396 * 24 * 3600_000) } catch (e) { console.error('medição: não apaguei os eventos velhos:', (e as Error).message) }
  }

  // ---------------------------------------------------------------- convites

  #convite = (r: Record<string, unknown>): Convite => ({
    id: r.id as number, codigo: r.codigo as string, nome: r.nome as string, email: r.email as string | null, celular: r.celular as string | null,
    expira: r.expira as number, contaId: r.conta_id as number | null, usado: r.usado === 1,
  })
  convite(chave: string): Convite | null {
    const r = this.#db.prepare('SELECT * FROM convites WHERE chave = ?').get(chave)
    return r ? this.#convite(r) : null
  }
  convitesDe(codigo: string): Convite[] {
    return this.#db.prepare(`SELECT * FROM convites WHERE codigo = ? AND usado = 0 AND nome <> '' ORDER BY id`).all(codigo).map(this.#convite)
  }
  novoConvite(chave: string, c: Pick<Convite, 'codigo' | 'nome' | 'email' | 'celular' | 'expira'>) {
    this.#db.prepare('INSERT INTO convites (chave, codigo, nome, email, celular, expira) VALUES (?, ?, ?, ?, ?, ?)').run(chave, c.codigo, c.nome, c.email, c.celular, c.expira)
  }
  renovarConvite(id: number, chave: string, expira: number) {
    this.#db.prepare('UPDATE convites SET chave = ?, expira = ? WHERE id = ?').run(chave, expira, id)
  }
  marcarConvite(id: number, conta: number, usado: boolean) {
    this.#db.prepare('UPDATE convites SET conta_id = ?, usado = ? WHERE id = ?').run(conta, usado ? 1 : 0, id)
  }
  apagarConvite(id: number) {
    this.#db.prepare('DELETE FROM convites WHERE id = ? AND usado = 0').run(id)
  }

  /** `unico`: o que so conta uma vez; repetido, nao grava. */
  anotar(e: { quando: number; nome: string; contaId: number | null; codigo: string | null; turno: number | null; dados: object | null; unico: string | null }) {
    this.#db.prepare('INSERT OR IGNORE INTO eventos (quando, nome, conta_id, codigo, turno, dados, unico) VALUES (?, ?, ?, ?, ?, ?, ?)').run(e.quando, e.nome, e.contaId, e.codigo, e.turno, e.dados && JSON.stringify(e.dados), e.unico)
  }

  copiar(arquivo: string) { this.#db.prepare('VACUUM INTO ?').run(arquivo) }

  /** Para os numeros de uso (numeros.ts), que so leem. */
  olhar<T>(f: (db: DatabaseSync) => T): T { return f(this.#db) }

  fechar() { this.#db.close() }
}
