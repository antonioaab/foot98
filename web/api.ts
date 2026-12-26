import type { Relatorio } from '../motor/tipos.ts'
import type { ChaveRegras } from '../motor/regras.ts'
import type { RodadaDoMercado, Visao } from '../servidor/salas.ts'
import type { Uso } from '../servidor/numeros.ts'

export interface EuConta {
  nome: string; email: string | null; celular: string | null; avisos: boolean
  confirmar: boolean // o servidor manda e-mail, e o desta conta ainda nao foi confirmado
  admin?: boolean // cuida do jogo: ve os numeros de uso
  ligas: { codigo: string; nome: string; fase: 'inscricao' | 'jogando' | 'aovivo'; prazo: number | null; regras: ChaveRegras; dono: boolean; clube: string | null; fazer: string[]; ja: boolean }[]
}

export class ErroApi extends Error {
  status: number
  constructor(status: number, recado: string) { super(recado); this.status = status }
}

export async function pedir<T>(metodo: string, caminho: string, dados?: object): Promise<T> {
  let r: Response
  try {
    r = await fetch(`/api${caminho}`, { method: metodo, headers: { 'x-foot98': '1', 'content-type': 'application/json', ...(document.hidden && { 'x-foot98-oculta': '1' }) }, ...(metodo !== 'GET' && { body: JSON.stringify(dados ?? {}) }) })
  } catch { throw new ErroApi(0, 'Sem conexão com o servidor. Tente de novo.') }
  const v = await r.json().catch(() => ({ erro: 'O servidor não respondeu direito. Tente de novo.' }))
  if (!r.ok) throw new ErroApi(r.status, v.erro ?? 'Algo deu errado.')
  return v
}

export const doSite = () => pedir<{ contato: string | null }>('GET', '/site')
export const quemSou = () => pedir<EuConta>('GET', '/eu')
export const usoDoJogo = (dias: number) => pedir<Uso>('GET', `/admin/numeros?dias=${dias}`)
export const verLiga = (codigo: string) => pedir<Visao>('GET', `/ligas/${codigo}`)
export const rodadas = (codigo: string) => pedir<{ turno: number; nome: string; temporada: number; quando: number }[]>('GET', `/ligas/${codigo}/rodadas`)
export const transferencias = (codigo: string, temporada: number) => pedir<RodadaDoMercado[]>('GET', `/ligas/${codigo}/mercado/${temporada}`)
export const relatorio = (codigo: string, turno: number) => pedir<Relatorio>('GET', `/ligas/${codigo}/rodadas/${turno}`)
