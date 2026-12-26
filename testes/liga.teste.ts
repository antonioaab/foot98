import { test } from 'node:test'
import assert from 'node:assert/strict'
import { jogarInteiro } from '../motor/partida.ts'
import { agir, clubeDe, comecarRodada, conferirOrdens, forcaInicial, jogarRodada, publicoDoJogo, Recusa, terminarRodada } from '../motor/liga.ts'
import { classificacao } from '../motor/calendario.ts'
import { TIMES, TIMES_DE } from '../motor/times.ts'
import { type ChaveEpoca, clubesDe, EPOCAS, mundoValido, PAISES } from '../motor/dados.ts'
import { JUIZES, simpatia } from '../motor/juizes.ts'
import { atributosDoNome, disponivel, ELENCO_MAX, erroNaEscalacao, media, redondo } from '../motor/elenco.ts'
import { lanceMinimo, precoIngresso, precoPedido, publicoDe, razaoDoPreco, salarioPedido } from '../motor/dinheiro.ts'
import { efeitoDoJogo, evoluir, puxao } from '../motor/evolucao.ts'
import { AJUSTE, REGRAS } from '../motor/regras.ts'
import { Sorteio } from '../motor/sorteio.ts'
import { aceitarProposta } from '../motor/liga.ts'
import { clubeDoAmigo } from '../motor/tecnicos.ts'
import type { Liga, Ordens, Relatorio } from '../motor/tipos.ts'
import { humanos, ligaCom, ordensDe, VERSOES } from './ajuda.ts'

const nada = new Map<number, Ordens>()
function conferir(l: Liga) {
  const ids = l.clubes.flatMap((c) => c.jogadores.map((j) => j.id))
  assert.equal(new Set(ids).size, ids.length, 'jogador em dois clubes')
  assert.deepEqual([1, 2, 3, 4].map((d) => l.clubes.filter((c) => c.divisao === d).length), [8, 8, 8, 8])
  for (const c of l.clubes) {
    assert.ok(c.jogadores.length <= ELENCO_MAX + 2, `${c.nome}: ${c.jogadores.length}`)
    assert.ok(Number.isInteger(c.caixa) && c.moral >= 0 && c.moral < 4 && c.valor > 0, `${c.nome} ${c.caixa} ${c.moral}`)
    for (const j of c.jogadores) assert.ok(Number.isInteger(j.forca) && j.forca >= 1 && j.forca <= 50 && j.suspenso >= 0 && j.lesionado >= 0 && j.gols >= 0 && j.salario > 0)
  }
  for (const a of l.amigos) assert.ok(l.clubes.filter((c) => c.amigo === a.id).length <= 1, 'amigo em dois clubes')
  for (const c of l.clubes) assert.equal(c.humano, c.amigo !== null)
  for (const a of l.amigos) if (!clubeDoAmigo(l, a.id)) assert.ok(a.propostas.length > 0, 'sem clube e sem convite')
  for (const x of l.leiloes) assert.ok(clubeDe(l, x.clube).jogadores.some((j) => j.id === x.jogador), 'leilao de quem ja saiu')
}

test('os times, os jogadores e as forcas sao os do jogo original', () => {
  assert.equal(TIMES.length, 281)
  const flamengo = TIMES.find((t) => t.arquivo === 'FLAMENGO.EFT')!
  assert.equal(flamengo.tecnico !== '' && flamengo.nivel, 14)
  // a escada do original: Round((1 - i/32) x 50) - 1, no minimo 5
  assert.deepEqual([0, 1, 7, 8, 15, 16, 24, 28, 31].map(forcaInicial), [49, 47, 38, 37, 26, 24, 11, 5, 5])
  for (const v of VERSOES) {
    const l = ligaCom(3, v)
    assert.equal(l.clubes[0].nome, 'SÃO PAULO')
    l.clubes.forEach((c, i) => {
      const t = TIMES.find((x) => x.curto === c.nome && x.pais === 'BRA')!
      assert.deepEqual(c.jogadores.slice(0, t.jogadores.length).map((j) => [j.nome, j.pos, j.pais]), t.jogadores)
      for (const j of c.jogadores.slice(0, t.jogadores.length)) assert.ok(Math.abs(j.forca - forcaInicial(i)) <= 3)
      assert.equal(c.caixa, forcaInicial(i) * 250_000)
      assert.equal(c.divisao, Math.floor(i / 8) + 1)
    })
    assert.ok(humanos(l).length === 3 && humanos(l).every((c) => c.divisao === 4))
  }
  for (const m of ['POR', 'ING', 'ITA', 'TODOS', 'BRA+ARG']) assert.equal(ligaCom(2, 'original', 's', m).clubes.length, 32)
})

