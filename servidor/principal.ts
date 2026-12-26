import { join } from 'node:path'
import { Admin } from './admin.ts'
import { Avisos, porEmail } from './avisos.ts'
import { abrirBanco, discoCheio, porta, raiz, url } from './configurar.ts'
import { Contas, email } from './contas.ts'
import { Convites } from './convites.ts'
import { correioDe } from './correio.ts'
import { criarServidor } from './http.ts'
import { Medicao } from './medicao.ts'
import { Salas } from './salas.ts'

// so este computador, a nao ser que se peca (HOST=0.0.0.0)
const host = process.env.HOST ?? '127.0.0.1'
const banco = abrirBanco()
const correio = await correioDe(process.env.SMTP_URL, process.env.EMAIL_DE)
const contas = new Contas(banco), convites = new Convites(banco, url, correio), avisos = new Avisos(correio ? [porEmail(correio)] : []), salas = new Salas(banco, convites, avisos)
let contato: string | null = null
try { contato = email(process.env.EMAIL_CONTATO) } catch { console.error('EMAIL_CONTATO não é um e-mail: o aviso de privacidade fica sem contato.') }
const servidor = criarServidor({ salas, contas, convites, correio, seguro: url.startsWith('https://'), proxy: process.env.PROXY === '1', medicao: new Medicao(banco), admin: new Admin(process.env.ADMIN_EMAIL), contato, cheio: discoCheio }, join(raiz, 'dist'))

banco.limpar(Date.now())
salas.passarPrazos()
// um segundo: no jogo de 5 minutos, um minuto passa em 3
const relogios = [setInterval(() => salas.passarPrazos(), 1000), setInterval(() => banco.limpar(Date.now()), 3600_000)]
servidor.listen(porta, host, () => {
  console.log(`Foot 98 em ${url}${correio ? '' : ' (sem e-mail: SMTP_URL vazia)'}`)
})

for (const sinal of ['SIGINT', 'SIGTERM'] as const) process.once(sinal, () => {
  relogios.forEach(clearInterval)
  servidor.close(() => { void avisos.terminar().then(() => { banco.fechar(); process.exit(0) }) })
  servidor.closeAllConnections()
})
