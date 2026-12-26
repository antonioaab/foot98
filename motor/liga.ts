import type { Clube, Etapa, FimDeTemporada, Jogador, Liga, Ordens, Relatorio } from './tipos.ts'
import { Sorteio } from './sorteio.ts'
import { type ChaveEpoca, paisesDe, VAGAS } from './dados.ts'
import { evoluir } from './evolucao.ts'
import { chamarJuizes } from './juizes.ts'
import { TIMES_DE } from './times.ts'
import { classificacao, novoCalendario, sortearCopa, vencedor } from './calendario.ts'
import { bancoPadrao, completarElenco, consertar, disponivel, erroNaEscalacao, escalarMelhor, limitar, media, novoJogador, redondo } from './elenco.ts'
import {
  apego, BANCADAS_MAX, cabeNoElenco, custoBancada, folha, impedimento, INFLACAO_INICIAL, JUROS, lancar, lanceMinimo, limiteEmprestimo, LUGARES, ofertaDoComputador,
  precoIngresso, PREMIOS, publicoDe, salarioPedido, tabelaDaEtapa, valorDe,
} from './dinheiro.ts'
import { jogarInteiro, montar, type Partida, relatorioDe } from './partida.ts'
import { chamarSemClube, encerrarConvites, julgarTecnicos, mudarDeClube, novaCarreira, SEM_NOME } from './tecnicos.ts'
import { AJUSTE, type ChaveRegras, REGRAS } from './regras.ts'

export const MAX_AMIGOS = 8

/** Erro com mensagem para mostrar ao tecnico. */
export class Recusa extends Error {}

export const clubeDe = (liga: Liga, id: number): Clube => liga.clubes.find((c) => c.id === id)!
export const dinheiro = (v: number) => `R$ ${Math.round(v).toLocaleString('pt-BR')}`
/** O computador escala: clube sem dono, ou dono que sumiu. */

// ------------------------------------------------------------------ comeco

/** Forca de partida pela posicao na lista de niveis, de 0 a 31: 49 para o primeiro, 5 no fim. */
export const forcaInicial = (i: number) => Math.max(redondo((1 - i / 32) * 50) - 1, 5)

/** `tecnicos`: os nomes dos amigos. Cada um recebe, por sorteio, um clube da 4a divisao. */
export function novaLiga(tecnicos: string[], op: { regras: ChaveRegras; mundo: string; epoca: ChaveEpoca }, semente: string): Liga {
  if (tecnicos.length < 1 || tecnicos.length > MAX_AMIGOS) throw new Recusa(`A liga aceita de 1 a ${MAX_AMIGOS} técnicos.`)
  const s = new Sorteio(semente)
  const liga: Liga = {
    versao: 1, regras: op.regras, temporada: 1, rodada: 0, turno: 0, inflacao: INFLACAO_INICIAL, riqueza: [], calendario: [], clubes: [], leiloes: [], historico: [], dancas: [], proximoId: 1,
    amigos: tecnicos.map((nome, id) => ({ id, nome, propostas: [], carreira: novaCarreira() })), livres: [],
  }
  // alguns times de 1998 vem sem o nome do tecnico
  const paises = paisesDe(op.mundo, op.epoca), times = TIMES_DE[op.epoca].filter((t) => paises.includes(t.pais)).map((t) => ({ ...t, tecnico: t.tecnico.trim() || SEM_NOME }))
  // os tecnicos dos times que ficaram de fora estao a procura de clube
  liga.livres = times.slice(VAGAS).map((t) => ({ nome: t.tecnico, carreira: novaCarreira() }))
  times.slice(0, VAGAS).forEach((t, i) => {
    const v = forcaInicial(i)
    const clube: Clube = {
      id: liga.proximoId++, nome: t.curto, completo: t.nome, pais: t.pais, cores: t.cores, divisao: Math.floor(i / 8) + 1, humano: false, tecnico: t.tecnico, amigo: null, carreira: novaCarreira(), jogadores: [],
      caixa: v * 250_000, divida: 0, estadio: Math.max(1, redondo(v * 0.3)), ocupacao: 0.6, ingresso: 100, moral: 1, valor: 1,
      escalacao: [], reservas: [], trocas: [], batedor: null, pedido: null, titulos: [], extrato: [],
    }
    clube.jogadores = t.jogadores.map(([nome, pos, pais]) => {
      const j = novoJogador(liga, nome, pos, pais, v + 3 - s.entre(0, 6))
      j.salario = salarioPedido(liga.inflacao, clube.valor, j)
      return j
    })
    liga.clubes.push(clube)
  })
  const quarta = s.embaralhar(liga.clubes.filter((c) => c.divisao === 4))
  tecnicos.forEach((nome, i) => {
    liga.livres.push({ nome: quarta[i].tecnico, carreira: quarta[i].carreira })
    Object.assign(quarta[i], { humano: true, tecnico: nome, amigo: i, carreira: novaCarreira() })
  })
  for (const c of liga.clubes) {
    completarElenco(liga, c, s)
    c.escalacao = escalarMelhor(c.jogadores)
    c.reservas = bancoPadrao(c.jogadores, c.escalacao, REGRAS[liga.regras].banco)
  }
  liga.riqueza = [1, 2, 3, 4].map((d) => liga.clubes.filter((c) => c.divisao === d).reduce((t, c) => t + c.caixa, 0))
  liga.calendario = novoCalendario(liga.clubes, s)
  chamarJuizes(liga, s)
  return liga
}

