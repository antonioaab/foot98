// O que um estranho mal-intencionado tentaria, contra o servidor de verdade.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { request } from 'node:http'
import type { AddressInfo } from 'node:net'
import { Banco } from '../servidor/banco.ts'
import { Contas, texto } from '../servidor/contas.ts'
import { Convites } from '../servidor/convites.ts'
import { comTeto } from '../servidor/correio.ts'
import { criarServidor, redeDe } from '../servidor/http.ts'
import { Medicao } from '../servidor/medicao.ts'
import { lanceMinimo } from '../motor/dinheiro.ts'
import { Salas } from '../servidor/salas.ts'
import type { Visao } from '../servidor/salas.ts'

let agora = Date.parse('2026-12-26T12:00:00-03:00'), cheio = false
const relogio = () => agora
const banco = new Banco(':memory:'), contas = new Contas(banco, relogio), convites = new Convites(banco, 'https://liga.exemplo', null, relogio), salas = new Salas(banco, convites, null, relogio)
const servidor = criarServidor({ salas, contas, convites, correio: null, seguro: false, proxy: true, cheio: () => cheio }, `${import.meta.dirname}/../web`).listen(0, '127.0.0.1')
await new Promise((r) => servidor.once('listening', r))
const porta = (servidor.address() as AddressInfo).port
after(() => { servidor.close(); servidor.closeAllConnections(); banco.fechar() })

let n = 0
function navegador(ip = `10.1.0.${++n}`) {
  let biscoito = ''
  return async (metodo: string, caminho: string, dados?: unknown) => {
    const r = await fetch(`http://127.0.0.1:${porta}/api${caminho}`, { method: metodo, headers: { 'x-foot98': '1', cookie: biscoito, 'x-forwarded-for': ip }, ...(metodo !== 'GET' && { body: typeof dados === 'string' ? dados : JSON.stringify(dados ?? {}) }) })
    const novo = r.headers.get('set-cookie')
    if (novo) biscoito = novo.split(';')[0]
    return { status: r.status, v: await r.json() as any }
  }
}
const conta = async (nome: string) => { const c = navegador(); assert.equal((await c('POST', '/contas', { nome, email: `${nome.toLowerCase()}@exemplo.com`, senha: 'senha-de-teste' })).status, 200); return c }
const LIGA = { nome: 'Liga', agenda: { dias: [2], hora: '21:00' }, regras: 'melhorada', mundo: 'BRA', epoca: '97', ritmo: { duracao: 0, parada: 60 } }

test('de fora, ninguem ve nem mexe na liga dos outros', async () => {
  const ana = await conta('Ana'), eva = await conta('Eva'), L = `/ligas/${(await ana('POST', '/ligas', LIGA)).v.codigo}`
  await ana('POST', `${L}/comecar`)
  for (const [m, c] of [['GET', ''], ['GET', '/rodadas'], ['GET', '/rodadas/0'], ['GET', '/mercado/1'], ['GET', '/convites'], ['GET', '/aovivo'], ['POST', '/convites'], ['POST', '/comecar'], ['POST', '/jogar'], ['PUT', '/ordens'], ['POST', '/acao'], ['PUT', '/agenda'], ['POST', '/aovivo'], ['POST', '/convite-de-clube']])
    assert.match((await eva(m, L + c, { turno: 0 })).v.erro, /Não achei/, `${m} ${c}`)
  assert.equal((await navegador()('GET', L)).status, 401)
})

test('dados tortos sao recusados, sem erro interno', async () => {
  const bia = await conta('Bia'), L = `/ligas/${(await bia('POST', '/ligas', LIGA)).v.codigo}`
  await bia('POST', `${L}/comecar`)
  const { clube } = (await bia('GET', L)).v as Visao, bom = { escalacao: clube!.escalacao, reservas: clube!.reservas, trocas: [], batedor: null, ingresso: 100, lances: [], recusarAumento: false }
  for (const x of [null, -1, 1e308, '', '__proto__', [], [[]], {}, true, [null], [{}], 'a'.repeat(3000)]) {
    for (const k of Object.keys(bom)) assert.ok((await bia('PUT', `${L}/ordens`, { turno: 0, ordens: { ...bom, [k]: x } })).status < 500, `ordens.${k}`)
    for (const k of Object.keys(LIGA)) if (k !== 'nome') assert.ok((await bia('PUT', '/avisos', x)).status < 500 && (await bia('POST', '/ligas', { ...LIGA, nome: 'x', [k]: x })).status === 400, k)
    assert.ok((await bia('POST', `${L}/acao`, { turno: 0, acao: x })).status < 500)
    assert.ok((await bia('POST', `${L}/aovivo`, { turno: x, trocas: x, batedor: x, pronto: x })).status < 500)
  }
  for (const cru of ['[]', 'null', '{', '['.repeat(20_000)]) assert.equal((await bia('POST', `${L}/acao`, cru)).status, 400)
})

