import type { Clube, Evento, Jogador, JogoRelatorio, Juiz, Liga, Posicao, TipoEvento, Troca } from './tipos.ts'
import { Sorteio } from './sorteio.ts'
import { simpatia } from './juizes.ts'
import { limitar, ORDEM, redondo } from './elenco.ts'
import { AJUSTE, REGRAS, type ChaveRegras, type Regras } from './regras.ts'

/*
 * A partida e um estado simples, que cabe em JSON, e anda um minuto por vez. Num penalti, lesao ou
 * expulsao ela para (`parada`) e so segue depois de `resolver`. Quem chama decide se espera o
 * tecnico ou resolve na hora: o jogo ao vivo e o instantaneo passam pelo mesmo caminho.
 */

export type Lugar = 0 | 1
export interface Decisao { trocas: { sai: number; entra: number }[]; batedor?: number | null }
export interface Parada { tipo: 'penalti' | 'lesao' | 'expulsao'; lado: Lugar; jogador: number | null }
type Marca = { jogador: number; tipo: 'gol' | 'gol-anulado' | 'amarelo' | 'vermelho' | 'lesao' }

interface Lado {
  clube: number
  campo: number[]
  banco: number[]
  trocas: Troca[]
  batedor: number | null
  usadas: number
  gols: number
  anulados: number
  amarelos: number[]
  jogaram: number[]
}

export interface Partida {
  casa: number
  fora: number
  divisao: number
  neutro: boolean
  mataMata: boolean
  regras: ChaveRegras
  sorteio: number[]
  m: number // minuto de bola rolando
  passo: number // onde parou dentro do minuto
  fim: number // 90 ou 120
  acabou: boolean
  perdido: [number, number, number] // minutos parados em cada tempo: viram acrescimo
  parada: Parada | null
  lados: [Lado, Lado]
  eventos: Evento[]
  marcas: Marca[]
  titulares: [string[], string[]]
  penaltis?: [number, number]
  bola: number
  descanso: Record<number, number> // Original: > 0 descansou, < 0 cansou
  // memoria de um minuto para o outro
  ajuda: [number, number]
  puxa?: [number, number] // quanto o juiz simpatiza com cada time, de 0 a 10 (jogos de antes dos juizes nao tem)
  juiz?: Juiz
  penaltiCerto: Lugar | null
  ultimoGol: { lado: Lugar; jogador: number; m: number } | null
  aconteceu: boolean
  perdeuCerto: boolean
}

type ClubesDe = Pick<Liga, 'clubes'>

/** Forca de cada setor: a do jogador, mais 3 se e do pais do clube e mais 2 se e craque. */
export function setores(campo: Jogador[], pais: string, folga = 0): Record<Posicao, number> {
  const s = { G: 0, D: 0, M: 0, A: 0 }
  for (const j of campo) s[j.pos] += folga + j.forca + (j.pais === pais ? 3 : 0) + (j.craque ? 2 : 0)
  return s
}

/** Ataque, meio e defesa como a tela mostra. O meia conta metade em cada ponta. */
export function resumoDasForcas(campo: Jogador[], pais: string, folga = 0) {
  const s = setores(campo, pais, folga)
  return { ataque: s.A + s.M / 2, meio: s.M, defesa: s.D + s.M / 2 + s.G }
}

const poderNoPenalti = (j: Jogador) => redondo(((ORDEM[j.pos] + 1) * j.forca * (j.nota / 10 + 1)) / 2)

// ------------------------------------------------------------------ relogio

export const tempoDe = (m: number): 0 | 1 | 2 => (m <= 45 ? 0 : m <= 90 ? 1 : 2)
const LIMITE = [45, 90, 120]
/** O relogio corre com o jogo parado; o que passa do fim do tempo aparece como 45+2. */
export function relogio(m: number, perdido: number): { minuto: number; extra?: number } {
  const limite = LIMITE[tempoDe(m)], t = m + Math.floor(perdido)
  return t <= limite ? { minuto: t } : { minuto: limite, extra: t - limite }
}

// ------------------------------------------------------------------ o campo

/** As contas em cima do estado, com os jogadores buscados na liga (que nao muda durante a rodada). */
class Campo {
  readonly e: Partida
  readonly regras: Regras
  readonly s: Sorteio
  readonly clubes: [Clube, Clube]

  constructor(liga: ClubesDe, e: Partida) {
    this.e = e
    this.regras = REGRAS[e.regras]
    this.s = new Sorteio(e.sorteio)
    this.clubes = [liga.clubes.find((c) => c.id === e.casa)!, liga.clubes.find((c) => c.id === e.fora)!]
  }

