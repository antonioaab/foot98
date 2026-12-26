import { test } from 'node:test'
import assert from 'node:assert/strict'
import { andar, golsMerecidos, jogarInteiro, montar, type Partida, relatorioDe, relogio, resolver, trocarAgora } from '../motor/partida.ts'
import { bancoPadrao, escalar, FORMACOES } from '../motor/elenco.ts'
import { REGRAS, type ChaveRegras } from '../motor/regras.ts'
import type { Clube, Juiz } from '../motor/tipos.ts'
import { simpatia } from '../motor/juizes.ts'
import { jogar, ligaCom, VERSOES } from './ajuda.ts'

const op = { neutro: false, mataMata: false, divisao: 1 }

/** Um time de laboratorio: todos iguais, com gente de sobra para qualquer formacao. */
function laboratorio(forca: number, f: [number, number, number]): Clube {
  const base = structuredClone(ligaCom().clubes[24])
  let id = 1
  base.jogadores = (['G', 'D', 'M', 'A'] as const).flatMap((pos) => Array.from({ length: 7 }, () => ({ ...base.jogadores[0], id: id++, nome: `J${id}`, pos, forca, pais: base.pais, craque: false, conduta: 2, fragil: 5, nota: 5, suspenso: 0, lesionado: 0 })))
  base.escalacao = escalar(base.jogadores, f)!
  base.reservas = bancoPadrao(base.jogadores, base.escalacao, 7)
  return base
}

function serie(v: ChaveRegras, a: Clube, b: Clube, n: number, semente: string, neutro = false) {
  const r = { gols: 0, v: 0, e: 0, d: 0, pontos: 0, maior: 0, amarelo: 0, vermelho: 0, lesao: 0 }
  for (let i = 0; i < n; i++) {
    const j = jogar(a, b, v, semente, { ...op, neutro })
    const [x, y] = j.gols
    r.gols += x + y; r.maior = Math.max(r.maior, x, y)
    if (x > y) r.v++; else if (x === y) r.e++; else r.d++
    for (const e of j.eventos) if (e.tipo === 'amarelo' || e.tipo === 'vermelho' || e.tipo === 'lesao') r[e.tipo]++
  }
  r.pontos = (r.v * 3 + r.e) / n
  return r
}
const pct = (x: number, n: number) => `${((x * 100) / n).toFixed(0)}%`

for (const v of VERSOES) test(`${v}: jogo parelho tem cara de futebol`, (t) => {
  const cs = ligaCom(8, v).clubes
  for (const d of [1, 2, 3, 4]) {
    const [a, b] = cs.filter((c) => c.divisao === d).slice(3, 5), n = 2000, r = serie(v, a, b, n, `parelho${d}`)
    t.diagnostic(`${d}a divisao: ${(r.gols / n).toFixed(2)} gols, casa ${pct(r.v, n)} empate ${pct(r.e, n)} fora ${pct(r.d, n)}, amarelos ${(r.amarelo / n).toFixed(1)}, vermelhos ${(r.vermelho / n).toFixed(2)}, lesoes ${(r.lesao / n).toFixed(2)}, maior ${r.maior}`)
    assert.ok(r.gols / n > 1.5 && r.gols / n < 4, `gols por jogo: ${r.gols / n}`)
    assert.ok(r.maior <= 12)
    assert.equal(r.amarelo > 0, REGRAS[v].amarelos > 0)
  }
  const igual = laboratorio(25, [4, 4, 2]), m = serie(v, igual, igual, 4000, 'mando')
  t.diagnostic(`times identicos: casa ${pct(m.v, 4000)} empate ${pct(m.e, 4000)} fora ${pct(m.d, 4000)}`)
  assert.ok(m.v > m.d * 1.1, 'o mandante leva vantagem')
})