test('nenhum arquivo de fora da pasta das telas', async () => {
  for (const path of ['/../package.json', '/..%2fpackage.json', '/%2e%2e/config.env', '/..%5cpackage.json', '/assets/../../servidor/banco.ts', '/%00', '//etc/passwd']) {
    const [status, corpo] = await new Promise<[number, string]>((r) => request({ port: porta, path }, (x) => { let b = ''; x.on('data', (d) => { b += d }).on('end', () => r([x.statusCode!, b])) }).end())
    assert.ok(status !== 200 || corpo.startsWith('<!doctype'), path)
  }
})

test('enxurrada: rodadas, ligas e pedidos tem limite', async () => {
  const caio = await conta('Caio'), L = `/ligas/${(await caio('POST', '/ligas', LIGA)).v.codigo}`
  await caio('POST', `${L}/comecar`)
  let jogadas = 0
  for (let turno = 0; turno < 70; turno++) if ((await caio('POST', `${L}/jogar`, { turno })).status === 200) jogadas++
  assert.equal(jogadas, 60)
  agora += 3600_001
  assert.equal((await caio('POST', `${L}/jogar`, { turno: 60 })).status, 200, 'uma hora depois, volta')
  const zeca = navegador('10.9.9.9')
  let barrado = 0
  for (let i = 0; i < 1510; i++) if ((await zeca('POST', '/sair')).status === 429) barrado++
  assert.equal(barrado, 10)
})

test('disco quase cheio: ninguem novo entra, quem joga continua', async () => {
  const davi = await conta('Davi'), L = `/ligas/${(await davi('POST', '/ligas', LIGA)).v.codigo}`
  await davi('POST', `${L}/comecar`)
  cheio = true
  assert.match((await davi('POST', '/ligas', LIGA)).v.erro, /lotado/)
  assert.match((await navegador()('POST', '/contas', { nome: 'Novo', email: 'novo@exemplo.com', senha: 'senha-de-teste' })).v.erro, /lotado/)
  assert.equal((await davi('POST', `${L}/jogar`, { turno: 0 })).status, 200)
  cheio = false
})

test('e-mail: teto por pessoa e no total', async () => {
  let foram = 0
  const c = comTeto({ enviar: async () => { foram++ } }, 3, 10, relogio)
  const manda = async (para: string) => { try { await c.enviar(para, 'a', 'b') } catch { /* teto */ } }
  for (let i = 0; i < 5; i++) await manda('a@x.com')
  assert.equal(foram, 3)
  for (let i = 0; i < 5; i++) await manda(`${i}@x.com`)
  assert.equal(foram, 8) // convites e avisos param em 80% do total
  agora += 24 * 3600_000 + 1
  await manda('a@x.com')
  assert.equal(foram, 9)
})

test('e-mail: convites e avisos nao gastam a cota de confirmar conta e trocar senha', async () => {
  const correio = comTeto({ enviar: async () => {} }, 3, 20, relogio)
  const passam = async (quantas: number, prioridade?: 'confirmacao' | 'senha', para?: string) => {
    let n = 0
    for (let i = 0; i < quantas; i++) await correio.enviar(para ?? `${prioridade}${i}@exemplo.com`, 'a', 'b', prioridade).then(() => n++, () => {})
    return n
  }
  assert.equal(await passam(4, undefined, 'ana@exemplo.com'), 3, 'teto por endereco')
  assert.equal(await passam(1, 'senha', 'ana@exemplo.com'), 1, 'a senha dela tem cota propria')
  assert.equal(await passam(30), 12) // 3 + 1 + 12 = 16
  assert.equal(await passam(5, 'confirmacao'), 2) // 18
  assert.equal(await passam(5, 'senha'), 2) // 20
})

test('nomes nao levam endereco de site, e IPv6 vale pela rede', () => {
  for (const ruim of ['acesse x.ru', 'bit.ly/x', 'www.x', 'http://a', 'fulano.shop']) assert.throws(() => texto(ruim, 'Nome', 40))
  for (const bom of ['J.R. Silva', 'Dr. João', 'Liga 2.0', 'Zé da Silva']) assert.equal(texto(bom, 'Nome', 40), bom)
  assert.equal(redeDe('2001:db8:1:2:aaaa:bbbb:cccc:dddd'), redeDe('2001:0db8:1:2::7'))
  assert.notEqual(redeDe('2001:db8:1:3::7'), redeDe('2001:db8:1:2::7'))
  assert.equal(redeDe('1.2.3.4'), '1.2.3.4')
})