  jogador(l: Lugar, id: number) { return this.clubes[l].jogadores.find((j) => j.id === id)! }
  campo(l: Lugar) { return this.e.lados[l].campo.map((id) => this.jogador(l, id)) }
  banco(l: Lugar) { return this.e.lados[l].banco.map((id) => this.jogador(l, id)).sort((a, b) => b.forca - a.forca) }

  anotar(lado: Lugar, tipo: TipoEvento, jogador: Jogador, outro?: Jogador) {
    const { e } = this
    e.eventos.push({ ...relogio(Math.max(1, e.m), e.perdido[tempoDe(e.m)]), m: Math.max(1, e.m), lado, tipo, jogador: jogador.nome, ...(outro && { outro: outro.nome }) })
  }

  gol(l: Lugar, j: Jogador, tipo: 'gol' | 'penalti-gol') {
    this.e.lados[l].gols++
    this.e.marcas.push({ jogador: j.id, tipo: 'gol' })
    this.anotar(l, tipo, j)
  }

  podeTrocar(l: Lugar) { return this.e.lados[l].usadas < this.regras.trocas && this.e.lados[l].banco.length > 0 }

  /** Troca, se ainda vale. `sai` pode ja ter deixado o campo: e o lesionado. */
  trocar(l: Lugar, sai: number, entra: number): boolean {
    const lado = this.e.lados[l], i = lado.campo.indexOf(sai)
    const vagaDoLesionado = this.e.parada?.tipo === 'lesao' && this.e.parada.lado === l && this.e.parada.jogador === sai && !lado.jogaram.includes(-sai)
    if (!this.podeTrocar(l) || !lado.banco.includes(entra) || (i < 0 && !vagaDoLesionado)) return false
    if (i >= 0) lado.campo[i] = entra
    else { lado.campo.push(entra); lado.jogaram.push(-sai) } // -id: a vaga dele ja foi usada
    lado.banco = lado.banco.filter((x) => x !== entra)
    lado.jogaram.push(entra)
    lado.usadas++
    this.anotar(l, 'troca', this.jogador(l, sai), this.jogador(l, entra))
    return true
  }

  sair(l: Lugar, j: Jogador, tipo: 'vermelho' | 'lesao') {
    const lado = this.e.lados[l]
    lado.campo = lado.campo.filter((x) => x !== j.id)
    this.e.marcas.push({ jogador: j.id, tipo })
    this.anotar(l, tipo, j)
    this.e.parada = { tipo: tipo === 'lesao' ? 'lesao' : 'expulsao', lado: l, jogador: j.id }
  }

  /** As instrucoes de minuto e placar que o tecnico deixou. */
  programadas() {
    const { e } = this, agora = relogio(e.m, e.perdido[tempoDe(e.m)]).minuto
    for (const l of [0, 1] as const) {
      const lado = e.lados[l], saldo = lado.gols - e.lados[1 - l].gols
      const placar = saldo < 0 ? 'perdendo' : saldo > 0 ? 'vencendo' : 'empatando'
      lado.trocas = lado.trocas.filter((t) => {
        if (t.se === 'lesao' || t.se === 'expulsao' || agora < t.minuto || (t.se !== 'sempre' && t.se !== placar)) return true
        this.trocar(l, t.sai, t.entra)
        return false
      })
    }
  }

  goleiro(l: Lugar): Jogador | undefined { const c = this.campo(l); return c.find((j) => j.pos === 'G') ?? c.sort((a, b) => ORDEM[a.pos] - ORDEM[b.pos] || b.forca - a.forca)[0] }
  batedores(l: Lugar) { return this.campo(l).sort((a, b) => poderNoPenalti(b) - poderNoPenalti(a)) }
  batedor(l: Lugar, pedido?: number | null): Jogador | undefined {
    const c = this.campo(l)
    return c.find((j) => j.id === pedido) ?? c.find((j) => j.id === this.e.lados[l].batedor) ?? this.batedores(l)[0]
  }

