import type { Clube, Jogador, Liga, Posicao } from './tipos.ts'
import type { Sorteio } from './sorteio.ts'
import type { Regras } from './regras.ts'
import { NOMES_BASE, SOBRENOMES_BASE } from './dados.ts'

export const ELENCO_MIN = 11
export const ELENCO_MAX = 24
export const ESTRANGEIROS_MAX = 5

/** D-M-A das formacoes prontas, as do original */
export const FORMACOES: [number, number, number][] = [
  [3, 3, 4], [3, 4, 3], [4, 2, 4], [4, 3, 3], [4, 4, 2], [4, 5, 1], [5, 2, 3], [5, 3, 2], [5, 4, 1], [5, 5, 0], [6, 3, 1], [6, 4, 0], [5, 0, 5],
]
export const ORDEM: Record<Posicao, number> = { G: 0, D: 1, M: 2, A: 3 }

export const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
/** Arredonda como o original: meio vai para o par. */
export const redondo = (v: number) => { const b = Math.floor(v), d = v - b; return d > 0.5 || (d === 0.5 && b % 2 !== 0) ? b + 1 : b }
export const disponivel = (j: Jogador) => j.suspenso === 0 && j.lesionado === 0
export const media = (js: Jogador[]) => (js.length ? js.reduce((s, j) => s + j.forca, 0) / js.length : 0)

/** No original, pontaria, conduta, fragilidade e craque saem do nome do jogador. */
export function atributosDoNome(nome: string, pos: Posicao) {
  let soma = 0
  for (const [i, letra] of [...nome].slice(0, 20).entries()) {
    const c = letra.codePointAt(0)! & 255
    soma += i === 0 && c >= 97 && c <= 122 ? c - 32 : c
  }
  const nota = (soma % 10) + 1
  const conduta = 5 - Math.floor(Math.sqrt(soma % 36))
  return { nota, fragil: soma % 11, conduta: pos === 'D' ? (conduta + 2) % 6 : conduta, craque: nota >= 8 && (pos === 'M' || pos === 'A') }
}

export const novoJogador = (liga: Pick<Liga, 'proximoId'>, nome: string, pos: Posicao, pais: string, forca: number): Jogador => ({
  id: liga.proximoId++, nome, pos, pais, forca: limitar(forca, 1, 50), ...atributosDoNome(nome, pos),
  salario: 0, revisto: false, suspenso: 0, lesionado: 0, amarelos: 0, gols: 0, jogos: 0,
})

/** Na escolha automatica pesa a forca mais os gols da temporada. */
const melhores = (a: Jogador, b: Jogador) => b.forca + b.gols - a.forca - a.gols || a.id - b.id

/** Os melhores disponiveis na formacao; null se faltar gente em alguma posicao. */
export function escalar(jogadores: Jogador[], [d, m, a]: readonly [number, number, number]): number[] | null {
  const time: number[] = []
  for (const [pos, n] of [['G', 1], ['D', d], ['M', m], ['A', a]] as [Posicao, number][]) {
    const l = jogadores.filter((j) => j.pos === pos && disponivel(j)).sort(melhores).slice(0, n)
    if (l.length < n) return null
    time.push(...l.map((j) => j.id))
  }
  return time
}

/** Como o computador do original: garante 1 goleiro, 3-3-2, e completa com os melhores de linha. */
export function escalarMelhor(jogadores: Jogador[]): number[] {
  const livres = jogadores.filter(disponivel).sort(melhores)
  const time: Jogador[] = []
  for (const [pos, n] of [['G', 1], ['D', 3], ['M', 3], ['A', 2]] as [Posicao, number][]) time.push(...livres.filter((j) => j.pos === pos).slice(0, n))
  for (const j of livres) if (time.length < 11 && j.pos !== 'G' && !time.includes(j)) time.push(j)
  return time.map((j) => j.id)
}