// ------------------------------------------------------------------ acoes imediatas (so o proprio clube)

const meu = (clube: Clube, id: unknown): Jogador => {
  const j = clube.jogadores.find((x) => x.id === id)
  if (!j) throw new Recusa('Esse jogador não é do seu elenco.')
  return j
}
const inteiro = (v: unknown, min: number, max: number, nome: string): number => {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw new Recusa(`${nome}: use um número inteiro de ${min.toLocaleString('pt-BR')} a ${max.toLocaleString('pt-BR')}.`)
  return v
}
const porcento = (v: unknown): number => {
  if (typeof v !== 'number' || !(v >= 50 && v <= 300)) throw new Recusa('Ingresso: use um preço de 50% a 300% da tabela.')
  return Math.round(v * 10_000) / 10_000
}
const emLeilao = (liga: Liga, jogador: number) => liga.leiloes.some((l) => l.jogador === jogador)
const aVenda = (liga: Liga, clube: Clube) => liga.leiloes.filter((l) => l.clube === clube.id).length

export type Acao =
  | { tipo: 'leiloar'; jogador: number; minimo: number }
  | { tipo: 'ampliar' }
  | { tipo: 'emprestimo'; valor: number }
  | { tipo: 'pagar'; valor: number }

export function agir(liga: Liga, clubeId: number, a: Acao): string {
  const c = clubeDe(liga, clubeId)
  switch (a.tipo) {
    case 'leiloar': {
      const j = meu(c, a.jogador)
      const minimo = inteiro(a.minimo, 0, 1_000_000_000, 'Lance mínimo')
      if (emLeilao(liga, j.id)) throw new Recusa(`${j.nome} já está em leilão.`)
      const motivo = impedimento(c, j, aVenda(liga, c))
      if (motivo) throw new Recusa(motivo)
      if (c.pedido?.jogador === j.id) c.pedido = null
      liga.leiloes.push({ jogador: j.id, clube: c.id, minimo, turno: liga.turno + 1 })
      return `${j.nome} vai a leilão na próxima janela.`
    }
    case 'ampliar': {
      const custo = custoBancada(liga.inflacao, c)
      if (c.estadio >= BANCADAS_MAX) throw new Recusa('O estádio já está no tamanho máximo.')
      if (custo > c.caixa) throw new Recusa(`A obra custa ${dinheiro(custo)}. Falta caixa.`)
      lancar(liga, c, 'estadio', -custo, `Bancada nova: mais ${LUGARES} lugares`)
      c.estadio++
      c.ocupacao = 0.6
      return `Estádio com ${(c.estadio * LUGARES).toLocaleString('pt-BR')} lugares.`
    }
    case 'emprestimo': {
      const valor = inteiro(a.valor, 1, 1_000_000_000, 'Valor')
      const limite = limiteEmprestimo(liga.inflacao, c)
      if (c.divida + valor > limite) throw new Recusa(`O banco empresta no máximo ${dinheiro(limite)} ao seu clube.`)
      c.divida += valor
      lancar(liga, c, 'emprestimo', valor, 'Empréstimo do banco')
      return `Entraram ${dinheiro(valor)}. Juros de ${JUROS * 100}% por jogo.`
    }
    case 'pagar': {
      const valor = Math.min(inteiro(a.valor, 1, 1_000_000_000, 'Valor'), c.divida)
      if (valor <= 0) throw new Recusa('Você não deve nada.')
      if (valor > c.caixa) throw new Recusa('Falta caixa para esse pagamento.')
      c.divida -= valor
      lancar(liga, c, 'emprestimo', -valor, 'Pagamento ao banco')
      return c.divida ? `Dívida restante: ${dinheiro(c.divida)}.` : 'Dívida quitada.'
    }
    default:
      throw new Recusa('Ação desconhecida.')
  }
}