  /** O que o tecnico decidiu na parada ou, sem decisao, o que ele programou; por fim, o obvio. */
  reagir(parada: Parada, decisoes: Partial<Record<Lugar, Decisao>>) {
    for (const l of [0, 1] as const) for (const t of decisoes[l]?.trocas ?? []) this.trocar(l, t.sai, t.entra)
    const { lado: l, jogador: id } = parada, lado = this.e.lados[l]
    if (parada.tipo === 'lesao' && id !== null && !lado.jogaram.includes(-id)) {
      const planos = lado.trocas.filter((t) => t.se === 'lesao' && t.sai === id)
      if (planos.some((t) => this.trocar(l, id, t.entra))) return
      const j = this.jogador(l, id), banco = this.banco(l)
      const entra = banco.find((x) => x.pos === j.pos) ?? banco.find((x) => (x.pos === 'G') === (j.pos === 'G'))
      if (entra) this.trocar(l, id, entra.id)
    }
    if (parada.tipo === 'expulsao') {
      if (!decisoes[l]?.trocas.length) {
        for (const t of lado.trocas.filter((x) => x.se === 'expulsao')) this.trocar(l, t.sai, t.entra)
        lado.trocas = lado.trocas.filter((x) => x.se !== 'expulsao')
      }
      // ninguem fica sem goleiro se ha um no banco: sai o pior de linha
      const reserva = this.banco(l).find((x) => x.pos === 'G'), campo = this.campo(l)
      if (reserva && !campo.some((x) => x.pos === 'G')) { const pior = campo.sort((a, b) => a.forca - b.forca)[0]; if (pior) this.trocar(l, pior.id, reserva.id) }
    }
  }

  /** Cobrancas alternadas ate alguem nao poder mais ser alcancado; depois das 5, uma a uma. */
  desempate(cobrar: (bate: Jogador, goleiro: Jogador) => boolean): [number, number] {
    const g: [number, number] = [0, 0], ordem = [this.batedores(0), this.batedores(1)]
    for (let i = 0; ; i++) {
      for (const l of [0, 1] as const) {
        const bate = ordem[l][i % ordem[l].length], gk = this.goleiro(1 - l as Lugar)
        if (bate && gk && cobrar(bate, gk)) g[l]++
        const faltam = [Math.max(0, 4 - i), Math.max(0, (l === 0 ? 5 : 4) - i)]
        if (i < 5 && (g[0] > g[1] + faltam[1] || g[1] > g[0] + faltam[0])) return g
      }
      if (i >= 4 && g[0] !== g[1]) return g
      if (i > 60) { g[this.s.entre(0, 1)]++; return g }
    }
  }
}

// ------------------------------------------------------------------ montar, andar, parar, seguir

export interface Opcoes { neutro: boolean; mataMata: boolean; divisao: number; juiz?: Juiz }

export function montar(casa: Clube, fora: Clube, regras: ChaveRegras, semente: string, op: Opcoes): Partida {
  const s = new Sorteio(semente)
  const lado = (c: Clube): Lado => {
    const tem = (id: number) => c.jogadores.some((j) => j.id === id), campo = c.escalacao.filter(tem)
    return { clube: c.id, campo, banco: c.reservas.filter((id) => tem(id) && !campo.includes(id)), trocas: [...c.trocas].sort((a, b) => a.minuto - b.minuto), batedor: c.batedor, usadas: 0, gols: 0, anulados: 0, amarelos: [], jogaram: [...campo] }
  }
  const nomes = (c: Clube) => c.escalacao.map((id) => c.jogadores.find((j) => j.id === id)?.nome).filter((n) => n !== undefined)
  // sem juiz escalado, a simpatia e sorteada, como se ele fosse do pais dos dois
  const puxa: [number, number] = op.juiz ? [simpatia(op.juiz, casa), simpatia(op.juiz, fora)] : [dado(s, 11), dado(s, 11)]
  const local = (c: Clube) => (!op.juiz || op.juiz.pais === c.pais ? 3 : 0), ajuda: [number, number] = [puxa[0] + local(casa) + 2, puxa[1] + local(fora)]
  return {
    casa: casa.id, fora: fora.id, ...op, regras, sorteio: s.estado, m: 0, passo: 0, fim: 90, acabou: false, perdido: [0, 0, 0], parada: null, lados: [lado(casa), lado(fora)],
    eventos: [], marcas: [], titulares: [nomes(casa), nomes(fora)], bola: 0, descanso: {}, ajuda, puxa, penaltiCerto: null, ultimoGol: null, aconteceu: false, perdeuCerto: false,
  }
}

