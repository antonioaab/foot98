import type { Clube, Etapa, Jogo, Liga } from './tipos.ts'
import type { Sorteio } from './sorteio.ts'

export const FASES_COPA = ['16 avos da Copa', 'Oitavas da Copa', 'Quartas da Copa', 'Semifinal da Copa', 'Final da Copa']
/** a Copa entra depois destas rodadas de liga */
const DEPOIS_DE = [2, 5, 8, 11, 14]

/** Turno e returno pelo metodo do circulo: [rodada][jogo] = [casa, fora] */
export function turnoEReturno(ids: number[]): [number, number][][] {
  const n = ids.length
  const ida = Array.from({ length: n - 1 }, (_, r) => {
    const roda = ids.slice(1)
    const girada = [ids[0], ...roda.slice(r), ...roda.slice(0, r)]
    return Array.from({ length: n / 2 }, (_, i): [number, number] => {
      const par: [number, number] = [girada[i], girada[n - 1 - i]]
      // o primeiro alterna por rodada; os outros, pela posicao na roda
      return (i === 0 ? r : i) % 2 === 0 ? par : [par[1], par[0]]
    })
  })
  return [...ida, ...ida.map((rodada) => rodada.map(([a, b]): [number, number] => [b, a]))]
}

export function sortearCopa(ids: number[], s: Sorteio, finalNeutra: boolean): Jogo[] {
  const l = s.embaralhar(ids)
  const final = finalNeutra && ids.length === 2
  return Array.from({ length: l.length / 2 }, (_, i) => ({ casa: l[i * 2], fora: l[i * 2 + 1], divisao: 0, neutro: final }))
}

export function novoCalendario(clubes: Clube[], s: Sorteio): Etapa[] {
  const porDivisao = [1, 2, 3, 4].map((d) => turnoEReturno(s.embaralhar(clubes.filter((c) => c.divisao === d).map((c) => c.id))))
  const etapas: Etapa[] = []
  for (let r = 0; r < porDivisao[0].length; r++) {
    etapas.push({
      tipo: 'liga', nome: `${r + 1}ª rodada`,
      jogos: porDivisao.flatMap((rodadas, d) => rodadas[r].map(([casa, fora]) => ({ casa, fora, divisao: d + 1, neutro: false }))),
    })
    const fase = DEPOIS_DE.indexOf(r + 1)
    if (fase >= 0) etapas.push({ tipo: 'copa', nome: FASES_COPA[fase], jogos: fase === 0 ? sortearCopa(clubes.map((c) => c.id), s, false) : [] })
  }
  return etapas
}

export const vencedor = (j: Jogo) => {
  const [a, b] = j.penaltis ?? j.gols!
  return a > b ? j.casa : j.fora
}

export interface Linha { clube: number; pontos: number; jogos: number; v: number; e: number; d: number; gp: number; gc: number }

/** Pontos, vitorias (so na Melhorada), saldo, gols pro; no fim, a ordem de cadastro. */
export function classificacao(liga: Pick<Liga, 'clubes' | 'calendario' | 'regras'> | { clubes: Pick<Clube, 'id' | 'divisao'>[]; calendario: Etapa[]; regras: Liga['regras'] }, divisao: number): Linha[] {
  const linhas = new Map(liga.clubes.filter((c) => c.divisao === divisao).map((c): [number, Linha] => [c.id, { clube: c.id, pontos: 0, jogos: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0 }]))
  for (const etapa of liga.calendario) {
    for (const j of etapa.jogos) {
      if (j.divisao !== divisao || !j.gols) continue
      for (const [id, pro, contra] of [[j.casa, j.gols[0], j.gols[1]], [j.fora, j.gols[1], j.gols[0]]]) {
        const l = linhas.get(id)!
        l.jogos++; l.gp += pro; l.gc += contra
        if (pro > contra) { l.v++; l.pontos += 3 } else if (pro === contra) { l.e++; l.pontos++ } else l.d++
      }
    }
  }
  return [...linhas.values()].sort((a, b) => b.pontos - a.pontos || (liga.regras === 'melhorada' ? b.v - a.v : 0) || b.gp - b.gc - (a.gp - a.gc) || b.gp - a.gp || a.clube - b.clube)
}
