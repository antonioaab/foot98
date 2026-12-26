import { useEffect, useRef, useState } from 'react'
import type { Ordens } from '../../motor/tipos.ts'
import type { ClubePublico, Visao } from '../../servidor/salas.ts'
import { classificacao } from '../../motor/calendario.ts'
import { bancoPadrao, consertar, disponivel } from '../../motor/elenco.ts'
import { lanceMinimo } from '../../motor/dinheiro.ts'
import { REGRAS } from '../../motor/regras.ts'
import type { Fazer, Trocar } from '../App.tsx'
import { Dialogo, grana, pintura, Placa, quando } from '../pecas.tsx'
import { Time } from './Time.tsx'
import { Mercado } from './Mercado.tsx'
import { Rodada } from './Rodada.tsx'
import { AoVivo } from './AoVivo.tsx'
import { Propostas } from './SemClube.tsx'
import { Tabela } from './Tabela.tsx'
import { MeuClube } from './MeuClube.tsx'
import { Plantel } from './Plantel.tsx'

export type VisaoEmJogo = Visao & { liga: NonNullable<Visao['liga']>; clube: NonNullable<Visao['clube']> }
export interface PropsDeTela { v: VisaoEmJogo; ordens: Ordens; mudar: (p: Partial<Ordens>) => void; acao: (a: object) => Promise<boolean>; abrir: (c: ClubePublico) => void }

const ABAS = ['Time', 'Mercado', 'Rodada', 'Tabela', 'Clube'] as const
type Aba = (typeof ABAS)[number]

/** As ordens guardadas ou, sem elas, o time da ultima rodada ja consertado. */
function rascunhoDe(v: VisaoEmJogo): Ordens {
  if (v.ordens) return v.ordens
  const c = v.clube, lugares = REGRAS[v.liga.regras].banco
  const escalacao = consertar(c.jogadores, c.escalacao)
  const banco = c.reservas.filter((id) => !escalacao.includes(id) && c.jogadores.some((j) => j.id === id && disponivel(j)))
  for (const id of bancoPadrao(c.jogadores, escalacao, lugares)) if (banco.length < lugares && !banco.includes(id)) banco.push(id)
  const noJogo = new Set([...escalacao, ...banco])
  return {
    escalacao, reservas: banco, ingresso: c.ingresso, lances: [], recusarAumento: false,
    trocas: c.trocas.filter((t) => noJogo.has(t.sai) && banco.includes(t.entra)),
    batedor: c.jogadores.some((j) => j.id === c.batedor) ? c.batedor : null,
  }
}

function Contagem({ prazo, desvio }: { prazo: number; desvio: number }) {
  const [agora, setAgora] = useState(Date.now)
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 1000); return () => clearInterval(t) }, [])
  const s = Math.max(0, Math.floor((prazo - agora - desvio) / 1000))
  const [d, h, m] = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60]
  return <span className={s < 3600 ? 'pouco' : ''}>{s === 0 ? 'jogando…' : d ? `faltam ${d}d ${h}h` : h ? `faltam ${h}h ${m}min` : `faltam ${m}min ${s % 60}s`}</span>
}