/** Joga ate o fim do minuto ou ate o jogo parar. Muda `e`. */
export function andar(liga: ClubesDe, e: Partida): void {
  if (e.acabou || e.parada) return
  const c = new Campo(liga, e), passos = e.regras === 'original' ? ORIGINAL : MELHORADA
  if (e.passo === 0) { e.m++; e.aconteceu = false; e.perdeuCerto = false }
  while (e.passo < passos.length && !e.parada) passos[e.passo++](c)
  if (!e.parada) {
    e.passo = 0
    const empate = e.lados[0].gols === e.lados[1].gols
    if (e.m >= e.fim) {
      if (e.mataMata && empate && c.regras.prorrogacao && e.fim === 90) e.fim = 120
      else {
        if (e.mataMata && empate) e.penaltis = c.desempate(e.regras === 'original' ? (b, g) => cobrarOriginal(c.s, b, g) : (b, g) => c.s.chance(converte(b, g)))
        e.acabou = true
      }
    }
  }
  e.sorteio = c.s.estado
}

/** Acaba a parada: aplica o que os tecnicos decidiram e, no penalti, cobra. Depois, `andar` segue. */
export function resolver(liga: ClubesDe, e: Partida, decisoes: Partial<Record<Lugar, Decisao>> = {}): void {
  const p = e.parada
  if (!p) return
  const c = new Campo(liga, e)
  c.reagir(p, decisoes)
  e.parada = null
  if (p.tipo === 'penalti') {
    const bate = c.batedor(p.lado, decisoes[p.lado]?.batedor), gk = c.goleiro(1 - p.lado as Lugar)
    if (bate) {
      const certo = e.regras === 'original' ? !!gk && cobrarOriginal(c.s, bate, gk) : c.s.chance(converte(bate, gk))
      if (certo) { c.gol(p.lado, bate, 'penalti-gol'); e.aconteceu = true } else c.anotar(p.lado, 'penalti-perdido', bate)
    }
  }
  e.sorteio = c.s.estado
}

/** Troca pedida com o jogo andando. Devolve o motivo se nao der. */
export function trocarAgora(liga: ClubesDe, e: Partida, l: Lugar, sai: number, entra: number): string | null {
  const c = new Campo(liga, e)
  if (e.acabou) return 'O jogo já acabou.'
  if (e.lados[l].usadas >= c.regras.trocas) return `Você já fez as ${c.regras.trocas} trocas.`
  return c.trocar(l, sai, entra) ? null : 'Essa troca não dá mais: confira quem está em campo.'
}

/** O tecnico deste lado ainda pode mudar alguma coisa nesta parada? */
export function podeReagir(e: Partida, l: Lugar): boolean {
  if (!e.parada) return false
  if (e.parada.tipo === 'penalti' && e.parada.lado === l) return true
  return (e.parada.tipo === 'penalti' || e.parada.lado === l) && e.lados[l].usadas < REGRAS[e.regras].trocas && e.lados[l].banco.length > 0
}

/** O jogo inteiro de uma vez, com tudo no programado. */
export function jogarInteiro(liga: ClubesDe, e: Partida): Partida {
  while (!e.acabou) { resolver(liga, e); andar(liga, e) }
  return e
}

export const relatorioDe = (e: Partida): Omit<JogoRelatorio, 'publico' | 'renda'> => ({
  casa: e.casa, fora: e.fora, divisao: e.divisao, neutro: e.neutro, gols: [e.lados[0].gols, e.lados[1].gols], ...(e.penaltis && { penaltis: e.penaltis }), ...(e.juiz && { juiz: e.juiz }),
  minutos: e.fim, acrescimos: e.perdido.map(Math.floor), posse: e.regras === 'original' ? null : Math.round((e.bola / 90) * 100), eventos: e.eventos, titulares: e.titulares,
})

type Passo = (c: Campo) => void
const dosDois = (f: (c: Campo, l: Lugar) => void): [Passo, Passo] => [(c) => f(c, 0), (c) => f(c, 1)]

// ------------------------------------------------------------------ a Original

/** Random(n) do original: inteiro de 0 a n - 1 */
const dado = (s: Sorteio, n: number) => (n > 0 ? Math.floor(s.real() * n) : 0)

/**
 * O peso e somado no elenco inteiro, mas so quem esta em campo pode sair: por isso as vezes nao
 * sai ninguem e o lance morre. Era assim em 1998.
 */
function sortear(c: Campo, l: Lugar, peso: (j: Jogador) => number): Jogador | null {
  let resto = dado(c.s, c.clubes[l].jogadores.reduce((t, j) => t + peso(j), 0))
  for (const j of c.campo(l)) if ((resto -= peso(j)) < 0) return j
  return null
}

