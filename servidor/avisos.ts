import type { Contato } from './banco.ts'
import type { Correio } from './correio.ts'

export interface Aviso { codigo: string; para: Contato[]; assunto: string; texto: string }

/** Por onde os avisos saem. Hoje, e-mail; o grupo do WhatsApp entra aqui, como mais um canal. */
export interface Canal { nome: string; mandar(a: Aviso): Promise<void> }

export const porEmail = (correio: Correio): Canal => ({
  nome: 'e-mail',
  mandar: async (a) => {
    const vai = a.para.filter((c) => c.email && c.avisos)
    const r = await Promise.allSettled(vai.map((c) => correio.enviar(c.email!, a.assunto, `Oi, ${c.nome}!\n\n${a.texto}\n\nPara não receber estes avisos, desligue em "Sua conta", na página inicial.`)))
    const falhas = r.filter((x) => x.status === 'rejected')
    if (falhas.length) throw new Error(`${falhas.length} de ${vai.length}: ${(falhas[0] as PromiseRejectedResult).reason?.message}`)
  },
})

export class Avisos {
  readonly canais: Canal[]
  #emCurso = new Set<Promise<void>>()
  constructor(canais: Canal[]) { this.canais = canais }

  /** Nao espera o envio: aviso atrasado ou perdido nao pode segurar o jogo. */
  mandar(avisos: Aviso[]) {
    for (const a of avisos) if (a.para.length) for (const c of this.canais) {
      const p: Promise<void> = c.mandar(a).catch((e) => console.error(`aviso por ${c.nome} falhou (${a.codigo}):`, e.message)).finally(() => this.#emCurso.delete(p))
      this.#emCurso.add(p)
    }
  }
  /** Para desligar sem perder os que estao saindo. */
  terminar() { return Promise.all(this.#emCurso) }
}
