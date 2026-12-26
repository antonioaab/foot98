import type { IncomingMessage } from 'node:http'
import { consertar } from '../motor/elenco.ts'
import { clubeDoAmigo } from '../motor/tecnicos.ts'
import type { Ordens } from '../motor/tipos.ts'
import type { VistaAoVivo } from './aovivo.ts'
import type { Banco, Tecnico } from './banco.ts'
import { Limite, resumo, textoDe } from './contas.ts'
import type { ConviteFeito } from './convites.ts'
import type { Visao } from './salas.ts'

/** O que o http.ts ja sabe de um pedido: o corpo, a conta e o tecnico. */
export interface Visto { p?: Record<string, unknown>; conta?: number; eu?: Tecnico }

interface Evento { conta?: number | null; codigo?: string | null; turno?: number | null; dados?: object; umaVez?: string | number }

const DIA = 24 * 3600_000
const POR_DIA = 300 // de cada conta: um uso normal nao chega perto, e uma repeticao sem fim nao enche o disco
const ACOES = ['leiloar', 'ampliar', 'emprestimo', 'pagar']

/**
 * Anota o que as pessoas fazem no jogo, depois que o pedido deu certo e ja foi respondido.
 * So guarda o que as outras tabelas nao contam, e nunca nome, e-mail ou celular.
 * Um erro aqui fica no log e nao chega ao jogo.
 */
export class Medicao {
  readonly banco: Banco
  readonly agora: () => number
  /** Do que so conta uma vez, o que ja foi gravado: as telas perguntam a cada poucos segundos. */
  readonly #jaVi = new Set<string>()
  readonly #limite: Limite

  constructor(banco: Banco, agora: () => number = Date.now) {
    this.banco = banco
    this.agora = agora
    this.#limite = new Limite(agora)
    this.#seguro(() => this.#anotar('medicao_iniciada', { umaVez: 'inicio' }))
  }

  /** `caminho`: sem o /api. `resposta`: o que o servidor devolveu. */
  pedido(req: IncomingMessage, caminho: string, visto: Visto, resposta: unknown) {
    // tela escondida (outra aba, celular no bolso) pergunta sozinha: nao e alguem olhando
    this.#seguro(() => this.#olhar(req.method!, caminho, req.headers['x-foot98-oculta'] === '1', visto, resposta))
  }