test('melhorada: forca vence, mas a zebra existe, tambem na 4a divisao', (t) => {
  for (const [x, y] of [[27, 20], [11, 5], [47, 40]]) {
    const r = serie('melhorada', laboratorio(x, [4, 4, 2]), laboratorio(y, [4, 4, 2]), 3000, 'zebra', true)
    t.diagnostic(`forca ${x} x ${y}, campo neutro: vence ${pct(r.v, 3000)}, perde ${pct(r.d, 3000)}`)
    assert.ok(r.v / 3000 > 0.42 && r.v / 3000 < 0.85 && r.d / 3000 > 0.05)
  }
})

test('formacoes: na melhorada nenhuma domina', (t) => {
  for (const v of VERSOES) {
    const fs = FORMACOES.filter((f) => f[2] >= REGRAS[v].minimoAtaque)
    const pontos = fs.map((f) => ({ f: f.join('-'), p: fs.reduce((p, g) => p + serie(v, laboratorio(25, f), laboratorio(25, g), 300, `${f}x${g}`, true).pontos, 0) / fs.length })).sort((a, b) => b.p - a.p)
    t.diagnostic(`${v}: ${pontos.map((x) => `${x.f} ${x.p.toFixed(2)}`).join(' | ')}`)
    if (v === 'melhorada') assert.ok(pontos[0].p - pontos.at(-1)!.p < 0.55 && pontos[0].f !== '5-0-5')
  }
})

test('juiz: quem ele prefere ganha mais, sem decidir o campeonato', (t) => {
  for (const v of VERSOES) {
    const a = laboratorio(25, [4, 4, 2]), b = { ...laboratorio(25, [4, 4, 2]), nome: 'ZA' }, n = 6000
    // o de quem gosta 10 de um time e 0 do outro, e o contrario
    const achar = (x: Clube, y: Clube) => { for (let k = 0; ; k++) { const j = { nome: String.fromCharCode(65 + (k % 60), 65 + Math.floor(k / 60)), pais: a.pais }; if (simpatia(j, x) >= 8 && simpatia(j, y) <= 2) return j } }
    a.nome = 'AE'
    const conta = (juiz: Juiz) => { const r = { p: 0, v: 0, verm: 0, pen: 0 }; for (let i = 0; i < n; i++) { const j = jogar(a, b, v, 'juiz', { ...op, neutro: true, juiz }), [x, y] = j.gols; r.p += x > y ? 3 : x === y ? 1 : 0; r.v += Number(x > y); for (const e of j.eventos) if (e.lado === 0) { if (e.tipo === 'vermelho') r.verm++; if (e.tipo.startsWith('penalti')) r.pen++ } } return r }
    const amigo = conta(achar(a, b)), rival = conta(achar(b, a))
    t.diagnostic(`${v}: com o juiz amigo vence ${pct(amigo.v, n)}, com o rival ${pct(rival.v, n)}; penaltis ${(amigo.pen / n).toFixed(2)} e ${(rival.pen / n).toFixed(2)}, vermelhos ${(amigo.verm / n).toFixed(3)} e ${(rival.verm / n).toFixed(3)}`)
    assert.ok(amigo.pen > rival.pen * 1.3 && amigo.verm < rival.verm && amigo.p > rival.p)
    assert.ok(amigo.v - rival.v < n * 0.15)
  }
})

test('original: a conta dos gols merecidos', () => {
  // conferida a mao: relativa = 5/9 + 2*9/17 + 11/27 e ln(1 + 4*4/(3+4+2+1))
  const x = { G: 1, D: 4, M: 4, A: 2 }
  const relativa = 5 / 9 + (2 * 9) / 17 + 11 / (11 + 14 + 1)
  assert.ok(Math.abs(golsMerecidos(x, { G: 1, D: 4, M: 4, A: 2 }, 2) - Math.log(1 + 16 / 10) * relativa) < 1e-9)
  assert.equal(golsMerecidos({ G: 9, D: 9, M: 0, A: 0 }, x, 1), 0, 'sem meio e sem ataque nao merece gol')
  assert.ok(golsMerecidos(x, x, 2) > golsMerecidos(x, x, 0.5), 'moral ajuda')
})