/** Aceita na hora o convite de outro clube. */
export function aceitarProposta(liga: Liga, amigo: number, clubeId: unknown): string {
  const a = liga.amigos[amigo], c = liga.clubes.find((x) => x.id === clubeId)
  if (!c || !a.propostas.includes(c.id)) throw new Recusa('Esse convite não vale mais.')
  if (c.humano) throw new Recusa(`O ${c.nome} já fechou com outro técnico.`)
  mudarDeClube(liga, a, c)
  return `Você é o novo técnico do ${c.nome}.`
}

// ------------------------------------------------------------------ ordens secretas

const CONDICOES = ['sempre', 'perdendo', 'empatando', 'vencendo', 'lesao', 'expulsao']

/** Confere e limpa o que veio da rede. Lanca Recusa com o motivo. */
export function conferirOrdens(liga: Liga, clubeId: number, bruto: unknown, noPrazo = false): Ordens {
  const c = clubeDe(liga, clubeId), regras = REGRAS[liga.regras]
  const o = (bruto ?? {}) as Record<string, unknown>
  const ids = (v: unknown, nome: string): number[] => {
    if (!Array.isArray(v) || v.length > 30 || v.some((x) => !Number.isInteger(x))) throw new Recusa(`${nome}: lista inválida.`)
    return v
  }
  const escalacao = ids(o.escalacao, 'Escalação')
  const erro = erroNaEscalacao(regras, c, escalacao)
  if (erro) throw new Recusa(erro)
  const reservas = [...new Set(ids(o.reservas, 'Banco'))]
  if (reservas.length > regras.banco) throw new Recusa(`O banco tem ${regras.banco} lugares.`)
  for (const id of reservas) {
    const j = meu(c, id)
    if (escalacao.includes(id)) throw new Recusa(`${j.nome} está no time e no banco.`)
    if (!disponivel(j)) throw new Recusa(`${j.nome} não tem condições de jogo.`)
  }
  if (!Array.isArray(o.trocas) || o.trocas.length > 10) throw new Recusa('Trocas: no máximo 10 instruções.')
  const trocas = o.trocas.map((t) => {
    const minuto = inteiro(t?.minuto, 1, regras.prorrogacao ? 120 : 90, 'Minuto da troca')
    if (!CONDICOES.includes(t.se)) throw new Recusa('Troca com condição desconhecida.')
    // quem sai pode ter entrado numa troca anterior
    if (!escalacao.includes(t.sai) && !reservas.includes(t.sai)) throw new Recusa('Numa troca, quem sai não está no jogo.')
    if (!reservas.includes(t.entra)) throw new Recusa('Numa troca, quem entra não está no banco.')
    return { minuto, se: t.se, sai: t.sai as number, entra: t.entra as number }
  })
  const batedor = o.batedor == null ? null : meu(c, o.batedor).id
  const ingresso = regras.escolheIngresso ? porcento(o.ingresso) : 100
  if (!Array.isArray(o.lances) || o.lances.length > 30) throw new Recusa('Lances: lista inválida.')
  const vistos = new Set<number>()
  const conferirLance = (x: { jogador: number; valor: unknown }) => {
    const vende = liga.clubes.find((k) => k.jogadores.some((j) => j.id === x?.jogador))
    const j = vende?.jogadores.find((k) => k.id === x.jogador)
    const minimo = vende && j ? lanceMinimo(liga, c, vende, j) : null
    if (!j || minimo === null) throw new Recusa(`${j?.nome ?? 'Um jogador'} não está à venda para você.`)
    if (vistos.has(j.id)) throw new Recusa('Só vale um lance por jogador.')
    if (!cabeNoElenco(c, j)) throw new Recusa(`${j.nome} não cabe no elenco: o limite é de 24 jogadores e 5 estrangeiros.`)
    vistos.add(j.id)
    return { jogador: j.id, valor: inteiro(x.valor, minimo, 1_000_000_000, `Lance por ${j.nome}`), minimo }
  }
  // entre mandar e o prazo, um clube pode ganhar dono e o preco pedido pode mudar: no prazo cai so aquele lance
  const lances = o.lances.flatMap((x) => { try { return [conferirLance(x)] } catch (e) { if (noPrazo && e instanceof Recusa) return []; throw e } })
  return { escalacao, reservas, trocas, batedor, ingresso, lances, recusarAumento: o.recusarAumento === true }
}