test('paises: a lista bate com os clubes, a escolha enche a liga e entram os mais fortes', () => {
  for (const [e, { clubes }] of Object.entries(EPOCAS) as [ChaveEpoca, (typeof EPOCAS)[ChaveEpoca]][]) {
    for (const [p, n] of Object.entries(clubes)) assert.ok(PAISES[p] && TIMES_DE[e].filter((t) => t.pais === p).length === n, `${e} ${p}`)
    assert.equal(clubesDe(Object.keys(clubes), e), TIMES_DE[e].length)
    if (e !== '26') assert.equal(mundoValido('ARG+BRA+BRA', e), 'BRA+ARG')
    assert.equal(mundoValido(Object.keys(clubes).reverse().join('+'), e), 'TODOS')
  }
  for (const j of JUIZES) assert.ok(PAISES[j.pais], j.pais)
  assert.deepEqual([mundoValido('ARG', '99'), mundoValido('ARG', '97'), mundoValido('BRA+JAP', '97')], ['ARG', null, null])
  for (const m of ['ESP', 'FRA+ALE', '', 'XXX', 'BRA+XXX', 'toString', '__proto__', 'BRA+constructor', null, ['BRA']]) for (const e of ['97', '99'] as const) if (e === '97' || m !== 'ESP') assert.equal(mundoValido(m, e), m === 'FRA+ALE' && e === '99' ? 'ALE+FRA' : null, `${e} ${m}`)
  const l = ligaCom(2, 'melhorada', 's', 'ESP+ALE+HOL+ARG+PER'), doGrupo = TIMES.filter((t) => ['ESP', 'ALE', 'HOL', 'ARG', 'PER'].includes(t.pais))
  assert.deepEqual(l.clubes.map((c) => c.completo), doGrupo.slice(0, 32).map((t) => t.nome))
})

test('elencos de 1999: 578 clubes que viram liga e jogam uma temporada', () => {
  assert.equal(TIMES_DE[99].length, 578)
  const inter = TIMES_DE[99].find((t) => t.curto === 'INTERNACIONAL')!
  assert.deepEqual(inter.jogadores.find(([n]) => n === 'Enciso'), ['Enciso', 'M', 'PAR'])
  for (const mundo of ['BRA', 'ARG', 'TODOS']) {
    let l = ligaCom(3, 'melhorada', 'epoca', mundo, '99')
    conferir(l)
    for (let i = 0; i < 19; i++) l = jogarRodada(l, nada, `e${i}`).liga
    conferir(l); assert.equal(l.temporada, 2)
  }
  assert.equal(ligaCom(1, 'original', 'x', 'BRA', '99').clubes[0].nome, 'CORINTHIANS')
})

test('elencos de 2026: 60 clubes das series A, B e C, cada serie na sua divisao', () => {
  const T = TIMES_DE[26]
  assert.equal(T.length, 60)
  for (const t of T) {
    const n = (p: string) => t.jogadores.filter((j) => j[1] === p).length
    assert.ok(t.jogadores.length >= 21 && t.jogadores.length <= 22 && n('G') === 2 && n('D') >= 3 && n('A') >= 2 && t.tecnico, t.curto)
    assert.ok(t.jogadores.every(([nome]) => nome.length <= 21 && !/[\[\]{}|<>=]/.test(nome)) && new Set(t.jogadores.map((j) => j[0])).size === t.jogadores.length, t.curto)
  }
  assert.equal(new Set(T.map((t) => t.curto)).size, 60)
  let l = ligaCom(3, 'melhorada', 'epoca', mundoValido('BRA', '26')!, '26')
  assert.deepEqual(l.clubes.map((c) => T.find((t) => t.curto === c.nome)!.arquivo[5]).join(''), 'A'.repeat(16) + 'B'.repeat(8) + 'C'.repeat(8))
  assert.deepEqual([l.clubes[0].nome, l.clubes[16].nome, l.clubes[24].nome], ['FLAMENGO', 'NOVORIZONTINO', 'MARINGÁ'])
  for (let i = 0; i < 38; i++) l = jogarRodada(l, nada, `v${i}`).liga
  conferir(l); assert.equal(l.temporada, 3)
})