test('trocas: obedecem minuto, placar e o limite de cada versao', () => {
  for (const v of VERSOES) {
    const a = laboratorio(25, [4, 4, 2]), b = laboratorio(25, [4, 4, 2])
    const linha = a.reservas.filter((id) => a.jogadores.find((j) => j.id === id)!.pos !== 'G')
    const nome = (id: number) => a.jogadores.find((j) => j.id === id)!.nome
    let feitas = 0, maximo = 0
    for (let i = 0; i < 300; i++) {
      a.trocas = [{ minuto: 60, se: 'perdendo', sai: a.escalacao[10], entra: linha[0] }, ...linha.slice(1).map((entra, k) => ({ minuto: 70, se: 'sempre' as const, sai: a.escalacao[k + 1], entra }))]
      const ev = jogar(a, b, v, 'trocas', op).eventos
      maximo = Math.max(maximo, ev.filter((e) => e.tipo === 'troca' && e.lado === 0).length)
      const troca = ev.find((e) => e.tipo === 'troca' && e.lado === 0 && e.jogador === nome(a.escalacao[10]) && e.outro === nome(linha[0]))
      if (!troca || ev.some((e) => e.tipo === 'lesao' && e.jogador === nome(a.escalacao[10]))) continue
      feitas++
      const placar = (l: number) => ev.filter((e) => e.lado === l && e.minuto < troca.minuto).reduce((n, e) => n + (e.tipo === 'gol' || e.tipo === 'penalti-gol' ? 1 : e.tipo === 'anulado' ? -1 : 0), 0)
      assert.ok(troca.minuto >= 60 && placar(0) < placar(1), 'so troca perdendo')
    }
    assert.ok(feitas > 30)
    assert.equal(maximo, REGRAS[v].trocas)
  }
})

test('mata-mata sempre tem vencedor; so a original tem prorrogacao', () => {
  for (const v of VERSOES) {
    const [a, b] = ligaCom(8, v).clubes.slice(24)
    let nosPenaltis = 0, prorrogacoes = 0
    for (let i = 0; i < 600; i++) {
      const r = jogar(a, b, v, 'copa', { ...op, mataMata: true })
      if (r.minutos === 120) prorrogacoes++
      if (r.gols[0] === r.gols[1]) { nosPenaltis++; assert.notEqual(r.penaltis![0], r.penaltis![1]) } else assert.equal(r.penaltis, undefined)
      const soma = r.eventos.reduce((n, e) => n + (e.tipo === 'gol' || e.tipo === 'penalti-gol' ? 1 : e.tipo === 'anulado' ? -1 : 0), 0)
      assert.equal(soma, r.gols[0] + r.gols[1], 'os lances contam o placar')
    }
    assert.ok(nosPenaltis > 30)
    assert.equal(prorrogacoes > 0, v === 'original')
  }
})

test('gravar e continuar a cada minuto da o mesmo jogo', () => {
  for (const v of VERSOES) for (let i = 0; i < 40; i++) {
    const [a, b] = ligaCom(8, v).clubes.slice(24), liga = { clubes: [a, b] }, novo = () => montar(a, b, v, `g${i}`, { ...op, mataMata: true })
    let e: Partida = novo()
    while (!e.acabou) { e = JSON.parse(JSON.stringify(e)); if (e.parada) resolver(liga, e); else andar(liga, e) }
    assert.deepEqual(relatorioDe(e), relatorioDe(jogarInteiro(liga, novo())))
  }
})

