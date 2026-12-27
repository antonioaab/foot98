import { Limite } from './contas.ts'

/** Sem prioridade: convites e avisos. */
export type Prioridade = 'confirmacao' | 'senha'

export interface Correio {
  enviar(para: string, assunto: string, texto: string, prioridade?: Prioridade): Promise<void>
}

const DIA = 24 * 3600_000
/**
 * Um teto por pessoa e para o jogo todo: nem um defeito nem um engracadinho viram enxurrada de e-mail.
 * Do total, convites e avisos vao ate 80% e a confirmacao de conta ate 90%: o resto fica para trocar senha.
 */
export function comTeto(correio: Correio, porPessoa = 150, total = 5000, agora: () => number = Date.now): Correio {
  const limite = new Limite(agora)
  return {
    enviar: async (para, assunto, texto, prioridade) => {
      // conta e senha tem cota propria por endereco: convites a alguem nao trancam a senha dessa pessoa
      const quem = prioridade ? `conta ${para}` : para
      const fatia = prioridade === 'senha' ? 1 : prioridade === 'confirmacao' ? 0.9 : 0.8
      if (limite.estourou(quem, porPessoa) || limite.estourou('*', total * fatia)) throw new Error('teto diário de e-mails')
      limite.contar(quem, DIA); limite.contar('*', DIA)
      await correio.enviar(para, assunto, texto)
    },
  }
}

/** SMTP pela SMTP_URL (smtps://usuario:senha@servidor:465). Sem ela, null: o organizador manda na mao. */
export async function correioDe(url: string | undefined, de: string | undefined): Promise<Correio | null> {
  if (!url) return null
  if (!de) throw new Error('SMTP_URL precisa de EMAIL_DE, por exemplo: Foot 98 <jogo@foot98.com.br>')
  const { createTransport } = await import('nodemailer')
  const posta = createTransport(url, { connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000 })
  return comTeto({ enviar: async (to, subject, text) => { await posta.sendMail({ from: de, to, subject, text }) } })
}
