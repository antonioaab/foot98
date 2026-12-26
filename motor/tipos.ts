import type { ChaveRegras } from './regras.ts'

export type Posicao = 'G' | 'D' | 'M' | 'A'

export interface Jogador {
  id: number
  nome: string
  pos: Posicao
  pais: string
  forca: number // 1 a 50
  nota: number // 1 a 10: pontaria e valor
  conduta: number // 0 (Fair Play) a 5 (Sarrafeiro)
  fragil: number // 0 a 10: quanto se machuca
  craque: boolean
  salario: number // por jogo
  revisto: boolean // salario ja mudou nesta temporada: nao pode ser vendido
  suspenso: number // jogos fora
  lesionado: number // jogos fora
  amarelos: number
  gols: number // na temporada
  jogos: number // na temporada
}

export interface Lancamento {
  temporada: number
  rodada: number
  tipo: 'bilheteria' | 'salarios' | 'juros' | 'compra' | 'venda' | 'premio' | 'estadio' | 'emprestimo'
  valor: number
  texto: string
}

export interface Carreira { jogos: number; pontos: number; ligas: number; copas: number } // jogos: so no clube atual

/** Um dos amigos da liga, com ou sem clube. */
export interface Amigo {
  id: number // posicao em Liga.amigos
  nome: string
  propostas: number[] // clubes que o convidam nesta janela
  carreira: Carreira // enquanto esta sem clube; empregado, vale a do clube
}

export interface Clube {
  id: number
  nome: string
  completo: string
  pais: string
  cores: [string, string] // fundo, texto
  divisao: number // 1 a 4
  humano: boolean // o tecnico e um dos amigos
  tecnico: string
  amigo: number | null
  carreira: Carreira
  jogadores: Jogador[]
  caixa: number
  divida: number
  estadio: number // bancadas de 5000 lugares
  ocupacao: number // media do estadio, 0 a 1
  ingresso: number // % do preco de tabela, com fracao
  moral: number // 0 a 2,5; comeca em 1
  valor: number // quao rica esta a divisao: pesa nos salarios
  escalacao: number[]
  reservas: number[]
  trocas: Troca[]
  batedor: number | null
  pedido: { jogador: number; salario: number } | null // aumento a responder
  titulos: string[]
  extrato: Lancamento[]
}

/** `lesao`: quem sai se machucou. `expulsao`: alguem do time foi expulso. */
export type Condicao = 'sempre' | 'perdendo' | 'empatando' | 'vencendo' | 'lesao' | 'expulsao'

export interface Troca {
  minuto: number
  se: Condicao
  sai: number
  entra: number
}

/** Oferta por um jogador em leilao ou, sendo do computador, pelo preco que o clube pede. */
export interface Lance {
  jogador: number
  valor: number
  minimo?: number // o preco pedido quando o lance foi conferido; vai para o historico
}

/** O que o tecnico manda, em segredo, ate o prazo. */
export interface Ordens {
  escalacao: number[]
  reservas: number[]
  trocas: Troca[]
  batedor: number | null
  ingresso: number
  lances: Lance[]
  recusarAumento: boolean
}

export interface Jogo {
  casa: number
  fora: number
  divisao: number // 0 = copa
  neutro: boolean
  juiz?: Juiz // escalado quando a rodada abre
  gols?: [number, number]
  penaltis?: [number, number]
}

export interface Juiz { nome: string; pais: string }

export interface Etapa {
  tipo: 'liga' | 'copa'
  nome: string
  jogos: Jogo[] // na copa, vazio ate a fase anterior acabar
}

export interface Leilao {
  jogador: number
  clube: number
  minimo: number
  turno: number // o turno em que os lances sao abertos
}

export interface Historico {
  temporada: number
  campeoes: string[] // por divisao
  copa: string
  artilheiro: string
}

/** Uma troca de tecnico. */
export interface Danca { temporada: number; rodada: string; texto: string }

export interface Liga {
  versao: 1
  regras: ChaveRegras
  temporada: number
  rodada: number // indice em calendario
  turno: number // conta todas as rodadas, sem zerar na virada
  inflacao: number
  riqueza: number[] // o caixa somado de cada divisao no comeco
  calendario: Etapa[]
  clubes: Clube[]
  leiloes: Leilao[]
  amigos: Amigo[]
  livres: { nome: string; carreira: Carreira }[] // tecnicos do computador sem emprego
  historico: Historico[]
  dancas?: Danca[] // as trocas de tecnico, da mais nova para a mais velha; ligas antigas nao tem
  proximoId: number
}

export type TipoEvento =
  | 'gol' | 'penalti-gol' | 'penalti-perdido' | 'anulado' | 'defesa' | 'trave' | 'fora'
  | 'amarelo' | 'vermelho' | 'lesao' | 'troca'

export interface Evento {
  minuto: number // o do relogio
  extra?: number // o 2 de 45+2
  m: number // minuto de bola rolando, 1 a 90 (ou 120): a ordem do jogo
  lado: 0 | 1
  tipo: TipoEvento
  jogador: string
  outro?: string // quem entrou, na troca
}

export interface JogoRelatorio {
  casa: number
  fora: number
  divisao: number
  neutro: boolean
  gols: [number, number]
  penaltis?: [number, number]
  minutos: number // 90, ou 120 com prorrogacao
  acrescimos: number[] // de cada tempo
  publico: number
  renda: number
  posse: number | null // % do mandante; a Original nao tem
  eventos: Evento[]
  titulares: [string[], string[]]
  juiz?: Juiz // rodadas antigas nao tem
}

export interface Negocio {
  jogador: string
  pos: Posicao
  forca: number
  vendedor: number
  comprador: number | null
  valor: number
  minimo?: number // o do leilao, ou o preco pedido; rodadas antigas nao tem
  lances: number
  leilao: boolean
}

export interface FimDeTemporada extends Historico {
  subiram: string[]
  desceram: string[]
}

export interface Relatorio {
  temporada: number
  rodada: number
  nome: string
  tipo: 'liga' | 'copa'
  jogos: JogoRelatorio[]
  negocios: Negocio[]
  noticias: string[]
  forcas?: { clube: number; jogador: string; pos: Posicao; de: number; para: number }[] // quem mudou de forca nos clubes dos amigos; rodadas antigas nao tem
  fim?: FimDeTemporada
}
