// A pagina de numeros: so quem cuida do jogo ve, e o que ve sao contagens.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { Admin } from '../servidor/admin.ts'
import { Banco } from '../servidor/banco.ts'
import { Contas } from '../servidor/contas.ts'
import { Convites } from '../servidor/convites.ts'
import { criarServidor } from '../servidor/http.ts'
import { Medicao } from '../servidor/medicao.ts'
import { Salas } from '../servidor/salas.ts'

let agora = Date.parse('2026-12-24T12:00:00-03:00')
const relogio = () => agora
const cartas: string[] = []
const correio = { enviar: async (_para: string, _assunto: string, texto: string) => { cartas.push(texto) } }
const banco = new Banco(':memory:')
const contas = new Contas(banco, relogio), convites = new Convites(banco, 'https://liga.exemplo', correio, relogio), salas = new Salas(banco, convites, null, relogio)
const servico = { salas, contas, convites, correio, seguro: false, proxy: true, medicao: new Medicao(banco, relogio) }
async function ligar(admin?: Admin) {
  const s = criarServidor({ ...servico, admin }, '/nao/existe').listen(0, '127.0.0.1')
  await new Promise((r) => s.once('listening', r))
  after(() => { s.close(); s.closeAllConnections() })
  return `http://127.0.0.1:${(s.address() as AddressInfo).port}/api`
}
const base = await ligar(new Admin(' Chefe@Exemplo.com ', relogio)), semAdmin = await ligar()
after(() => banco.fechar())

let visita = 0
function navegador() {
  let biscoito = ''
  const ip = `10.2.0.${++visita}`
  return async (metodo: string, caminho: string, dados?: unknown, onde = base) => {
    const r = await fetch(onde + caminho, { method: metodo, headers: { cookie: biscoito, 'x-foot98': '1', 'x-forwarded-for': ip }, ...(metodo !== 'GET' && { body: JSON.stringify(dados ?? {}) }) })
    const novo = r.headers.get('set-cookie')
    if (novo) biscoito = novo.split(';')[0]
    return { status: r.status, v: (await r.json()) as any }
  }
}
async function criar(nome: string, email: string) {
  const n = navegador()
  assert.equal((await n('POST', '/contas', { nome, email, senha: 'senha-de-teste' })).status, 200)
  return n
}

test('numeros: so a conta confirmada do ADMIN_EMAIL ve, e ve so contagens', async () => {
  assert.equal((await navegador()('GET', '/admin/numeros')).status, 401)
  const outra = await criar('Beltrana', 'beltrana@exemplo.com')
  assert.equal((await outra('GET', '/admin/numeros')).status, 404)
  assert.equal((await outra('GET', '/eu')).v.admin, undefined)

  // o e-mail certo, mas sem abrir o link: ainda nao e ninguem
  const chefe = await criar('Fulano', 'chefe@exemplo.com')
  assert.equal((await chefe('GET', '/admin/numeros')).status, 404)
  assert.equal((await chefe('GET', '/eu')).v.admin, undefined)

  await chefe('POST', '/email/confirmar', { chave: cartas.at(-1)!.split('#')[1].split('\n')[0] })
  assert.equal((await chefe('GET', '/eu')).v.admin, true)
  const r = await chefe('GET', '/admin/numeros')
  assert.equal(r.status, 200)
  assert.equal(r.v.dias, 7)
  assert.deepEqual(r.v.secoes[0].linhas[0], { nome: 'Contas criadas', recente: 2, total: 2 })
  assert.ok(!/@|Fulano|Beltrana/.test(JSON.stringify(r.v)), 'nenhum nome nem e-mail')
  assert.equal((await chefe('GET', '/admin/numeros?dias=30')).v.dias, 30)
  assert.equal((await chefe('GET', '/admin/numeros?dias=999999')).v.dias, 7)

  // sem ADMIN_EMAIL, nem a mesma conta ve
  assert.equal((await chefe('GET', '/admin/numeros', undefined, semAdmin)).status, 404)
  assert.equal((await chefe('GET', '/eu', undefined, semAdmin)).v.admin, undefined)

  // a conta e refeita no maximo uma vez por minuto
  await criar('Sicrana', 'sicrana@exemplo.com')
  assert.equal((await chefe('GET', '/admin/numeros')).v.secoes[0].linhas[0].total, 2)
  agora += 61_000
  assert.equal((await chefe('GET', '/admin/numeros')).v.secoes[0].linhas[0].total, 3)
})
