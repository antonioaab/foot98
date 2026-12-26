import type { Clube, Etapa, Jogador, Lancamento, Liga } from './tipos.ts'
import { parentesco } from './dados.ts'
import { ELENCO_MAX, ELENCO_MIN, ESTRANGEIROS_MAX, limitar, media, ORDEM, redondo } from './elenco.ts'

// A economia do original, com a moeda em reais. As contas valem para as duas versoes de regras.
const MOEDA = 5
export const INFLACAO_INICIAL = 2
export const JUROS = 0.05
export const LUGARES = 5000 // cada bancada
export const BANCADAS_MAX = 24
export const PREMIOS = { campeao: 20_000_000, copa: 6_000_000, artilheiro: 3_000_000 }

/** Quantos G, D, M, A e o total que um clube quer, por dezena da forca media. */
const IDEAL = [[3, 8, 7, 3, 22], [3, 8, 7, 4, 22], [3, 8, 8, 5, 23], [4, 8, 8, 5, 24], [4, 9, 8, 5, 25], [4, 9, 8, 5, 26]]
const ideal = (forca: number) => IDEAL[limitar(Math.floor(forca / 10), 0, 5)]

type Dono = Pick<Clube, 'jogadores' | 'pais'>
export const forcaMedia = (c: Pick<Clube, 'jogadores'>) => redondo(media(c.jogadores))
const daPosicao = (c: Pick<Clube, 'jogadores'>, j: Jogador) => c.jogadores.filter((x) => x.pos === j.pos).length
const estrangeiros = (c: Dono) => c.jogadores.filter((j) => parentesco(c.pais, j.pais) === 'estrangeiro').length

export function lancar(liga: Liga, clube: Clube, tipo: Lancamento['tipo'], valor: number, texto: string) {
  clube.caixa += valor
  if (!clube.humano) return
  clube.extrato.unshift({ temporada: liga.temporada, rodada: liga.rodada, tipo, valor, texto })
  clube.extrato.length = Math.min(clube.extrato.length, 150)
}

export const folha = (c: Pick<Clube, 'jogadores'>) => c.jogadores.reduce((s, j) => s + j.salario, 0)

export function salarioPedido(inflacao: number, valorDoClube: number, j: Jogador): number {
  const s = redondo((Math.sqrt(valorDoClube) * inflacao * 35 * j.forca ** 1.04 * 1000 ** 0.04) / 50) * 50 * MOEDA
  return j.lesionado ? Math.max(j.salario, s) : limitar(s, 50 * MOEDA, 50_000 * MOEDA)
}

export const valorDe = (inflacao: number, j: Jogador) =>
  redondo(j.forca ** 1.04 * MOEDA * inflacao * (1 - (j.conduta / 5) * 0.2 - (j.fragil / 10) * 0.2 + (j.nota / 10) * 0.2) * 2000)

export const custoBancada = (inflacao: number, c: Pick<Clube, 'estadio'>) =>
  Math.max(50_000, redondo((Math.sqrt(c.estadio >= 14 ? 3 : c.estadio >= 6 ? 2 : 1) * inflacao * 35_000 * MOEDA) / 50_000) * 50_000)

export const limiteEmprestimo = (inflacao: number, c: Clube) => Math.max(500_000, Math.floor((forcaMedia(c) * c.moral * inflacao * MOEDA * 20_000) / 500_000) * 500_000)

// ------------------------------------------------------------------ bilheteria

/** O preco de tabela sai da forca media dos clubes da rodada (a divisao, ou a fase da Copa). */
export function precoTabela(inflacao: number, clubes: Pick<Clube, 'jogadores' | 'valor'>[], copa: boolean): number {
  const forca = redondo(clubes.reduce((s, c) => s + forcaMedia(c), 0) / clubes.length)
  const riqueza = Math.max(0.1, clubes.reduce((s, c) => s + c.valor, 0) / clubes.length)
  const p = Math.max(MOEDA / 2, redondo(((MOEDA * inflacao) / Math.sqrt(riqueza)) * (forca / 5) * (copa ? 1.5 : 1)) / 2)
  return redondo(p / 2) * 2
}

/** Em reais, com centavos: arredondar para inteiro deixaria mudar o publico sem mudar o preco. */
export const precoIngresso = (tabela: number, razao: number) => Math.max(1, Math.round(tabela * razao) / 100)
/** O caminho de volta: que % da tabela da este preco. */
export const razaoDoPreco = (tabela: number, preco: number) => Math.round((preco / tabela) * 1_000_000) / 10_000

type ParaPublico = Pick<Clube, 'jogadores' | 'moral'>
/** `acaso` de 0 a 1; no meio, a previsao que o tecnico ve. */
export function publicoDe(casa: ParaPublico & Pick<Clube, 'estadio'>, fora: ParaPublico, copa: boolean, razao: number, acaso = 0.5): number {
  const base = 3 * forcaMedia(casa) + forcaMedia(fora) + 3 * acaso
  const procura = (base * Math.sqrt(casa.moral) * Math.sqrt(fora.moral) * 200) ** 1.04 * (copa ? 1.3 : 1) * (limitar(razao, 50, 300) / 100) ** -1.3
  return Math.min(casa.estadio * LUGARES, redondo(procura))
}

// ------------------------------------------------------------------ compra e venda