/** Quantos gols o time "merece" contra este adversario: a conta central do original. */
export function golsMerecidos(meu: Record<Posicao, number>, dele: Record<Posicao, number>, moral: number): number {
  let a = 1 + meu.D, b = 1 + dele.A
  let relativa = a / (a + b + 1)
  a += meu.M; b += dele.M
  relativa += (2 * a) / (a + b + 1)
  a += meu.A; b += 3 * dele.G + dele.D
  relativa += a / (a + b + 1)
  return Math.log(1 + (4 * (meu.A + meu.M / 2)) / (3 * dele.G + dele.D + dele.M / 2 + 1)) * relativa * (moral / 2) ** 0.25
}

function cobrarOriginal(s: Sorteio, bate: Jogador, goleiro: Jogador): boolean {
  const chute = dado(s, poderNoPenalti(bate)), defesa = dado(s, goleiro.forca)
  if (dado(s, 4) === 0 && chute < 13) return false // para fora ou na trave
  return chute >= defesa
}

/** Um acontecimento por minuto: gol, expulsao ou lesao. */
const ORIGINAL: Passo[] = [
  (c) => c.programadas(),
  ...dosDois((c, l) => {
    const { e, s } = c, certo = e.penaltiCerto === l
    if (l === 1) e.penaltiCerto = null
    if (e.aconteceu || (!(dado(s, l === 0 ? 6000 : 7000) < e.ajuda[l]) && !certo) || !c.goleiro(1 - l as Lugar)) return
    e.perdeuCerto ||= certo // se perder um penalti destes, o minuto acaba sem gol
    e.parada = { tipo: 'penalti', lado: l, jogador: null }
  }),
  (c) => {
    const { e, s } = c
    if (e.aconteceu || e.perdeuCerto) return
    const f = [setores(c.campo(0), c.clubes[0].pais), setores(c.campo(1), c.clubes[1].pais)]
    for (const l of [0, 1] as const) {
      const lado = e.lados[l], q = golsMerecidos(f[l], f[1 - l], c.clubes[l].moral) - lado.gols - lado.anulados
      if (!(q > dado(s, l === 0 ? 90 : 120)) && dado(s, l === 0 ? 180 : 270) !== 0) continue
      if (e.m <= dado(s, 45)) continue // no comeco do jogo e mais dificil
      const autor = sortear(c, l, (j) => ORDEM[j.pos] ** 2 * j.forca * j.nota)
      if (!autor) continue
      c.gol(l, autor, 'gol')
      e.ultimoGol = { lado: l, jogador: autor.id, m: e.m }
      e.aconteceu = true
      return
    }
  },
  (c) => {
    const { e, s } = c
    if (e.aconteceu) return
    const r = dado(s, 1000), l = r < 10 && r > e.ajuda[0] ? 0 : r < 10 && r > e.ajuda[1] ? 1 : null
    const j = l !== null && e.lados[l].campo.length > 7 ? sortear(c, l, (x) => x.conduta) : null
    if (l === null || !j) return
    c.sair(l, j, 'vermelho')
    e.aconteceu = true
    if (e.m % 45 !== 0 && (j.pos === 'G' || (j.pos === 'D' && dado(s, 3) === 0))) e.penaltiCerto = 1 - l as Lugar
  },
  (c) => {
    if (c.e.aconteceu) return
    const r = dado(c.s, 500)
    if (r > 1 || c.e.lados[r].campo.length <= 7) return
    const j = sortear(c, r as Lugar, (x) => x.fragil)
    if (j) { c.sair(r as Lugar, j, 'lesao'); c.e.aconteceu = true }
  },
  (c) => {
    // sem nada no minuto, o gol do minuto anterior pode ser anulado
    const { e, s } = c, g = e.ultimoGol
    if (e.aconteceu || e.m === 46 || e.m === 91) return
    const r = dado(s, 200)
    if (r >= 10 || r <= e.ajuda[0] || g?.m !== e.m - 1) return
    e.lados[g.lado].gols--
    e.lados[g.lado].anulados++
    e.marcas.push({ jogador: g.jogador, tipo: 'gol-anulado' })
    c.anotar(g.lado, 'anulado', c.jogador(g.lado, g.jogador))
  },
  (c) => {
    for (const l of [0, 1] as const) {
      const j = c.s.um(c.clubes[l].jogadores)
      c.e.descanso[j.id] = (c.e.descanso[j.id] ?? 0) + (c.e.lados[l].campo.includes(j.id) ? -1 : 1)
    }
  },
]

// ------------------------------------------------------------------ a Melhorada

