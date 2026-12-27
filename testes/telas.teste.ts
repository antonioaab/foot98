// As telas de verdade, num navegador simulado, contra a API de verdade.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { Window } from 'happy-dom'
import { createServer } from 'vite'
import { Banco } from '../servidor/banco.ts'
import { Contas } from '../servidor/contas.ts'
import { Convites } from '../servidor/convites.ts'
import { criarServidor } from '../servidor/http.ts'
import { Salas } from '../servidor/salas.ts'

let salto = 0 // adianta o relogio do servidor
const banco = new Banco(':memory:'), contas = new Contas(banco), convites = new Convites(banco, 'http://liga.teste'), salas = new Salas(banco, convites, null, () => Date.now() + salto)
const servidor = criarServidor({ salas, contas, convites, correio: null, seguro: false, proxy: false, contato: 'contato@exemplo.com' }, '/nao/existe').listen(0, '127.0.0.1')
await new Promise((r) => servidor.once('listening', r))
const base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`

const janela = new Window({ url: 'http://liga.teste/' })
const erros: string[] = []
const falar = console.error
console.error = (...x: unknown[]) => { erros.push(x.map(String).join(' ')) }
let biscoito = ''
const naRede = fetch
const G = globalThis as Record<string, unknown>
for (const k of ['window', 'document', 'location', 'history', 'localStorage', 'HTMLElement', 'HTMLIFrameElement', 'Node', 'Event', 'MutationObserver', 'addEventListener', 'removeEventListener']) Object.defineProperty(globalThis, k, { configurable: true, writable: true, value: k === 'window' ? janela : typeof (janela as any)[k] === 'function' && k.endsWith('Listener') ? (janela as any)[k].bind(janela) : (janela as any)[k] })
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: janela.navigator })
G.scrollTo = () => Promise.resolve() // como nos Chrome novos
G.fetch = async (caminho: string, o: RequestInit = {}) => {
  const r = await naRede(base + caminho, { ...o, headers: { ...(o.headers as object), cookie: biscoito } })
  const novo = r.headers.get('set-cookie')
  if (novo) biscoito = novo.split(';')[0]
  return r
}

const vite = await createServer({ configFile: 'vite.config.ts', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' })
const { createElement } = await import('react'), { createRoot } = await import('react-dom/client')
const { App } = await vite.ssrLoadModule('/App.tsx')
// a tela olha o jogo a cada 2 s; aqui, dez vezes mais depressa
const bater = globalThis.setInterval
G.setInterval = (f: () => void, ms: number) => bater(f, ms / 10)
let raiz: ReturnType<typeof createRoot> | null = null
after(async () => { raiz?.unmount(); console.error = falar; await vite.close(); await janela.happyDOM.close(); servidor.close(); servidor.closeAllConnections(); banco.fechar() })

const doc = janela.document as unknown as Document
const texto = () => doc.body.textContent ?? ''
async function ate(f: () => unknown, oque: string) {
  for (let i = 0; i < 200; i++) { if (f()) return; await new Promise((r) => setTimeout(r, 20)) }
  assert.fail(`esperei por: ${oque}\n${texto().slice(0, 700)}\n${erros.slice(0, 2).join('\n')}`)
}
const ver = (t: string) => ate(() => texto().includes(t), t)
const botao = (t: string, onde: ParentNode = doc) => [...onde.querySelectorAll('button')].find((b) => b.textContent!.trim().startsWith(t)) as HTMLButtonElement | undefined
const respirar = () => new Promise((r) => setTimeout(r, 30))
async function clicar(t: string, onde?: ParentNode) { await ate(() => botao(t, onde) && !botao(t, onde)!.disabled, `botao ${t}`); botao(t, onde)!.click(); await respirar() }
async function escrever(campo: Element, v: string) {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(campo), 'value')!.set!.call(campo, v)
  campo.dispatchEvent(new (janela as any).Event(campo.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
  await respirar()
}
const campo = (rotulo: string) => [...doc.querySelectorAll('label')].find((l) => l.textContent!.startsWith(rotulo))!.querySelector('input, select')!
async function abrir(caminho: string) {
  raiz?.unmount()
  janela.happyDOM.setURL(`http://liga.teste${caminho}`)
  doc.body.innerHTML = '<div id="app"></div>'
  raiz = createRoot(doc.getElementById('app')!)
  raiz.render(createElement(App))
  await respirar()
}
const enviarForm = async (t: string) => { await clicar(t); }