test('juizes: um por jogo, do pais dos dois times ou de um terceiro, e gostam sempre dos mesmos', () => {
  assert.equal(JUIZES.length, 182)
  assert.equal(new Set(JUIZES.map((j) => j.nome)).size, 182)
  // conta feita a mao: 'AB' = 131, 'Z' = 90, |131 - 90| mod 11 = 8
  assert.equal(simpatia({ nome: 'AB', pais: 'BRA' }, { nome: 'Z' }), 8)
  for (const mundo of ['BRA', 'POR', 'TODOS']) {
    let l = ligaCom(2, 'melhorada', 'apito', mundo)
    for (let i = 0; i < 19; i++) {
      const js = l.calendario[l.rodada].jogos
      assert.equal(new Set(js.map((j) => j.juiz!.nome)).size, js.length, 'ninguem apita dois jogos')
      for (const j of js) {
        const [a, b] = [j.casa, j.fora].map((id) => clubeDe(l, id).pais)
        assert.ok((j.juiz!.pais === a && a === b) || (j.juiz!.pais !== a && j.juiz!.pais !== b), `${a} x ${b}: ${j.juiz!.pais}`)
      }
      if (mundo === 'BRA') assert.equal(js.filter((j) => j.juiz!.pais === 'BRA').length, Math.min(11, js.length))
      const r = jogarRodada(l, new Map(), `apito${i}`)
      assert.deepEqual(r.relatorio.jogos.map((j) => j.juiz), js.map((j) => j.juiz))
      l = r.liga
    }
  }
  // liga de antes dos juizes: a rodada aberta ganha os seus na hora de jogar
  const velha = ligaCom(2)
  for (const j of velha.calendario[0].jogos) delete j.juiz
  assert.ok(jogarRodada(velha, new Map(), 'x').relatorio.jogos.every((j) => j.juiz))
})

test('os atributos saem do nome, como em 1998', () => {
  // "Raí": R 82 + a 97 + i com acento 237 = 416
  assert.deepEqual(atributosDoNome('Raí', 'M'), { nota: 7, fragil: 416 % 11, conduta: 5 - Math.floor(Math.sqrt(416 % 36)), craque: false })
  assert.deepEqual([0.5, 1.5, 2.5, 2.51, 2.49].map(redondo), [0, 2, 2, 3, 2])
})

test('calendario: 19 etapas, todos contra todos em casa e fora', () => {
  const l = ligaCom(), daLiga = l.calendario.filter((e) => e.tipo === 'liga'), pares = new Set<string>()
  assert.equal(l.calendario.length, 19)
  assert.equal(daLiga.length, 14)
  for (const e of daLiga) {
    assert.equal(new Set(e.jogos.flatMap((j) => [j.casa, j.fora])).size, 32)
    for (const j of e.jogos) pares.add(`${j.casa}-${j.fora}`)
  }
  assert.equal(pares.size, 4 * 8 * 7)
  for (const c of l.clubes) assert.equal(daLiga.flatMap((e) => e.jogos).filter((j) => j.casa === c.id).length, 7)
})

test('mesma semente, mesma rodada; e a liga original nao muda', () => {
  for (const v of VERSOES) {
    const l = ligaCom(8, v), antes = JSON.stringify(l)
    const [a, b, c] = ['s1', 's1', 's2'].map((s) => jogarRodada(l, nada, s))
    assert.equal(JSON.stringify(a), JSON.stringify(b))
    assert.notEqual(JSON.stringify(a.relatorio), JSON.stringify(c.relatorio))
    assert.equal(JSON.stringify(l), antes)
  }
})

for (const v of VERSOES) test(`${v}: cinco temporadas seguidas fecham e nada explode`, (t) => {
  let l = ligaCom(4, v), quedas = 0
  for (let i = 1; i <= 5; i++) {
    const rels: Relatorio[] = []
    while (l.temporada === i) {
      const ordens = new Map(humanos(l).filter((c) => erroNaEscalacao(REGRAS[v], c, c.escalacao) === null).map((c) => [c.id, ordensDe(l, c.id, { reservas: c.reservas.filter((id) => !c.escalacao.includes(id) && c.jogadores.some((j) => j.id === id && disponivel(j))) })]))
      // ida e volta por JSON: e o que o banco faz entre uma rodada e outra
      const r = jogarRodada(JSON.parse(JSON.stringify(l)), ordens, `${v}-${l.turno}`)
      l = r.liga
      rels.push(r.relatorio)
      quedas += r.relatorio.noticias.filter((n) => n.includes(' demite ')).length
      conferir(l)
    }
    assert.equal(rels.length, 19)
    assert.equal(rels.at(-1)!.fim!.subiram.length, 6)
    const div = [1, 2, 3, 4].map((d) => { const cs = l.clubes.filter((c) => c.divisao === d); return `${media(cs.flatMap((c) => c.jogadores)).toFixed(0)}/${(cs.reduce((s, c) => s + c.caixa, 0) / 8e6).toFixed(1)}M` })
    const n = rels.flatMap((x) => x.negocios), gols = rels.flatMap((x) => x.jogos).reduce((s, j) => s + j.gols[0] + j.gols[1], 0) / rels.flatMap((x) => x.jogos).length
    t.diagnostic(`T${i}: forca/caixa ${div.join('  ')} | ${gols.toFixed(2)} gols | leiloes ${n.length}, vendidos ${n.filter((x) => x.comprador).length} | elenco ${(l.clubes.reduce((s, c) => s + c.jogadores.length, 0) / 32).toFixed(1)} | vermelho ${l.clubes.filter((c) => c.caixa < 0).length} | humanos ${humanos(l).map((c) => `${c.divisao}a ${(c.caixa / 1e6).toFixed(1)}M`).join(', ')}`)
  }
  const m = media(l.clubes.flatMap((c) => c.jogadores))
  t.diagnostic(`demissoes em 5 temporadas: ${quedas}`)
  assert.ok(m > 14 && m < 38, `forca media depois de 5 temporadas: ${m}`)
})

