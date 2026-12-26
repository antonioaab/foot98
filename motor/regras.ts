/**
 * As versoes de regras. A Original segue o jogo de 1998; a Melhorada e a nossa: para mudar o
 * jogo, mexa aqui e rode os testes, que medem o equilibrio.
 */
export type ChaveRegras = 'original' | 'melhorada'

export interface Regras {
  nome: string
  resumo: string
  partida: ChaveRegras // qual motor de partida
  trocas: number // por jogo
  banco: number
  amarelos: number // quantos dao suspensao; 0 = nao ha amarelo
  escolheIngresso: boolean // o tecnico muda o preco, de 50% a 300% da tabela
  prorrogacao: boolean
  finalNeutra: boolean
  /** banco: quem descansa sobe e quem joga cai, na direcao da tabela. jogo: ver motor/evolucao.ts */
  evolucao: 'banco' | 'jogo'
  minimoDefesa: number
  minimoAtaque: number
  premiosPorColocacao: boolean
  puxaComputador: boolean // na virada, os clubes do computador voltam ao nivel da divisao
}

export const REGRAS: Record<ChaveRegras, Regras> = {
  original: {
    nome: 'Original',
    resumo: 'A dinâmica e os pesos do jogo de 1998: 3 trocas, sem amarelo, ingresso tabelado, quem joga cansa e quem descansa sobe.',
    partida: 'original', trocas: 3, banco: 5, amarelos: 0, escolheIngresso: false, prorrogacao: true, finalNeutra: false,
    evolucao: 'banco', minimoDefesa: 0, minimoAtaque: 0, premiosPorColocacao: false, puxaComputador: false,
  },
  melhorada: {
    nome: 'Melhorada',
    resumo: 'Mais equilibrada: 5 trocas, amarelos, posse de bola, você define o ingresso, a força muda com o resultado, o descanso, os companheiros e a sorte, e há prêmio em todas as divisões.',
    partida: 'melhorada', trocas: 5, banco: 7, amarelos: 3, escolheIngresso: true, prorrogacao: false, finalNeutra: true,
    evolucao: 'jogo', minimoDefesa: 3, minimoAtaque: 1, premiosPorColocacao: true, puxaComputador: true,
  },
}

/** Os numeros da partida da Melhorada. Calibrados em testes/partida.teste.ts. */
export const AJUSTE = {
  chance: 0.262, // chances por minuto quando ataque e defesa se equivalem
  casa: 1.15,
  fora: 0.91,
  conversao: 0.44,
  penalti: 0.0022,
  amarelo: 0.019,
  vermelho: 0.0009,
  lesao: 0.0013,
  juiz: 0.5, // o quanto a simpatia do juiz mexe em penaltis e cartoes, para mais ou para menos
  // forca depois do jogo, em pontos (motor/evolucao.ts)
  resultado: 0.8, // vencer um igual da metade disso; perder tira a metade
  favoritismo: 8, // quanto menor, mais cedo a vitoria do favorito rende pouco e o tropeco custa caro
  cansaco: 0.1, // tira de quem jogou
  descanso: 0.15, // da a quem ficou fora
  companheiros: 0.04, companheirosMax: 0.2, // por ponto de diferenca para a media dos companheiros de posicao
  margem: 3, fase: 0.05, faseMax: 0.25, // veterano e jovem: a mais de `margem` da media do time, `fase` por ponto que passar
  craqueJogando: 0.2, craqueParado: 0.1, craqueQueda: 0.5, // o que o craque ganha a mais, e quanto da queda ele sente
  sorte: 0.8, // o acaso de cada jogador: quanto maior, mais as forcas oscilam
  // premio do campeao de cada divisao; o ultimo recebe um oitavo
  premios: [20_000_000, 8_000_000, 4_000_000, 2_000_000],
  premiosCopa: [150_000, 300_000, 700_000, 1_500_000, 6_000_000],
}