for (const regras of ['original', 'melhorada'] as const) test(`${regras}: do convite ao fim da temporada, clicando`, async () => {
  biscoito = ''; erros.length = 0
  const login = `ana.${regras}@exemplo.com`
  await abrir('/')
  await ate(() => doc.querySelector('.privacidade a'), 'o contato do aviso de privacidade')
  assert.equal(doc.querySelector('.privacidade a')!.getAttribute('href'), 'mailto:contato@exemplo.com')
  await clicar('Criar conta')
  await ver('Criar sua conta')
  await escrever(campo('Seu nome'), 'Ana'); await escrever(campo('E-mail'), login); await escrever(campo('Senha'), 'senha-de-teste')
  await enviarForm('Criar conta')
  await ver('Olá, Ana.')

  await clicar('Criar liga')
  await escrever(campo('Nome da liga'), `Liga ${regras}`)
  if (regras === 'original') { (campo('Original.') as HTMLInputElement).click(); await respirar() }
  await escrever(campo('Duração de cada jogo'), '0')
  // paises: sem clubes que cheguem, a liga nao sai
  await ver('128 clubes: jogam os 32 mais fortes')
  ;(campo('De 2026.') as HTMLInputElement).click(); await ate(() => !texto().includes('mais fortes'), 'so ha o Brasil em 2026')
  if (regras === 'melhorada') { ;(campo('De 1999.') as HTMLInputElement).click(); await ver('128 clubes') }
  if (regras === 'original') {
    ;(campo('De 1997.') as HTMLInputElement).click(); await ver('44 clubes: jogam os 32 mais fortes')
    await clicar('Limpar'); await ver('0 de 32 clubes')
    ;(campo('Espanha') as HTMLInputElement).click(); await ver('20 de 32 clubes: marque mais países')
    await enviarForm('Criar liga'); await ver('Escolha países que somem pelo menos 32 clubes')
    ;(campo('França') as HTMLInputElement).click(); await ver('41 clubes')
  }
  await enviarForm('Criar liga')
  await ver('Técnicos: 1 de 8')
  await ver(regras === 'original' ? 'times: França e Espanha, elencos de 1997' : 'times: Brasil, elencos de 1999')

  // convida pelo celular; a Bia entra em outro navegador
  await escrever(campo('Nome'), 'Bia'); await escrever(campo('Celular'), regras === 'original' ? '51 98888-1111' : '51 98888-2222')
  await enviarForm('Criar convite')
  await ver('Mandar pelo WhatsApp')
  const link = (doc.querySelector('.copiar input') as HTMLInputElement).value, daAna = biscoito, daLiga = janela.location.pathname
  biscoito = ''
  await abrir(link.replace('http://liga.teste', ''))
  await ver('Ana chamou você'); await ver(regras === 'original' ? 'Regras: Original' : 'Regras: Melhorada')
  await escrever(campo('Senha'), 'senha-da-bia')
  await enviarForm('Criar conta')
  await ver('Esperando Ana começar')
  const daBia = biscoito
  biscoito = daAna
  await abrir(daLiga)
  await clicar('Começar a liga com 2 técnicos'); await ver('Estão na liga: Ana, Bia.')
  assert.ok(!texto().includes('Vão ficar de fora'), 'a Bia ja aceitou')
  await clicar('Começar', doc.querySelector('dialog')!)
  await ver('Próximo jogo')
  assert.match(doc.querySelector('.apito')!.textContent!, /^Juiz: .+ \(.+\)\. (Não costuma puxar para nenhum lado|Costuma puxar (um pouco )?para o .+)\.$/)

  // time: um toque troca titular e reserva; programa uma troca; mexe no ingresso
  const linha = (cls: string) => [...doc.querySelectorAll(`.elenco tr.${cls}`)].find((l) => !l.classList.contains('pos-G'))!
  const nome = linha('banco').querySelector('.nome')!.textContent!
  await clicar('Time', linha('banco'))
  const dele = [...doc.querySelectorAll('.elenco tbody tr')].find((l) => l.textContent!.includes(nome))!
  assert.ok(dele.classList.contains('time')); assert.equal(doc.querySelectorAll('.elenco tr.time').length, 11)
  await clicar('Programar uma troca')
  assert.equal(doc.querySelectorAll('.trocas li').length, 1)
  await ver('Há mudanças que ainda não valem')

  // ingresso com centavos, digitado
  const preco = [...doc.querySelectorAll('label')].find((l) => l.textContent!.startsWith('Preço do ingresso'))?.querySelector('input') as HTMLInputElement | undefined
  if (preco) {
    const novo = (Number(preco.min) + 1.37).toFixed(2)
    await escrever(preco, novo); assert.equal(preco.value, novo)
    await escrever(preco, ''); assert.equal(preco.value, '', 'da para apagar e digitar de novo'); await escrever(preco, novo)
  }

  // mercado: o campo do lance nao perde o foco ao digitar
  await clicar('Mercado')
  await ver('Comprar de um clube')
  const comprar = doc.querySelector('.mercado .lance') as Element | null
  assert.ok(comprar, 'ha quem comprar logo no comeco')
  await clicar('Mínimo', comprar)
  const input = doc.querySelector('.mercado .time .lance input') as HTMLInputElement, minimo = Number(input.value)
  await escrever(input, String(minimo + 1000))
  assert.ok(doc.contains(input), 'o campo continua o mesmo')
  await clicar('Guardar ordens')
  await ver('Suas ordens estão guardadas')

  for (const [aba, t] of [['Clube', 'Extrato'], ['Tabela', 'Classificação'], ['Rodada', 'ainda não foi jogada']]) { await clicar(aba, doc.querySelector('nav')!); await ver(t) }

  // joga e assiste
  await clicar('Clube', doc.querySelector('nav')!)
  // falta a Bia: o botao espera por ela
  await ver('Só dá para adiantar com as ordens de todos. Faltam: Bia.')
  assert.ok(botao('Jogar a rodada agora')!.disabled)
  const codigo = daLiga.split('/')[2], chamar = (metodo: string, c: string, d?: object) => (globalThis.fetch as any)(`/api/ligas/${codigo}${c}`, { method: metodo, headers: { 'x-foot98': '1' }, ...(d && { body: JSON.stringify(d) }) }).then((r: Response) => r.json())
  biscoito = daBia
  const { escalacao, reservas, ingresso } = (await chamar('GET', '')).clube
  await chamar('PUT', '/ordens', { turno: 0, ordens: { escalacao, reservas, trocas: [], batedor: null, ingresso, lances: [], recusarAumento: false } })
  biscoito = daAna
  await abrir(daLiga); await ate(() => doc.querySelector('nav'), 'a liga abrir') // numa maquina lenta, demora mais que o respiro
  await clicar('Clube', doc.querySelector('nav')!); await ver('Todos já mandaram ordens.')
  await clicar('Jogar a rodada agora'); await clicar('Jogar agora')
  await ver('Apitar o começo')
  assert.ok(!doc.querySelector('.caixa'), 'o caixa nao conta o resultado antes da hora')
  await clicar('Apitar o começo'); await clicar('Ir para o fim')
  await ver('Juiz: ')
  await ver('Transferências'); await ver('Força do seu time')
  assert.ok(doc.querySelector('.caixa'))

  // ate virar a temporada, com a Bia assistindo a cada uma
  for (let turno = 1; turno < 19; turno++) { banco.gravarSala({ ...banco.sala(codigo)!, prazo: 1 }); salas.passarPrazos() }
  biscoito = daBia
  await abrir(daLiga)
  await clicar('Ir para o fim')
  await ver('Fim da temporada 1')
  // o historico: mercado e tecnicos
  await clicar('Mercado', doc.querySelector('nav')!); await ver('Nenhum negócio nesta temporada ainda.')
  await escrever(campo('Temporada'), '1'); await ate(() => doc.querySelectorAll('.historico li').length > 5, 'as transferencias da temporada 1')
  assert.match(doc.querySelector('.historico')!.textContent!, /Leilão, (mínimo R\$|sem mínimo)/)
  await clicar('Meu clube', doc.querySelector('main')!); await respirar()
  await clicar('Tabela', doc.querySelector('nav')!); await ver('Dança dos técnicos'); assert.match(texto(), /Temporada 1, .+ demite /)
  await clicar('Rodada', doc.querySelector('nav')!); await clicar('Ir para o fim')
  const placares = [...doc.querySelectorAll('.placarzinho')].map((x) => x.textContent)
  assert.ok(placares.every((p) => /^\d+ × \d+/.test(p!)))
  for (const [aba, t] of [['Time', 'Trocas programadas'], ['Mercado', 'Leilões abertos'], ['Tabela', 'Campeões'], ['Clube', 'Regras da liga']]) { await clicar(aba, doc.querySelector('nav')!); await ver(t) }
  assert.ok(!texto().includes('Você organiza a liga'), 'a Bia nao e dona')
  await clicar('Tabela', doc.querySelector('nav')!)
  ;(doc.querySelector('.classificacao button.nu') as HTMLButtonElement).click()
  await ver('Técnico:')

  assert.deepEqual(erros, [], 'nada no console')
})

