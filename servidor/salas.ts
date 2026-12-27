import { randomBytes, randomInt } from 'node:crypto'
import { aceitarProposta, agir, comecarRodada, conferirOrdens, jogarRodada, MAX_AMIGOS, novaLiga, Recusa, terminarRodada, type Acao } from '../motor/liga.ts'
import { trocarAgora } from '../motor/partida.ts'
import { clubeDoAmigo } from '../motor/tecnicos.ts'
import { type ChaveEpoca, EPOCAS, mundoValido, VAGAS } from '../motor/dados.ts'
import { REGRAS, type ChaveRegras } from '../motor/regras.ts'
import type { Clube, Liga, Negocio, Ordens, Relatorio } from '../motor/tipos.ts'
import { agendaValida, proximoPrazo, type Agenda } from './agenda.ts'
import { abrir, acabou, acordar, alcancar, type AoVivo, decidir, type Lance, type Ritmo, ritmoValido, vista, type VistaAoVivo } from './aovivo.ts'
import type { Aviso, Avisos } from './avisos.ts'
import type { Banco, Conta, Sala, Tecnico } from './banco.ts'
import { texto } from './contas.ts'
import type { Convites } from './convites.ts'

const MAX_LIGAS = 10 // que uma conta pode criar
const MAX_EM_LIGAS = 20 // em que uma conta esta, criadas ou por convite: a tela inicial le todas a cada visita
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // sem I, O, 0 e 1: faceis de ditar

const PUBLICO = ['id', 'nome', 'completo', 'pais', 'cores', 'divisao', 'humano', 'tecnico', 'amigo', 'jogadores', 'estadio', 'titulos', 'moral', 'valor', 'carreira'] as const
/** O que os outros podem ver de um clube. Escalacao, dinheiro e ingresso ficam com o dono. */
export type ClubePublico = Pick<Clube, (typeof PUBLICO)[number]>
export interface Visao {
  sala: { codigo: string; nome: string; regras: ChaveRegras; mundo: string; epoca: ChaveEpoca; agenda: Agenda; ritmo: Ritmo; fase: Sala['fase']; prazo: number | null; agora: number }
  eu: { nome: string; dono: boolean; clubeId: number | null; propostas: number[] }
  tecnicos: { nome: string; clubeId: number | null; mandou: boolean }[]
  faltam: string[] // de quem a rodada espera ordens para poder ser adiantada
  liga: (Omit<Liga, 'clubes' | 'versao' | 'proximoId' | 'riqueza' | 'amigos' | 'livres'> & { clubes: ClubePublico[] }) | null
  clube: Clube | null
  ordens: Ordens | null
}

/** As transferencias de uma rodada. */
export interface RodadaDoMercado { turno: number; nome: string; negocios: Negocio[] }

export class Salas {
  readonly banco: Banco
  readonly convites: Convites
  readonly avisos: Avisos | null
  readonly agora: () => number
  constructor(banco: Banco, convites: Convites, avisos: Avisos | null = null, agora: () => number = Date.now) {
    this.banco = banco
    this.convites = convites
    this.avisos = avisos
    this.agora = agora
  }

  criar(eu: Conta, p: Record<string, unknown>): { codigo: string } {
    const nome = texto(p.nome, 'Nome da liga', 40)
    if (!agendaValida(p.agenda)) throw new Recusa('Escolha ao menos um dia e o horário das rodadas.')
    if (typeof p.regras !== 'string' || !Object.hasOwn(REGRAS, p.regras)) throw new Recusa('Escolha a versão das regras.')
    const epoca = p.epoca as ChaveEpoca
    if (typeof epoca !== 'string' || !Object.hasOwn(EPOCAS, epoca)) throw new Recusa('Escolha de quando são os elencos.')
    const mundo = mundoValido(p.mundo, epoca)
    if (!mundo) throw new Recusa(`Escolha países que somem pelo menos ${VAGAS} clubes.`)
    if (!ritmoValido(p.ritmo)) throw new Recusa('Escolha a duração dos jogos e o tempo de parada.')
    const sala = { nome, ritmo: { duracao: p.ritmo.duracao, parada: p.ritmo.parada }, regras: p.regras as ChaveRegras, mundo, epoca, agenda: { dias: [...p.agenda.dias].sort(), hora: p.agenda.hora } }
    return this.banco.junto(() => {
      if (this.banco.daConta(eu.id).filter((t) => t.dono).length >= MAX_LIGAS) throw new Recusa(`Cada conta cria no máximo ${MAX_LIGAS} ligas.`)
      this.#cabeMaisUma(eu)
      let codigo: string
      do codigo = Array.from({ length: 6 }, () => LETRAS[randomInt(LETRAS.length)]).join('')
      while (this.banco.sala(codigo))
      this.banco.gravarSala({ codigo, ...sala, fase: 'inscricao', prazo: null, liga: null })
      this.banco.novoTecnico({ codigo, contaId: eu.id, dono: true })
      return { codigo }
    })
  }