// ------------------------------------------------------------------ a rodada

function transferir(liga: Liga, ordens: Map<number, Ordens>, s: Sorteio, rel: Relatorio) {
  const leiloes = liga.leiloes.filter((l) => l.turno <= liga.turno)
  const alvos = new Map<number, { leilao: boolean; minimo: number; lances: { clube: Clube; valor: number; minimo?: number }[] }>(leiloes.map((l) => [l.jogador, { leilao: true, minimo: l.minimo, lances: [] }]))
  for (const [id, o] of ordens) for (const x of o.lances) {
    if (!alvos.has(x.jogador)) alvos.set(x.jogador, { leilao: false, minimo: 1, lances: [] })
    alvos.get(x.jogador)!.lances.push({ clube: clubeDe(liga, id), valor: x.valor, minimo: x.minimo })
  }
  liga.leiloes = liga.leiloes.filter((l) => l.turno > liga.turno)
  const lotes = [...alvos].flatMap(([id, a]) => {
    const vende = liga.clubes.find((c) => c.jogadores.some((j) => j.id === id))
    const j = vende?.jogadores.find((x) => x.id === id)
    if (!vende || !j) return []
    const salario = salarioPedido(liga.inflacao, vende.valor, j)
    if (a.leilao) for (const c of liga.clubes) {
      if (!!c.humano || c === vende || !cabeNoElenco(c, j) || c.caixa < a.minimo) continue
      const valor = ofertaDoComputador(liga.inflacao, c, j, salario)
      if (valor >= Math.max(1, a.minimo)) a.lances.push({ clube: c, valor })
    }
    // embaralha antes de ordenar: e o sorteio do empate
    return [{ ...a, vende, j, salario, lances: s.embaralhar(a.lances).sort((x, y) => y.valor - x.valor) }]
  })
  // os mais caros primeiro: o caixa de cada um vai para o seu maior lance
  lotes.sort((a, b) => (b.lances[0]?.valor ?? 0) - (a.lances[0]?.valor ?? 0))
  for (const { leilao, minimo, vende, j, salario, lances } of lotes) {
    const pode = impedimento(vende, { ...j, revisto: false }) === null
    const vence = pode ? lances.find((x) => x.valor <= x.clube.caixa && cabeNoElenco(x.clube, j)) : undefined
    // proposta direta que nao deu em nada e segredo de quem fez
    if (leilao || vence) rel.negocios.push({ jogador: j.nome, pos: j.pos, forca: j.forca, vendedor: vende.id, comprador: vence?.clube.id ?? null, valor: vence?.valor ?? 0, minimo: leilao ? minimo : vence?.minimo, lances: lances.length, leilao })
    if (!vence) continue
    vende.jogadores = vende.jogadores.filter((x) => x !== j)
    Object.assign(j, { salario, revisto: true })
    vence.clube.jogadores.push(j)
    lancar(liga, vende, 'venda', vence.valor, `Venda de ${j.nome} (${vence.clube.nome})`)
    lancar(liga, vence.clube, 'compra', -vence.valor, `Compra de ${j.nome} (${vende.nome})`)
  }
}

