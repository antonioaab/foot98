import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'
import { Recusa } from '../motor/liga.ts'
import type { Salas } from './salas.ts'
import { type Contas, SemAcesso, SESSAO_DIAS, textoDe } from './contas.ts'
import type { Convites } from './convites.ts'
import type { Conta } from './banco.ts'
import type { Correio } from './correio.ts'
import type { Medicao, Visto } from './medicao.ts'
import type { Admin } from './admin.ts'

const TIPOS: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }
const LIMITE = 64 * 1024

class Grande extends Error {}
class Demais extends Error {}
const HORA = 3600_000

/** Em IPv6 cada casa recebe 2^64 enderecos: vale a rede dela (/64), ou trocar de endereco furaria os limites. */
export function redeDe(ip: string): string {
  if (!ip.includes(':') || ip.includes('.')) return ip
  const [a, b = ''] = ip.split('%')[0].split('::'), x = a ? a.split(':') : [], y = b ? b.split(':') : []
  return [...x, ...(ip.includes('::') ? Array(Math.max(0, 8 - x.length - y.length)).fill('0') : []), ...y].slice(0, 4).map((p) => p.replace(/^0+(?=.)/, '')).join(':')
}

async function corpo(req: IncomingMessage): Promise<Record<string, unknown>> {
  const partes: Buffer[] = []
  let tamanho = 0
  for await (const p of req) {
    if ((tamanho += p.length) > LIMITE) throw new Grande()
    partes.push(p)
  }
  let v: unknown
  try { v = JSON.parse(Buffer.concat(partes).toString('utf8') || '{}') } catch { throw new Recusa('Pedido mal formado.') }
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Recusa('Pedido mal formado.')
  return v as Record<string, unknown>
}

export interface Servico { salas: Salas; contas: Contas; convites: Convites; correio: Correio | null; seguro: boolean; proxy: boolean; medicao?: Medicao; admin?: Admin; contato?: string | null; cheio?: () => boolean } // contato: o e-mail do aviso de privacidade; cheio: falta disco para gente nova