export function Jogo({ v, fazer, trocar, atualizar }: { v: VisaoEmJogo; fazer: Fazer; trocar: Trocar; atualizar: () => Promise<void> }) {
  const { liga, clube } = v, aoVivo = v.sala.fase === 'aovivo'
  const chaveVista = `foot98.vista.${v.sala.codigo}.${clube.id}`
  const [vista, setVista] = useState(() => Number(localStorage.getItem(chaveVista) ?? 0)) // rodadas ja assistidas
  // quem viu ao vivo ja sabe o resultado: a rodada nao volta como novidade
  const [aoVivoEm, setAoVivoEm] = useState(aoVivo ? liga.turno : -1), viuAoVivo = !aoVivo && aoVivoEm === liga.turno - 1
  const nova = liga.turno > vista && !viuAoVivo
  const [aba, setAba] = useState<Aba>(nova || aoVivo ? 'Rodada' : 'Time')
  const [ordens, setOrdens] = useState(() => rascunhoDe(v))
  const [suja, setSuja] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [aberto, setAberto] = useState<ClubePublico | null>(null)

  // a rodada virou com a tela aberta: comeca um rascunho novo
  const turno = useRef(liga.turno)
  useEffect(() => {
    if (turno.current === liga.turno) return
    turno.current = liga.turno
    setOrdens(rascunhoDe(v)); setSuja(false); setAba('Rodada')
  }, [liga.turno, v])
  // comecou: leva para o estadio
  useEffect(() => { if (aoVivo) { setAoVivoEm(liga.turno); setAba('Rodada'); setSuja(false) } else if (viuAoVivo) assistida() }, [aoVivo])
  useEffect(() => {
    if (!suja) return
    const segurar = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', segurar)
    return () => removeEventListener('beforeunload', segurar)
  }, [suja])
  // com chaves: scrollTo devolve uma Promise nos Chrome novos, e o React a tomaria por limpeza
  useEffect(() => { scrollTo(0, 0) }, [aba])

  const mudar = (p: Partial<Ordens>) => { setOrdens((o) => ({ ...o, ...p })); setSuja(true) }
  const guardar = async () => {
    setOcupado(true)
    if (await fazer('PUT', '/ordens', { turno: liga.turno, ordens })) setSuja(false)
    setOcupado(false)
  }
  const assistida = () => { localStorage.setItem(chaveVista, String(liga.turno)); setVista(liga.turno) }
  const telas: PropsDeTela = { v, ordens, mudar, abrir: setAberto, acao: (a) => fazer('POST', '/acao', { turno: liga.turno, acao: a }) }
  const linhas = classificacao(liga, clube.divisao)
  const posicao = linhas[0].jogos ? linhas.findIndex((l) => l.clube === clube.id) + 1 : 0
  const pedido = clube.pedido && !v.ordens && clube.jogadores.find((j) => j.id === clube.pedido!.jogador)
  // um lance pode perder o sentido: o preco pedido muda se o elenco do vendedor muda
  const invalidos = ordens.lances.filter((x) => { const c = liga.clubes.find((k) => k.jogadores.some((j) => j.id === x.jogador)); const m = c && lanceMinimo(liga, clube, c, c.jogadores.find((j) => j.id === x.jogador)!); return !m || x.valor < m })

  return (
    <div className="jogo">
      <header className="topo">
        <div className="faixa" style={pintura(clube.cores)}>
          <strong>{clube.nome}</strong>
          <span>{nova || !posicao ? `${clube.divisao}ª divisão` : `${posicao}º na ${clube.divisao}ª divisão`}</span>
          {!nova && <span className="caixa">{grana(clube.caixa)}</span>}
        </div>
        <div className="prazo">
          <span>{trocar(() => !suja || confirm('Há mudanças que ainda não valem nesta liga. Sair sem guardar?'))} · <strong>{liga.calendario[liga.rodada].nome}</strong> · temporada {liga.temporada}</span>
          {aoVivo ? <span className="pouco">● ao vivo</span> : <span>{quando(v.sala.prazo!)} · <Contagem key={v.sala.prazo} prazo={v.sala.prazo!} desvio={v.sala.agora - Date.now()} /></span>}
        </div>
        <nav>{ABAS.map((a) => <button key={a} className={a === aba ? 'ativa' : ''} aria-current={a === aba ? 'page' : undefined} onClick={() => setAba(a)}>{a}{a === 'Rodada' && nova && !aoVivo && <b className="bolinha" aria-label="nova">!</b>}</button>)}</nav>
      </header>

      <main>
        {aoVivo && aba !== 'Rodada' && <p className="recado">A rodada está ao vivo. O time e o mercado abrem de novo quando ela acabar. <button className="pequeno" onClick={() => setAba('Rodada')}>Ver o jogo</button></p>}
        {!aoVivo && !nova && v.eu.propostas.length > 0 && <Propostas v={v} fazer={fazer} />}
        {pedido && !nova && aba !== 'Time' && <p className="recado">{pedido.nome} pediu aumento. Responda na aba Time.</p>}
        {aba === 'Time' && <Time {...telas} />}
        {aba === 'Mercado' && <Mercado {...telas} />}
        {aba === 'Rodada' && aoVivo && <AoVivo v={v} atualizar={atualizar} />}
        {aba === 'Rodada' && !aoVivo && <Rodada v={v} nova={nova} viuAoVivo={viuAoVivo} assistida={assistida} irPara={() => setAba('Time')} />}
        {aba === 'Tabela' && (nova
          ? <section className="janela aviso"><div className="corpo"><p>A rodada já foi jogada. Assista antes de ver a tabela, ou pule direto para ela.</p><div className="botoes"><button className="principal" onClick={() => setAba('Rodada')}>Assistir à rodada</button><button onClick={assistida}>Mostrar a tabela</button></div></div></section>
          : <Tabela v={v} abrir={setAberto} />)}
        {aba === 'Clube' && <MeuClube v={v} acao={telas.acao} fazer={fazer} />}
      </main>

      {!aoVivo && <footer className="ordens">
        <p>
          {invalidos.length > 0 ? <b className="pendente">Um dos seus lances está abaixo do mínimo.</b> : suja ? <b className="pendente">Há mudanças que ainda não valem.</b> : v.ordens ? 'Suas ordens estão guardadas. Dá para mudar até o prazo.' : 'Você ainda não mandou ordens nesta rodada.'}
          {v.tecnicos.length > 1 && <small>{v.faltam.length ? ` Faltam mandar: ${v.faltam.join(', ')}.` : ' Todos já mandaram.'}</small>}
        </p>
        <button className="principal" disabled={ocupado || (!suja && !!v.ordens)} onClick={guardar}>Guardar ordens</button>
      </footer>}
      {aberto && <Dialogo titulo={aberto.nome} fechar={() => setAberto(null)}><p><Placa nome={aberto.nome} cores={aberto.cores} /> {aberto.completo}. Técnico: {aberto.tecnico}{!aberto.humano && ' (computador)'}</p><Plantel clube={aberto} /></Dialogo>}
    </div>
  )
}