  /** Entra na liga gastando o convite. */
  aceitar(eu: Conta, chave: unknown): { codigo: string } {
    return this.banco.junto(() => {
      const codigo = this.convites.gastar(chave, eu), sala = this.#sala(codigo), outros = this.banco.tecnicos(codigo)
      if (sala.fase !== 'inscricao') throw new Recusa('Essa liga já começou.')
      if (outros.some((t) => t.contaId === eu.id)) throw new Recusa('Você já está nessa liga.')
      if (outros.length >= MAX_AMIGOS) throw new Recusa(`A liga está cheia: são no máximo ${MAX_AMIGOS} técnicos.`)
      this.#cabeMaisUma(eu)
      this.banco.novoTecnico({ codigo, contaId: eu.id, dono: false })
      return { codigo }
    })
  }

  #cabeMaisUma(eu: Conta) {
    if (this.banco.daConta(eu.id).length >= MAX_EM_LIGAS) throw new Recusa(`Cada conta participa de no máximo ${MAX_EM_LIGAS} ligas.`)
  }

  minhas(eu: Conta) {
    return this.banco.daConta(eu.id).map((t) => {
      const s = this.#sala(t.codigo)
      return { codigo: s.codigo, nome: s.nome, fase: s.fase, prazo: s.prazo, regras: s.regras, dono: t.dono, clube: s.liga && (clubeDoAmigo(s.liga, t.amigo)?.nome ?? 'Sem clube'), ...this.#pendencias(s, t) }
    })
  }

  /** O que esta pessoa tem a fazer nesta liga. `ja`: um jogo esta parado esperando por ela. */
  #pendencias({ codigo, fase, liga }: Sala, t: Tecnico): { fazer: string[]; ja: boolean } {
    if (!liga) return { fazer: t.dono ? [this.banco.tecnicos(codigo).length > 1 ? 'Começar a liga' : 'Convidar os amigos e começar a liga'] : [], ja: false }
    const clube = clubeDoAmigo(liga, t.amigo)
    if (fase === 'aovivo') {
      const espera = !!clube && !!vista(liga, this.banco.aoVivo(codigo)!, clube.id, this.agora()).meu?.decidir
      return { fazer: espera ? ['Seu jogo está parado, esperando você'] : [], ja: espera }
    }
    const convites = t.amigo === null ? 0 : liga.amigos[t.amigo].propostas.length, fazer: string[] = []
    if (convites) fazer.push(clube ? 'Responder ao convite de outro clube' : 'Escolher seu próximo clube')
    if (clube && !this.banco.ordens(codigo, liga.turno).has(clube.id)) fazer.push('Mandar as ordens da rodada')
    return { fazer, ja: false }
  }

  #sala(codigo: string): Sala {
    const sala = this.banco.sala(codigo)
    if (!sala) throw new Recusa('Não achei essa liga.')
    return sala
  }

  /** O tecnico desta conta na liga. De fora, a liga nem existe. */
  tecnico(eu: Conta, codigo: string): Tecnico {
    const t = this.banco.tecnicos(codigo.toUpperCase()).find((x) => x.contaId === eu.id)
    if (!t) throw new Recusa('Não achei essa liga.')
    return t
  }

  #soDono(t: Tecnico) {
    if (!t.dono) throw new Recusa('Só quem criou a liga pode fazer isso.')
  }

  comecar(t: Tecnico) {
    this.#soDono(t)
    this.banco.junto(() => {
      const sala = this.#sala(t.codigo)
      if (sala.fase !== 'inscricao') throw new Recusa('A liga já começou.')
      const todos = this.banco.tecnicos(t.codigo)
      const liga = novaLiga(todos.map((x) => x.nome), sala, randomBytes(16).toString('hex'))
      todos.forEach((x, i) => this.banco.numerar(x.id, i))
      this.banco.gravarSala({ ...sala, liga, fase: 'jogando', prazo: proximoPrazo(sala.agenda, this.agora()) })
    })
  }

  /** De quem faltam ordens nesta rodada. Sozinho na liga, ninguem espera por ninguem; quem apagou a conta nao conta. */
  #faltam({ codigo, liga }: Sala): string[] {
    const todos = this.banco.tecnicos(codigo).filter((x) => !x.saiu)
    if (!liga || todos.length < 2) return []
    const ordens = this.banco.ordens(codigo, liga.turno)
    return todos.filter((x) => { const c = clubeDoAmigo(liga, x.amigo); return !c || !ordens.has(c.id) }).map((x) => x.nome)
  }

  mudarAgenda(t: Tecnico, agenda: unknown, ritmo: unknown): string {
    this.#soDono(t)
    if (!ritmoValido(ritmo)) throw new Recusa('Escolha a duração dos jogos e o tempo de parada.')
    if (!agendaValida(agenda)) throw new Recusa('Escolha ao menos um dia e o horário das rodadas.')
    return this.banco.junto(() => {
      const sala = this.#sala(t.codigo)
      let recado = 'Rodadas atualizadas.'
      sala.agenda = { dias: [...agenda.dias].sort(), hora: agenda.hora }
      sala.ritmo = { duracao: ritmo.duracao, parada: ritmo.parada } // vale da proxima rodada em diante
      if (sala.fase === 'jogando') {
        const novo = proximoPrazo(sala.agenda, this.agora())
        // mudar o horario nao pode ser um jeito de adiantar a rodada de quem ainda nao mandou ordens
        if (novo < sala.prazo! && this.#faltam(sala).length) recado = 'Rodadas atualizadas. Como ainda faltam ordens, esta rodada fica no horário que já estava marcado; o novo vale a partir da próxima.'
        else sala.prazo = novo
      }
      this.banco.gravarSala(sala)
      return recado
    })
  }

  /** O que o relogio pede: comeca as rodadas cujo prazo passou e anda com as que estao ao vivo. Se o servidor ficou desligado, comeca uma so. */
  passarPrazos() {
    for (const codigo of this.banco.vencidas(this.agora())) this.#tentar(codigo, () => this.#comecar(codigo, false))
    for (const codigo of this.banco.paraAcordar(this.agora())) this.#tentar(codigo, () => this.#andar(codigo))
  }
  #tentar(codigo: string, f: () => void) {
    try { f() } catch (e) { console.error(`liga ${codigo}: a rodada falhou`, e) }
  }

  jogarAgora(t: Tecnico, turno: unknown) {
    this.#soDono(t)
    this.#comecar(t.codigo, true, turno)
  }

  #avisar(sala: Sala, amigos: number[] | null, assunto: string, texto: string): Aviso {
    const para = this.banco.contatos(sala.codigo).filter((c) => !amigos || (c.amigo !== null && amigos.includes(c.amigo)))
    return { codigo: sala.codigo, para, assunto: `${sala.nome}: ${assunto}`, texto: `${texto}\n\n${this.convites.url}/liga/${sala.codigo}` }
  }

  #comecar(codigo: string, jaPedida: boolean, turno?: unknown) {
    const avisos: Aviso[] = []
    this.banco.junto(() => {
      const sala = this.#sala(codigo)
      if (!sala.liga) throw new Recusa('A liga ainda não começou.')
      if (sala.fase === 'aovivo') throw new Recusa('A rodada já está em andamento.')
      if (!jaPedida && sala.prazo! > this.agora()) return
      if (jaPedida && turno !== sala.liga.turno) throw new Recusa('Essa rodada já foi jogada. Atualizei a tela.')
      const faltam = jaPedida ? this.#faltam(sala) : []
      if (faltam.length) throw new Recusa(`Para adiantar a rodada, faltam as ordens de: ${faltam.join(', ')}.`)
      const ordens = new Map<number, Ordens>()
      for (const [clube, o] of this.banco.ordens(codigo, sala.liga.turno)) {
        // conferidas ao chegar; de novo aqui, porque nada pode derrubar a rodada dos outros
        try { ordens.set(clube, conferirOrdens(sala.liga, clube, o, true)) } catch (e) { if (!(e instanceof Recusa)) throw e }
      }
      // a semente so nasce agora: ninguem consegue prever o resultado antes do prazo
      const semente = randomBytes(16).toString('hex')
      if (sala.ritmo.duracao === 0) return void avisos.push(this.#encerrar(sala, jogarRodada(sala.liga, ordens, semente), semente))
      const r = comecarRodada(sala.liga, ordens, semente), v = abrir(r, sala.liga.turno, sala.ritmo, this.agora())
      this.banco.gravarAoVivo(codigo, acordar(v), v)
      const etapa = r.liga.calendario[r.liga.rodada].nome
      this.banco.gravarSala({ ...sala, liga: r.liga, fase: 'aovivo', prazo: null })
      avisos.push(this.#avisar(sala, null, `${etapa} começou`, `Está ao vivo agora: ${etapa}. Cada jogo dura cerca de ${sala.ritmo.duracao} minutos. Acompanhe e faça suas trocas.`))
    })
    this.avisos?.mandar(avisos)
  }

  /** Grava a rodada jogada e abre a janela seguinte. */
  #encerrar(sala: Sala, r: { liga: Liga; relatorio: Relatorio }, semente: string): Aviso {
    const { liga, relatorio: rel } = r
    this.banco.gravarRodada(sala.codigo, liga.turno - 1, semente, this.agora(), rel)
    this.banco.apagarAoVivo(sala.codigo)
    const prazo = proximoPrazo(sala.agenda, this.agora())
    this.banco.gravarSala({ ...sala, liga, fase: 'jogando', prazo })
    const nome = (id: number) => liga.clubes.find((c) => c.id === id)!.nome, amigo = (id: number) => liga.clubes.find((c) => c.id === id)!.humano
    const placares = rel.jogos.filter((j) => amigo(j.casa) || amigo(j.fora)).map((j) => `${nome(j.casa)} ${j.gols.join(' x ')} ${nome(j.fora)}${j.penaltis ? ` (${j.penaltis.join(' x ')} nos pênaltis)` : ''}`)
    return this.#avisar(sala, null, `${rel.nome}, resultados`, [`Acabou: ${rel.nome}.`, placares.join('\n'), rel.noticias.join('\n'), `As ordens da próxima rodada fecham em ${new Date(prazo).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })}.`].filter(Boolean).join('\n\n'))
  }

  #avisosDosLances(sala: Sala, liga: Liga, lances: Lance[]): Aviso[] {
    return lances.map(({ jogo: e, parada: p, espera }) => {
      const clubes = [e.casa, e.fora].map((id) => liga.clubes.find((c) => c.id === id)!), dele = clubes[p.lado]
      const quem = p.jogador === null ? '' : dele.jogadores.find((j) => j.id === p.jogador)!.nome
      const oque = p.tipo === 'penalti' ? `Pênalti para o ${dele.nome}` : p.tipo === 'lesao' ? `${quem}, do ${dele.nome}, se machucou` : `${quem}, do ${dele.nome}, foi expulso`
      const placar = `${clubes[0].nome} ${e.lados[0].gols} x ${e.lados[1].gols} ${clubes[1].nome}`
      return this.#avisar(sala, clubes.flatMap((c) => (c.amigo === null ? [] : [c.amigo])), oque, `${oque}. ${placar}.${espera ? ` O jogo está parado por até ${espera >= 60_000 ? `${espera / 60_000} min` : `${espera / 1000} s`} para as trocas; depois, vale o que estiver programado.` : ''}`)
    })
  }

  /** Mexe na rodada ao vivo: primeiro poe o relogio em dia, depois faz `f`, e encerra se acabou. */
  #andar(codigo: string, f?: (v: AoVivo, sala: Sala & { liga: Liga }) => Lance[]) {
    const avisos: Aviso[] = []
    let recusa: Recusa | null = null
    this.banco.junto(() => {
      const sala = this.#sala(codigo) as Sala & { liga: Liga }, v = this.banco.aoVivo(codigo)
      if (!v) throw new Recusa('Não há jogo em andamento.')
      const { mudou, lances } = alcancar(sala.liga, v, this.agora())
      let mexeu = false
      // uma recusa nao desfaz o que o relogio ja andou
      if (f) try { lances.push(...f(v, sala)); mexeu = true } catch (e) { if (!(e instanceof Recusa)) throw e; recusa = e }
      avisos.push(...this.#avisosDosLances(sala, sala.liga, lances))
      if (acabou(v)) avisos.push(this.#encerrar(sala, terminarRodada({ ...v, liga: sala.liga, jogos: v.jogos.map((j) => j.e) }), v.semente))
      else if (mudou || mexeu) this.banco.gravarAoVivo(codigo, acordar(v), v)
    })
    this.avisos?.mandar(avisos)
    if (recusa) throw recusa
  }

  /** `jogo`: o que a pessoa esta olhando; sem ele, o dela. */
  verAoVivo(t: Tecnico, jogo?: number): VistaAoVivo | null {
    const v = this.banco.aoVivo(t.codigo), liga = v && this.#sala(t.codigo).liga
    return v && liga ? vista(liga, v, clubeDoAmigo(liga, t.amigo)?.id ?? null, this.agora(), jogo) : null
  }

  /** Troca com a bola rolando, ou resposta a uma parada (`pronto`). */
  intervir(t: Tecnico, p: Record<string, unknown>) {
    const trocas = Array.isArray(p.trocas) ? p.trocas.slice(0, 5).map((x) => ({ sai: Number(x?.sai), entra: Number(x?.entra) })) : []
    this.#andar(t.codigo, (v, sala) => {
      if (p.turno !== v.turno) throw new Recusa('Essa rodada já acabou.')
      const clube = clubeDoAmigo(sala.liga, t.amigo)?.id, j = v.jogos.find(({ e }) => e.casa === clube || e.fora === clube)
      if (!j) throw new Recusa('Seu clube não joga nesta rodada.')
      const l = j.e.casa === clube ? 0 : 1
      if (p.pronto === true && !j.esperando.includes(l)) throw new Recusa('O jogo já voltou. Dá para trocar com a bola rolando.')
      if (p.pronto !== true && !trocas.length) throw new Recusa('Escolha quem sai e quem entra.')
      // confere numa copia: ou valem todas, ou nenhuma
      const prova = structuredClone(j.e)
      for (const x of trocas) { const erro = trocarAgora(sala.liga, prova, l, x.sai, x.entra); if (erro) throw new Recusa(erro) }
      if (p.pronto === true) return decidir(sala.liga, v, j, l, { trocas, batedor: typeof p.batedor === 'number' ? p.batedor : null }, this.agora())
      j.e = prova
      return []
    })
  }

  #emJogo(t: Tecnico, turno: unknown): { sala: Sala & { liga: Liga }; clube: Clube } {
    const sala = this.#sala(t.codigo)
    if (!sala.liga) throw new Recusa('A liga ainda não começou.')
    if (sala.fase === 'aovivo') throw new Recusa('A rodada está em andamento. A próxima janela abre quando ela acabar.')
    if (turno !== sala.liga.turno) throw new Recusa('Essa rodada já foi jogada. Atualizei a tela.')
    const clube = clubeDoAmigo(sala.liga, t.amigo)
    if (!clube) throw new Recusa('Você está sem clube. Escolha um dos convites.')
    return { sala: sala as Sala & { liga: Liga }, clube }
  }

  aceitarProposta(t: Tecnico, turno: unknown, clube: unknown): string {
    return this.banco.junto(() => {
      const sala = this.#sala(t.codigo), liga = sala.liga
      if (!liga || t.amigo === null || sala.fase !== 'jogando' || turno !== liga.turno) throw new Recusa('Esse convite não vale mais.')
      const antes = clubeDoAmigo(liga, t.amigo)?.id, recado = aceitarProposta(liga, t.amigo, clube)
      // o que ele mandou pelo clube antigo nao vale para quem chegar la
      for (const id of [antes, clube as number]) if (id !== undefined) this.banco.esquecerOrdens(t.codigo, id, liga.turno)
      this.banco.gravarSala(sala)
      return recado
    })
  }

  mandar(t: Tecnico, turno: unknown, ordens: unknown) {
    this.banco.junto(() => {
      const { sala: { liga }, clube } = this.#emJogo(t, turno)
      this.banco.gravarOrdens(t.codigo, clube.id, liga.turno, conferirOrdens(liga, clube.id, ordens), this.agora())
    })
  }

  agir(t: Tecnico, turno: unknown, acao: unknown): string {
    return this.banco.junto(() => {
      const { sala, clube } = this.#emJogo(t, turno)
      const recado = agir(sala.liga, clube.id, (acao ?? {}) as Acao)
      this.banco.gravarSala(sala)
      return recado
    })
  }

  /** O que aconteceu numa rodada, sem as propostas fracassadas que as rodadas antigas ainda guardam. */
  relatorio(t: Tecnico, turno: number): Relatorio | undefined {
    const r = this.banco.relatorio(t.codigo, turno)
    return r ? { ...r, negocios: r.negocios.filter((n) => n.leilao || n.comprador !== null) } : undefined
  }

  /** Tudo o que se negociou na temporada, da rodada mais nova para a mais velha. Lance direto que nao deu em nada e segredo de quem deu. */
  mercado(t: Tecnico, temporada: number): RodadaDoMercado[] {
    return this.banco.negocios(t.codigo, temporada).map((r) => ({ ...r, negocios: r.negocios.filter((n) => n.leilao || n.comprador !== null) })).filter((r) => r.negocios.length)
  }

  ver(t: Tecnico): Visao {
    const inteira = this.#sala(t.codigo), { liga, ...sala } = inteira
    const ordens = liga ? this.banco.ordens(t.codigo, liga.turno) : new Map<number, Ordens>()
    const clube = liga && clubeDoAmigo(liga, t.amigo), idDe = (amigo: number | null) => (liga && clubeDoAmigo(liga, amigo)?.id) ?? null
    return {
      sala: { ...sala, agora: this.agora() },
      eu: { nome: t.nome, dono: t.dono, clubeId: clube?.id ?? null, propostas: liga && t.amigo !== null ? liga.amigos[t.amigo].propostas : [] },
      tecnicos: this.banco.tecnicos(t.codigo).map((x) => { const id = idDe(x.amigo); return { nome: x.nome, clubeId: id, mandou: id !== null && ordens.has(id) } }),
      faltam: this.#faltam(inteira),
      liga: liga && {
        regras: liga.regras, inflacao: liga.inflacao, temporada: liga.temporada, rodada: liga.rodada, turno: liga.turno, calendario: liga.calendario, historico: liga.historico, dancas: liga.dancas ?? [],
        // o que alguem pos a venda agora so aparece para os outros na janela seguinte
        leiloes: liga.leiloes.filter((l) => l.turno <= liga.turno || l.clube === clube?.id),
        clubes: liga.clubes.map((c) => Object.fromEntries(PUBLICO.map((k) => [k, c[k]])) as unknown as ClubePublico),
      },
      clube,
      ordens: (clube && ordens.get(clube.id)) || null,
    }
  }
}
