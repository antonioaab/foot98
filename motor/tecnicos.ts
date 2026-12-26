import type { Amigo, Carreira, Clube, Jogo, Liga } from './tipos.ts'
import type { Sorteio } from './sorteio.ts'
import { forcaMedia, salarioPedido } from './dinheiro.ts'

// Demissao, troca e convite de tecnicos, como em 1998 (la, a "chicotada psicologica").

export const SEM_NOME = 'Interino'
export const JOGOS_DE_PAZ = 10 // antes disso ninguem cai
export const MORAL_DE_QUEDA = 0.65
const MORAL_EM_ALTA = 1.25
const CLUBE_PEQUENO = 15 // abaixo desta forca media, contrata desempregado

export const novaCarreira = (): Carreira => ({ jogos: 0, pontos: 0, ligas: 0, copas: 0 })
const melhor = (a: Carreira, b: Carreira) => b.ligas - a.ligas || b.copas - a.copas || b.pontos - a.pontos

export const clubeDoAmigo = <T extends { amigo: number | null }>(liga: { clubes: T[] }, amigo: number | null): T | null => (amigo === null ? null : liga.clubes.find((c) => c.amigo === amigo) ?? null)

type Cargo = Pick<Clube, 'tecnico' | 'amigo' | 'carreira'>
const cargoDe = ({ tecnico, amigo, carreira }: Cargo): Cargo => ({ tecnico, amigo, carreira })

/** Guarda a troca no historico da liga e devolve o texto. */
function registrar(liga: Liga, texto: string): string {
  liga.dancas = [{ temporada: liga.temporada, rodada: liga.calendario[liga.rodada].nome, texto }, ...(liga.dancas ?? [])].slice(0, 300)
  return texto
}

/** Poe um tecnico no clube: moral volta a 1 e a contagem de jogos recomeca. */
function assumir(liga: Liga, c: Clube, t: Cargo) {
  if (c.humano && t.amigo === null) {
    // sem o amigo, a diretoria enxuga: salarios no valor certo e a conta sai do vermelho
    for (const j of c.jogadores) j.salario = Math.min(j.salario, salarioPedido(liga.inflacao, c.valor, j))
    c.caixa = Math.max(0, c.caixa)
  }
  Object.assign(c, { ...cargoDe(t), humano: t.amigo !== null, moral: 1, pedido: null, extrato: [], trocas: [], batedor: null, ingresso: 100 })
  c.carreira = { ...t.carreira, jogos: 0 }
}

const trocarDeClube = (liga: Liga, a: Clube, b: Clube) => { const [x, y] = [cargoDe(a), cargoDe(b)]; assumir(liga, a, y); assumir(liga, b, x) }

/** O amigo aceita um convite. Quem estava la vai para o clube dele ou fica sem emprego. */
export function mudarDeClube(liga: Liga, amigo: Amigo, clube: Clube) {
  const atual = clubeDoAmigo(liga, amigo.id), sai = clube.tecnico
  registrar(liga, atual ? `${amigo.nome} troca o ${atual.nome} pelo ${clube.nome}. ${sai} vai para o ${atual.nome}.` : `${amigo.nome}, sem clube, assume o ${clube.nome} no lugar de ${sai}.`)
  if (atual) trocarDeClube(liga, atual, clube)
  else {
    liga.livres.push({ nome: clube.tecnico, carreira: clube.carreira })
    assumir(liga, clube, { tecnico: amigo.nome, amigo: amigo.id, carreira: amigo.carreira })
  }
  amigo.propostas = []
  for (const x of liga.amigos) x.propostas = x.propostas.filter((id) => id !== clube.id)
}

/** De 11 a 19 mais forte que o clube do candidato, que precisa estar em alta. */
const subiria = (dele: Clube, nosso: Clube) => { const d = forcaMedia(nosso) - forcaMedia(dele); return dele.moral >= MORAL_EM_ALTA && d > 10 && d < 20 }

