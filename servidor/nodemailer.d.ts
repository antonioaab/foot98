declare module 'nodemailer' {
  export function createTransport(url: string, padrao?: object, ...resto: unknown[]): { sendMail(m: { from: string; to: string; subject: string; text: string }): Promise<unknown> }
}
