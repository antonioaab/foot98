import { Recusa } from '../motor/liga.ts'
import type { Banco, Conta, Convite, Tecnico } from './banco.ts'
import { celular, email, Limite, novaChave, resumo, texto, textoDe } from './contas.ts'
import type { Correio } from './correio.ts'

const DIAS = 30
const MAX_PENDENTES = 20
const EMAILS_POR_DIA = 20 // por conta: o cadastro e aberto, e o jogo nao pode virar disparador de e-mail

export interface ConviteFeito { recado: string; link: string; whatsapp: string | null; mailto: string | null; enviado: boolean }

export class Convites {
  readonly banco: Banco
  readonly url: string // endereco publico, sem barra no fim
  readonly correio: Correio | null
  readonly agora: () => number
  readonly #limite: Limite
  constructor(banco: Banco, url: string, correio: Correio | null = null, agora: () => number = Date.now) {
    this.banco = banco
    this.url = url
    this.correio = correio
    this.agora = agora
    this.#limite = new Limite(agora)
  }

  // a chave vai depois do #: nao chega ao servidor na abertura da pagina nem fica em registro de acesso
  link(pagina: 'convite' | 'senha' | 'confirmar', chave: string) { return `${this.url}/${pagina}#${chave}` }

  #soDono(t: Tecnico) {
    if (!t.dono) throw new Recusa('Só quem criou a liga pode convidar.')
    if (this.banco.sala(t.codigo)?.fase !== 'inscricao') throw new Recusa('A liga já começou.')
  }

  listar(t: Tecnico) {
    if (!t.dono) return []
    return this.banco.convitesDe(t.codigo).map((c) => ({ id: c.id, nome: c.nome, email: c.email, celular: c.celular, vencido: c.expira <= this.agora() }))
  }

  async convidar(t: Tecnico, p: Record<string, unknown>): Promise<ConviteFeito> {
    this.#soDono(t)
    const c = { codigo: t.codigo, nome: texto(p.nome, 'Nome'), email: email(p.email), celular: celular(p.celular), expira: this.agora() + DIAS * 24 * 3600_000 }
    if (!c.email && !c.celular) throw new Recusa('Informe o e-mail ou o celular da pessoa.')
    const chave = novaChave()
    this.banco.junto(() => {
      const pendentes = this.banco.convitesDe(t.codigo)
      if (pendentes.some((x) => (c.email && x.email === c.email) || (c.celular && x.celular === c.celular))) throw new Recusa('Essa pessoa já tem convite. Use "Mandar de novo".')
      if (pendentes.length >= MAX_PENDENTES) throw new Recusa('Há convites demais em aberto. Cancele algum.')
      this.banco.novoConvite(resumo(chave), c)
    })
    return this.#entregar(t, c, chave)
  }

  #meu(t: Tecnico, id: number): Convite {
    this.#soDono(t)
    const c = this.banco.convitesDe(t.codigo).find((x) => x.id === id)
    if (!c) throw new Recusa('Esse convite já foi usado ou cancelado.')
    return c
  }
  /** Gera outra chave: o link antigo deixa de valer. */
  async reenviar(t: Tecnico, id: number): Promise<ConviteFeito> {
    const c = this.#meu(t, id), chave = novaChave()
    this.banco.renovarConvite(c.id, resumo(chave), this.agora() + DIAS * 24 * 3600_000)
    return this.#entregar(t, c, chave)
  }
  cancelar(t: Tecnico, id: number) { this.banco.apagarConvite(this.#meu(t, id).id) }

  async #entregar(t: Tecnico, c: Pick<Convite, 'nome' | 'email' | 'celular'>, chave: string): Promise<ConviteFeito> {
    const link = this.link('convite', chave), liga = this.banco.sala(t.codigo)!.nome
    const assunto = `Convite para a liga ${liga}`
    const recado = `Oi, ${c.nome}! ${t.nome} chamou você para a liga ${liga}, no Foot 98: um jogo de técnico de futebol no espírito do Elifoot 98, com rodada em dia marcado.\n\nEntre por este link (é só seu, vale ${DIAS} dias):\n${link}`
    let enviado = false, porque = 'Não consegui mandar o e-mail.'
    if (c.email && this.correio) {
      const cota = `convites|${t.contaId}`, dono = this.banco.conta(t.contaId)
      if (!dono.email || !dono.confirmado) porque = 'Convite criado, mas o jogo só manda e-mails de quem confirmou o seu.'
      else if (this.#limite.estourou(cota, EMAILS_POR_DIA)) porque = 'Convite criado, mas você já mandou muitos e-mails hoje.'
      else try { this.#limite.contar(cota, 24 * 3600_000); await this.correio.enviar(c.email, assunto, recado); enviado = true } catch (e) { console.error('convite por e-mail falhou:', (e as Error).message) }
    }
    return {
      link, enviado,
      recado: enviado ? `Convite enviado para ${c.email}.` : c.email && this.correio ? `${porque} Mande o link você mesmo.` : 'Convite criado. Agora mande para a pessoa.',
      whatsapp: c.celular && `https://wa.me/${c.celular}?text=${encodeURIComponent(recado)}`,
      mailto: c.email && !enviado ? `mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(recado)}` : null,
    }
  }

  /** O que a pagina do convite mostra. O contato ja vem preenchido: so quem tem o link ve. */
  ver(chave: unknown, eu: Conta | null) {
    const c = this.banco.convite(resumo(textoDe(chave)))
    if (!c || c.usado || c.expira <= this.agora()) throw new Recusa('Esse convite não vale mais. Peça outro a quem organiza a liga.')
    const sala = this.banco.sala(c.codigo)!, outros = this.banco.tecnicos(c.codigo)
    return {
      nome: c.nome, email: c.email, celular: c.celular, temConta: c.contaId !== null,
      eu: eu && { nome: eu.nome, jaEsta: outros.some((t) => t.contaId === eu.id) },
      liga: { codigo: sala.codigo, nome: sala.nome, fase: sala.fase, agenda: sala.agenda, ritmo: sala.ritmo, regras: sala.regras, mundo: sala.mundo, epoca: sala.epoca, dono: outros.find((t) => t.dono)?.nome ?? '', tecnicos: outros.map((t) => t.nome) },
    }
  }

  /** Confere e gasta o convite, para usar dentro da transacao de quem entra na liga. */
  gastar(chave: unknown, conta: Conta): string {
    const c = this.banco.convite(resumo(textoDe(chave)))
    if (!c || c.usado || c.expira <= this.agora()) throw new Recusa('Esse convite não vale mais. Peça outro a quem organiza a liga.')
    if (c.contaId !== null && c.contaId !== conta.id) throw new Recusa('Esse convite já é de outra conta.')
    this.banco.marcarConvite(c.id, conta.id, true)
    return c.codigo
  }
}