test('classificacao fecha com os resultados', () => {
  let l = ligaCom()
  for (let i = 0; i < 18; i++) l = jogarRodada(l, nada, `c${i}`).liga
  for (const d of [1, 2, 3, 4]) {
    const t = classificacao(l, d)
    assert.ok(t.every((x) => x.jogos === 14 && x.v + x.e + x.d === 14))
    assert.equal(t.reduce((s, x) => s + x.gp - x.gc, 0), 0)
    for (let i = 1; i < t.length; i++) assert.ok(t[i - 1].pontos >= t[i].pontos)
  }
})

test('leilao: o maior lance leva, o dinheiro troca de maos e ninguem gasta o que nao tem', () => {
  let l = ligaCom()
  const [a, b, c] = humanos(l), alvo = a.jogadores.find((j) => !a.escalacao.includes(j.id) && j.pos !== 'G')!
  agir(l, a.id, { tipo: 'leiloar', jogador: alvo.id, minimo: 1000 })
  // na janela em que foi posto a venda, ainda nao aceita lance
  assert.throws(() => conferirOrdens(l, b.id, ordensDe(l, b.id, { lances: [{ jogador: alvo.id, valor: 5000 }] })), Recusa)
  l = jogarRodada(l, nada, 'l1').liga
  // ricos o bastante para ninguem do computador cobrir
  for (const x of [b, c]) clubeDe(l, x.id).caixa = 90_000_000
  const ordens = new Map([[b.id, ordensDe(l, b.id, { lances: [{ jogador: alvo.id, valor: 80_000_000 }] })], [c.id, ordensDe(l, c.id, { lances: [{ jogador: alvo.id, valor: 95_000_000 }] })]])
  const r = jogarRodada(l, ordens, 'l2'), res = r.relatorio.negocios.find((x) => x.jogador === alvo.nome && x.vendedor === a.id)!
  assert.equal(res.comprador, b.id, 'o lance sem fundos cai e o seguinte leva')
  assert.ok(clubeDe(r.liga, b.id).jogadores.some((j) => j.id === alvo.id) && !clubeDe(r.liga, a.id).jogadores.some((j) => j.id === alvo.id))
  assert.equal(clubeDe(r.liga, b.id).extrato.find((x) => x.tipo === 'compra')!.valor, -clubeDe(r.liga, a.id).extrato.find((x) => x.tipo === 'venda')!.valor)
  assert.throws(() => agir(r.liga, b.id, { tipo: 'leiloar', jogador: alvo.id, minimo: 0 }), /só pode ser vendido na próxima/)
})

test('compra direta: paga o preco pedido e, na disputa, leva quem oferece mais', () => {
  const l = ligaCom(), [a, b] = humanos(l)
  for (const x of [a, b]) x.caixa = 500_000_000
  const vende = l.clubes.find((c) => !c.humano && c.jogadores.some((j) => precoPedido(l.inflacao, c, a, j) > 0))!
  const j = vende.jogadores.find((x) => precoPedido(l.inflacao, vende, a, x) > 0)!, preco = lanceMinimo(l, a, vende, j)!
  assert.throws(() => conferirOrdens(l, a.id, ordensDe(l, a.id, { lances: [{ jogador: j.id, valor: preco - 1 }] })), /Lance por/)
  assert.throws(() => conferirOrdens(l, a.id, ordensDe(l, a.id, { lances: [{ jogador: b.jogadores[3].id, valor: 9e8 }] })), /não está à venda/)
  const o = (id: number, valor: number): [number, Ordens] => [id, conferirOrdens(l, id, ordensDe(l, id, { lances: [{ jogador: j.id, valor }] }))]
  const r = jogarRodada(l, new Map([o(a.id, preco), o(b.id, preco + 1000)]), 'd')
  assert.ok(clubeDe(r.liga, b.id).jogadores.some((x) => x.id === j.id))
  assert.equal(r.relatorio.negocios.find((x) => x.jogador === j.nome)!.leilao, false)
})

