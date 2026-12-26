import { mkdirSync, statfsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { Banco } from './banco.ts'

export const raiz = resolve(import.meta.dirname, '..')
export const porta = Number(process.env.PORT ?? 9898)
/** O endereco que vai nos links. Em casa, este computador; no servidor, https://seu-dominio */
export const url = (process.env.URL_PUBLICA ?? `http://localhost:${porta}`).replace(/\/+$/, '')

const pasta = resolve(process.env.FOOT98_DADOS ?? join(raiz, 'dados'))
const RESERVA = 4e9 // bytes livres: abaixo disso ninguem novo entra, e as ligas de quem ja joga seguem
let visto = { quando: 0, cheio: false }
export function discoCheio(): boolean {
  if (Date.now() - visto.quando > 60_000) {
    const d = statfsSync(pasta)
    visto = { quando: Date.now(), cheio: d.bavail * d.bsize < RESERVA }
    if (visto.cheio) console.error('disco quase cheio: contas e ligas novas estão fechadas')
  }
  return visto.cheio
}

export function abrirBanco(): Banco {
  mkdirSync(pasta, { recursive: true, mode: 0o700 })
  return new Banco(join(pasta, 'foot98.db'))
}