/** Salarios fora da realidade, dividas, vendas e obras: abre a janela que comeca agora. */
function abrirJanela(liga: Liga, s: Sorteio, rel: Relatorio) {
  for (const c of liga.clubes) {
    const leiloar = (j: Jogador, minimo: number) => liga.leiloes.push({ jogador: j.id, clube: c.id, minimo, turno: liga.turno })
    c.pedido = null
    const vendaveis = () => c.jogadores.filter((j) => !emLeilao(liga, j.id) && impedimento(c, j, aVenda(liga, c)) === null)

    if (liga.rodada > 0) {
      const revistos = c.jogadores.filter((j) => !j.revisto && !emLeilao(liga, j.id)).map((j) => { const novo = salarioPedido(liga.inflacao, c.valor, j); return { j, novo, razao: novo / j.salario } }).sort((a, b) => b.razao - a.razao)
      if (!c.humano) {
        for (const x of [revistos.find((r) => r.razao > 1.2), revistos.findLast((r) => r.razao < 0.8)]) if (x) Object.assign(x.j, { salario: x.novo, revisto: true })
      } else {
        const x = revistos.find((r) => r.razao > 1.3 && r.novo - r.j.salario > 300)
        if (x) c.pedido = { jogador: x.j.id, salario: x.novo }
      }
    }

    let vendeu = false
    if (c.caixa < 0 && aVenda(liga, c) === 0) {
      const j = vendaveis()[0]
      if (j) {
        leiloar(j, 0)
        vendeu = true
        if (c.humano) rel.noticias.push(`${c.nome} está no vermelho: a diretoria pôs ${j.nome} à venda, sem lance mínimo.`)
      }
    }
    if (c.humano) continue
    if (!vendeu && liga.rodada > 0 && aVenda(liga, c) === 0 && (c.caixa * 3 < folha(c) || s.chance(1 / 20))) {
      const j = vendaveis().map((x) => ({ x, a: apego(c, x) })).sort((a, b) => a.a - b.a)[0]?.x
      if (j) leiloar(j, Math.floor((valorDe(liga.inflacao, j) * 1.6) / 1000) * 1000)
    }
    const obra = custoBancada(liga.inflacao, c)
    if (c.ocupacao >= 0.8 && c.estadio < BANCADAS_MAX && obra + folha(c) * 2 < c.caixa) Object.assign(c, { estadio: c.estadio + 1, ocupacao: 0.6, caixa: c.caixa - obra })
  }
}

/** Original: no banco sobe, jogando cai, sempre em volta da forca que a posicao na tabela pede. */
function evoluirPeloBanco(liga: Liga, descanso: Map<number, number>, s: Sorteio) {
  for (let d = 1; d <= 4; d++) classificacao(liga, d).forEach((linha, i) => {
    const alvo = 52 - 14 * (d - 1) - 2 * i
    for (const j of clubeDe(liga, linha.clube).jogadores) {
      const v = descanso.get(j.id) ?? 0
      if (v > 0 && (j.pos !== 'G' || s.chance(0.5)) && j.forca < Math.min(50, alvo + 5)) j.forca++
      else if (v < 0 && s.chance(0.5) && j.forca > Math.max(1, alvo - 5)) j.forca--
    }
  })
}

export interface RodadaAberta { liga: Liga; jogos: Partida[]; ordens: [number, Ordens][]; semente: string; noticias: string[] }

/** Joga a rodada atual de uma vez. Nao mexe na liga recebida: devolve outra. `ordens` tem so quem mandou. */
export function jogarRodada(original: Liga, ordens: Map<number, Ordens>, semente: string): { liga: Liga; relatorio: Relatorio } {
  const r = comecarRodada(original, ordens, semente)
  for (const j of r.jogos) jogarInteiro(r.liga, j)
  return terminarRodada(r)
}

