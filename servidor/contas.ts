import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { Recusa } from '../motor/liga.ts'
import type { Banco, Conta } from './banco.ts'

const DIA = 24 * 3600_000
export const SESSAO_DIAS = 90
const N = 2 ** 15 // custo do scrypt: 32 MB e dezenas de ms por tentativa

export class SemAcesso extends Error {}

export const resumo = (chave: string) => createHash('sha256').update(chave).digest('hex')
/** O que veio da rede como texto; qualquer outra coisa vira vazio. */
export const textoDe = (v: unknown): string => (typeof v === 'string' ? v : '')
export const novaChave = () => randomBytes(24).toString('base64url')

export const texto = (v: unknown, nome: string, max = 24): string => {
  const t = typeof v === 'string' ? v.normalize('NFC').replace(/\p{C}/gu, '').replace(/\s+/g, ' ').trim() : ''
  if (t.length < 2 || t.length > max) throw new Recusa(`${nome}: use de 2 a ${max} letras.`)
  // estes nomes vao nos e-mails de convite: nao servem para espalhar endereco de site
  if (/:\/\/|www\.|[\p{L}\p{N}]\.\p{L}{2,}/iu.test(t)) throw new Recusa(`${nome}: não use endereço de site.`)
  return t
}

const vazio = (v: unknown) => v == null || (typeof v === 'string' && v.trim() === '')