test('confirmar o e-mail pelo link pede para entrar na conta', async () => {
  biscoito = ''; erros.length = 0
  const chave = contas.confirmacao(banco.contaPor('ana.original@exemplo.com')!)
  await abrir(`/confirmar#${chave}`); await ver('Entre na sua conta para confirmar')
  assert.equal(banco.contaPor('ana.original@exemplo.com')!.confirmado, false)
  await escrever(campo('E-mail ou celular'), 'ana.original@exemplo.com'); await escrever(campo('Senha'), 'senha-de-teste')
  await enviarForm('Entrar'); await ver('E-mail confirmado.')
  assert.equal(banco.contaPor('ana.original@exemplo.com')!.confirmado, true)
  await clicar('Ir para o início'); await ver('Olá, Ana.')
  await abrir(`/confirmar#${chave}`); await ver('não vale mais')
  assert.deepEqual(erros, [], 'nada no console')
})

test('entrar, errar a senha e voltar', async () => {
  biscoito = ''; erros.length = 0
  await abrir('/')
  await ver('Primeira vez aqui?')
  await escrever(campo('E-mail ou celular'), 'ana.original@exemplo.com'); await escrever(campo('Senha'), 'errada-errada')
  await enviarForm('Entrar'); await ver('não conferem')
  await escrever(campo('Senha'), 'senha-de-teste')
  await enviarForm('Entrar'); await ver('Olá, Ana.')
  await clicar('Liga original'); await ver('temporada 2')
  // com uma liga so, o nome dela leva ao inicio; com duas, abre a troca
  await clicar('Liga original'); await ver('Suas ligas')
  await clicar('Criar liga')
  await escrever(campo('Nome da liga'), 'Liga nova')
  await enviarForm('Criar liga')
  await ver('Técnicos: 1 de 8')
  assert.equal(doc.querySelector('.volta .bolinha')?.textContent, '1', 'a outra liga espera ordens')
  await clicar('Liga nova'); await ver('Trocar de liga'); await ver('Mandar as ordens da rodada')
  await clicar('Liga original', doc.querySelector('dialog')!); await ver('temporada 2')
  assert.equal(janela.location.pathname !== '/', true)
  // com mudancas por guardar, pergunta antes de sair
  const respostas = [false, true], perguntas: string[] = []
  G.confirm = (t: string) => { perguntas.push(t); return respostas.shift() }
  if (botao('Ir para o fim')) await clicar('Ir para o fim')
  await clicar('Time', doc.querySelector('nav')!)
  await clicar('Programar uma troca'); await ver('Há mudanças que ainda não valem')
  await clicar('Liga original'); await clicar('Liga nova', doc.querySelector('dialog')!)
  assert.ok(perguntas.length === 1 && texto().includes('temporada 2'), 'ficou')
  await clicar('Liga nova', doc.querySelector('dialog')!); await ver('Técnicos: 1 de 8')
  await clicar('Liga nova'); await clicar('Início e nova liga'); await ver('Convidar os amigos e começar a liga')
  assert.deepEqual(erros, [], 'nada no console')
  await clicar('Sair da conta'); await ver('Primeira vez aqui?')
})