/** Abre as ordens e monta os jogos, no minuto 0. Durante os jogos, `liga` nao muda. */
export function comecarRodada(original: Liga, recebidas: Map<number, Ordens>, semente: string): RodadaAberta {
  const liga = structuredClone(original), regras = REGRAS[liga.regras]
  const s = new Sorteio(semente), noticias = encerrarConvites(liga)
  const etapa: Etapa = liga.calendario[liga.rodada], copa = etapa.tipo === 'copa'
  const ordens = new Map([...recebidas].filter(([id]) => clubeDe(liga, id).humano))

  // 1. as ordens
  for (const c of liga.clubes) {
    const o = ordens.get(c.id)
    if (o) Object.assign(c, { escalacao: o.escalacao, reservas: o.reservas, trocas: o.trocas, batedor: o.batedor, ingresso: o.ingresso })
    if (c.pedido) {
      const j = c.jogadores.find((x) => x.id === c.pedido!.jogador)
      if (j && !o?.recusarAumento) Object.assign(j, { salario: c.pedido.salario, revisto: true })
      else if (j && impedimento(c, j, aVenda(liga, c)) === null) {
        liga.leiloes.push({ jogador: j.id, clube: c.id, minimo: 0, turno: liga.turno + 1 })
        noticias.push(`${j.nome} não ganhou aumento no ${c.nome} e vai a leilão, sem lance mínimo.`)
      }
      c.pedido = null
    }
    const juniores = completarElenco(liga, c, s)
    if (juniores.length && c.humano) noticias.push(`${c.nome} subiu da base: ${juniores.join(', ')}.`)
    if (!c.humano) Object.assign(c, { escalacao: escalarMelhor(c.jogadores), trocas: [], batedor: null, reservas: [] })
    else if (!o) c.escalacao = consertar(c.jogadores, c.escalacao)
    if (!o) {
      const banco = new Set(c.reservas.filter((id) => !c.escalacao.includes(id) && c.jogadores.some((j) => j.id === id && disponivel(j))))
      for (const id of bancoPadrao(c.jogadores, c.escalacao, regras.banco)) if (banco.size < regras.banco) banco.add(id)
      c.reservas = [...banco]
    }
  }

  // o dinheiro das divisoes muda o quanto os jogadores pedem de salario
  if (!copa) for (let d = 1; d <= 4; d++) {
    const cs = liga.clubes.filter((c) => c.divisao === d)
    const r = Math.max(0.1, cs.filter((c) => !c.humano).reduce((t, c) => t + c.caixa, 0) / liga.riqueza[d - 1])
    for (const c of cs) c.valor = c.valor * 0.9 + r * 0.1
  }

  chamarJuizes(liga, new Sorteio(`${semente}|juizes`)) // so faz diferenca em ligas de antes dos juizes
  const jogos = etapa.jogos.map((j, i) => montar(clubeDe(liga, j.casa), clubeDe(liga, j.fora), liga.regras, `${semente}|${i}`, { neutro: j.neutro, mataMata: copa, divisao: j.divisao, juiz: j.juiz }))
  return { liga, jogos, ordens: [...ordens], semente, noticias }
}

/** Quanta gente foi ao jogo. Sai da semente da rodada: durante o jogo e no fim, o numero e o mesmo. */
export function publicoDoJogo(liga: Liga, jogo: { casa: number; fora: number; divisao: number }, semente: string): number {
  const casa = clubeDe(liga, jogo.casa), razao = casa.humano && REGRAS[liga.regras].escolheIngresso ? casa.ingresso : 100
  return publicoDe(casa, clubeDe(liga, jogo.fora), jogo.divisao === 0, razao, new Sorteio(`${semente}|publico|${jogo.casa}`).real())
}