test('relogio: o tempo parado aparece como acrescimo', () => {
  assert.deepEqual(relogio(30, 0), { minuto: 30 })
  assert.deepEqual(relogio(30, 2.9), { minuto: 32 })
  assert.deepEqual(relogio(44, 3), { minuto: 45, extra: 2 })
  assert.deepEqual(relogio(46, 0), { minuto: 46 })
  assert.deepEqual(relogio(90, 4), { minuto: 90, extra: 4 })
  assert.deepEqual(relogio(120, 1), { minuto: 120, extra: 1 })
})

/** Anda ate uma parada do tipo pedido no lado 0. */
function ate(tipo: string, v: ChaveRegras, preparar: (a: Clube) => void = () => {}) {
  for (let i = 0; i < 5000; i++) {
    const a = laboratorio(25, [4, 4, 2]), b = { ...laboratorio(25, [4, 4, 2]), id: 9999 }, liga = { clubes: [a, b] }
    preparar(a)
    const e = montar(a, b, v, `${tipo}${v}${i}`, op)
    while (!e.acabou) { andar(liga, e); if (e.parada) { if (e.parada.tipo === tipo && e.parada.lado === 0) return { a, liga, e }; resolver(liga, e) } }
  }
  return assert.fail(`nunca houve ${tipo}`)
}

test('na parada vale a decisao do tecnico; sem ela, o programado; sem os dois, o obvio', () => {
  for (const v of VERSOES) {
    // lesao, com decisao
    let { a, liga, e } = ate('lesao', v)
    const ferido = e.parada!.jogador!, [x, y] = e.lados[0].banco.filter((id) => a.jogadores.find((j) => j.id === id)!.pos !== 'G')
    const emCampo = (x: Partida) => x.lados[0].campo.length
    assert.equal(emCampo(e), 10)
    const copia = structuredClone(e)
    resolver(liga, e, { 0: { trocas: [{ sai: ferido, entra: y }] } })
    assert.ok(e.lados[0].campo.includes(y) && emCampo(e) === 11 && e.lados[0].usadas === 1)
    // so o programado: "se ele se machucar, entra x"
    copia.lados[0].trocas = [{ minuto: 1, se: 'lesao', sai: ferido, entra: x }]
    const semPlano = structuredClone(copia)
    resolver(liga, copia)
    assert.ok(copia.lados[0].campo.includes(x) && !copia.lados[0].campo.includes(y))
    // sem nada: entra alguem assim mesmo
    semPlano.lados[0].trocas = []
    resolver(liga, semPlano)
    assert.equal(semPlano.lados[0].campo.length, 11)
    // a vaga do ferido so serve uma vez
    assert.match(trocarAgora(liga, e, 0, ferido, x)!, /não dá mais/)

    // penalti: bate quem o tecnico mandou
    ;({ a, liga, e } = ate('penalti', v))
    const bate = e.lados[0].campo[4]
    resolver(liga, e, { 0: { trocas: [], batedor: bate } })
    const lance = e.eventos.at(-1)!
    assert.ok(lance.tipo.startsWith('penalti-') && lance.jogador === a.jogadores.find((j) => j.id === bate)!.nome)

    // expulsao: a instrucao programada entra; e quem saiu nao volta
    ;({ a, liga, e } = ate('expulsao', v, (c) => { const l = c.reservas.filter((id) => c.jogadores.find((j) => j.id === id)!.pos !== 'G'); c.trocas = c.escalacao.slice(1, 4).map((sai) => ({ minuto: 1, se: 'expulsao', sai, entra: l[0] })) }))
    const fora = e.parada!.jogador!, antes = e.lados[0].usadas
    resolver(liga, e)
    assert.ok(!e.lados[0].campo.includes(fora) && e.lados[0].usadas > antes)
    assert.ok(e.lados[0].campo.some((id) => a.jogadores.find((j) => j.id === id)!.pos === 'G'), 'sempre ha goleiro')
    assert.ok(trocarAgora(liga, e, 0, fora, e.lados[0].banco[0]), 'expulso nao da lugar a ninguem')
  }
})
