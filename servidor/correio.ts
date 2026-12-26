import { Limite } from './contas.ts'

export interface Correio {
  enviar(para: string, assunto: string, texto: string): Promise<void>
}

const DIA = 24 * 3600_000
/** Um teto por pessoa e para o jogo todo: nem um defeito nem um engracadinho viram enxurrada de e-mail. */
export function comTeto(correio: Correio, porPessoa = 150, total = 5000, agora: () => number = Date.now): Correio {
  const limite = new Limite(agora)
  return {
    enviar: async (para, assunto, texto) => {
      if (limite.estourou(para, porPessoa) || limite.estourou('*', total)) throw new Error('teto diário de e-mails')
      limite.contar(para, DIA); limite.contar('*', DIA)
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