/** Com todos os jogos acabados: contas, transferencias, demissoes e a janela seguinte. */
export function terminarRodada(aberta: RodadaAberta): { liga: Liga; relatorio: Relatorio } {
  const liga = structuredClone(aberta.liga), regras = REGRAS[liga.regras], ordens = new Map(aberta.ordens)
  const s = new Sorteio(`${aberta.semente}|fim`)
  const etapa: Etapa = liga.calendario[liga.rodada], copa = etapa.tipo === 'copa'
  const rel: Relatorio = { temporada: liga.temporada, rodada: liga.rodada, nome: etapa.nome, tipo: etapa.tipo, jogos: [], negocios: [], noticias: [...aberta.noticias] }

  // 2. o que os jogos deixaram
  const antes = new Map(liga.clubes.flatMap((c) => (c.humano ? c.jogadores.map((j) => [j.id, j.forca] as const) : [])))
  const tabela = [0, 1, 2, 3, 4].map((d) => (etapa.jogos.some((j) => j.divisao === d) ? tabelaDaEtapa(liga.inflacao, liga.clubes, etapa, d) : 0))
  const descanso = new Map<number, number>()
  etapa.jogos.forEach((jogo, n) => {
    const partida = aberta.jogos[n], placar = relatorioDe(partida)
    const casa = clubeDe(liga, jogo.casa), fora = clubeDe(liga, jogo.fora), clubes = [casa, fora]
    const foraDeCombate = new Set(clubes.flatMap((c) => c.jogadores.filter((j) => !disponivel(j)).map((j) => j.id)))
    const jogaram = partida.lados.map((l) => new Set(l.jogaram))
    const razao = casa.humano && regras.escolheIngresso ? casa.ingresso : 100
    const publico = publicoDoJogo(liga, jogo, aberta.semente)
    const renda = Math.round(publico * precoIngresso(tabela[jogo.divisao], razao))
    casa.ocupacao = casa.ocupacao * 0.9 + (publico / (casa.estadio * LUGARES)) * 0.1
    jogo.gols = placar.gols
    if (placar.penaltis) jogo.penaltis = placar.penaltis
    rel.jogos.push({ ...placar, publico, renda })
    for (const [id, v] of Object.entries(partida.descanso)) descanso.set(Number(id), v)

    const [a, b] = placar.penaltis ?? placar.gols
    const niveis = clubes.map((c, i) => media(c.jogadores.filter((j) => jogaram[i].has(j.id))))
    clubes.forEach((c, i) => {
      const saldo = i === 0 ? a - b : b - a
      const alvo = saldo > 0 ? (copa ? [1.5, 2] : [2, 2.5])[i] : saldo === 0 ? [0.8, 1.3][i] : 0
      c.moral = c.moral * 0.85 + alvo * 0.15
      if (regras.evolucao === 'jogo') evoluir(c.jogadores, { jogaram: jogaram[i], saldo, dif: i === 0 ? niveis[0] - niveis[1] : niveis[1] - niveis[0] }, s)
      for (const j of c.jogadores) if (jogaram[i].has(j.id)) j.jogos++
      for (const m of partida.marcas) {
        const j = c.jogadores.find((x) => x.id === m.jogador)
        if (!j) continue
        if (m.tipo === 'gol') j.gols++
        else if (m.tipo === 'gol-anulado') j.gols--
        else if (m.tipo === 'amarelo') { if (++j.amarelos >= regras.amarelos) Object.assign(j, { amarelos: 0, suspenso: 1 }) }
        else if (m.tipo === 'vermelho') j.suspenso = regras.partida === 'original' ? s.entre(1, 4) : 1
        else if (regras.partida === 'original') Object.assign(j, { lesionado: s.entre(0, Math.max(0, s.entre(0, 19) - 1)) + 1, forca: Math.max(1, j.forca - 10) })
        else j.lesionado = s.entre(1, 4)
      }
      // a Original desconta ja o proprio jogo do cartao ou da lesao; a Melhorada, so os seguintes
      for (const j of c.jogadores) if (regras.partida === 'original' || foraDeCombate.has(j.id)) {
        j.suspenso = Math.max(0, j.suspenso - 1)
        j.lesionado = Math.max(0, j.lesionado - 1)
      }
      const parte = copa ? Math.round(renda / 2) : i === 0 ? renda : 0
      if (parte) lancar(liga, c, 'bilheteria', parte, `Bilheteria: ${etapa.nome}`)
      lancar(liga, c, 'salarios', -folha(c), `Salários: ${etapa.nome}`)
      if (c.divida) lancar(liga, c, 'juros', -redondo(c.divida * JUROS), 'Juros do banco')
    })
  })
  if (regras.evolucao === 'banco' && !copa) evoluirPeloBanco(liga, descanso, s)
  rel.forcas = liga.clubes.flatMap((c) => c.jogadores.flatMap((j) => { const de = antes.get(j.id); return de === undefined || de === j.forca ? [] : [{ clube: c.id, jogador: j.nome, pos: j.pos, de, para: j.forca }] }))

  // 3. compras e leiloes; depois, os empregos
  transferir(liga, ordens, s, rel)
  rel.noticias.push(...julgarTecnicos(liga, etapa.jogos, copa, !copa && liga.calendario.findLastIndex((e) => e.tipo === 'liga') === liga.rodada))

  // 4. o proximo passo da temporada e a janela nova
  if (copa) avancarCopa(liga, etapa, s, rel)
  else liga.inflacao = limitar(liga.inflacao + 0.01 * (s.real() + s.real() - s.real()), 0.5, 10)
  liga.turno++
  liga.rodada++
  if (liga.rodada >= liga.calendario.length) rel.fim = virarTemporada(liga, s)
  abrirJanela(liga, s, rel)
  chamarSemClube(liga, s)
  chamarJuizes(liga, s)
  return { liga, relatorio: rel }
}

