import { novaLiga } from '../motor/liga.ts'
import type { ChaveEpoca } from '../motor/dados.ts'
import type { ChaveRegras } from '../motor/regras.ts'
import type { Clube, Liga, Ordens } from '../motor/tipos.ts'
import { jogarInteiro, montar, type Opcoes, relatorioDe } from '../motor/partida.ts'

export const AMIGOS = ['Ana', 'Bia', 'Caio', 'Davi', 'Edu', 'Fabi', 'Gil', 'Hugo']
export const VERSOES: ChaveRegras[] = ['original', 'melhorada']
export const ligaCom = (n = 8, regras: ChaveRegras = 'melhorada', semente = 'teste', mundo = 'BRA', epoca: ChaveEpoca = '97') => novaLiga(AMIGOS.slice(0, n), { regras, mundo, epoca }, semente)
export const humanos = (l: Liga) => l.clubes.filter((c) => c.humano)
export const ordensDe = (l: Liga, id: number, extra: Partial<Ordens> = {}): Ordens => {
  const c = l.clubes.find((x) => x.id === id)!
  return { escalacao: c.escalacao, reservas: c.reservas, trocas: [], batedor: null, ingresso: 100, lances: [], recusarAumento: false, ...extra }
}

let n = 0
/** Um jogo solto, do comeco ao fim, com tudo no programado. */
export function jogar(a: Clube, b: Clube, regras: ChaveRegras, semente: string, op: Opcoes) {
  // times de laboratorio nascem com o mesmo id: sem isto, um jogaria contra ele mesmo
  const outro = b.id === a.id ? { ...b, id: b.id + 10_000 } : b
  return relatorioDe(jogarInteiro({ clubes: [a, outro] }, montar(a, outro, regras, `${semente}|${n++}`, op)))
}
