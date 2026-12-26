import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { Banco } from '../servidor/banco.ts'
import { Salas, type Visao } from '../servidor/salas.ts'
import { Contas } from '../servidor/contas.ts'
import type { VistaAoVivo } from '../servidor/aovivo.ts'
import { Convites } from '../servidor/convites.ts'
import { criarServidor } from '../servidor/http.ts'
import { Medicao } from '../servidor/medicao.ts'
import { numeros } from '../servidor/numeros.ts'
import { bancoPadrao, consertar } from '../motor/elenco.ts'

let agora = Date.parse('2026-12-24T12:00:00-03:00')
const relogio = () => agora
const cartas: { para: string; assunto: string; texto: string }[] = []
const correio = { enviar: async (para: string, assunto: string, texto: string) => { cartas.push({ para, assunto, texto }) } }
const pasta = mkdtempSync(join(tmpdir(), 'foot98-medicao-')), arquivo = join(pasta, 'foot98.db')
const banco = new Banco(arquivo)
const contas = new Contas(banco, relogio), convites = new Convites(banco, 'https://liga.exemplo', correio, relogio), salas = new Salas(banco, convites, null, relogio)
const medicao = new Medicao(banco, relogio)
const servidor = criarServidor({ salas, contas, convites, correio, seguro: false, proxy: true, medicao }, '/nao/existe').listen(0, '127.0.0.1')
await new Promise((r) => servidor.once('listening', r))
const base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/api`
/** Outra conexao, para olhar o banco por fora. */
const fora = new DatabaseSync(arquivo)
after(() => { servidor.close(); servidor.closeAllConnections(); fora.close(); banco.fechar(); rmSync(pasta, { recursive: true }) })

let visita = 0
function navegador() {
  let biscoito = ''
  const ip = `10.1.0.${++visita}`
  return async (metodo: string, caminho: string, dados?: unknown, cabecalhos: Record<string, string> = {}) => {
    const r = await fetch(base + caminho, { method: metodo, headers: { cookie: biscoito, 'x-foot98': '1', 'x-forwarded-for': ip, ...cabecalhos }, ...(metodo !== 'GET' && { body: JSON.stringify(dados ?? {}) }) })
    const novo = r.headers.get('set-cookie')
    if (novo) biscoito = novo.split(';')[0]
    return { status: r.status, v: (await r.json()) as any }
  }
}
const chaveDe = (link: string) => link.split('#')[1]
const oculta = { 'x-foot98-oculta': '1' }
const novaLiga = { nome: 'Liga da firma', agenda: { dias: [2, 5], hora: '21:00' }, regras: 'melhorada', mundo: 'BRA', epoca: '97', ritmo: { duracao: 0, parada: 60 } }
/** O time como a tela traz pronto, sem a pessoa mexer. */
const prontas = (v: Visao) => {
  const c = v.clube!, escalacao = consertar(c.jogadores, c.escalacao), reservas = c.reservas.filter((id) => !escalacao.includes(id))
  for (const id of bancoPadrao(c.jogadores, escalacao, 7)) if (reservas.length < 7 && !reservas.includes(id)) reservas.push(id)
  const noJogo = new Set([...escalacao, ...reservas])
  return { escalacao, reservas, trocas: c.trocas.filter((t) => noJogo.has(t.sai) && reservas.includes(t.entra)), batedor: c.batedor, ingresso: c.ingresso, lances: [], recusarAumento: false }
}

interface Linha { nome: string; conta_id: number | null; codigo: string | null; turno: number | null; dados: string | null }
const eventos = (nome?: string) => fora.prepare('SELECT nome, conta_id, codigo, turno, dados FROM eventos WHERE ? IS NULL OR nome = ? ORDER BY id').all(nome ?? null, nome ?? null) as unknown as Linha[]
const dados = (e: Linha) => JSON.parse(e.dados!)

async function pessoa(nome: string, convite?: string) {
  const n = navegador(), email = `${nome.toLowerCase()}@exemplo.com`
  assert.equal((await n('POST', '/contas', { nome, email, senha: 'senha-de-teste', convite })).status, 200)
  const carta = cartas.findLast((x) => x.para === email && x.assunto.startsWith('Confirme'))!
  assert.equal((await n('POST', '/email/confirmar', { chave: /confirmar#([\w-]+)/.exec(carta.texto)![1] })).status, 200)
  return n
}

test('do convite ao resultado: cada passo vira um evento, sem contato de ninguem', async () => {
  const ana = await pessoa('Ana')
  await ana('GET', '/eu')
  await ana('GET', '/eu')
  await ana('GET', '/eu', undefined, oculta)
  assert.equal(eventos('visita').length, 1, 'uma por dia')
  assert.deepEqual(eventos('email_confirmado').map((e) => e.conta_id), [1])

  const { v: { codigo } } = await ana('POST', '/ligas', novaLiga), L = `/ligas/${codigo}`
  const c1 = (await ana('POST', `${L}/convites`, { nome: 'Bia', email: 'bia@exemplo.com' })).v
  const c2 = (await ana('POST', `${L}/convites`, { nome: 'Caio', celular: '51 98888-7777' })).v
  const pendentes = (await ana('GET', `${L}/convites`)).v
  await ana('POST', `${L}/convites/${pendentes[1].id}/reenviar`)
  await ana('DELETE', `${L}/convites/${pendentes[1].id}`)
  assert.equal((await navegador()('POST', '/convites/ver', { chave: chaveDe(c2.link) })).status, 400, 'cancelado nao conta como aberto')

  const visitante = navegador()
  await visitante('POST', '/convites/ver', { chave: chaveDe(c1.link) })
  await visitante('POST', '/convites/ver', { chave: chaveDe(c1.link) })
  const bia = await pessoa('Bia', chaveDe(c1.link))
  await bia('POST', '/convites/aceitar', { chave: chaveDe(c1.link) })
  await ana('POST', `${L}/comecar`)

  const convite = pendentes[0].id
  assert.deepEqual(eventos('convite_criado').map(dados), [{ convite, email: true, celular: false, enviado: true }, { convite: pendentes[1].id, email: false, celular: true, enviado: false }])
  assert.equal(eventos('convite_reenviado').length, 1)
  assert.equal(eventos('convite_cancelado').length, 1)
  assert.deepEqual(eventos('convite_aberto').map((e) => [e.codigo, dados(e).convite]), [[codigo, convite]], 'uma vez por convite')
  assert.deepEqual(eventos('convite_aceito').map((e) => [e.conta_id, dados(e).convite]), [[2, convite]])
  assert.deepEqual(['liga_criada', 'liga_comecada'].map((n) => eventos(n).map((e) => e.codigo)), [[codigo], [codigo]])

  // rodada 1: a Ana so guarda o que veio pronto, a Bia mexe; a dona adianta
  const va = (await ana('GET', L)).v as Visao, vb = (await bia('GET', L)).v as Visao, turno = va.liga!.turno
  assert.equal((await ana('PUT', `${L}/ordens`, { turno, ordens: prontas(va) })).status, 200)
  assert.equal((await bia('PUT', `${L}/ordens`, { turno, ordens: { ...prontas(vb), ingresso: vb.clube!.ingresso + 37 } })).status, 200)
  assert.equal((await bia('POST', `${L}/acao`, { turno, acao: { tipo: 'emprestimo', valor: 1000 } })).status, 200)
  assert.equal((await bia('POST', `${L}/jogar`, { turno })).status, 400, 'so a dona')
  assert.equal(eventos('rodada_adiantada').length, 0, 'o que foi recusado nao conta')
  await ana('POST', `${L}/jogar`, { turno })
  assert.deepEqual(eventos('rodada_adiantada').map((e) => [e.codigo, e.turno]), [[codigo, turno]])
  assert.deepEqual(eventos('ordens_enviadas').map((e) => dados(e)), [
    { escalacao: false, banco: false, ingresso: false, lances: 0, trocas: false, batedor: false, recusou: false },
    { escalacao: false, banco: false, ingresso: true, lances: 0, trocas: false, batedor: false, recusou: false },
  ])
  assert.deepEqual(eventos('acao').map(dados), [{ tipo: 'emprestimo' }])

  // a Ana abre o resultado; a tela escondida da Bia nao conta
  await ana('GET', `${L}/rodadas/${turno}`)
  await ana('GET', `${L}/rodadas/${turno}`)
  await bia('GET', `${L}/rodadas/${turno}`, undefined, oculta)
  assert.deepEqual(eventos('resultado_aberto').map((e) => [e.conta_id, e.turno]), [[1, turno]])

  // rodada 2: pelo prazo, sem ninguem mexer
  await ana('GET', L)
  agora = (await ana('GET', L)).v.sala.prazo + 1000
  await ana('GET', L)
  assert.equal(((await ana('GET', L)).v as Visao).liga!.turno, turno + 2)
  assert.equal(eventos('rodada_adiantada').length, 1)

  const tudo = JSON.stringify(fora.prepare('SELECT * FROM eventos').all())
  for (const segredo of ['Ana', 'Bia', 'Caio', '@', '98888', 'senha', chaveDe(c1.link)]) assert.ok(!tudo.includes(segredo), segredo)

  const r = numeros(fora, agora)
  for (const trecho of [
    'Contas criadas: 2 | 2', 'Vieram por convite: 1 de 2 (50%)', 'Criados desde a medição: 2', 'abertos: 1 de 2 (50%)', 'aceitos: 1 de 2 (50%)',
    'Jogadas: 2 | 2', 'Adiantadas pelo dono: 1 de 2 (50%)', 'Saíram no horário marcado: 1 de 2 (50%)', 'Com ordens enviadas (técnico x rodada): 2 de 4 (50%)',
    'Mexeram: 1 de 4 (25%)', 'Só guardaram, sem mudar nada: 1 de 4 (25%)', 'Ingresso: 1 de 2 (50%)', 'Abriram o resultado depois: 1 de 4 (25%)',
  ]) assert.ok(r.includes(trecho), `${trecho}\n${r}`)
  assert.ok(!/Ana|Bia|@/.test(r))
})

test('ao vivo: assistir conta uma vez por rodada, e trocas e respostas a paradas tambem', async () => {
  const ivo = await pessoa('Ivo')
  const { v: { codigo } } = await ivo('POST', '/ligas', { ...novaLiga, ritmo: { duracao: 90, parada: 120 } }), L = `/ligas/${codigo}`
  await ivo('POST', `${L}/comecar`)
  const dele = (nome: string) => eventos(nome).filter((e) => e.codigo === codigo)
  let trocas = 0, respostas = 0, rodadas = 0, turnoOculto = -1
  // a semente e sorteada: joga ate ter uma parada para responder
  while (rodadas < 60 && (!respostas || rodadas < 2)) {
    const v = (await ivo('GET', L)).v as Visao, turno = v.liga!.turno
    if (!v.clube) await ivo('POST', `${L}/convite-de-clube`, { turno, clube: v.eu.propostas[0] })
    assert.equal((await ivo('POST', `${L}/jogar`, { turno })).status, 200)
    // a primeira rodada passa com a aba escondida
    if (!rodadas) {
      turnoOculto = turno
      await ivo('GET', `${L}/aovivo`, undefined, oculta)
      assert.equal(dele('ao_vivo_visto').length, 0)
    }
    for (let i = 0; i < 400; i++) {
      agora += 60_000
      const a = (await ivo('GET', `${L}/aovivo`, undefined, rodadas ? {} : oculta)).v.aovivo as VistaAoVivo | null
      if (!a) break
      if (!rodadas || !a.meu) continue
      if (a.meu.decidir) {
        assert.equal((await ivo('POST', `${L}/aovivo`, { turno, pronto: true })).status, 200)
        respostas++
      } else if (!trocas && a.meu.banco.length && !a.jogos[a.meu.jogo].acabou) {
        const r = await ivo('POST', `${L}/aovivo`, { turno, trocas: [{ sai: a.meu.campo[3], entra: a.meu.banco.at(-1) }] })
        if (r.status === 200) trocas++
      }
    }
    rodadas++
  }
  assert.ok(respostas, 'alguma parada')
  assert.equal(dele('ao_vivo_visto').length, rodadas - 1, 'uma vez por rodada vista')
  assert.ok(!dele('ao_vivo_visto').some((e) => e.turno === turnoOculto))
  assert.equal(dele('troca_ao_vivo').length, trocas)
  assert.equal(dele('parada_respondida').length, respostas)
  assert.ok(dele('parada_vista').length >= respostas && dele('parada_vista').every((e) => ['lesao', 'expulsao', 'penalti'].includes(dados(e).tipo)))
})

test('um erro ao anotar nao derruba nada do jogo', async (t) => {
  const gravar = banco.anotar, reclamou = t.mock.method(console, 'error', () => {})
  banco.anotar = () => { throw new Error('disco cheio') }
  try {
    assert.doesNotThrow(() => new Medicao(banco, relogio))
    const eva = await pessoa('Eva')
    const liga = await eva('POST', '/ligas', novaLiga)
    assert.equal(liga.status, 200)
    assert.equal((await eva('GET', '/eu')).status, 200)
    assert.equal((await eva('POST', `/ligas/${liga.v.codigo}/comecar`)).status, 200)
    assert.equal((await eva('GET', `/ligas/${liga.v.codigo}`)).status, 200)
    assert.ok(reclamou.mock.callCount() > 0, 'ficou no log')
  } finally { banco.anotar = gravar }
})

test('conta apagada: os eventos ficam sem dono; depois de 13 meses, somem', () => {
  const id = banco.novaConta({ nome: 'Fim', email: 'fim@exemplo.com', celular: null, senha: 'x', confirmado: true, criada: agora })
  banco.anotar({ quando: agora, nome: 'visita', contaId: id, codigo: null, turno: null, dados: null, unico: `visita|${id}||1` })
  fora.prepare('DELETE FROM contas WHERE id = ?').run(id)
  assert.equal(fora.prepare('SELECT count(*) AS n FROM eventos WHERE conta_id = ? OR unico = ?').get(id, `visita|${id}||1`)!.n, 0)

  const antes = eventos().length
  banco.limpar(agora)
  assert.equal(eventos().length, antes)
  banco.limpar(agora + 397 * 24 * 3600_000)
  assert.equal(eventos().length, 0)
})

test('o historico de antes da medicao vem das tabelas do jogo', (t) => {
  fora.exec('DROP TRIGGER eventos_sem_dono; DROP TABLE eventos')
  const reclamou = t.mock.method(console, 'error', () => {})
  assert.doesNotThrow(() => banco.limpar(agora), 'a limpeza de hora em hora nao derruba o servidor')
  assert.equal(reclamou.mock.callCount(), 1)
  const r = numeros(fora, agora)
  assert.match(r, /ainda sem dados/)
  assert.match(r, /Contas criadas: \d+ \| [1-9]/)
  assert.match(r, /Jogadas: \d+ \| [1-9]/)
  assert.doesNotMatch(r, /VOLTARAM/)
})