test('pedido de aumento: aceito por padrao; recusado, vai a leilao', () => {
  const l = ligaCom(), a = humanos(l)[0], j = a.jogadores.find((x) => x.pos === 'M')!
  a.pedido = { jogador: j.id, salario: j.salario + 5000 }
  const sim = jogarRodada(l, nada, 'p').liga, nao = jogarRodada(l, new Map([[a.id, ordensDe(l, a.id, { recusarAumento: true })]]), 'p').liga
  assert.equal(clubeDe(sim, a.id).jogadores.find((x) => x.id === j.id)!.salario, j.salario + 5000)
  assert.deepEqual(nao.leiloes.filter((x) => x.jogador === j.id), [{ jogador: j.id, clube: a.id, minimo: 0, turno: 1 }])
})

test('ordens invalidas sao recusadas', () => {
  for (const v of VERSOES) {
    const l = ligaCom(8, v), [a, b] = humanos(l)
    const ruim = (extra: object, motivo: RegExp) => assert.throws(() => conferirOrdens(l, a.id, { ...ordensDe(l, a.id), ...extra }), (e: Error) => e instanceof Recusa && motivo.test(e.message))
    conferirOrdens(l, a.id, ordensDe(l, a.id))
    ruim({ escalacao: a.escalacao.slice(1) }, /11 jogadores/)
    ruim({ escalacao: [...a.escalacao.slice(1), b.escalacao[5]] }, /não é do seu elenco/)
    ruim({ escalacao: Array(11).fill(a.escalacao[0]) }, /diferentes/)
    ruim({ reservas: [a.escalacao[3]] }, /no time e no banco/)
    ruim({ reservas: a.jogadores.filter((j) => !a.escalacao.includes(j.id)).map((j) => j.id).concat(b.escalacao) }, /O banco tem/)
    ruim({ trocas: [{ minuto: 60, se: 'sempre', sai: a.escalacao[1], entra: b.escalacao[1] }] }, /não está no banco/)
    ruim({ lances: [{ jogador: 999999, valor: 10 }] }, /não está à venda/)
    ruim({ batedor: b.escalacao[2] }, /não é do seu elenco/)
    assert.throws(() => conferirOrdens(l, a.id, null), Recusa)
    assert.throws(() => conferirOrdens(l, a.id, { escalacao: 'x' }), Recusa)
    if (v === 'melhorada') { ruim({ ingresso: 0 }, /Ingresso/); ruim({ ingresso: 300.01 }, /Ingresso/); ruim({ ingresso: NaN }, /Ingresso/); ruim({ ingresso: '100' }, /Ingresso/); assert.equal(conferirOrdens(l, a.id, ordensDe(l, a.id, { ingresso: 120.5 })).ingresso, 120.5) } else assert.equal(conferirOrdens(l, a.id, ordensDe(l, a.id, { ingresso: 300 })).ingresso, 100, 'na original o ingresso e tabelado')
    a.jogadores.find((j) => j.id === a.escalacao[4])!.suspenso = 1
    ruim({}, /suspenso/)
  }
})

test('quem nao manda ordens segue no comando: joga com o time de antes, quantas rodadas forem', () => {
  let l = ligaCom(2)
  const id = humanos(l)[0].id, amigo = humanos(l)[0].amigo
  for (let i = 0; i < 6; i++) {
    const antes = clubeDe(l, id), trocas = antes.trocas, titulares = antes.escalacao.filter((x) => antes.jogadores.some((j) => j.id === x && disponivel(j)))
    const r = jogarRodada(l, nada, `s${i}`)
    assert.ok(!r.relatorio.noticias.some((n) => n.includes('sumiu')))
    const c = clubeDe(r.liga, id)
    if (c.amigo !== amigo) break // pode ter sido demitido
    assert.ok(titulares.every((x) => c.escalacao.includes(x)), 'so sai quem nao pode jogar')
    assert.deepEqual(c.trocas, trocas)
    l = r.liga
  }
})