test('um lance que perdeu a validade cai sozinho; o resto das ordens vale', async () => {
  const edu = await conta('Edu'), codigo = (await edu('POST', '/ligas', LIGA)).v.codigo, L = `/ligas/${codigo}`
  await edu('POST', `${L}/comecar`)
  const { clube, liga } = (await edu('GET', L)).v as Visao, vende = liga!.clubes.find((c) => !c.humano && c.jogadores.some((j) => lanceMinimo(liga!, clube!, c, j)))!
  const alvo = vende.jogadores.find((j) => lanceMinimo(liga!, clube!, vende, j))!, titular = (id: number) => clube!.escalacao.includes(id)
  // um reserva de linha entra no lugar de um titular da mesma posicao
  const fora = clube!.jogadores.find((j) => j.pos !== 'G' && !titular(j.id) && clube!.jogadores.some((k) => k.pos === j.pos && titular(k.id)))!
  const sai = clube!.escalacao.find((id) => clube!.jogadores.find((j) => j.id === id)!.pos === fora.pos)!, escalacao = clube!.escalacao.map((id) => (id === sai ? fora.id : id))
  assert.equal((await edu('PUT', `${L}/ordens`, { turno: 0, ordens: { escalacao, reservas: [], trocas: [], batedor: null, ingresso: 137, lances: [{ jogador: alvo.id, valor: 900_000_000 }], recusarAumento: false } })).status, 200)
  // o clube que vendia ganha dono: o jogador nao esta mais a venda
  const s = banco.sala(codigo)!
  s.liga!.clubes.find((c) => c.id === vende.id)!.humano = true
  banco.gravarSala(s)
  assert.equal((await edu('POST', `${L}/jogar`, { turno: 0 })).status, 200)
  const meu = banco.sala(codigo)!.liga!.clubes.find((c) => c.id === clube!.id)!
  assert.deepEqual([meu.ingresso, [...meu.escalacao].sort()], [137, [...escalacao].sort()], 'escalacao e ingresso valeram')
})

test('pedidos vazios nao fecham o cadastro, e o limite de senha nao se dribla mudando a pontuacao', async () => {
  for (let i = 0; i < 40; i++) { const c = navegador(); for (let k = 0; k < 11; k++) await c('POST', '/contas', { convite: 'x' }) }
  await conta('Fabi')
  let passou = 0
  for (const t of ['51999998888', '51 999998888', '(51)999998888', '(51) 99999-8888', '+5551999998888', '5551999998888']) try { contas.limitarEsqueci(t, `10.7.0.${passou}`); passou++ } catch { /* limite */ }
  assert.equal(passou, 3)
  for (const login of [{ toString: 1, valueOf: 1 }, [], 5]) assert.equal((await navegador()('POST', '/entrar', { login, senha: 'x' })).status, 400)
})

test('medicao: repetir uma acao sem parar nao enche o banco', () => {
  let gravados = 0
  const m = new Medicao({ anotar: () => { gravados++ }, sala: () => null } as unknown as Banco, relogio)
  const eu = { codigo: 'ABCDEF', amigo: 0 } as never
  for (let i = 0; i < 2000; i++) m.pedido({ method: 'PUT', headers: {} } as never, '/ligas/ABCDEF/ordens', { conta: 7, eu, p: { turno: 0 } }, {})
  assert.ok(gravados <= 301, `${gravados}`)
})

test('apagar a conta: some o que identifica a pessoa, e a liga dos outros continua', async () => {
  const gil = await conta('Wxyz'), codigo = (await gil('POST', '/ligas', LIGA)).v.codigo, L = `/ligas/${codigo}`
  const iris = await conta('Iris'), nara = await conta('Nara')
  for (const n of ['Iris', 'Nara']) banco.novoTecnico({ codigo, contaId: banco.contaPor(`${n.toLowerCase()}@exemplo.com`)!.id, dono: false })
  await gil('POST', `${L}/comecar`)
  const jogar = () => { banco.gravarSala({ ...banco.sala(codigo)!, prazo: agora - 1 }); salas.passarPrazos() }
  for (let turno = 0; turno < 14; turno++) jogar()
  const c = banco.contaPor('wxyz@exemplo.com')!
  banco.esquecerConta(c.id, `Técnico ${c.id}`, 'a.b')
  assert.equal((await gil('GET', '/eu')).status, 401)
  assert.equal(banco.contaPor('wxyz@exemplo.com'), null)
  const tudo = JSON.stringify([banco.sala(codigo), banco.tecnicos(codigo), banco.rodadas(codigo).map((r) => banco.relatorio(codigo, r.turno))])
  assert.ok(!/wxyz/i.test(tudo))
  // quem saiu nao segura a rodada dos outros
  assert.deepEqual([((await iris('GET', L)).v as Visao).faltam, ((await nara('GET', L)).v as Visao).faltam], [['Iris', 'Nara'], ['Iris', 'Nara']])
  // a liga segue jogando
  jogar()
  assert.equal(banco.sala(codigo)!.liga!.turno, 15)
})

test('o contato do convidado some depois que o convite e usado ou vence', async () => {
  const hugo = await conta('Hugo'), L = `/ligas/${(await hugo('POST', '/ligas', LIGA)).v.codigo}`
  await hugo('POST', `${L}/convites`, { nome: 'Ivo', celular: '51 98888-7777' })
  banco.limpar(agora + 59 * 24 * 3600_000); assert.equal((await hugo('GET', `${L}/convites`)).v.length, 1)
  banco.limpar(agora + 61 * 24 * 3600_000); assert.equal((await hugo('GET', `${L}/convites`)).v.length, 0)
})
