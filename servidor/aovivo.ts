import { publicoDoJogo, type RodadaAberta } from '../motor/liga.ts'
import { andar, type Decisao, type Lugar, type Parada, type Partida, podeReagir, relogio, resolver, tempoDe } from '../motor/partida.ts'
import { ORDEM } from '../motor/elenco.ts'
import type { Clube, Evento, Jogador, Juiz, Liga } from '../motor/tipos.ts'

/** Quanto dura um jogo (minutos de verdade; 0 = na hora) e quanto o jogo espera o tecnico (segundos). */
export interface Ritmo { duracao: number; parada: number }
export const DURACOES = [0, 5, 10, 15, 30, 45, 90]
export const PARADAS = [30, 60, 120, 180, 300]
export const ritmoValido = (r: unknown): r is Ritmo => !!r && DURACOES.includes((r as Ritmo).duracao) && PARADAS.includes((r as Ritmo).parada)

interface JogoAoVivo {
  e: Partida
  proximo: number // quando joga o minuto seguinte
  parou: number | null // desde quando esta parado
  ate: number // o limite da parada
  esperando: Lugar[]
  decisoes: Partial<Record<Lugar, Decisao>>
}

/** A rodada em andamento. Cabe em JSON: se o servidor cair, continua do que esta gravado. */
export interface AoVivo extends Omit<RodadaAberta, 'liga' | 'jogos'> {
  turno: number
  inicio: number
  passo: number // ms por minuto de jogo
  espera: number // ms de parada
  jogos: JogoAoVivo[]
}

/** O que vira aviso: um lance que pede atencao num jogo de amigo. */
export interface Lance { jogo: Partida; parada: Parada; espera: number } // espera 0: nao ha o que decidir

export function abrir(r: RodadaAberta, turno: number, ritmo: Ritmo, agora: number): AoVivo {
  const passo = (ritmo.duracao * 60_000) / 90
  return {
    turno, inicio: agora, passo, espera: ritmo.parada * 1000, ordens: r.ordens, semente: r.semente, noticias: r.noticias,
    jogos: r.jogos.map((e) => ({ e, proximo: agora + passo, parou: null, ate: 0, esperando: [], decisoes: {} })),
  }
}

const clubeDe = (liga: Liga, id: number): Clube => liga.clubes.find((c) => c.id === id)!
/** Todo amigo conta como presente, mesmo sem ter mandado ordens: o aviso sai e ele pode entrar no meio do jogo. */
const doAmigo = (liga: Liga, e: Partida, l: Lugar) => clubeDe(liga, l === 0 ? e.casa : e.fora).humano

/** Joga a partir do instante `t` ate o fim do minuto, ou ate uma parada que espera alguem. */
function seguir(liga: Liga, v: AoVivo, j: JogoAoVivo, t: number, lances: Lance[]) {
  for (;;) {
    andar(liga, j.e)
    const p = j.e.parada
    if (!p) { j.proximo = t + v.passo; return }
    j.esperando = ([0, 1] as const).filter((l) => doAmigo(liga, j.e, l) && podeReagir(j.e, l))
    if (clubeDe(liga, j.e.casa).humano || clubeDe(liga, j.e.fora).humano) lances.push({ jogo: structuredClone(j.e), parada: p, espera: j.esperando.length ? v.espera : 0 })
    if (j.esperando.length) { j.parou = t; j.ate = t + v.espera; j.decisoes = {}; return }
    resolver(liga, j.e)
  }
}

/** Fim da parada: o tempo parado vira acrescimo, e o jogo segue do mesmo lance. */
function voltar(liga: Liga, v: AoVivo, j: JogoAoVivo, t: number, lances: Lance[]) {
  j.e.perdido[tempoDe(j.e.m)] += (t - j.parou!) / v.passo
  resolver(liga, j.e, j.decisoes)
  Object.assign(j, { parou: null, esperando: [], decisoes: {} })
  seguir(liga, v, j, t, lances)
}

/** Poe a rodada em dia com o relogio. Usa os horarios marcados, e nao a hora da chamada: atraso ou queda do servidor nao muda nada. */
export function alcancar(liga: Liga, v: AoVivo, agora: number): { mudou: boolean; lances: Lance[] } {
  const lances: Lance[] = []
  let mudou = false
  for (const j of v.jogos) while (!j.e.acabou) {
    const t = j.parou === null ? j.proximo : j.ate
    if (t > agora) break
    mudou = true
    if (j.parou === null) seguir(liga, v, j, t, lances)
    else voltar(liga, v, j, t, lances)
  }
  return { mudou, lances }
}

/** O tecnico respondeu a parada. Quando todos os esperados respondem, o jogo volta. */
export function decidir(liga: Liga, v: AoVivo, j: JogoAoVivo, l: Lugar, d: Decisao, agora: number): Lance[] {
  const lances: Lance[] = []
  j.decisoes[l] = d
  j.esperando = j.esperando.filter((x) => x !== l)
  if (!j.esperando.length) voltar(liga, v, j, agora, lances)
  return lances
}