test('acoes imediatas respeitam caixa, banco e elenco minimo', () => {
  const l = ligaCom(), c = humanos(l)[0]
  c.caixa = 0
  assert.throws(() => agir(l, c.id, { tipo: 'ampliar' }), /Falta caixa/)
  agir(l, c.id, { tipo: 'emprestimo', valor: 500_000 })
  assert.equal(c.caixa, 500_000)
  assert.throws(() => agir(l, c.id, { tipo: 'emprestimo', valor: 90_000_000 }), /no máximo/)
  agir(l, c.id, { tipo: 'pagar', valor: 500_000 })
  assert.deepEqual([c.caixa, c.divida], [0, 0])
  let vendidos = 0
  for (const j of c.jogadores) try { agir(l, c.id, { tipo: 'leiloar', jogador: j.id, minimo: 0 }); vendidos++ } catch (e) { assert.ok(e instanceof Recusa) }
  assert.ok(vendidos > 0 && c.jogadores.length - vendidos >= 11)
  for (const valor of [-5, NaN, 1.5]) assert.throws(() => agir(l, c.id, { tipo: 'emprestimo', valor }), Recusa)
})

test('ingresso: caro esvazia, barato enche ate o limite', () => {
  const l = ligaCom(), [a, b] = l.clubes.slice(0, 2), p = (r: number) => publicoDe(a, b, false, r)
  assert.ok(p(50) >= p(100) && p(100) > p(200) && p(200) > p(300))
  assert.ok(p(50) <= a.estadio * 5000)
  assert.ok(salarioPedido(2, 1, a.jogadores[0]) > salarioPedido(2, 0.5, a.jogadores[0]))
})

test('publico: o de durante o jogo e o do fim sao o mesmo', () => {
  for (const v of VERSOES) {
    const l = ligaCom(3, v), r = comecarRodada(l, nada, 'pub'), durante = r.jogos.map((j) => publicoDoJogo(r.liga, j, r.semente))
    for (const j of r.jogos) jogarInteiro(r.liga, j)
    assert.deepEqual(terminarRodada(r).relatorio.jogos.map((j) => j.publico), durante)
    assert.ok(new Set(durante).size > 4 && r.jogos.every((j, i) => durante[i] <= clubeDe(r.liga, j.casa).estadio * 5000))
  }
})

test('ingresso com centavos: todo centavo muda o preco, e o preco digitado volta igual', () => {
  assert.equal(precoIngresso(6, 100), 6); assert.equal(precoIngresso(6, 95), 5.7)
  for (const tabela of [2, 6, 14, 48, 250]) for (let c = tabela * 50; c <= tabela * 300; c++) assert.equal(precoIngresso(tabela, razaoDoPreco(tabela, c / 100)), c / 100)
  const l = ligaCom(), casa = l.calendario[0].jogos.map((j) => clubeDe(l, j.casa)).find((c) => c.humano)!
  const r = jogarRodada(l, new Map([[casa.id, conferirOrdens(l, casa.id, ordensDe(l, casa.id, { ingresso: 93.37 }))]]), 'i')
  assert.ok(Number.isInteger(r.relatorio.jogos.find((j) => j.casa === casa.id)!.renda) && Number.isInteger(clubeDe(r.liga, casa.id).caixa), 'o caixa segue em reais inteiros')
})

test('historico: cada demissao e cada mudanca de clube ficam guardadas', () => {
  let l = ligaCom(1), quedas = 0
  delete l.dancas // liga de antes do historico
  while (l.temporada === 1) {
    const r = jogarRodada(l, nada, `h${l.turno}`)
    l = r.liga
    for (const n of r.relatorio.noticias.filter((x) => x.includes(' demite '))) { quedas++; assert.ok(l.dancas!.some((d) => d.texto === n && d.rodada === r.relatorio.nome)) }
  }
  assert.ok(quedas >= 3, `os clubes do computador tambem demitem: ${quedas} em uma temporada`)
  assert.ok(l.dancas!.length >= quedas)
})