  #seguro(f: () => void) {
    try { f() } catch (e) { console.error('medição falhou:', (e as Error).message) }
  }

  #anotar(nome: string, { conta = null, codigo = null, turno = null, dados, umaVez }: Evento) {
    const unico = umaVez === undefined ? null : `${nome}|${conta ?? ''}|${codigo ?? ''}|${umaVez}`
    if (unico && this.#jaVi.has(unico)) return
    const quem = `eventos|${conta ?? codigo ?? ''}`
    if (this.#limite.estourou(quem, POR_DIA)) return
    this.#limite.contar(quem, DIA)
    this.banco.anotar({ quando: this.agora(), nome, contaId: conta, codigo, turno, dados: dados ?? null, unico })
    if (!unico) return
    if (this.#jaVi.size >= 5000) this.#jaVi.clear() // o banco segura a repeticao de qualquer jeito
    this.#jaVi.add(unico)
  }

  #convite = (chave: unknown) => this.banco.convite(resumo(textoDe(chave)))

  #olhar(metodo: string, caminho: string, oculta: boolean, { p = {}, conta, eu }: Visto, r: unknown) {
    const liga = /^\/ligas\/[A-Za-z0-9]{6}(\/.*)?$/.exec(caminho)
    if (!liga) {
      switch (`${metodo} ${caminho}`) {
        // o dia e o de Brasilia
        case 'GET /eu': if (!oculta) this.#anotar('visita', { conta, umaVez: Math.floor((this.agora() - 3 * 3600_000) / DIA) }); break
        case 'POST /email/confirmar': this.#anotar('email_confirmado', { conta }); break
        case 'POST /ligas': this.#anotar('liga_criada', { conta, codigo: (r as { codigo: string }).codigo }); break
        case 'POST /convites/ver': {
          const c = this.#convite(p.chave)
          if (c) this.#anotar('convite_aberto', { codigo: c.codigo, dados: { convite: c.id }, umaVez: c.id })
          break
        }
        case 'POST /convites/aceitar': {
          const c = this.#convite(p.chave)
          if (c) this.#anotar('convite_aceito', { conta, codigo: c.codigo, dados: { convite: c.id } })
        }
      }
      return
    }
    if (!eu) return
    const codigo = eu.codigo, resto = liga[1] ?? '', turno = p.turno as number
    const relatorio = /^\/rodadas\/(\d+)$/.exec(resto), convite = /^\/convites(?:\/(\d+))?(?:\/reenviar)?$/.exec(resto)
    if (relatorio) {
      if (!oculta) this.#anotar('resultado_aberto', { conta, codigo, turno: Number(relatorio[1]), umaVez: relatorio[1] })
      return
    }
    if (convite && metodo === 'DELETE') return this.#anotar('convite_cancelado', { conta, codigo, dados: { convite: Number(convite[1]) } })
    if (convite && metodo === 'POST') {
      const { link, enviado } = r as ConviteFeito, c = this.#convite(link.split('#')[1])
      if (c) this.#anotar(convite[1] ? 'convite_reenviado' : 'convite_criado', { conta, codigo, dados: { convite: c.id, email: !!c.email, celular: !!c.celular, enviado } })
      return
    }
    switch (`${metodo} ${resto}`) {
      case 'GET ': {
        const atual = (r as Visao).liga?.turno ?? null
        if (!oculta) this.#anotar('liga_aberta', { conta, codigo, turno: atual, umaVez: atual ?? 'inscricao' })
        break
      }
      case 'GET /aovivo': {
        const v = (r as { aovivo: VistaAoVivo | null }).aovivo
        if (!v || oculta) break
        this.#anotar('ao_vivo_visto', { conta, codigo, turno: v.turno, umaVez: v.turno })
        const parado = v.meu?.decidir && v.jogos[v.meu.jogo].parado
        if (parado) this.#anotar('parada_vista', { conta, codigo, turno: v.turno, dados: { tipo: parado.tipo }, umaVez: parado.ate })
        break
      }
      case 'POST /aovivo': this.#anotar(p.pronto === true ? 'parada_respondida' : 'troca_ao_vivo', { conta, codigo, turno, dados: { trocas: Array.isArray(p.trocas) ? Math.min(p.trocas.length, 5) : 0 } }); break
      case 'POST /comecar': this.#anotar('liga_comecada', { conta, codigo }); break
      case 'POST /jogar': this.#anotar('rodada_adiantada', { conta, codigo, turno }); break
      case 'PUT /ordens': this.#anotar('ordens_enviadas', { conta, codigo, turno, dados: this.#mudancas(eu, turno) }); break
      case 'POST /acao': {
        const tipo = ACOES.find((a) => a === (p.acao as { tipo?: unknown } | undefined)?.tipo) // nada que a pessoa escreveu entra no evento
        if (tipo) this.#anotar('acao', { conta, codigo, turno, dados: { tipo } })
        break
      }
      case 'POST /convite-de-clube': this.#anotar('clube_trocado', { conta, codigo, turno })
    }
  }

  /** O que as ordens guardadas mudam em relacao ao que a tela ja trazia pronto. */
  #mudancas({ codigo, amigo }: Tecnico, turno: number): object | undefined {
    const liga = this.banco.sala(codigo)?.liga, clube = liga && clubeDoAmigo(liga, amigo)
    const o: Ordens | undefined = clube ? this.banco.ordens(codigo, turno).get(clube.id) : undefined
    if (!clube || !o) return
    const iguais = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((x) => b.includes(x))
    const noJogo = new Set([...o.escalacao, ...o.reservas])
    const trocas = (t: Ordens['trocas']) => t.map((x) => `${x.sai}>${x.entra}`)
    return {
      escalacao: !iguais(o.escalacao, consertar(clube.jogadores, clube.escalacao)),
      banco: clube.reservas.some((id) => !noJogo.has(id) && clube.jogadores.some((j) => j.id === id)),
      ingresso: o.ingresso !== clube.ingresso,
      lances: o.lances.length,
      trocas: !iguais(trocas(o.trocas), trocas(clube.trocas.filter((t) => noJogo.has(t.sai) && o.reservas.includes(t.entra)))),
      batedor: o.batedor !== null && o.batedor !== clube.batedor,
      recusou: o.recusarAumento,
    }
  }
}