export const acabou = (v: AoVivo) => v.jogos.every((j) => j.e.acabou)
/** Quando olhar de novo. */
export const acordar = (v: AoVivo) => Math.min(...v.jogos.filter((j) => !j.e.acabou).map((j) => (j.parou === null ? j.proximo : j.ate)))

// ------------------------------------------------------------------ o que a tela ve

export interface JogoNaTela {
  casa: number; fora: number; divisao: number; gols: [number, number]; penaltis?: [number, number]
  minuto: number; extra?: number; acabou: boolean; acrescimos: number[]; eventos: Evento[]; juiz?: Juiz; publico: number
  parado: { tipo: Parada['tipo']; lado: Lugar; jogador: string | null; ate: number; esperando: number[] } | null
}
/** Quem entrou em campo. `saiu`: ja nao esta mais. */
export interface NoJogo extends Pick<Jogador, 'nome' | 'pos' | 'forca' | 'craque'> { gols: number; amarelo: boolean; entrou: boolean; saiu: 'troca' | 'vermelho' | 'lesao' | null }
export interface VistaAoVivo {
  turno: number; agora: number; passo: number; jogos: JogoNaTela[]
  times: { jogo: number; lados: [NoJogo[], NoJogo[]] } // as escalacoes do jogo que a pessoa esta vendo
  /** so do proprio time: o banco dos outros e segredo */
  meu: { jogo: number; lado: Lugar; campo: number[]; banco: number[]; usadas: number; decidir: Parada | null } | null
}

/** Quem jogou por um lado: primeiro quem esta em campo, do goleiro ao ataque; depois, quem saiu. */
function escalacao(liga: Liga, e: Partida, l: Lugar): NoJogo[] {
  const { jogadores } = clubeDe(liga, l === 0 ? e.casa : e.fora), { campo, jogaram } = e.lados[l]
  return jogaram.filter((id) => id > 0).map((id, i): NoJogo => {
    const { nome, pos, forca, craque } = jogadores.find((j) => j.id === id)!, dele = e.marcas.filter((m) => m.jogador === id).map((m) => m.tipo)
    return {
      nome, pos, forca, craque, amarelo: dele.includes('amarelo'), entrou: i >= e.titulares[l].length,
      gols: dele.reduce((n, t) => n + (t === 'gol' ? 1 : t === 'gol-anulado' ? -1 : 0), 0),
      saiu: campo.includes(id) ? null : dele.includes('vermelho') ? 'vermelho' : dele.includes('lesao') ? 'lesao' : 'troca',
    }
  }).sort((a, b) => Number(!!a.saiu) - Number(!!b.saiu) || ORDEM[a.pos] - ORDEM[b.pos] || b.forca - a.forca)
}

export function vista(liga: Liga, v: AoVivo, clube: number | null, agora: number, olhando = NaN): VistaAoVivo {
  const jogos = v.jogos.map(({ e, parou, ate, esperando }): JogoNaTela => {
    const parado = parou !== null && e.parada
    const nome = parado && e.parada!.jogador !== null ? clubeDe(liga, e.parada!.lado === 0 ? e.casa : e.fora).jogadores.find((j) => j.id === e.parada!.jogador)!.nome : null
    return {
      casa: e.casa, fora: e.fora, divisao: e.divisao, gols: [e.lados[0].gols, e.lados[1].gols], ...(e.penaltis && { penaltis: e.penaltis }), acabou: e.acabou, acrescimos: e.perdido.map(Math.floor), eventos: e.eventos, publico: publicoDoJogo(liga, e, v.semente), ...(e.juiz && { juiz: e.juiz }),
      ...(e.m === 0 ? { minuto: 0 } : relogio(e.m, e.perdido[tempoDe(e.m)] + (parado ? (agora - parou!) / v.passo : 0))),
      parado: parado ? { tipo: e.parada!.tipo, lado: e.parada!.lado, jogador: nome, ate, esperando: esperando.map((l) => (l === 0 ? e.casa : e.fora)) } : null,
    }
  })
  const i = v.jogos.findIndex(({ e }) => clube !== null && (e.casa === clube || e.fora === clube))
  const n = v.jogos[olhando] ? olhando : Math.max(i, 0), times: VistaAoVivo['times'] = { jogo: n, lados: [escalacao(liga, v.jogos[n].e, 0), escalacao(liga, v.jogos[n].e, 1)] }
  if (i < 0) return { turno: v.turno, agora, passo: v.passo, jogos, times, meu: null }
  const { e, esperando } = v.jogos[i], lado: Lugar = e.casa === clube ? 0 : 1, { campo, banco, usadas } = e.lados[lado]
  return { turno: v.turno, agora, passo: v.passo, jogos, times, meu: { jogo: i, lado, campo, banco, usadas, decidir: esperando.includes(lado) ? e.parada : null } }
}