test('historico: o minimo do leilao e o preco pedido ficam guardados', () => {
  let l = ligaCom()
  const [a, b] = humanos(l), alvo = a.jogadores.find((j) => !a.escalacao.includes(j.id) && j.pos !== 'G')!
  agir(l, a.id, { tipo: 'leiloar', jogador: alvo.id, minimo: 7000 })
  l = jogarRodada(l, nada, 'm1').liga
  clubeDe(l, b.id).caixa = 500_000_000
  const eu = clubeDe(l, b.id), vende = l.clubes.find((c) => !c.humano && c.jogadores.some((j) => lanceMinimo(l, eu, c, j) && !l.leiloes.some((x) => x.jogador === j.id)))!
  const j = vende.jogadores.find((x) => lanceMinimo(l, eu, vende, x) && !l.leiloes.some((k) => k.jogador === x.id))!, preco = lanceMinimo(l, eu, vende, j)!
  const { negocios } = jogarRodada(l, new Map([[b.id, conferirOrdens(l, b.id, ordensDe(l, b.id, { lances: [{ jogador: j.id, valor: preco + 500 }] }))]]), 'm2').relatorio
  const leilao = negocios.find((n) => n.jogador === alvo.nome && n.vendedor === a.id)!, direta = negocios.find((n) => n.jogador === j.nome && n.vendedor === vende.id)!
  assert.deepEqual([leilao.leilao, leilao.minimo], [true, 7000])
  assert.deepEqual([direta.leilao, direta.minimo, direta.valor], [false, preco, preco + 500])
})

test('melhorada: vencer faz bem, perder faz mal, descansar ajuda, e bons companheiros puxam', () => {
  for (const dif of [-30, -8, 0, 8, 30]) assert.ok(efeitoDoJogo(1, dif) > 0 && efeitoDoJogo(-1, dif) < 0 && efeitoDoJogo(0, dif) < efeitoDoJogo(1, dif), `com ${dif} de vantagem`)
  assert.ok(efeitoDoJogo(1, -8) > efeitoDoJogo(1, 0) && efeitoDoJogo(1, 0) > efeitoDoJogo(1, 8), 'a zebra rende mais')
  // um elenco parado em 20, e um jogador posto a prova nele
  const base = ligaCom(1).clubes[10].jogadores, alvo = base.find((j) => j.pos === 'A')!
  const muda = (forca: number, op: { jogou?: boolean; saldo?: number; craque?: boolean; daPosicao?: number } = {}) => {
    const { jogou = true, saldo = 0, craque = false, daPosicao = 20 } = op, s = new Sorteio(JSON.stringify([forca, op])), n = 4000
    let soma = 0, mudou = 0
    for (let i = 0; i < n; i++) {
      const e = base.map((j) => (j.id === alvo.id ? { ...j, forca, craque } : { ...j, craque: false, forca: j.pos === 'A' ? daPosicao : 20 }))
      evoluir(e, { jogaram: new Set(jogou ? [alvo.id] : []), saldo, dif: 0 }, s)
      const d = e.find((j) => j.id === alvo.id)!.forca - forca
      assert.ok(Math.abs(d) <= 2)
      soma += d; mudou += Number(d !== 0)
    }
    return { media: soma / n, mudou: mudou / n }
  }
  assert.ok(muda(20, { saldo: 1 }).media > 0.2 && muda(20, { saldo: -1 }).media < -0.4)
  assert.ok(muda(20, { jogou: false }).media > 0.08, 'descansar melhora')
  assert.ok(muda(20, { jogou: false, daPosicao: 25 }).media > muda(20, { jogou: false, daPosicao: 15 }).media + 0.2, 'companheiros')
  assert.ok(muda(20).mudou < 0.25, 'sem motivo, a forca muda pouco')
  // o veterano sofre mais jogando do que parado; a promessa e o craque crescem, e mais jogando
  assert.ok(muda(30).media < muda(20).media - 0.3 && muda(30, { jogou: false }).media > muda(30).media + 0.3)
  assert.ok(muda(10, { saldo: 1 }).media > muda(20, { saldo: 1 }).media + 0.2 && muda(10, { saldo: 1 }).media > muda(10, { jogou: false }).media)
  assert.ok(muda(20, { craque: true, saldo: 1 }).media > muda(20, { saldo: 1 }).media + 0.1 && muda(20, { craque: true, jogou: false }).media > muda(20, { jogou: false }).media)
  assert.ok(muda(20, { craque: true, saldo: -1 }).media > muda(20, { saldo: -1 }).media / 2, 'o craque cai menos')
  assert.equal(puxao([{ ...alvo, forca: 10 }, { ...base.find((j) => j.pos === 'A' && j !== alvo)!, forca: 40 }], { ...alvo, forca: 10 }), AJUSTE.companheirosMax)
})