const FINALIZA: Record<Posicao, number> = { G: 0, D: 1, M: 2, A: 4 }
const DESARMA: Record<Posicao, number> = { G: 0, D: 4, M: 2, A: 1 }
// aproxima os times fracos: sem ela, na 4a divisao, forca 11 atropela forca 5
const FOLGA = 6
const peso = (j: Jogador | undefined) => (j?.forca ?? 0) + FOLGA
const converte = (j: Jogador, g: Jogador | undefined) => limitar(0.76 + (peso(j) - peso(g)) * 0.004 + (j.nota - 5) * 0.01, 0.55, 0.92)
// quem ja tem amarelo se cuida
const faltoso = (lado: Lado) => (j: Jogador) => (lado.amarelos.includes(j.id) ? 0.4 : 1) * (1 + j.conduta) * (j.pos === 'G' ? 0.2 : 1)

/** Fatia da bola do primeiro time. A folga evita que 5 contra 3 meias decida o jogo. */
export function posseDe(meioA: number, meioB: number): number {
  const folga = (meioA + meioB) * 0.7 + 1
  return limitar((meioA + folga) / (meioA + meioB + 2 * folga), 0.39, 0.61)
}

const chance = (c: Campo, l: Lugar) => {
  const { e, s } = c, meu = c.campo(l), dele = c.campo(1 - l as Lugar)
  const f = resumoDasForcas(meu, c.clubes[l].pais, FOLGA), g = resumoDasForcas(dele, c.clubes[1 - l].pais, FOLGA), posse = posseDe(f.meio, g.meio)
  if (l === 0) e.bola += posse
  const mando = e.neutro ? 1 : l === 0 ? AJUSTE.casa : AJUSTE.fora
  if (!s.chance((AJUSTE.chance * 2 * mando * posse * f.ataque) / (f.ataque + g.defesa || 1))) return
  const linha = meu.filter((j) => j.pos !== 'G'), defesa = dele.filter((j) => j.pos !== 'G'), gk = dele.find((j) => j.pos === 'G')
  const chuta = linha.length ? s.peso(linha, (j) => FINALIZA[j.pos] * peso(j) * (0.5 + j.nota / 10)) : null
  const marca = defesa.length ? s.peso(defesa, (j) => DESARMA[j.pos] * peso(j)) : null
  if (!chuta || (marca && s.real() * peso(marca) > s.real() * peso(chuta))) return
  const pontaria = peso(chuta) * (chuta.craque ? 1.2 : 1)
  if (s.chance((AJUSTE.conversao * pontaria) / (pontaria + peso(gk)))) c.gol(l, chuta, 'gol')
  else c.anotar(l, s.peso(['defesa', 'fora', 'trave'] as const, (t) => ({ defesa: 45, fora: 40, trave: 15 })[t]), chuta)
}
/** 1 com juiz neutro; ate 1,5 para o time de que ele gosta e 0,5 para o outro. */
const favor = (e: Partida, l: Lugar) => 1 + (AJUSTE.juiz * ((e.puxa?.[l] ?? 5) - 5)) / 5
const penalti = (c: Campo, l: Lugar) => { if (c.s.chance(AJUSTE.penalti * favor(c.e, l)) && c.e.lados[l].campo.length) c.e.parada = { tipo: 'penalti', lado: l, jogador: null } }
const cartao = (c: Campo, l: Lugar) => {
  const { s, e } = c, lado = e.lados[l], rigor = 2 - favor(e, l)
  if (lado.campo.length <= 7) return
  if (s.chance(AJUSTE.amarelo * rigor)) {
    const j = s.peso(c.campo(l), faltoso(lado))
    if (lado.amarelos.includes(j.id)) return c.sair(l, j, 'vermelho')
    lado.amarelos.push(j.id)
    e.marcas.push({ jogador: j.id, tipo: 'amarelo' })
    c.anotar(l, 'amarelo', j)
  } else if (s.chance(AJUSTE.vermelho * rigor)) c.sair(l, s.peso(c.campo(l), faltoso(lado)), 'vermelho')
}
const lesao = (c: Campo, l: Lugar) => { if (c.e.lados[l].campo.length > 7 && c.s.chance(AJUSTE.lesao)) c.sair(l, c.s.peso(c.campo(l), (j) => 1 + j.fragil), 'lesao') }

const MELHORADA: Passo[] = [(c) => c.programadas(), ...[chance, penalti, cartao, lesao].flatMap((f) => dosDois(f))]