/** Por que o clube nao pode vender o jogador agora, ou null. */
export function impedimento(c: Pick<Clube, 'jogadores'>, j: Jogador, aVenda = 0): string | null {
  if (c.jogadores.length - aVenda <= ELENCO_MIN) return `O elenco não pode ficar com menos de ${ELENCO_MIN} jogadores.`
  if (j.revisto) return `${j.nome} chegou ou mudou de salário nesta temporada: só pode ser vendido na próxima.`
  if (j.pos === 'G' && c.jogadores.filter((x) => x.pos === 'G').length <= 1) return `${j.nome} é o único goleiro.`
  if (j.pos !== 'G' && c.jogadores.filter((x) => x.pos !== 'G').length - aVenda <= 10) return 'Faltariam jogadores de linha.'
  return null
}

export const cabeNoElenco = (c: Dono, j: Jogador) =>
  c.jogadores.length < ELENCO_MAX && (estrangeiros(c) < ESTRANGEIROS_MAX || parentesco(c.pais, j.pais) !== 'estrangeiro')

/** Quanto o clube quer ficar com o jogador: posicao com gente sobrando vale menos. */
export function apego(c: Dono, j: Jogador): number {
  const f = forcaMedia(c), quer = ideal(f), laco = parentesco(c.pais, j.pais)
  const vaga = (quer[ORDEM[j.pos]] / (daPosicao(c, j) + 1)) * (quer[4] / (c.jogadores.length + 1))
  return (5 / (j.conduta + 1)) ** 0.25 * vaga * (j.forca / (f + 1)) * (laco === 'mesmo' ? 1.5 : laco === 'bloco' ? 1.2 : 1)
}

const DEGRAUS = [[2_000_000, 100_000], [1_000_000, 50_000], [500_000, 25_000], [100_000, 10_000], [0, 1000]]

/** O que um clube do computador pede pelo jogador; 0 = nao vende. */
export function precoPedido(inflacao: number, vende: Dono, compra: Dono, j: Jogador): number {
  if (impedimento(vende, j)) return 0
  const a = apego(vende, j)
  if (a > 1.95) return 0
  const laco = parentesco(compra.pais, j.pais), base = redondo(a * valorDe(inflacao, j) * 3.5)
  const p = laco === 'mesmo' ? redondo((base + 30_000) * 1.6) : laco === 'bloco' ? redondo((base + 15_000) * 1.3) : base
  const passo = DEGRAUS.find(([de]) => p >= de)![1]
  return Math.floor(p / passo) * passo
}

function interesse(c: Dono, j: Jogador): number {
  const f = forcaMedia(c), quer = ideal(f), n = daPosicao(c, j), laco = parentesco(c.pais, j.pais), deFora = estrangeiros(c)
  const x = (j.forca / (f + 5)) * ((quer[ORDEM[j.pos]] + 1) / (n + 1)) * (quer[4] / (c.jogadores.length + 1))
  return x ** 0.25 * f ** 0.1 * (j.pos === 'G' && n === 1 ? 1.5 : 1) *
    (laco === 'mesmo' ? deFora * 0.05 + 1.5 : laco === 'bloco' ? deFora * 0.05 + 1.15 : 1) * (j.craque ? 1.1 : 1)
}

/** O lance de um clube do computador num leilao; 0 = nao quer. `extra`: o salario do reforco. */
export function ofertaDoComputador(inflacao: number, c: Clube, j: Jogador, extra: number): number {
  if (ideal(forcaMedia(c))[ORDEM[j.pos]] === daPosicao(c, j)) return 0
  const contas = folha(c)
  let q = valorDe(inflacao, j) * interesse(c, j)
  const folga = (c.caixa - q) / (contas + 1 + extra)
  if (folga < 3) q = c.caixa - (contas + extra) * 3
  else if (folga > 5) q = (Math.log(folga) * q) / 1.6
  const sobra = c.caixa - q
  if (contas > 100 && sobra > contas * 10) q *= Math.log(sobra / contas - 9) / 10 + 1
  return Math.floor(Math.max(0, Math.min(redondo(c.caixa - q - contas * 5), redondo(q))) / 1000) * 1000
}

/** O menor lance que vale pelo jogador nesta janela; null se ele nao esta a venda para o clube. */
export function lanceMinimo(liga: Pick<Liga, 'leiloes' | 'turno' | 'inflacao'>, compra: Pick<Clube, 'id' | 'jogadores' | 'pais'>, vende: Pick<Clube, 'id' | 'jogadores' | 'pais' | 'humano'>, j: Jogador): number | null {
  if (vende.id === compra.id) return null
  const l = liga.leiloes.find((x) => x.jogador === j.id)
  if (l) return l.turno === liga.turno ? Math.max(1, l.minimo) : null
  return vende.humano ? null : precoPedido(liga.inflacao, vende, compra, j) || null
}

/** O preco de tabela dos jogos de uma etapa: por divisao, ou um so na Copa. */
export function tabelaDaEtapa(inflacao: number, clubes: Pick<Clube, 'id' | 'jogadores' | 'valor'>[], etapa: Etapa, divisao: number): number {
  const ids = new Set(etapa.jogos.filter((j) => j.divisao === divisao).flatMap((j) => [j.casa, j.fora]))
  return precoTabela(inflacao, clubes.filter((c) => ids.has(c.id)), etapa.tipo === 'copa')
}