test('melhorada: o lider nao dispara', (t) => {
  const campeao: number[] = [], ultimo: number[] = []
  for (let k = 0; k < 6; k++) {
    let l = ligaCom(1, 'melhorada', `lider${k}`)
    const antes = new Map(l.clubes.map((c) => [c.id, media(c.jogadores)]))
    for (let i = 0; i < 18; i++) l = jogarRodada(l, nada, `${k}-${i}`).liga
    for (const d of [1, 2, 3, 4]) { const c = classificacao(l, d); for (const [x, onde] of [[c[0], campeao], [c[7], ultimo]] as const) onde.push(media(clubeDe(l, x.clube).jogadores) - antes.get(x.clube)!) }
  }
  const m = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length
  t.diagnostic(`na temporada, o campeao muda ${m(campeao).toFixed(1)} de forca e o ultimo ${m(ultimo).toFixed(1)} (antes desta regra: +2,6 e -2,3)`)
  assert.ok(m(campeao) - m(ultimo) < 3.5)
})

test('o relatorio conta quem mudou de forca no clube dos amigos', () => {
  for (const v of VERSOES) {
    const l = ligaCom(1, v), c = humanos(l)[0], r = jogarRodada(l, nada, 'f')
    assert.ok(r.relatorio.forcas!.length > 0 && r.relatorio.forcas!.every((f) => f.clube === c.id && f.de !== f.para))
  }
})

test('demissao: cai quem vai mal, e ninguem fica fora do jogo', () => {
  for (const v of VERSOES) {
    const l = ligaCom(2, v), c = humanos(l)[0], eu = c.amigo!
    // antes de 10 jogos ninguem cai
    Object.assign(c, { moral: 0.01, divida: 0, caixa: -900 }); c.carreira.jogos = 3
    const perde = (x: Liga) => { for (let i = 0; ; i++) { const r = jogarRodada(x, nada, `d${i}`), j = r.relatorio.jogos.find((k) => k.casa === c.id || k.fora === c.id)!, [a, b] = j.gols; if (j.casa === c.id ? a < b : b < a) return r } }
    assert.ok(clubeDoAmigo(perde(l).liga, eu))
    c.carreira.jogos = 12
    const r = perde(l)
    assert.ok(r.relatorio.noticias.some((n) => n.includes(`${c.nome} demite ${c.tecnico}`)), r.relatorio.noticias.join())
    const novo = clubeDe(r.liga, c.id)
    assert.ok(!novo.humano && novo.moral === 1 && novo.caixa >= 0)
    conferir(r.liga)
    const a = r.liga.amigos[eu]
    assert.ok(!clubeDoAmigo(r.liga, eu) && a.propostas.length === 3)
    // aceita um convite: assume na hora; o tecnico de la fica livre
    const escolhido = structuredClone(r.liga), alvo = a.propostas[1], livres = escolhido.livres.length
    assert.match(aceitarProposta(escolhido, eu, alvo), /novo técnico/)
    assert.equal(clubeDoAmigo(escolhido, eu)!.id, alvo)
    assert.equal(escolhido.livres.length, livres + 1)
    assert.throws(() => aceitarProposta(escolhido, eu, a.propostas[0]), Recusa)
    assert.throws(() => aceitarProposta(r.liga, eu, 999), Recusa)
    // nao respondeu: no prazo assume o primeiro convite e ja joga
    const depois = jogarRodada(r.liga, nada, 'x')
    assert.equal(depois.liga.clubes.filter((k) => k.amigo === eu).length, 1)
    assert.ok(depois.relatorio.noticias.some((n) => n.includes('não respondeu aos convites')))
  }
})

test('convite para subir: quem esta em alta e chamado por um clube maior, e so vai se quiser', () => {
  for (let i = 0; i < 60; i++) {
    const l = ligaCom(1, 'melhorada', `sobe${i}`), eu = humanos(l)[0]
    eu.moral = 2
    // um clube da 3a divisao de 11 a 19 mais forte, em crise
    const grande = l.clubes.find((c) => c.divisao === 3 && redondo(media(c.jogadores)) - redondo(media(eu.jogadores)) === 13)
    if (!grande) continue
    grande.moral = 0.01; grande.carreira.jogos = 20
    const r = jogarRodada(l, nada, `k${i}`)
    if (!r.liga.amigos[0].propostas.includes(grande.id)) continue
    assert.equal(clubeDoAmigo(r.liga, 0)!.id, eu.id, 'ninguem e levado sem aceitar')
    const antigo = clubeDe(r.liga, eu.id), substituto = clubeDe(r.liga, grande.id).tecnico
    aceitarProposta(r.liga, 0, grande.id)
    assert.equal(clubeDoAmigo(r.liga, 0)!.id, grande.id)
    assert.deepEqual([antigo.humano, antigo.tecnico], [false, substituto], 'os dois trocam de lugar')
    return
  }
  assert.fail('nenhum convite em 60 ligas')
})