/** Banco padrao: um goleiro e os melhores de linha que sobraram. */
export function bancoPadrao(jogadores: Jogador[], titulares: number[], lugares: number): number[] {
  const livres = jogadores.filter((j) => disponivel(j) && !titulares.includes(j.id)).sort(melhores)
  return [...livres.filter((j) => j.pos === 'G').slice(0, 1), ...livres.filter((j) => j.pos !== 'G')].slice(0, lugares).map((j) => j.id)
}

/** Tira quem nao pode jogar e completa: primeiro na mesma posicao, depois com o melhor de linha. */
export function consertar(jogadores: Jogador[], pedida: number[]): number[] {
  const porId = new Map(jogadores.map((j) => [j.id, j]))
  const livres = jogadores.filter((j) => disponivel(j) && !pedida.includes(j.id)).sort(melhores)
  const pegar = (serve: (j: Jogador) => boolean) => {
    const i = livres.findIndex(serve)
    return i < 0 ? null : livres.splice(i, 1)[0].id
  }
  const time: number[] = []
  let goleiro = false
  for (const id of new Set(pedida)) {
    const j = porId.get(id)
    if (!j || (j.pos === 'G' && goleiro) || time.length >= 11) continue
    const vai = disponivel(j) ? j.id : pegar((x) => x.pos === j.pos)
    if (vai === null) continue
    time.push(vai)
    if (j.pos === 'G') goleiro = true
  }
  if (!goleiro) {
    const g = pegar((x) => x.pos === 'G')
    if (g !== null) { if (time.length >= 11) time.pop(); time.unshift(g) }
  }
  while (time.length < 11) {
    const x = pegar((j) => j.pos !== 'G')
    if (x === null) break
    time.push(x)
  }
  return time
}

/** Problema na escalacao, em portugues, ou null se vale. */
export function erroNaEscalacao(regras: Regras, clube: Pick<Clube, 'jogadores'>, ids: number[]): string | null {
  if (ids.length !== 11 || new Set(ids).size !== 11) return 'Escale 11 jogadores diferentes.'
  const js = ids.map((id) => clube.jogadores.find((j) => j.id === id))
  if (js.some((j) => !j)) return 'Há jogador que não é do seu elenco.'
  const fora = js.find((j) => !disponivel(j!))
  if (fora) return `${fora.nome} está ${fora.suspenso ? 'suspenso' : 'lesionado'}.`
  const n = (p: Posicao) => js.filter((j) => j!.pos === p).length
  if (n('G') !== 1) return 'Escale exatamente 1 goleiro.'
  if (n('D') < regras.minimoDefesa) return `Escale pelo menos ${regras.minimoDefesa} defensores.`
  if (n('A') < regras.minimoAtaque) return 'Escale pelo menos 1 atacante.'
  return null
}

/** Sobe juniores se faltar gente para jogar. O original nao tem isso: la o time entrava incompleto. */
export function completarElenco(liga: Liga, clube: Clube, s: Sorteio): string[] {
  const novos: string[] = []
  const nivel = media(clube.jogadores)
  const nomes = new Set(liga.clubes.flatMap((c) => c.jogadores.map((j) => j.nome)))
  const subir = (pos: Posicao) => {
    let nome: string
    do nome = `${s.um(NOMES_BASE)} ${s.um(SOBRENOMES_BASE)}`
    while (nomes.has(nome))
    nomes.add(nome)
    clube.jogadores.push({ ...novoJogador(liga, nome, pos, clube.pais, Math.round(nivel * 0.6)), salario: 500, revisto: true })
    novos.push(nome)
  }
  const aptos = (f: (j: Jogador) => boolean) => clube.jogadores.filter((j) => disponivel(j) && f(j)).length
  while (aptos((j) => j.pos === 'G') < 1) subir('G')
  while (aptos((j) => j.pos === 'D') < 3) subir('D')
  while (aptos((j) => j.pos === 'A') < 1) subir('A')
  while (aptos((j) => j.pos !== 'G') < 10) subir(s.um(['D', 'M', 'A'] as const))
  return novos
}
