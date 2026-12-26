import times from './times.json' with { type: 'json' }
import times26 from './times-26.json' with { type: 'json' }
import times99 from './times-99.json' with { type: 'json' }
import type { ChaveEpoca } from './dados.ts'
import type { Posicao } from './tipos.ts'

export interface TimeOriginal {
  arquivo: string
  nome: string
  curto: string
  cores: [string, string]
  pais: string
  nivel: number // 1 a 20
  jogadores: [nome: string, pos: Posicao, pais: string][]
  tecnico: string
}

/** Os times do jogo original, do nivel maior para o menor (ferramentas/extrair-times.py). */
export const TIMES = times as unknown as TimeOriginal[]
/** Os elencos de cada epoca, na mesma ordem. */
export const TIMES_DE: Record<ChaveEpoca, TimeOriginal[]> = { 97: TIMES, 99: times99 as unknown as TimeOriginal[], 26: times26 as unknown as TimeOriginal[] }