export function email(v: unknown): string | null {
  if (vazio(v)) return null
  const e = typeof v === 'string' ? v.trim().toLowerCase() : ''
  if (e.length > 200 || !/^[^\s@<>(),;:"\\]+@[^\s@<>(),;:"\\]+\.[^\s@<>(),;:"\\.]{2,}$/.test(e)) throw new Recusa('Confira o e-mail.')
  return e
}

/** So numeros, com o pais: "(51) 99999-8888" vira "5551999998888". Sem + na frente, e Brasil. */
export function celular(v: unknown): string | null {
  if (vazio(v)) return null
  const cru = typeof v === 'string' ? v.trim() : ''
  if (!/^\+?[\d\s().-]+$/.test(cru)) throw new Recusa('Confira o celular.')
  let n = cru.replace(/\D/g, '')
  if (!cru.startsWith('+')) {
    n = n.replace(/^0+/, '')
    if (n.length === 10 || n.length === 11) n = `55${n}`
  }
  if (n.length < 10 || n.length > 15) throw new Recusa('Confira o celular: ponha o DDD, e o + do país se não for do Brasil.')
  return n
}

const senhaBoa = (v: unknown): string => {
  if (typeof v !== 'string' || v.length < 8 || v.length > 200) throw new Recusa('A senha precisa de 8 letras ou mais.')
  return v
}

// cada conta de senha ocupa 32 MB e um nucleo: com fila longa demais, recusa em vez de travar o jogo de todos
const FILA = 24
let naFila = 0
const derivar = (senha: string, sal: Buffer) => new Promise<Buffer>((ok, ruim) => {
  if (naFila >= FILA) return ruim(new Recusa('Muita gente entrando ao mesmo tempo. Tente de novo em instantes.'))
  naFila++
  scrypt(senha.normalize('NFC'), sal, 32, { N, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => { naFila--; if (e) ruim(e); else ok(k) })
})
async function cifrar(senha: string): Promise<string> {
  const sal = randomBytes(16)
  return `${sal.toString('base64')}.${(await derivar(senha, sal)).toString('base64')}`
}
// quando a conta nao existe, confere contra esta: a resposta demora o mesmo e nao denuncia
const NINGUEM = await cifrar(novaChave())
async function confere(senha: unknown, guardada: string): Promise<boolean> {
  const [sal, certo] = guardada.split('.').map((x) => Buffer.from(x, 'base64'))
  return timingSafeEqual(await derivar(typeof senha === 'string' ? senha.slice(0, 200) : '', sal), certo)
}

/** Conta tentativas por chave numa janela de tempo. Em memoria: um servidor so. */
export class Limite {
  #vistos = new Map<string, { n: number; ate: number }>()
  readonly agora: () => number
  constructor(agora: () => number) { this.agora = agora }
  estourou(chave: string, max: number): boolean {
    const v = this.#vistos.get(chave)
    return !!v && v.ate > this.agora() && v.n >= max
  }
  contar(chave: string, janela: number) {
    if (this.#vistos.size > 10_000) for (const [k, v] of this.#vistos) if (v.ate <= this.agora()) this.#vistos.delete(k)
    const v = this.#vistos.get(chave)
    if (v && v.ate > this.agora()) v.n++
    else this.#vistos.set(chave, { n: 1, ate: this.agora() + janela })
  }
}

export class Contas {
  readonly banco: Banco
  readonly agora: () => number
  readonly limite: Limite
  constructor(banco: Banco, agora: () => number = Date.now) {
    this.banco = banco
    this.agora = agora
    this.limite = new Limite(agora)
  }

  /** Recusa se alguma das chaves ja chegou ao maximo na janela; senao, conta mais uma em todas. */
  tentar(chaves: [string, number][], janela: number, recado = 'Muitas tentativas. Espere alguns minutos e tente de novo.') {
    if (chaves.some(([k, max]) => this.limite.estourou(k, max))) throw new Recusa(recado)
    for (const [k] of chaves) this.limite.contar(k, janela)
  }

  #sessao(conta: number): string {
    const chave = novaChave()
    this.banco.novaSessao(resumo(chave), conta, this.agora() + SESSAO_DIAS * DIA)
    return chave
  }

  /** Qualquer um cria a sua. Com um convite, ele fica preso a esta conta. Devolve a sessao aberta. */
  async criar(p: Record<string, unknown>, ip: string): Promise<string> {
    const chave = p.convite ? resumo(textoDe(p.convite)) : null
    // quem vem por convite de verdade tem mais folga: a turma toda pode entrar pela mesma rede
    this.tentar([[`criar|${ip}`, chave && this.banco.convite(chave) ? 30 : 10]], 3600_000)
    const nome = texto(p.nome, 'Seu nome'), mail = email(p.email), cel = celular(p.celular)
    if (!mail && !cel) throw new Recusa('Informe um e-mail ou um celular: é com ele que você entra.')
    senhaBoa(p.senha)
    // so pedido completo gasta a conta de todos: pedidos vazios nao fecham o cadastro
    this.tentar([['criar', 1000]], 3600_000)
    const senha = await cifrar(senhaBoa(p.senha))
    return this.banco.junto(() => {
      const convite = chave ? this.banco.convite(chave) : null
      if (p.convite && (!convite || convite.usado || convite.contaId !== null || convite.expira <= this.agora())) throw new Recusa('Esse convite não vale mais. Peça outro a quem organiza a liga.')
      if ((mail && this.banco.contaPor(mail)) || (cel && this.banco.contaPor(cel))) throw new Recusa('Já existe uma conta com esse e-mail ou celular. Entre com ela.')
      const id = this.banco.novaConta({ nome, email: mail, celular: cel, senha, confirmado: !mail, criada: this.agora() })
      if (convite) this.banco.marcarConvite(convite.id, id, false)
      return this.#sessao(id)
    })
  }

  async entrar(p: Record<string, unknown>, ip: string): Promise<string> {
    const cru = textoDe(p.login).trim().slice(0, 200)
    let login: string | null = null
    try { login = cru.includes('@') ? email(cru) : celular(cru) } catch { /* cai no recado unico */ }
    // por pessoa neste endereco, por endereco, e por pessoa de qualquer lugar
    const chaves: [string, number][] = [[`entrar|${ip}|${login}`, 8], [`entrar|${ip}`, 40], [`entrar||${login}`, 60]]
    this.tentar(chaves, 15 * 60_000)
    const conta = login ? this.banco.contaPor(login) : null
    const certa = await confere(p.senha, conta?.senha ?? NINGUEM)
    if (!conta || !certa) throw new Recusa('E-mail, celular ou senha não conferem.')
    return this.#sessao(conta.id)
  }

  quem(sessao: string | undefined): Conta {
    const conta = sessao ? this.banco.contaDaSessao(resumo(sessao), this.agora()) : null
    if (!conta) throw new SemAcesso('Entre na sua conta para continuar.')
    return conta
  }

  /** Uma chave de dois dias para provar que o e-mail e da pessoa. */
  confirmacao(conta: Conta): string {
    if (!conta.email || conta.confirmado) throw new Recusa('Seu e-mail já está confirmado.')
    // o endereco pode ser de outra pessoa: poucas cartas por dia, e um teto que deixa cota para as senhas
    this.tentar([[`confirmar|${conta.id}`, 4], ['confirmar', 1000]], DIA, 'Já mandamos vários links hoje. Procure na caixa de spam ou tente amanhã.')
    const chave = novaChave()
    this.banco.novaConfirmacao(resumo(chave), conta.id, this.agora() + 2 * DIA)
    return chave
  }
  confirmar(conta: Conta, chave: unknown) {
    // o link de outra conta nao vale aqui, e continua valendo para quem e dono dele
    if (!this.banco.usarConfirmacao(resumo(textoDe(chave)), conta.id, this.agora())) throw new Recusa('Esse link não vale mais, ou é de outra conta. Entre na conta desse e-mail e peça outro.')
    this.banco.confirmar(conta.id)
  }

  sair(sessao: string | undefined) {
    if (sessao) this.banco.fecharSessao(resumo(sessao))
  }

  async trocarSenha(conta: Conta, p: Record<string, unknown>): Promise<string> {
    this.tentar([[`trocar|${conta.id}`, 8]], 15 * 60_000)
    if (!(await confere(p.atual, conta.senha))) throw new Recusa('A senha atual não confere.')
    return this.#novaSenha(conta.id, await cifrar(senhaBoa(p.nova)))
  }

  #novaSenha(conta: number, cifrada: string): string {
    return this.banco.junto(() => {
      this.banco.trocarSenha(conta, cifrada) // derruba as outras sessoes e os pedidos pendentes
      return this.#sessao(conta)
    })
  }

  /** Uma chave de uma hora para trocar a senha; null se a conta nao existe. */
  redefinicao(login: string): { conta: Conta; chave: string } | null {
    let l: string | null
    try { l = login.includes('@') ? email(login) : celular(login) } catch { return null }
    const conta = l ? this.banco.contaPor(l) : null
    if (!conta) return null
    const chave = novaChave()
    this.banco.novaRedefinicao(resumo(chave), conta.id, this.agora() + 3600_000)
    return { conta, chave }
  }

  limitarEsqueci(login: string, ip: string) {
    // a mesma pessoa, escrita de qualquer jeito: (51) 99999-8888 e 51999998888
    let quem = login.trim().toLowerCase()
    try { quem = (login.includes('@') ? email(login) : celular(login)) ?? quem } catch { /* nao e de ninguem */ }
    this.tentar([[`esqueci|${ip}`, 10], [`esqueci||${quem}`, 3]], 3600_000)
    this.tentar([[`esqueci-dia||${quem}`, 8]], DIA)
  }

  async redefinir(p: Record<string, unknown>, ip: string): Promise<string> {
    this.tentar([[`redefinir|${ip}`, 20]], 3600_000)
    const cifrada = await cifrar(senhaBoa(p.senha))
    const conta = this.banco.usarRedefinicao(resumo(textoDe(p.chave)), this.agora())
    if (conta === null) throw new Recusa('Esse link não vale mais. Peça outro.')
    this.banco.confirmar(conta) // o link so chega a quem le o e-mail
    return this.#novaSenha(conta, cifrada)
  }
}
