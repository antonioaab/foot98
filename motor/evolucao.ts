import type { Jogador } from './tipos.ts'
import type { Sorteio } from './sorteio.ts'
import { limitar, media } from './elenco.ts'
import { AJUSTE } from './regras.ts'

// Como a forca muda depois de cada jogo na Melhorada. Tudo vira um numero, o quanto o jogador tende a
// subir ou cair, e a sorte decide em volta dele.

/** A media dos companheiros de posicao, sem ele; sozinho na posicao, a do resto do elenco. */
export function referencia(elenco: Jogador[], j: Jogador): number {
  const outros = elenco.filter((x) => x.id !== j.id), daPosicao = outros.filter((x) => x.pos === j.pos)
  return media(daPosicao.length ? daPosicao : outros)
}

/** Entre melhores que ele, o jogador aprende; entre piores, se acomoda. */
export const puxao = (elenco: Jogador[], j: Jogador) => limitar((referencia(elenco, j) - j.forca) * AJUSTE.companheiros, -AJUSTE.companheirosMax, AJUSTE.companheirosMax)

/** O resultado que se espera de quem tem `dif` de forca media a mais que o rival. Com o limite, vencer sempre faz bem e perder sempre faz mal. */
const esperado = (dif: number) => limitar(1 / (1 + 10 ** (-dif / AJUSTE.favoritismo)), 0.15, 0.85)

/** O que o jogo faz com quem jogou: vencer e bom, perder e ruim, e surpreender conta mais. `saldo`: de gols, ou dos penaltis. */
export const efeitoDoJogo = (saldo: number, dif: number) => AJUSTE.resultado * ((saldo > 0 ? 1 : saldo === 0 ? 0.5 : 0) - esperado(dif)) - AJUSTE.cansaco

export type Fase = 'veterano' | 'jovem' | null
/** Bem acima da media do time, o jogador e o experiente; bem abaixo, o que esta comecando. */
export function faseDe(elenco: Jogador[], j: Jogador): Fase {
  const d = j.forca - media(elenco)
  return d > AJUSTE.margem ? 'veterano' : d < -AJUSTE.margem ? 'jovem' : null
}
/** O quanto passou da margem, ja em pontos de evolucao. */
const extra = (elenco: Jogador[], j: Jogador) => Math.min(AJUSTE.faseMax, AJUSTE.fase * (Math.abs(j.forca - media(elenco)) - AJUSTE.margem))

export interface Atuacao { jogaram: Set<number>; saldo: number; dif: number }

/** Quanto o jogador tende a mudar neste jogo, antes da sorte. */
export function tendencia(elenco: Jogador[], j: Jogador, { jogaram, saldo, dif }: Atuacao): number {
  const jogou = jogaram.has(j.id), fase = faseDe(elenco, j)
  // machucado nao treina: nem descansa, nem aprende
  if (!jogou && j.lesionado) return -AJUSTE.cansaco
  let x = (jogou ? efeitoDoJogo(saldo, dif) : AJUSTE.descanso) + puxao(elenco, j)
  // o veterano cansa mais quando joga; o jovem cresce sempre, e mais jogando
  if (fase === 'veterano' && jogou) x -= extra(elenco, j)
  if (fase === 'jovem') x += extra(elenco, j) * (jogou ? 1 : 0.5)
  if (j.craque) { x += jogou ? AJUSTE.craqueJogando : AJUSTE.craqueParado; if (x < 0) x *= AJUSTE.craqueQueda }
  return x
}

export function evoluir(elenco: Jogador[], a: Atuacao, s: Sorteio) {
  // todos olham para o elenco de antes do jogo
  const novas = elenco.map((j) => limitar(j.forca + Math.round(tendencia(elenco, j, a) + AJUSTE.sorte * (s.real() + s.real() - 1)), 1, 50))
  elenco.forEach((j, i) => { j.forca = novas[i] })
}