/** Troca o tecnico, se houver quem queira. Devolve a noticia. */
function demitir(liga: Liga, c: Clube, podeAmigo: boolean): string | null {
  const caiu = cargoDe(c), pequeno = forcaMedia(c) < CLUBE_PEQUENO
  const candidatos = liga.clubes.filter((x) => x !== c && subiria(x, c)).sort((a, b) => melhor(a.carreira, b.carreira))
  // amigo nao e tirado do clube dele sem perguntar: recebe o convite, e um substituto segura o lugar
  const convidados = podeAmigo ? liga.amigos.filter((a) => candidatos.some((x) => x.amigo === a.id) || (pequeno && !clubeDoAmigo(liga, a.id))) : []
  const troca = candidatos.find((x) => !x.humano)
  let chega: string
  if (troca && !convidados.length) {
    chega = troca.tecnico
    trocarDeClube(liga, c, troca)
    return `${c.nome} demite ${caiu.tecnico} e tira ${chega} do ${troca.nome}. ${caiu.tecnico} vai para o ${troca.nome}.`
  }
  if (!liga.livres.length || (!pequeno && !convidados.length)) return null
  liga.livres.sort((a, b) => melhor(a.carreira, b.carreira))
  const novo = liga.livres.shift()!
  chega = novo.nome
  assumir(liga, c, { tecnico: novo.nome, amigo: null, carreira: novo.carreira })
  if (caiu.amigo === null) liga.livres.push({ nome: caiu.tecnico, carreira: caiu.carreira })
  else Object.assign(liga.amigos[caiu.amigo], { carreira: caiu.carreira, propostas: [] })
  for (const a of convidados) if (a.id !== caiu.amigo) a.propostas.push(c.id)
  return `${c.nome} demite ${caiu.tecnico}. ${chega} assume${convidados.length ? ', mas o clube sonha com ' + convidados.map((a) => a.nome).join(' ou ') : ''}.`
}

/** Depois dos jogos: conta pontos e ve quem cai. So cai quem nao venceu. */
export function julgarTecnicos(liga: Liga, jogos: Jogo[], copa: boolean, ultimaDaLiga: boolean): string[] {
  const noticias: string[] = [], risco: Clube[] = []
  for (const j of jogos) {
    const [a, b] = j.penaltis ?? j.gols!, casa = liga.clubes.find((c) => c.id === j.casa)!, fora = liga.clubes.find((c) => c.id === j.fora)!
    const pontos = copa ? (a > b ? [3, 0] : [0, 3]) : a > b ? [2, 0] : a === b ? [1, 2] : [0, 3]
    ;[casa, fora].forEach((c, i) => { c.carreira.jogos++; c.carreira.pontos += pontos[i] })
    if (a <= b) risco.push(casa)
    if (b <= a) risco.push(fora)
  }
  // confere o tecnico de antes: quem acabou de chegar numa troca nao cai no mesmo dia
  for (const c of risco) {
    if (c.carreira.jogos < JOGOS_DE_PAZ || c.moral > MORAL_DE_QUEDA) continue
    const n = demitir(liga, c, !ultimaDaLiga)
    if (n) noticias.push(registrar(liga, n))
  }
  return noticias
}

/** Quem esta sem clube sempre tem o que escolher: os clubes do computador que vao pior, entre os menores. */
export function chamarSemClube(liga: Liga, s: Sorteio) {
  for (const a of liga.amigos) {
    if (clubeDoAmigo(liga, a.id)) continue
    a.propostas = a.propostas.filter((id) => !liga.clubes.find((c) => c.id === id)!.humano)
    const outros = s.embaralhar(liga.clubes.filter((c) => !c.humano && !a.propostas.includes(c.id))).sort((x, y) => forcaMedia(x) - forcaMedia(y)).slice(0, 8).sort((x, y) => x.moral - y.moral)
    for (const c of outros) if (a.propostas.length < 3) a.propostas.push(c.id)
  }
}

/** No prazo: quem nao escolheu assume o primeiro convite que ainda vale; os outros convites caducam. */
export function encerrarConvites(liga: Liga): string[] {
  const noticias: string[] = []
  for (const a of liga.amigos) {
    if (!clubeDoAmigo(liga, a.id)) {
      const clube = a.propostas.map((id) => liga.clubes.find((c) => c.id === id)!).find((c) => !c.humano) ?? liga.clubes.filter((c) => !c.humano).sort((x, y) => forcaMedia(x) - forcaMedia(y))[0]
      mudarDeClube(liga, a, clube)
      noticias.push(`${a.nome} não respondeu aos convites e assume o ${clube.nome}.`)
    }
    a.propostas = []
  }
  return noticias
}
