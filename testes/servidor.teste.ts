import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { Banco } from '../servidor/banco.ts'
import { Salas, type Visao } from '../servidor/salas.ts'
import { celular, Contas, email } from '../servidor/contas.ts'
import { Avisos, porEmail } from '../servidor/avisos.ts'
import type { VistaAoVivo } from '../servidor/aovivo.ts'
import { Convites } from '../servidor/convites.ts'
import { criarServidor } from '../servidor/http.ts'
import { proximoPrazo } from '../servidor/agenda.ts'
import { bancoPadrao, consertar } from '../motor/elenco.ts'
import { lanceMinimo } from '../motor/dinheiro.ts'
import { novaLiga as sortear } from '../motor/liga.ts'

let agora = Date.parse('2026-12-24T12:00:00-03:00') // quinta
const relogio = () => agora
const cartas: { para: string; assunto: string; texto: string }[] = []
let correioFora = false
const correio = { enviar: async (para: string, assunto: string, texto: string) => { if (correioFora) throw new Error('fora do ar'); cartas.push({ para, assunto, texto }) } }
const banco = new Banco(':memory:')
const contas = new Contas(banco, relogio), convites = new Convites(banco, 'https://liga.exemplo', correio, relogio), avisos = new Avisos([porEmail(correio)]), salas = new Salas(banco, convites, avisos, relogio)
const servidor = criarServidor({ salas, contas, convites, correio, seguro: false, proxy: true }, '/nao/existe').listen(0, '127.0.0.1')
await new Promise((r) => servidor.once('listening', r))
const base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/api`
after(() => { servidor.close(); servidor.closeAllConnections(); banco.fechar() })

let visita = 0
/** Um navegador: guarda o biscoito e tem o proprio endereco. */
function navegador() {
  let biscoito = ''
  const ip = `10.0.0.${++visita}`
  return async (metodo: string, caminho: string, dados?: unknown, cabecalhos: Record<string, string> = {}) => {
    const r = await fetch(base + caminho, { method: metodo, headers: { cookie: biscoito, 'x-foot98': '1', 'x-forwarded-for': `9.9.9.9, ${ip}`, ...cabecalhos }, ...(metodo !== 'GET' && { body: JSON.stringify(dados ?? {}) }) })
    const novo = r.headers.get('set-cookie')
    if (novo) biscoito = novo.split(';')[0]
    return { status: r.status, v: (await r.json()) as any, biscoito: novo }
  }
}
const chaveDe = (link: string) => link.split('#')[1]
const agenda = { dias: [2, 5], hora: '21:00' }
const novaLiga = { nome: 'Liga da firma', agenda, regras: 'melhorada', mundo: 'BRA', epoca: '97', ritmo: { duracao: 0, parada: 60 } }
const ordensDe = (v: Visao, extra = {}) => ({ escalacao: v.clube!.escalacao, reservas: v.clube!.reservas, trocas: [], batedor: null, ingresso: 100, lances: [], recusarAumento: false, ...extra })

/** Abre o link que chegou no e-mail. */
async function confirmar(n: ReturnType<typeof navegador>, para: string) {
  const carta = cartas.findLast((x) => x.para === para && x.assunto.startsWith('Confirme'))!
  assert.equal((await n('POST', '/email/confirmar', { chave: /confirmar#([\w-]+)/.exec(carta.texto)![1] })).status, 200)
}
async function organizador(nome: string) {
  const n = navegador()
  const r = await n('POST', '/contas', { nome, email: `${nome.toLowerCase()}@exemplo.com`, senha: 'senha-de-teste' })
  assert.equal(r.status, 200, JSON.stringify(r.v))
  await confirmar(n, `${nome.toLowerCase()}@exemplo.com`)
  return n
}

test('agenda: terca e sexta as 21h de Brasilia', () => {
  const em = (t: string) => new Date(proximoPrazo(agenda, Date.parse(t))).toISOString()
  assert.equal(em('2026-12-24T12:00:00-03:00'), '2026-12-26T00:00:00.000Z') // quinta -> sexta 21h
  assert.equal(em('2026-12-25T20:59:59-03:00'), '2026-12-26T00:00:00.000Z')
  assert.equal(em('2026-12-25T21:00:00-03:00'), '2026-12-30T00:00:00.000Z') // no prazo -> terca
})

test('celular e e-mail', () => {
  for (const [de, para] of [['(51) 99999-8888', '5551999998888'], ['051 99999 8888', '5551999998888'], ['+351 912 345 678', '351912345678'], ['+55 51 99999-8888', '5551999998888'], ['  ', null]]) assert.equal(celular(de), para)
  for (const ruim of ['99999-8888', 'abc', '51 9999 <script>', '+1']) assert.throws(() => celular(ruim))
  assert.equal(email(' Ana@Exemplo.COM '), 'ana@exemplo.com')
  for (const ruim of ['ana', 'ana@x', 'a b@c.de', 'ana@exemplo.com\nBcc: x@y.zz', 'a@b.c,d@e.fg']) assert.throws(() => email(ruim))
})

test('a liga de ponta a ponta: convite por e-mail e celular, contas e rodada', async () => {
  const ana = await organizador('Ana')
  const { v: { codigo } } = await ana('POST', '/ligas', novaLiga)
  assert.match(codigo, /^[A-Z2-9]{6}$/)
  const L = `/ligas/${codigo}`

  // por e-mail: sai sozinho, com o link certo
  const c1 = (await ana('POST', `${L}/convites`, { nome: 'Bia', email: 'Bia@exemplo.com' })).v
  assert.equal(c1.enviado, true)
  assert.equal(cartas.at(-1)!.para, 'bia@exemplo.com')
  assert.ok(cartas.at(-1)!.texto.includes(c1.link) && c1.link.startsWith('https://liga.exemplo/convite#'))
  // por celular: a mensagem pronta para o WhatsApp
  const c2 = (await ana('POST', `${L}/convites`, { nome: 'Caio', celular: '(51) 98888-7777' })).v
  assert.ok(c2.whatsapp.startsWith('https://wa.me/5551988887777?text=') && decodeURIComponent(c2.whatsapp).includes(c2.link))
  assert.match((await ana('POST', `${L}/convites`, { nome: 'Bia de novo', email: 'bia@exemplo.com' })).v.erro, /já tem convite/)
  // e-mail fora do ar: o convite vale, e o organizador recebe o link para mandar
  correioFora = true
  const c3 = (await ana('POST', `${L}/convites`, { nome: 'Davi', email: 'davi@exemplo.com' })).v
  correioFora = false
  assert.ok(!c3.enviado && c3.mailto.startsWith('mailto:davi%40exemplo.com') && /Não consegui/.test(c3.recado))

  // a Bia cria a conta e entra
  const bia = navegador()
  assert.equal((await bia('GET', '/eu')).status, 401)
  const info = (await bia('POST', '/convites/ver', { chave: chaveDe(c1.link) })).v
  assert.deepEqual([info.nome, info.email, info.liga.nome, info.liga.dono, info.temConta], ['Bia', 'bia@exemplo.com', 'Liga da firma', 'Ana', false])
  assert.match((await bia('POST', '/contas', { convite: chaveDe(c1.link), nome: 'Bia', email: 'bia@exemplo.com', senha: 'curta' })).v.erro, /8 letras/)
  assert.equal((await bia('POST', '/contas', { convite: chaveDe(c1.link), nome: 'Bia', email: 'bia@exemplo.com', senha: 'senha-da-bia' })).status, 200)
  assert.equal((await bia('GET', '/eu')).v.confirmar, true, 'quem convidou tambem viu o link: ele nao prova o e-mail')
  await confirmar(bia, 'bia@exemplo.com')
  assert.equal((await bia('GET', '/eu')).v.confirmar, false)
  assert.match((await navegador()('POST', '/contas', { convite: chaveDe(c1.link), nome: 'Intruso', email: 'x@exemplo.com', senha: 'senha-do-x' })).v.erro, /não vale mais/, 'um convite, uma conta')
  assert.equal((await ana('POST', '/convites/aceitar', { chave: chaveDe(c1.link) })).status, 400, 'o convite ja e da Bia')
  assert.equal((await bia('POST', '/convites/aceitar', { chave: chaveDe(c1.link) })).v.codigo, codigo)
  assert.equal((await bia('POST', '/convites/aceitar', { chave: chaveDe(c1.link) })).status, 400, 'so uma vez')

  // reenviar mata o link antigo; o Caio entra so com celular
  const pend = (await ana('GET', `${L}/convites`)).v
  assert.deepEqual(pend.map((x: any) => x.nome), ['Caio', 'Davi'])
  const c2b = (await ana('POST', `${L}/convites/${pend[0].id}/reenviar`)).v, caio = navegador()
  assert.equal((await caio('POST', '/convites/ver', { chave: chaveDe(c2.link) })).status, 400)
  assert.equal((await caio('POST', '/contas', { convite: chaveDe(c2b.link), nome: 'Caio', celular: '51 98888-7777', senha: 'senha-do-caio' })).status, 200)
  await caio('POST', '/convites/aceitar', { chave: chaveDe(c2b.link) })
  assert.equal((await ana('DELETE', `${L}/convites/${pend[1].id}`)).status, 200)
  assert.equal((await caio('POST', '/convites/ver', { chave: chaveDe(c3.link) })).status, 400, 'cancelado')

  // so a dona convida e comeca
  assert.equal((await bia('POST', `${L}/convites`, { nome: 'Edu', email: 'edu@exemplo.com' })).status, 400)
  assert.deepEqual((await bia('GET', `${L}/convites`)).v, [], 'os contatos dos convidados sao so da dona')
  assert.equal((await bia('POST', `${L}/comecar`)).status, 400)
  assert.equal((await ana('POST', `${L}/comecar`)).status, 200)
  assert.equal((await ana('POST', `${L}/convites`, { nome: 'Edu', email: 'edu@exemplo.com' })).status, 400)

  let va = (await ana('GET', L)).v as Visao, vb = (await bia('GET', L)).v as Visao
  assert.equal(va.sala.prazo, Date.parse('2026-12-25T21:00:00-03:00'))
  assert.deepEqual([va.clube!.tecnico, vb.clube!.tecnico], ['Ana', 'Bia'], 'cada um no clube que sorteou')
  assert.deepEqual((await bia('GET', '/eu')).v.ligas.map((x: any) => x.clube), [vb.clube!.nome])

  // segredo: nada da Bia vaza para a Ana, nem contato
  const alvo = vb.liga!.clubes.find((c) => !c.humano && c.jogadores.some((j) => lanceMinimo(vb.liga!, vb.clube!, c, j)))!
  const lances = [{ jogador: alvo.jogadores.find((j) => lanceMinimo(vb.liga!, vb.clube!, alvo, j))!.id, valor: 876_543_211 }]
  assert.equal((await bia('PUT', `${L}/ordens`, { turno: 0, ordens: ordensDe(vb, { ingresso: 137, lances }) })).status, 200)
  const cru = JSON.stringify((await ana('GET', L)).v)
  va = JSON.parse(cru)
  assert.deepEqual(va.tecnicos.map((t) => t.mandou), [false, true, false])
  const biaVista = va.liga!.clubes.find((c) => c.id === vb.clube!.id)!
  for (const campo of ['escalacao', 'reservas', 'trocas', 'caixa', 'divida', 'ingresso', 'extrato', 'batedor', 'pedido']) assert.ok(!(campo in biaVista) && !(campo in alvo), `vazou ${campo}`)
  for (const s of ['876543211', 'exemplo.com', '98888']) assert.ok(!cru.includes(s), `vazou ${s}`)
  assert.equal(((await bia('GET', L)).v as Visao).ordens!.ingresso, 137)

  // leilao novo so aparece para os outros na janela seguinte
  const reserva = vb.clube!.jogadores.find((j) => !vb.clube!.escalacao.includes(j.id) && j.pos !== 'G')!
  assert.equal((await bia('POST', `${L}/acao`, { turno: 0, acao: { tipo: 'leiloar', jogador: reserva.id, minimo: 900_000_000 } })).status, 200)
  assert.ok(!((await ana('GET', L)).v as Visao).liga!.leiloes.some((l) => l.jogador === reserva.id))

  // o prazo passa: a rodada acontece sozinha, uma vez
  agora = Date.parse('2026-12-25T21:00:01-03:00')
  salas.passarPrazos(); salas.passarPrazos()
  va = (await ana('GET', L)).v
  assert.equal(va.liga!.turno, 1)
  assert.equal(va.sala.prazo, Date.parse('2026-12-29T21:00:00-03:00'))
  assert.ok(va.liga!.leiloes.some((l) => l.jogador === reserva.id))
  assert.equal((await ana('GET', `${L}/rodadas/0`)).v.jogos.length, 16)
  // o lance secreto que nao deu em nada nao aparece no historico
  const mercado = (await ana('GET', `${L}/mercado/1`)).v
  assert.ok(Array.isArray(mercado) && !JSON.stringify(mercado).includes(alvo.jogadores.find((j) => j.id === lances[0].jogador)!.nome))
  assert.deepEqual((await ana('GET', `${L}/mercado/9`)).v, [])
  assert.equal((await ana('GET', `${L}/rodadas/1`)).status, 404)
  assert.match((await bia('PUT', `${L}/ordens`, { turno: 0, ordens: ordensDe(vb) })).v.erro, /já foi jogada/)

  // servidor desligado por duas semanas: joga uma rodada, nao quatro
  agora = Date.parse('2027-01-12T10:00:00-03:00')
  assert.equal(((await ana('GET', L)).v as Visao).liga!.turno, 2)
  // so a dona adianta, e um clique duplo nao joga duas
  assert.equal((await bia('POST', `${L}/jogar`, { turno: 2 })).status, 400)
  // e so com as ordens de todos; mudar o horario nao serve de atalho
  const mandar = async (quem: typeof ana) => { const v = (await quem('GET', L)).v as Visao, escalacao = consertar(v.clube!.jogadores, v.clube!.escalacao); assert.deepEqual((await quem('PUT', `${L}/ordens`, { turno: 2, ordens: ordensDe(v, { escalacao, reservas: bancoPadrao(v.clube!.jogadores, escalacao, 7) }) })).v.erro, undefined) }
  const jaJa = { agenda: { dias: [2], hora: '10:05' }, ritmo: novaLiga.ritmo }, marcado = Date.parse('2027-01-12T21:00:00-03:00')
  await mandar(ana)
  assert.match((await ana('POST', `${L}/jogar`, { turno: 2 })).v.erro, /faltam as ordens de: Bia, Caio\.$/)
  assert.match((await ana('PUT', '/ligas/' + codigo + '/agenda', jaJa)).v.recado, /fica no horário que já estava marcado/)
  va = (await ana('GET', L)).v
  assert.deepEqual([va.sala.prazo, va.sala.agenda.hora, va.faltam, va.liga!.turno], [marcado, '10:05', ['Bia', 'Caio'], 2])
  await ana('PUT', `${L}/agenda`, { ...jaJa, agenda: { dias: [3], hora: '21:00' } })
  assert.equal(((await ana('GET', L)).v as Visao).sala.prazo, marcado + 24 * 3600_000, 'dar mais tempo pode')
  await mandar(bia); await mandar(caio)
  assert.deepEqual(((await ana('GET', L)).v as Visao).faltam, [])
  assert.equal((await ana('PUT', `${L}/agenda`, jaJa)).v.recado, 'Rodadas atualizadas.')
  assert.equal(((await ana('GET', L)).v as Visao).sala.prazo, Date.parse('2027-01-12T10:05:00-03:00'), 'com todos, o horario novo ja vale')
  const dois = await Promise.all([ana('POST', `${L}/jogar`, { turno: 2 }), ana('POST', `${L}/jogar`, { turno: 2 })])
  assert.deepEqual(dois.map((d) => d.status).sort(), [200, 400])

  // de fora, a liga nao existe
  const zeca = await organizador('Zeca')
  for (const c of [L, `${L}/rodadas`, `${L}/rodadas/0`, `${L}/mercado/1`, `${L}/convites`]) assert.match((await zeca('GET', c)).v.erro, /Não achei/)
})

test('liga de antes do historico: as trocas de tecnico voltam das noticias guardadas', () => {
  const arquivo = join(mkdtempSync(join(tmpdir(), 'foot98-')), 'velho.db')
  let b = new Banco(arquivo)
  const liga = sortear(['Ana'], { regras: 'melhorada', mundo: 'BRA', epoca: '97' }, 'velha')
  delete liga.dancas; liga.clubes[0].tecnico = ''
  b.gravarSala({ codigo: 'VELHA2', nome: 'x', regras: 'melhorada', mundo: 'BRA', epoca: '97', agenda: { dias: [1], hora: '21:00' }, ritmo: { duracao: 0, parada: 60 }, fase: 'jogando', prazo: 1, liga })
  const noticias = ['CRUZEIRO demite . Antônio Lopes assume.', 'BAHIA demite Jair Pereira.  assume.', 'GUARANI subiu da base: Zé.']
  b.gravarRodada('VELHA2', 0, 's', 1, { temporada: 1, rodada: 11, nome: '9ª rodada', tipo: 'liga', jogos: [], negocios: [], noticias })
  b.fechar()
  for (let i = 0; i < 2; i++) {
    b = new Banco(arquivo)
    const l = b.sala('VELHA2')!.liga!
    assert.deepEqual(l.dancas!.map((d) => d.texto), ['CRUZEIRO demite Interino. Antônio Lopes assume.', 'BAHIA demite Jair Pereira. Interino assume.'])
    assert.equal(l.clubes[0].tecnico, 'Interino')
    b.fechar()
  }
})

test('cadastro aberto: qualquer um cria conta e liga, e o que ha a fazer aparece em cada uma', async () => {
  const eva = navegador()
  assert.equal((await eva('POST', '/contas', { nome: 'Eva', email: 'eva@exemplo.com', senha: 'senha-da-eva' })).status, 200)
  assert.match((await navegador()('POST', '/contas', { nome: 'Outra', email: 'EVA@exemplo.com', senha: 'senha-da-outra' })).v.erro, /Já existe/)
  assert.match((await navegador()('POST', '/contas', { nome: 'Sem contato', senha: 'senha-qualquer' })).v.erro, /e-mail ou um celular/)
  for (const nome of ['ganhe em www.golpe', 'https://x.y', 'premio.com']) assert.match((await navegador()('POST', '/contas', { nome, email: 'z@exemplo.com', senha: 'senha-qualquer' })).v.erro, /endereço de site/)
  const criar = async (nome: string) => (await eva('POST', '/ligas', { ...novaLiga, nome })).v.codigo as string
  const minha = async (codigo: string) => (await eva('GET', '/eu')).v.ligas.find((l: any) => l.codigo === codigo)
  const a = await criar('Liga A'), b = await criar('Liga B')
  assert.deepEqual((await minha(a)).fazer, ['Convidar os amigos e começar a liga'])

  // sem confirmar o e-mail: o convite nasce, mas nada sai para os outros nem para ela
  const n = cartas.length, conv = (await eva('POST', `/ligas/${a}/convites`, { nome: 'Rui', email: 'rui@exemplo.com' })).v
  assert.ok(!conv.enviado && /confirmou/.test(conv.recado) && conv.mailto && cartas.length === n)
  await eva('POST', `/ligas/${a}/comecar`)
  assert.deepEqual((await minha(a)).fazer, ['Mandar as ordens da rodada'])
  assert.deepEqual((await minha(b)).fazer, ['Convidar os amigos e começar a liga'])
  const va = (await eva('GET', `/ligas/${a}`)).v as Visao
  await eva('PUT', `/ligas/${a}/ordens`, { turno: 0, ordens: ordensDe(va) })
  assert.deepEqual((await minha(a)).fazer, [])
  await eva('POST', `/ligas/${a}/jogar`, { turno: 0 })
  assert.deepEqual((await minha(a)).fazer, ['Mandar as ordens da rodada'], 'rodada nova, ordens novas')
  assert.ok(!cartas.slice(n).some((x) => x.para === 'eva@exemplo.com' && /resultados/.test(x.assunto)), 'e-mail sem confirmar nao recebe avisos')

  // outro link, com limite; o link vale uma vez
  assert.equal((await eva('POST', '/email/reenviar')).status, 200)
  const chave = /confirmar#([\w-]+)/.exec(cartas.at(-1)!.texto)![1]
  await confirmar(eva, 'eva@exemplo.com')
  assert.equal((await eva('POST', '/email/confirmar', { chave })).status, 400)
  assert.match((await eva('POST', '/email/reenviar')).v.erro, /já está confirmado/)

  // o jogo nao vira disparador: ha um teto de e-mails por dia e de ligas por conta
  const pend = (await eva('POST', `/ligas/${b}/convites`, { nome: 'Rui', email: 'rui@exemplo.com' })).v
  assert.equal(pend.enviado, true)
  const id = (await eva('GET', `/ligas/${b}/convites`)).v[0].id
  let enviados = 1
  for (let i = 0; i < 25; i++) if ((await eva('POST', `/ligas/${b}/convites/${id}/reenviar`)).v.enviado) enviados++
  assert.equal(enviados, 20)
  for (let i = 2; i < 10; i++) await criar(`Liga ${i}`)
  assert.match((await eva('POST', '/ligas', novaLiga)).v.erro, /no máximo 10/)

  // muitas contas do mesmo lugar
  const fabrica = navegador(), r = []
  for (let i = 0; i < 11; i++) r.push((await fabrica('POST', '/contas', { nome: `Robo ${i}`, email: `robo${i}@exemplo.com`, senha: 'senha-de-robo' })).status)
  assert.deepEqual([r.filter((x) => x === 200).length, r.at(-1)], [10, 400])
})

test('banco de versoes antigas continua valendo', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'foot98-')), arquivo = join(pasta, 'velho.db'), velho = new DatabaseSync(arquivo)
  velho.exec(`CREATE TABLE contas (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, email TEXT UNIQUE, celular TEXT UNIQUE, senha TEXT NOT NULL, organiza INTEGER NOT NULL, avisos INTEGER NOT NULL DEFAULT 1, criada INTEGER NOT NULL, CHECK (email IS NOT NULL OR celular IS NOT NULL)) STRICT;
    CREATE TABLE convites (id INTEGER PRIMARY KEY, chave TEXT NOT NULL UNIQUE, codigo TEXT, nome TEXT NOT NULL, email TEXT, celular TEXT, expira INTEGER NOT NULL, conta_id INTEGER, usado INTEGER NOT NULL DEFAULT 0) STRICT;
    CREATE TABLE salas (codigo TEXT PRIMARY KEY, nome TEXT NOT NULL, regras TEXT NOT NULL, mundo TEXT NOT NULL, agenda TEXT NOT NULL, ritmo TEXT NOT NULL, fase TEXT NOT NULL, prazo INTEGER, liga TEXT) STRICT;
    INSERT INTO salas VALUES ('ABC234', 'Velha', 'melhorada', 'BRA', '{"dias":[2],"hora":"21:00"}', '{"duracao":5,"parada":60}', 'inscricao', NULL, NULL);
    INSERT INTO contas VALUES (7, 'Lia', 'lia@exemplo.com', NULL, 'x.y', 1, 0, 5);
    INSERT INTO convites (chave, codigo, nome, expira) VALUES ('k', NULL, 'Organização', 9)`)
  velho.close()
  for (let vez = 0; vez < 2; vez++) {
    const b = new Banco(arquivo), lia = b.contaPor('lia@exemplo.com')!
    assert.deepEqual([lia.id, lia.nome, lia.confirmado, lia.avisos, b.convite('k')], [7, 'Lia', true, false, null])
    const sala = b.sala('ABC234')!
    assert.deepEqual([sala.nome, sala.epoca, sala.mundo], ['Velha', '97', 'BRA'])
    b.gravarSala({ ...sala, codigo: 'NOVA99', epoca: '99' }); b.gravarSala(sala)
    assert.deepEqual([b.sala('NOVA99')!.epoca, b.sala('ABC234')!.epoca], ['99', '97'])
    b.fechar()
  }
  rmSync(pasta, { recursive: true })
})

test('senha: entrar por e-mail ou celular, trocar, esquecer', async () => {
  const eu = navegador(), certo = { login: '(51) 98888-7777', senha: 'senha-do-caio' }
  const r = await eu('POST', '/entrar', certo)
  assert.equal(r.status, 200)
  assert.match(r.biscoito!, /HttpOnly; SameSite=Lax/)
  assert.equal((await eu('GET', '/eu')).v.nome, 'Caio')
  // trocar derruba os outros aparelhos e mantem este
  const outro = navegador()
  await outro('POST', '/entrar', certo)
  assert.match((await eu('POST', '/senha/trocar', { atual: 'errada-mesmo', nova: 'senha-nova-1' })).v.erro, /não confere/)
  assert.equal((await eu('POST', '/senha/trocar', { atual: certo.senha, nova: 'senha-nova-1' })).status, 200)
  assert.deepEqual([(await eu('GET', '/eu')).status, (await outro('GET', '/eu')).status], [200, 401])
  await eu('POST', '/sair')
  assert.equal((await eu('GET', '/eu')).status, 401)

  // esqueci: a mesma resposta exista ou nao a conta; o link serve uma vez, por uma hora
  const n = cartas.length, x = navegador()
  const a = await x('POST', '/senha/esqueci', { login: 'bia@exemplo.com' }), b = await x('POST', '/senha/esqueci', { login: 'ninguem@exemplo.com' })
  assert.deepEqual(a.v, b.v)
  assert.equal(cartas.length, n + 1)
  const chave = /senha#([\w-]+)/.exec(cartas.at(-1)!.texto)![1]
  assert.equal((await x('POST', '/senha/nova', { chave, senha: 'outra-senha-bia' })).status, 200)
  assert.equal((await x('GET', '/eu')).v.nome, 'Bia')
  assert.equal((await navegador()('POST', '/senha/nova', { chave, senha: 'mais-uma-senha' })).status, 400)
  const velha = contas.redefinicao('bia@exemplo.com')!.chave
  agora += 3600_001
  assert.equal((await x('POST', '/senha/nova', { chave: velha, senha: 'mais-uma-senha' })).status, 400)
})

test('tentativa e erro trava, sem denunciar quem tem conta', async () => {
  const ladrao = navegador()
  const recados = new Set<string>()
  for (let i = 0; i < 8; i++) recados.add((await ladrao('POST', '/entrar', { login: 'ana@exemplo.com', senha: `chute-${i}` })).v.erro)
  recados.add((await ladrao('POST', '/entrar', { login: 'naoexiste@exemplo.com', senha: 'chute' })).v.erro)
  assert.equal(recados.size, 1)
  assert.match((await ladrao('POST', '/entrar', { login: 'ana@exemplo.com', senha: 'senha-de-teste' })).v.erro, /Muitas tentativas/)
  assert.equal((await navegador()('POST', '/entrar', { login: 'ana@exemplo.com', senha: 'senha-de-teste' })).status, 200, 'a Ana, de casa, entra')
})

test('pedidos ruins nao derrubam nem abrem nada', async () => {
  const eu = await organizador('Yara')
  assert.equal((await eu('POST', '/ligas', novaLiga, { 'x-foot98': '' })).status, 400, 'pedido de outro site')
  for (const p of [{ nome: 'x' }, { ...novaLiga, agenda: { dias: [9], hora: '99:99' } }, { ...novaLiga, regras: '__proto__' }, { ...novaLiga, regras: 'toString' }, { ...novaLiga, mundo: 'XXX' }, { ...novaLiga, mundo: 'ESP' }, { ...novaLiga, epoca: '98' }, { ...novaLiga, epoca: 'toString' }, { ...novaLiga, epoca: undefined }, { ...novaLiga, mundo: 'toString' }, { ...novaLiga, ritmo: { duracao: 7, parada: 60 } }, { ...novaLiga, ritmo: null }]) assert.equal((await eu('POST', '/ligas', p)).status, 400)
  const { v: { codigo } } = await eu('POST', '/ligas', novaLiga)
  for (const acao of [null, {}, { tipo: 'x' }, { tipo: 'leiloar' }]) assert.equal((await eu('POST', `/ligas/${codigo}/acao`, { turno: 0, acao })).status, 400)
  assert.equal((await fetch(`${base}/entrar`, { method: 'POST', headers: { 'x-foot98': '1' }, body: '{ruim' })).status, 400)
  assert.equal((await fetch(`${base}/entrar`, { method: 'POST', headers: { 'x-foot98': '1' }, body: 'x'.repeat(70_000) }).catch(() => ({ status: 413 }))).status, 413)
  assert.equal((await fetch(base.replace('/api', '/%2e%2e/%2e%2e/etc/passwd'))).status, 404)
  assert.equal((await eu('POST', `/ligas/${codigo}/convites`, { nome: 'X', email: 'x@y.zz' })).status, 400)
})

test('ao vivo: relogio, parada, resposta, tempo esgotado, acrescimo e reinicio do servidor', async () => {
  const ivo = await organizador('Ivo')
  const { v: { codigo } } = await ivo('POST', '/ligas', { ...novaLiga, ritmo: { duracao: 90, parada: 120 } }), L = `/ligas/${codigo}`
  const c = (await ivo('POST', `${L}/convites`, { nome: 'Lia', email: 'lia@exemplo.com' })).v, lia = navegador()
  await lia('POST', '/contas', { convite: chaveDe(c.link), nome: 'Lia', email: 'lia@exemplo.com', senha: 'senha-da-lia' })
  await confirmar(lia, 'lia@exemplo.com')
  await lia('POST', '/convites/aceitar', { chave: chaveDe(c.link) })
  await ivo('POST', `${L}/comecar`)
  const MIN = 60_000
  const chegarOPrazo = () => { banco.gravarSala({ ...banco.sala(codigo)!, prazo: agora }); salas.passarPrazos() }
  const visto = { lesao: 0, expulsao: 0, penalti: 0, respondeu: 0, estourou: 0, semOrdens: 0 }
  // muitas rodadas, para passar por todos os casos
  // a semente e sorteada, entao joga ate ver tudo (e pelo menos 12)
  for (let rodada = 0; rodada < 150 && (rodada < 12 || Object.values(visto).some((n) => n === 0)); rodada++) {
    const v0 = (await ivo('GET', L)).v as Visao, turno = v0.liga!.turno
    if (!v0.clube) { await ivo('POST', `${L}/convite-de-clube`, { turno, clube: v0.eu.propostas[0] }) }
    const vd = (await ivo('GET', L)).v as Visao, escalacao = consertar(vd.clube!.jogadores, vd.clube!.escalacao)
    // so manda ordens uma vez a cada 5 rodadas: conta como presente do mesmo jeito, e o jogo para para ele
    if (rodada % 5 === 0) await ivo('PUT', `${L}/ordens`, { turno, ordens: { ...ordensDe(vd), escalacao, reservas: bancoPadrao(vd.clube!.jogadores, escalacao, 7) } })
    const antes = cartas.length
    chegarOPrazo()
    const inicio = agora, v = (await ivo('GET', L)).v as Visao, eu = v.clube!
    assert.deepEqual([v.sala.fase, v.sala.prazo], ['aovivo', null])
    assert.ok(cartas.slice(antes).filter((x) => /começou/.test(x.assunto)).map((x) => x.para).includes('lia@exemplo.com'))
    assert.match((await ivo('PUT', `${L}/ordens`, { turno, ordens: ordensDe(v) })).v.erro, /em andamento/)
    assert.match((await ivo('POST', `${L}/jogar`, { turno })).v.erro, /em andamento/)

    let paradas = 0, trocou = false
    const olhar = async () => (await ivo('GET', `${L}/aovivo`)).v.aovivo as VistaAoVivo | null
    for (let i = 0; i < 1000; i++) {
      agora += MIN
      const a = await olhar()
      if (!a) break
      const outros = a.jogos.filter((j) => !j.parado && !j.acabou && !(j.acrescimos.some((x) => x > 0)))
      // quem nunca parou esta no minuto do relogio
      for (const j of outros) assert.equal(j.minuto + (j.extra ?? 0), Math.min(120, Math.round((agora - inicio) / MIN)))
      const meu = a.meu && a.jogos[a.meu.jogo]
      if (!a.meu || !meu) continue
      if (!trocou && meu.minuto > 20 && !meu.parado && !meu.acabou && a.meu.banco.length) {
        // troca com a bola rolando: vale na hora, e uma troca invalida nao passa
        assert.equal((await ivo('POST', `${L}/aovivo`, { turno, trocas: [{ sai: a.meu.campo[3], entra: 424242 }] })).status, 400)
        // as escalacoes: as do proprio jogo ou as do que a pessoa pedir, sem o banco de ninguem
        assert.equal(a.times.jogo, a.meu.jogo)
        assert.equal(a.times.lados[a.meu.lado].filter((j) => !j.saiu).length, a.meu.campo.length)
        for (const [q, n] of [['?jogo=0', 0], [`?jogo=${a.jogos.length - 1}`, a.jogos.length - 1], [`?jogo=${a.jogos.length}`, a.meu.jogo], ['?jogo=x', a.meu.jogo], ['?jogo=-1', a.meu.jogo], ['?jogo=1.5', a.meu.jogo]] as const) {
          const t = (await ivo('GET', `${L}/aovivo${q}`)).v.aovivo.times as VistaAoVivo['times']
          assert.equal(t.jogo, n, q)
          for (const x of t.lados) assert.ok(x.length >= 11 && x.filter((j) => !j.saiu).length <= 11 && x.every((j) => j.nome && j.forca > 0))
        }
        const [sai, entra] = [a.meu.campo[3], a.meu.banco.at(-1)!]
        const feita = await ivo('POST', `${L}/aovivo`, { turno, trocas: [{ sai, entra }] })
        assert.equal(feita.status, 200, `${feita.v.erro} ${JSON.stringify(a.meu)}`)
        const d = (await olhar())!
        assert.ok(d.meu!.campo.includes(entra) && !d.meu!.campo.includes(sai) && d.meu!.usadas === a.meu.usadas + 1)
        trocou = true
      }
      const naLista = paradas < 2 ? (await ivo('GET', '/eu')).v.ligas.find((l: any) => l.codigo === codigo) : null
      if (naLista) assert.deepEqual([naLista.ja, naLista.fazer], a.meu.decidir ? [true, ['Seu jogo está parado, esperando você']] : [false, []])
      if (!a.meu.decidir) continue
      paradas++
      if (rodada % 5 === 4) visto.semOrdens++
      visto[a.meu.decidir.tipo]++
      assert.ok(cartas.slice(antes).some((x) => x.para === 'ivo@exemplo.com' && /se machucou|foi expulso|Pênalti/.test(x.assunto) && /parado por até 2 min/.test(x.texto)))
      const relogioParado = meu.minuto + (meu.extra ?? 0)
      if (paradas % 2) {
        // deixa o tempo estourar: o servidor segue com o programado, e os outros jogos nao esperam
        agora = meu.parado!.ate + 1
        const d = await olhar()
        if (d) { assert.notDeepEqual(d.meu!.decidir, a.meu.decidir); /* pode haver outro lance no mesmo minuto, nunca o mesmo */ assert.ok(d.jogos[a.meu.jogo].acrescimos.some((x) => x >= 2), 'dois minutos parados, dois de acrescimo'); assert.ok(d.jogos[a.meu.jogo].minuto + (d.jogos[a.meu.jogo].extra ?? 0) >= relogioParado) }
        if (!d?.meu!.decidir) assert.match((await ivo('POST', `${L}/aovivo`, { turno, pronto: true })).v.erro, /já voltou|já acabou|andamento/)
        visto.estourou++
      } else {
        const p = a.meu.decidir, trocas = p.tipo === 'lesao' && p.lado === a.meu.lado && a.meu.banco.length ? [{ sai: p.jogador, entra: a.meu.banco.at(-1) }] : []
        const r = await ivo('POST', `${L}/aovivo`, { turno, pronto: true, trocas, batedor: a.meu.campo[5] })
        assert.equal(r.status, 200, r.v.erro)
        const d = await olhar()
        if (d) { assert.notDeepEqual(d.meu!.decidir, p); if (trocas.length) assert.ok(d.meu!.campo.includes(trocas[0].entra!)) }
        visto.respondeu++
      }
    }
    const fim = (await ivo('GET', L)).v as Visao
    assert.deepEqual([fim.sala.fase, fim.liga!.turno], ['jogando', turno + 1])
    assert.ok(fim.sala.prazo! > agora)
    const rel = (await ivo('GET', `${L}/rodadas/${turno}`)).v, meu = rel.jogos.find((j: any) => j.casa === eu.id || j.fora === eu.id)
    if (meu && paradas) assert.ok(meu.acrescimos.some((x: number) => x > 0))
    for (const e of meu?.eventos ?? []) assert.ok(e.extra === undefined || [45, 90].includes(e.minuto))
    assert.ok(cartas.some((x) => x.para === 'lia@exemplo.com' && x.assunto.includes(`${rel.nome}, resultados`)))
  }
  for (const [k, n] of Object.entries(visto)) assert.ok(n > 0, `nunca aconteceu: ${k} ${JSON.stringify(visto)}`)

  // o servidor cai no meio e volta horas depois: a rodada termina sozinha, uma vez so
  const turno = ((await ivo('GET', L)).v as Visao).liga!.turno
  chegarOPrazo()
  agora += 10 * MIN; salas.passarPrazos()
  agora += 3 * 3600_000
  const outra = new Salas(banco, convites, avisos, relogio)
  outra.passarPrazos()
  const v = (await ivo('GET', L)).v as Visao
  assert.deepEqual([v.sala.fase, v.liga!.turno], ['jogando', turno + 1])
  assert.equal((await ivo('GET', `${L}/aovivo`)).v.aovivo, null)

  // sem avisos, sem e-mail
  await lia('PUT', '/avisos', { sim: false })
  const n = cartas.filter((x) => x.para === 'lia@exemplo.com').length
  chegarOPrazo()
  assert.equal(cartas.filter((x) => x.para === 'lia@exemplo.com').length, n)
  assert.match((await lia('POST', `${L}/jogar`, { turno: turno + 2 })).v.erro, /Só quem criou/)
})

test('confirmar o e-mail so vale na sessao da propria conta', async () => {
  const dona = navegador(), para = 'noemia@exemplo.com'
  assert.equal((await dona('POST', '/contas', { nome: 'Noemia', email: para, senha: 'senha-de-teste' })).status, 200)
  const chave = /confirmar#([\w-]+)/.exec(cartas.findLast((x) => x.para === para)!.texto)![1]
  assert.equal((await navegador()('POST', '/email/confirmar', { chave })).status, 401)
  const outra = await organizador('Olga')
  assert.equal((await outra('POST', '/email/confirmar', { chave })).status, 400)
  assert.equal((await dona('GET', '/eu')).v.confirmar, true)
  assert.equal((await dona('POST', '/email/confirmar', { chave })).status, 200, 'a tentativa dos outros nao gasta o link')
  assert.equal((await dona('GET', '/eu')).v.confirmar, false)
})

test('cada conta participa de no maximo 20 ligas, e a tela inicial tem limite proprio', async () => {
  const rosa = await organizador('Rosa'), rita = await organizador('Rita'), id = banco.contaPor('rosa@exemplo.com')!.id
  for (const letra of 'ABCDEFGHJKLMNPQRSTUV') {
    const codigo = `CHEIA${letra}`
    banco.gravarSala({ codigo, nome: codigo, regras: 'melhorada', mundo: 'BRA', epoca: '97', agenda, ritmo: novaLiga.ritmo, fase: 'inscricao', prazo: null, liga: null })
    banco.novoTecnico({ codigo, contaId: id, dono: false })
  }
  assert.match((await rosa('POST', '/ligas', novaLiga)).v.erro, /no máximo 20/)
  const a = (await rita('POST', '/ligas', novaLiga)).v.codigo
  const convite = (await rita('POST', `/ligas/${a}/convites`, { nome: 'Rosa', email: 'rosa@exemplo.com' })).v
  assert.match((await rosa('POST', '/convites/aceitar', { chave: chaveDe(convite.link) })).v.erro, /no máximo 20/)

  const respostas: number[] = []
  for (let i = 0; i < 121; i++) respostas.push((await rosa('GET', '/eu')).status)
  assert.deepEqual([respostas.filter((x) => x === 200).length, respostas.at(-1)], [120, 429])
  assert.equal((await rosa('GET', '/ligas/CHEIAA')).status, 200, 'so a tela inicial espera')
  agora += 60_001
  assert.equal((await rosa('GET', '/eu')).v.ligas.length, 20)
})