test('ao vivo: assiste, troca com a bola rolando, responde a parada e ve o fim', async () => {
  biscoito = ''; erros.length = 0
  await abrir('/')
  await escrever(campo('E-mail ou celular'), 'ana.melhorada@exemplo.com'); await escrever(campo('Senha'), 'senha-de-teste')
  await enviarForm('Entrar'); await clicar('Criar liga')
  await escrever(campo('Nome da liga'), 'Liga ao vivo')
  await escrever(campo('Duração de cada jogo'), '90'); await escrever(campo('Parada em lesão'), '120')
  await ver('uma parada inteira dá 2 min')
  await enviarForm('Criar liga'); await ver('90 minutos por jogo')
  // sozinha e com convite no ar: avisa, e da para voltar
  await escrever(campo('Nome'), 'Rui'); await escrever(campo('Celular'), '51 98888-3333'); await enviarForm('Criar convite'); await ver('Esperando resposta: 1')
  await clicar('Começar a liga com 1 técnico'); await ver('Começar só com você?'); await ver('Vão ficar de fora, porque ainda não aceitaram o convite: Rui.')
  await clicar('Voltar e convidar'); await ver('Técnicos: 1 de 8'); assert.ok(!doc.querySelector('dialog'))
  await clicar('Começar a liga com 1 técnico'); await clicar('Começar assim mesmo'); await ver('Próximo jogo')
  const codigo = janela.location.pathname.split('/')[2], api = (metodo: string, c: string, d?: object) => (globalThis.fetch as any)(`/api/ligas/${codigo}${c}`, { method: metodo, headers: { 'x-foot98': '1' }, ...(d && { body: JSON.stringify(d) }) }).then((r: Response) => r.json())
  const nav = () => doc.querySelector('nav')!, prancheta = () => [...doc.querySelectorAll('section.janela')].find((x) => /Sua vez|Substituições/.test(x.textContent!)) as Element

  let respondeu = false
  for (let turno = 0; turno < 40 && !respondeu; turno++) {
    const v = await api('GET', '')
    if (!v.clube) await api('POST', '/convite-de-clube', { turno, clube: v.eu.propostas[0] })
    // o prazo chega sozinho, com a pagina aberta: a tela vai para o estadio
    await api('POST', '/jogar', { turno })
    await abrir(`/liga/${codigo}`)
    await ver('Ao vivo:'); await ver('Outros jogos'); await ver('Escalações')
    await ate(() => doc.querySelectorAll('.escalacoes ol')[1]?.children.length! >= 11 && doc.querySelectorAll('.escalacoes ol')[0].children.length >= 11, 'os dois times')
    // na Copa, cada fase tem menos jogos; fora dela, o proprio time ve os dos outros
    assert.equal(doc.querySelectorAll('.jogos.com-minuto li').length, (await api('GET', '/aovivo')).aovivo.jogos.length - 1)
    if (turno === 0) assert.deepEqual([...doc.querySelectorAll('.divisao h3')].map((x) => x.textContent), ['4ª divisão (a sua)', '1ª divisão', '2ª divisão', '3ª divisão'])
    assert.ok([...doc.querySelectorAll('.jogos .publico')].every((x) => /^[\d.,]+ (mil )?pessoas(, lotado)?$/.test(x.textContent!)))
    assert.ok(!botao('Guardar ordens'))
    if (turno === 0) {
      salto += 20 * 60_000; await ver("20'")
      const a = (await api('GET', '/aovivo')).aovivo
      // uma lesao antes dos 20 ja pode ter gastado troca, feita pelo servidor
      if (!a.meu.decidir) { await clicar('Incluir troca'); await clicar('Trocar agora'); await ver(`Restam ${4 - a.meu.usadas} de 5`); assert.equal((await api('GET', '/aovivo')).aovivo.meu.usadas, a.meu.usadas + 1) }
      await clicar('Time', nav()); await ver('O time e o mercado abrem de novo'); await clicar('Rodada', nav())
      const antes = doc.querySelector('.escalacoes')!.textContent
      await clicar('Ver'); await ate(() => doc.querySelectorAll('.escalacoes li').length >= 22 && doc.querySelector('.escalacoes')!.textContent !== antes, 'as escalacoes do outro jogo'); await clicar('Meu jogo')
    }
    for (let i = 0; i < 400; i++) {
      const a = (await api('GET', '/aovivo')).aovivo
      if (!a) break
      if (a.meu?.decidir) {
        await ver('Sua vez'); await ver('Jogo parado')
        await ate(() => doc.title.startsWith("(!)"), "o titulo da aba chamar")
        const parada = a.jogos[a.meu.jogo].parado.ate
        await clicar('Seguir com o programado', prancheta())
        // no mesmo minuto pode vir outra parada: ai a tela continua pedindo, e a volta seguinte responde
        let d = a
        const mesma = () => d?.meu?.decidir && d.jogos[d.meu.jogo].parado.ate === parada
        for (let k = 0; k < 200 && mesma(); k++) { await respirar(); d = (await api('GET', '/aovivo')).aovivo }
        assert.ok(!mesma(), 'o jogo voltar')
        if (!d?.meu?.decidir) await ate(() => !texto().includes('Sua vez'), 'a tela voltar ao jogo')
        respondeu = true
      } else salto += 60_000
    }
    await ver('Transferências')
    assert.ok(botao('Guardar ordens'), 'a janela abriu de novo')
  }
  assert.ok(respondeu, 'houve uma parada')
  assert.deepEqual(erros, [], 'nada no console')
})
