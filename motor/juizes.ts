import lista from './juizes.json' with { type: 'json' }
import type { ChaveRegras } from './regras.ts'
import type { Clube, Juiz, Liga } from './tipos.ts'
import type { Sorteio } from './sorteio.ts'

/** Os juizes do jogo original (ferramentas/extrair-times.py). */
export const JUIZES: Juiz[] = (lista as string[][]).map(([pais, nome]) => ({ nome, pais }))

const letras = (t: string) => [...t].reduce((s, c) => s + (c.codePointAt(0)! & 255), 0)
/**
 * Quanto o juiz gosta do time, de 0 a 10. E a conta de 1998, com as letras dos dois nomes: o mesmo
 * juiz gosta sempre dos mesmos times.
 */
export const simpatia = (j: Juiz, c: Pick<Clube, 'nome'>) => Math.abs(letras(j.nome) - letras(c.nome)) % 11

/** Para que lado ele pende: positivo, para o mandante. Na Original o mandante ja sai com 2 a mais. */
export const pende = (regras: ChaveRegras, j: Juiz, casa: Pick<Clube, 'nome' | 'pais'>, fora: Pick<Clube, 'nome' | 'pais'>) => simpatia(j, casa) - simpatia(j, fora) + (regras === 'original' ? 2 : 0)
export function fraseDoJuiz(regras: ChaveRegras, j: Juiz, casa: Pick<Clube, 'nome' | 'pais'>, fora: Pick<Clube, 'nome' | 'pais'>): string {
  const d = pende(regras, j, casa, fora), time = d > 0 ? casa.nome : fora.nome
  return Math.abs(d) < 3 ? 'Não costuma puxar para nenhum lado.' : Math.abs(d) < 6 ? `Costuma puxar um pouco para o ${time}.` : `Costuma puxar para o ${time}.`
}

/**
 * Escala quem apita a rodada aberta: um juiz por jogo, do pais dos dois times; se faltar, de um
 * terceiro pais. No original valia a ordem da lista; aqui e sorteio.
 */
export function chamarJuizes(liga: Liga, s: Sorteio) {
  const jogos = s.embaralhar(liga.calendario[liga.rodada].jogos.filter((j) => !j.juiz)), livres = s.embaralhar([...JUIZES])
  for (const jogo of jogos) {
    const [a, b] = [jogo.casa, jogo.fora].map((id) => liga.clubes.find((c) => c.id === id)!.pais)
    const local = livres.findIndex((j) => j.pais === a && j.pais === b), i = local >= 0 ? local : livres.findIndex((j) => j.pais !== a && j.pais !== b)
    jogo.juiz = livres.splice(i, 1)[0]
  }
}