function avancarCopa(liga: Liga, etapa: Etapa, s: Sorteio, rel: Relatorio) {
  const fases = liga.calendario.filter((e) => e.tipo === 'copa'), i = fases.indexOf(etapa), regras = REGRAS[liga.regras]
  const passaram = etapa.jogos.map(vencedor)
  if (regras.premiosPorColocacao) for (const id of passaram) lancar(liga, clubeDe(liga, id), 'premio', AJUSTE.premiosCopa[i], `Copa: venceu ${etapa.nome}`)
  if (fases[i + 1]) fases[i + 1].jogos = sortearCopa(passaram, s, regras.finalNeutra)
  else {
    const campeao = clubeDe(liga, passaram[0])
    if (!regras.premiosPorColocacao) lancar(liga, campeao, 'premio', PREMIOS.copa, 'Campeão da Copa')
    rel.noticias.push(`${campeao.nome} é campeão da Copa!`)
  }
}

function virarTemporada(liga: Liga, s: Sorteio): FimDeTemporada {
  const regras = REGRAS[liga.regras]
  const tabelas = [1, 2, 3, 4].map((d) => classificacao(liga, d).map((l) => clubeDe(liga, l.clube)))
  const copa = clubeDe(liga, vencedor(liga.calendario.findLast((e) => e.tipo === 'copa')!.jogos[0]))
  const goleadores = liga.clubes.flatMap((c) => c.jogadores.map((j) => ({ j, c }))).sort((a, b) => b.j.gols - a.j.gols || a.j.jogos - b.j.jogos)
  const mais = goleadores[0].j.gols
  const fim: FimDeTemporada = {
    temporada: liga.temporada, campeoes: tabelas.map((t) => t[0].nome), copa: copa.nome, artilheiro: `${goleadores[0].j.nome} (${goleadores[0].c.nome}), ${mais} gols`, subiram: [], desceram: [],
  }
  for (const { c } of goleadores.filter((x) => mais > 0 && x.j.gols === mais)) lancar(liga, c, 'premio', PREMIOS.artilheiro, 'Artilheiro da temporada')
  tabelas[0][0].moral += 1
  copa.moral += 0.5
  tabelas[0][0].carreira.ligas++
  copa.carreira.copas++
  copa.titulos.push(`Copa, temporada ${liga.temporada}`)
  tabelas.forEach((t, d) => {
    t[0].titulos.push(`${d + 1}ª divisão, temporada ${liga.temporada}`)
    if (regras.premiosPorColocacao) t.forEach((c, i) => lancar(liga, c, 'premio', Math.round((AJUSTE.premios[d] * (t.length - i)) / t.length / 1000) * 1000, `${i + 1}º lugar na ${d + 1}ª divisão`))
  })
  if (!regras.premiosPorColocacao) lancar(liga, tabelas[0][0], 'premio', PREMIOS.campeao, 'Campeão da 1ª divisão')
  for (let d = 0; d < 3; d++) {
    for (const c of tabelas[d].slice(-2)) { c.divisao = d + 2; fim.desceram.push(c.nome) }
    for (const c of tabelas[d + 1].slice(0, 2)) { c.divisao = d + 1; fim.subiram.push(c.nome) }
  }
  liga.historico.unshift({ temporada: fim.temporada, campeoes: fim.campeoes, copa: fim.copa, artilheiro: fim.artilheiro })

  for (const c of liga.clubes) {
    for (const j of c.jogadores) Object.assign(j, { gols: 0, jogos: 0, amarelos: 0, revisto: false })
    if (!regras.puxaComputador || c.humano) continue
    const base = [0, 1, 2, 3, 4, 5, 6, 7].reduce((t, i) => t + forcaInicial((c.divisao - 1) * 8 + i), 0) / 8, puxa = (base - media(c.jogadores)) * 0.5
    for (const j of c.jogadores) j.forca = limitar(Math.round(j.forca + puxa + s.real() - 0.5), 1, 50)
    c.caixa = Math.round((c.caixa + base * 250_000) / 2)
  }
  liga.temporada++
  liga.rodada = 0
  liga.calendario = novoCalendario(liga.clubes, s)
  return fim
}