export function criarServidor({ salas, contas, convites, correio, seguro, proxy, medicao, admin, contato = null, cheio }: Servico, dist: string) {
  // __Host-: o navegador so aceita com https e sem subdominio no meio
  const BISCOITO = seguro ? '__Host-foot98' : 'foot98'
  const biscoito = (valor: string, dias: number) => `${BISCOITO}=${valor}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${dias * 86400}${seguro ? '; Secure' : ''}`
  const sessaoDe = (req: IncomingMessage) => (req.headers.cookie ?? '').split(/;\s*/).find((c) => c.startsWith(`${BISCOITO}=`))?.slice(BISCOITO.length + 1)
  // atras do proxy, quem fala conosco e ele; o endereco de verdade e o ultimo que ele anotou
  const ipDe = (req: IncomingMessage) => redeDe((proxy && String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1)?.trim()) || req.socket.remoteAddress || '?')

  const api = async (req: IncomingMessage, res: ServerResponse, caminho: string, visto: Visto): Promise<unknown> => {
    const rota = `${req.method} ${caminho}`, sessao = sessaoDe(req), ip = ipDe(req)
    // a tela pergunta umas 40 vezes por minuto; varias pessoas podem sair pelo mesmo endereco
    if (contas.limite.estourou(`geral|${ip}`, 1500)) throw new Demais()
    contas.limite.contar(`geral|${ip}`, 60_000)
    const temLugar = () => { if (cheio?.()) throw new Recusa('O Foot 98 está lotado no momento. Tente de novo mais tarde.') }
    // um site de fora nao consegue mandar este cabecalho: protege contra pedidos forjados
    if (req.method !== 'GET' && req.headers['x-foot98'] !== '1') throw new Recusa('Pedido mal formado.')
    // o corpo chega antes de qualquer leitura do banco: dai em diante e tudo sincrono
    const p = req.method === 'GET' ? {} : await corpo(req)
    visto.p = p
    const confirmar = (conta: Conta) => {
      const chave = contas.confirmacao(conta)
      correio!.enviar(conta.email!, 'Confirme seu e-mail no Foot 98', `Oi, ${conta.nome}! Para receber os avisos das suas ligas neste e-mail, abra este link em até dois dias:\n${convites.link('confirmar', chave)}\n\nSe não foi você que criou a conta, ignore este e-mail: nada mais vai chegar.`, 'confirmacao').catch((e) => console.error('e-mail de confirmação falhou:', e.message))
    }
    const abrir = (chave: string) => { res.setHeader('set-cookie', biscoito(chave, SESSAO_DIAS)); return { recado: 'Bem-vindo ao Foot 98.' } }

    switch (rota) {
      // publico: a pagina de quem ainda nao entrou precisa do contato
      case 'GET /site': return { contato }
      case 'POST /entrar': return abrir(await contas.entrar(p, ip))
      case 'POST /contas': {
        temLugar()
        const chave = await contas.criar(p, ip), nova = contas.quem(chave)
        // a conta ja existe: sem cota para a carta, a pessoa entra e pede outra depois
        if (correio && !nova.confirmado) try { confirmar(nova) } catch (e) { if (!(e instanceof Recusa)) throw e }
        return abrir(chave)
      }
      case 'POST /senha/nova': return abrir(await contas.redefinir(p, ip))
      case 'POST /sair': contas.sair(sessao); res.setHeader('set-cookie', biscoito('', 0)); return { recado: 'Até a próxima.' }
      case 'POST /convites/ver': {
        let eu = null
        try { eu = contas.quem(sessao) } catch (e) { if (!(e instanceof SemAcesso)) throw e }
        return convites.ver(p.chave, eu)
      }
      case 'POST /senha/esqueci': {
        const login = textoDe(p.login).slice(0, 200)
        contas.limitarEsqueci(login, ip)
        if (!correio) throw new Recusa('Este servidor não manda e-mail. Peça a quem cuida dele um link para trocar a senha.')
        const r = contas.redefinicao(login)
        // sem esperar o envio: o tempo de resposta nao denuncia se a conta existe
        if (r?.conta.email) correio.enviar(r.conta.email, 'Trocar a senha do Foot 98', `Oi, ${r.conta.nome}! Para escolher outra senha, abra este link em até uma hora:\n${convites.link('senha', r.chave)}\n\nSe não foi você que pediu, ignore este e-mail.`, 'senha').catch((e) => console.error('e-mail de senha falhou:', e.message))
        return { recado: 'Se houver uma conta com e-mail cadastrado, o link chega em instantes.' }
      }
    }

    const conta = contas.quem(sessao)
    visto.conta = conta.id
    salas.passarPrazos()
    switch (rota) {
      // confirmar pede a sessao da propria conta: so abrir o link nao pode confirmar uma conta que outra pessoa criou com o seu e-mail
      case 'POST /email/confirmar': contas.confirmar(conta, p.chave); return { recado: 'E-mail confirmado.' }
      // a rota mais cara: um limite proprio, por conta e por endereco (a tela pede umas 4 vezes por minuto)
      case 'GET /eu':
        if (contas.limite.estourou(`eu|${conta.id}`, 120) || contas.limite.estourou(`eu|${ip}`, 600)) throw new Demais()
        contas.limite.contar(`eu|${conta.id}`, 60_000); contas.limite.contar(`eu|${ip}`, 60_000)
        return { nome: conta.nome, email: conta.email, celular: conta.celular, confirmar: !!correio && !conta.confirmado, avisos: conta.avisos, ligas: salas.minhas(conta), ...(admin?.e(conta) && { admin: true }) }
      // quem nao e admin recebe o mesmo 'nao encontrado' de uma rota que nao existe
      case 'GET /admin/numeros': return admin?.e(conta) ? admin.uso(salas.banco, new URL(req.url!, 'http://x').searchParams.get('dias') === '30' ? 30 : 7) : undefined
      case 'POST /senha/trocar': abrir(await contas.trocarSenha(conta, p)); return { recado: 'Senha trocada. Os outros aparelhos saíram da conta.' }
      case 'POST /email/reenviar':
        if (!correio) throw new Recusa('Este servidor não manda e-mail.')
        confirmar(conta); return { recado: `Mandamos outro link para ${conta.email}.` }
      case 'PUT /avisos': salas.banco.querAvisos(conta.id, p.sim === true); return { recado: p.sim === true ? 'Avisos por e-mail ligados.' : 'Avisos por e-mail desligados.' }
      case 'POST /ligas': temLugar(); contas.tentar([[`ligas|${ip}`, 40]], 24 * HORA, 'Muitas ligas criadas hoje a partir daqui. Tente de novo amanhã.'); return salas.criar(conta, p)
      case 'POST /convites/aceitar': return salas.aceitar(conta, p.chave)
    }

    const m = /^\/ligas\/([A-Za-z0-9]{6})(\/.*)?$/.exec(caminho)
    if (!m) return undefined
    const eu = salas.tecnico(conta, m[1]), resto = m[2] ?? ''
    visto.eu = eu
    const convite = /^\/convites\/(\d{1,9})(\/reenviar)?$/.exec(resto)
    if (convite && req.method === 'POST' && convite[2]) return convites.reenviar(eu, Number(convite[1]))
    if (convite && req.method === 'DELETE' && !convite[2]) { convites.cancelar(eu, Number(convite[1])); return { recado: 'Convite cancelado.' } }
    const mercado = /^\/mercado\/(\d{1,4})$/.exec(resto)
    if (mercado && req.method === 'GET') return salas.mercado(eu, Number(mercado[1]))
    const relatorio = /^\/rodadas\/(\d{1,6})$/.exec(resto)
    if (relatorio && req.method === 'GET') return salas.relatorio(eu, Number(relatorio[1]))
    switch (`${req.method} ${resto}`) {
      case 'GET ': return salas.ver(eu)
      case 'GET /rodadas': return salas.banco.rodadas(eu.codigo)
      case 'GET /convites': return convites.listar(eu)
      case 'POST /convites': contas.tentar([[`convidar|${conta.id}`, 100]], 24 * HORA, 'Convites demais por hoje. Tente de novo amanhã.'); return convites.convidar(eu, p)
      case 'POST /comecar': salas.comecar(eu); return { recado: 'A liga começou!' }
      // cada rodada ocupa a maquina e uns 30 KB do disco: sem limite, uma pessoa so encheria o servidor
      case 'POST /jogar': contas.tentar([[`jogar|${eu.codigo}`, 60], [`jogar|${conta.id}`, 100], [`jogar|${ip}`, 300]], HORA, 'Muitas rodadas adiantadas em pouco tempo. Espere um pouco para jogar a próxima.'); salas.jogarAgora(eu, p.turno); return { recado: 'A rodada começou.' }
      case 'GET /aovivo': return { aovivo: salas.verAoVivo(eu, Number(new URL(req.url!, 'http://x').searchParams.get('jogo') ?? NaN)) }
      case 'POST /aovivo': salas.intervir(eu, p); return { recado: p.pronto === true ? 'Feito.' : 'Troca feita.' }
      case 'POST /convite-de-clube': return { recado: salas.aceitarProposta(eu, p.turno, p.clube) }
      case 'PUT /agenda': return { recado: salas.mudarAgenda(eu, p.agenda, p.ritmo) }
      case 'PUT /ordens': salas.mandar(eu, p.turno, p.ordens); return { recado: 'Ordens guardadas. Dá para mudar até o prazo.' }
      case 'POST /acao': return { recado: salas.agir(eu, p.turno, p.acao) }
    }
    return undefined
  }

  const arquivo = async (res: ServerResponse, caminho: string) => {
    let alvo = normalize(join(dist, decodeURIComponent(caminho)))
    if (alvo !== dist && !alvo.startsWith(dist + sep)) return void res.writeHead(404).end()
    if (!extname(alvo)) alvo = join(dist, 'index.html')
    try {
      const dados = await readFile(alvo)
      res.writeHead(200, {
        'content-type': TIPOS[extname(alvo)] ?? 'application/octet-stream',
        'cache-control': caminho.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
        'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
        'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff',
      }).end(dados)
    } catch { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Não encontrado') }
  }

  return createServer(async (req, res) => {
    const responder = (status: number, v: unknown) => res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }).end(JSON.stringify(v))
    try {
      const caminho = new URL(req.url ?? '/', 'http://x').pathname
      if (!caminho.startsWith('/api/')) return await arquivo(res, caminho)
      const visto: Visto = {}
      const r = await api(req, res, caminho.slice(4), visto)
      responder(r === undefined ? 404 : 200, r ?? { erro: 'Não encontrado.' })
      if (r !== undefined) medicao?.pedido(req, caminho.slice(4), visto, r)
    } catch (e) {
      if (e instanceof Recusa) responder(400, { erro: e.message })
      else if (e instanceof SemAcesso) responder(401, { erro: e.message })
      else if (e instanceof Demais) responder(429, { erro: 'Pedidos demais. Espere um minuto.' })
      else if (e instanceof Grande) { responder(413, { erro: 'Pedido grande demais.' }); req.destroy() }
      else if (e instanceof URIError || (e as { code?: string }).code === 'ERR_INVALID_URL') responder(400, { erro: 'Endereço inválido.' })
      else { console.error(e); responder(500, { erro: 'Algo deu errado no servidor. Tente de novo.' }) }
    }
  })
}
