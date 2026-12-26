import { useCallback, useEffect, useRef, useState } from 'react'
import type { Jogador } from '../../motor/tipos.ts'
import type { ClubePublico } from '../../servidor/salas.ts'
import type { JogoNaTela, NoJogo, VistaAoVivo } from '../../servidor/aovivo.ts'
import { REGRAS } from '../../motor/regras.ts'
import { ORDEM } from '../../motor/elenco.ts'
import { pedir } from '../api.ts'
import { Apito, Janela, pintura, Placa, POSICOES, publicoTexto } from '../pecas.tsx'
import type { VisaoEmJogo } from './Jogo.tsx'
import { ehGol, FRASES, importante, minutoTexto, Placares } from './Rodada.tsx'

const TITULO = 'Foot 98'
const PARADA = { lesao: 'lesão', expulsao: 'expulsão', penalti: 'pênalti' }

/** Chama a atencao: som, vibracao, titulo da aba e, com permissao, notificacao do sistema. */
function chamar(texto: string) {
  document.title = `(!) ${texto}`
  try { navigator.vibrate?.([200, 100, 200]) } catch { /* sem vibracao */ }
  try {
    const a = new AudioContext(), o = a.createOscillator(), g = a.createGain()
    o.type = 'square'; o.frequency.value = 880; g.gain.value = 0.06
    o.connect(g).connect(a.destination); o.start(); o.frequency.setValueAtTime(1175, a.currentTime + 0.15); o.stop(a.currentTime + 0.35)
    o.onended = () => void a.close()
  } catch { /* o navegador so deixa tocar depois de um clique */ }
  try { if (document.hidden && Notification.permission === 'granted') new Notification(TITULO, { body: texto, tag: 'foot98' }) } catch { /* sem notificacao */ }
}

export function AoVivo({ v, atualizar }: { v: VisaoEmJogo; atualizar: () => Promise<void> }) {
  const [a, setA] = useState<VistaAoVivo | null>(null)
  const [desvio, setDesvio] = useState(0) // relogio do servidor menos o daqui
  const [, bater] = useState(0)
  const [foco, setFoco] = useState<number | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [permissao, setPermissao] = useState(() => (typeof Notification === 'undefined' ? 'denied' : Notification.permission))
  const caminho = `/ligas/${v.sala.codigo}/aovivo`
  const vistos = useRef<number | null>(null)

  const olhar = useCallback(async () => {
    try {
      const { aovivo } = await pedir<{ aovivo: VistaAoVivo | null }>('GET', foco === null ? caminho : `${caminho}?jogo=${foco}`)
      if (!aovivo) return void (await atualizar())
      setA(aovivo); setDesvio(aovivo.agora - Date.now()); setErro(null)
    } catch (e) { setErro((e as Error).message) }
  }, [caminho, atualizar, foco])
  useEffect(() => {
    void olhar()
    const t = setInterval(() => void olhar(), 2000), r = setInterval(() => bater((x) => x + 1), 500)
    return () => { clearInterval(t); clearInterval(r) }
  }, [olhar])
  useEffect(() => () => { document.title = TITULO }, [])

  // so os lances novos do proprio jogo fazem barulho; ao abrir a pagina, nada
  const meuJogo = a?.meu ? a.jogos[a.meu.jogo] : null, decidir = a?.meu?.decidir ?? null
  useEffect(() => {
    if (!meuJogo) return
    const n = meuJogo.eventos.length, antes = vistos.current
    vistos.current = n
    const novo = antes === null ? null : meuJogo.eventos.slice(antes).findLast((e) => ehGol(e) || ['vermelho', 'lesao', 'penalti-perdido'].includes(e.tipo))
    if (decidir) { chamar(`Jogo parado: ${PARADA[decidir.tipo]}. Sua vez!`); setFoco(null); scrollTo(0, 0) }
    else if (novo) chamar(FRASES[novo.tipo](novo))
    else if (!meuJogo.parado) document.title = TITULO
  }, [meuJogo?.eventos.length, decidir?.tipo, decidir?.jogador])

  if (!a) return <p className="lema">{erro ?? 'Entrando no estádio…'}</p>
  const clube = (id: number): ClubePublico => v.liga.clubes.find((c) => c.id === id)!
  const agora = Date.now() + desvio, i = foco ?? a.meu?.jogo ?? 0, jogo = a.jogos[i], dele = a.meu?.jogo === i
  const intervir = async (dados: object) => {
    try { await pedir('POST', caminho, { turno: a.turno, ...dados }); setErro(null) } catch (e) { setErro((e as Error).message) }
    await olhar()
  }
  const outros = a.jogos.map((j, n) => ({ j, n })).filter((x) => x.n !== i)

  const prancheta = a.meu && dele && !jogo.acabou && <Prancheta key={`${decidir?.tipo}${decidir?.jogador}${a.meu.usadas}`} v={v} a={a} jogo={jogo} falta={jogo.parado ? jogo.parado.ate - agora : 0} intervir={intervir} />

  return (
    <>
      {erro && <p className="recado erro" role="alert">{erro}</p>}
      {/* o tempo esta correndo: o que ha para decidir vem antes do placar */}
      {decidir && prancheta}
      {!decidir && permissao === 'default' && <p className="recado">Quer um aviso neste aparelho quando o seu jogo parar? <button className="pequeno" onClick={() => void Notification.requestPermission().then(setPermissao)}>Avisar</button></p>}
      <Janela titulo={<>Ao vivo: {v.liga.calendario[v.liga.rodada].nome}</>} acoes={foco !== null && a.meu && !dele ? <button className="pequeno" onClick={() => setFoco(null)}>Meu jogo</button> : undefined}>
        <div className="telao">
          <div className="placar">
            <Placa nome={clube(jogo.casa).nome} cores={clube(jogo.casa).cores} /><strong aria-live="polite">{jogo.gols.join(' × ')}</strong><Placa nome={clube(jogo.fora).nome} cores={clube(jogo.fora).cores} />
          </div>
          <p><span className="relogio">{jogo.acabou ? 'Fim' : minutoTexto(jogo)}</span></p>
          <p>No estádio: <b>{publicoTexto(jogo.publico, clube(jogo.casa).estadio)}</b>.</p>
          <Apito juiz={jogo.juiz} regras={v.liga.regras} casa={clube(jogo.casa)} fora={clube(jogo.fora)} />
          {jogo.penaltis && <p className="nos-penaltis">Nos pênaltis: {jogo.penaltis.join(' × ')}</p>}
          {jogo.parado && <p className="parado" role="status">Jogo parado: {PARADA[jogo.parado.tipo]}{jogo.parado.jogador ? ` (${jogo.parado.jogador})` : ` para o ${clube(jogo.parado.lado === 0 ? jogo.casa : jogo.fora).nome}`}. Esperando {jogo.parado.esperando.map((id) => clube(id).tecnico).join(' e ')}, até {tempo(jogo.parado.ate - agora)}.</p>}
          <ol className="lances" reversed>{[...jogo.eventos].reverse().map((e, k, l) => <li key={l.length - k} className={`${ehGol(e) ? 'gol' : e.tipo} lado${e.lado}`}><b>{minutoTexto(e)}</b> {FRASES[e.tipo](e)} <small>{clube(e.lado === 0 ? jogo.casa : jogo.fora).nome}</small></li>)}</ol>
        </div>
      </Janela>
      <Janela titulo="Escalações">
        <div className="escalacoes">{([jogo.casa, jogo.fora] as const).map((id, l) => <Escalacao key={id} clube={clube(id)} time={a.times.jogo === i ? a.times.lados[l] : []} />)}</div>
      </Janela>
      {!decidir && prancheta}
      <Janela titulo="Outros jogos">
        <Placares comMinuto minha={v.clube.divisao} lista={outros.map(({ j, n }) => {
          const ultimo = j.eventos.findLast(importante)
          return { chave: n, divisao: j.divisao, publico: j.publico, casa: clube(j.casa), fora: clube(j.fora), gols: j.gols, penaltis: j.penaltis, minuto: `${j.acabou ? 'Fim' : minutoTexto(j)}${j.parado ? ' ⏸' : ''}`, ultimo, brilha: !!ultimo && ehGol(ultimo) && !j.acabou && ultimo.m >= (j.eventos.at(-1)?.m ?? 0) && j.minuto - ultimo.minuto < 2, ver: () => { setFoco(n); scrollTo(0, 0) } }
        })} />
      </Janela>
    </>
  )
}

const SAIU = { troca: ['↓', 'Foi substituído'], vermelho: ['■', 'Expulso'], lesao: ['✚', 'Saiu machucado'] } as const
/** Um time como na janela do original: as cores do clube, a posicao, o nome e a forca. */
function Escalacao({ clube, time }: { clube: ClubePublico; time: NoJogo[] }) {
  const campo = time.filter((j) => !j.saiu), n = (p: string) => campo.filter((j) => j.pos === p).length
  return (
    <div>
      <h3 style={pintura(clube.cores)}>{clube.nome}</h3>
      <ol>{time.map((j, k) => (
        <li key={k} className={j.saiu ? 'saiu' : ''}>
          <small>{POSICOES[j.pos]}</small><span className="quem">{j.nome}{j.craque && ' ★'}</span>
          <span className="marcas">{j.gols > 0 && <i title="Gols">{'⚽'.repeat(j.gols)}</i>}{j.amarelo && j.saiu !== 'vermelho' && <i className="amarelo" title="Amarelo">■</i>}{j.entrou && <i className="entrou" title="Entrou no jogo">↑</i>}{j.saiu && <i className={j.saiu} title={SAIU[j.saiu][1]}>{SAIU[j.saiu][0]}</i>}</span>
          <b>{j.forca}</b>
        </li>
      ))}</ol>
      {campo.length > 0 && <p>{n('D')}-{n('M')}-{n('A')}, média <b>{(campo.reduce((s, j) => s + j.forca, 0) / campo.length).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}</b></p>}
    </div>
  )
}

const tempo = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

/** Trocas com a bola rolando e resposta as paradas. */
function Prancheta({ v, a, jogo, falta, intervir }: { v: VisaoEmJogo; a: VistaAoVivo; jogo: JogoNaTela; falta: number; intervir: (d: object) => Promise<void> }) {
  const meu = a.meu!, p = meu.decidir, limite = REGRAS[v.liga.regras].trocas, restam = limite - meu.usadas
  const jogador = (id: number) => v.clube.jogadores.find((j) => j.id === id)!
  const ordenar = (ids: number[]) => ids.map(jogador).sort((x, y) => ORDEM[x.pos] - ORDEM[y.pos] || y.forca - x.forca)
  const ferido = p?.tipo === 'lesao' && p.lado === meu.lado ? p.jogador : null
  const [trocas, setTrocas] = useState<{ sai: number; entra: number }[]>([])
  const campo = ordenar(meu.campo).filter((j) => !trocas.some((t) => t.sai === j.id)), banco = ordenar(meu.banco).filter((j) => !trocas.some((t) => t.entra === j.id))
  const [sai, setSai] = useState(ferido ?? campo.at(-1)?.id ?? 0)
  const [entra, setEntra] = useState(() => (banco.find((j) => ferido !== null && j.pos === jogador(ferido).pos) ?? banco.at(-1))?.id ?? 0)
  const [bate, setBate] = useState<number | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const nome = (j: Jogador) => `${POSICOES[j.pos]} ${j.nome} (${j.forca}${j.craque ? ' ★' : ''})`
  const saem = ferido !== null && !trocas.some((t) => t.sai === ferido) ? [jogador(ferido), ...campo] : campo
  const quemSai = saem.some((j) => j.id === sai) ? sai : saem[0]?.id, quemEntra = banco.some((j) => j.id === entra) ? entra : banco[0]?.id
  const mandar = async (d: object) => { setOcupado(true); await intervir(d); setOcupado(false) }
  const cobra = p?.tipo === 'penalti' && p.lado === meu.lado
  const cabe = trocas.length < restam && banco.length > 0 && saem.length > 0
  // na lesao a troca ja vem escolhida: um clique resolve
  const todas = ferido !== null && !trocas.length && cabe ? [{ sai: quemSai!, entra: quemEntra! }] : trocas

  return (
    <Janela titulo={p ? `Sua vez: ${tempo(falta)}` : 'Substituições'} className={p ? 'festa' : ''}>
      {p && <p><b>{p.tipo === 'lesao' ? `${jogador(p.jogador!).nome} se machucou.` : p.tipo === 'expulsao' ? `${jogador(p.jogador!).nome} foi expulso.` : cobra ? 'Pênalti a seu favor.' : 'Pênalti contra você.'}</b> Se o tempo acabar, vale o que estiver programado.</p>}
      {cobra && <label className="campo">Quem bate<select value={bate ?? ''} onChange={(e) => setBate(e.target.value ? Number(e.target.value) : null)}><option value="">O programado</option>{ordenar(meu.campo).filter((j) => j.pos !== 'G').map((j) => <option key={j.id} value={j.id}>{nome(j)}</option>)}</select></label>}
      <p className="contagem">{restam > 0 ? `Restam ${restam} de ${limite} trocas.` : 'Você já fez todas as trocas.'}</p>
      {trocas.length > 0 && <ul className="lista">{trocas.map((t, k) => <li key={k}>Sai {jogador(t.sai).nome}, entra {jogador(t.entra).nome} <button className="pequeno" onClick={() => setTrocas(trocas.filter((_, x) => x !== k))}>Tirar</button></li>)}</ul>}
      {cabe && (
        <div className="trocar">
          <label className="campo">Sai<select value={quemSai} onChange={(e) => setSai(Number(e.target.value))}>{saem.map((j) => <option key={j.id} value={j.id}>{nome(j)}{j.id === ferido ? ', machucado' : ''}</option>)}</select></label>
          <label className="campo">Entra<select value={quemEntra} onChange={(e) => setEntra(Number(e.target.value))}>{banco.map((j) => <option key={j.id} value={j.id}>{nome(j)}</option>)}</select></label>
          <button onClick={() => setTrocas([...trocas, { sai: quemSai!, entra: quemEntra! }])}>Incluir troca</button>
        </div>
      )}
      <div className="botoes">
        {p ? (
          <>
            <button className="principal" disabled={ocupado || (!todas.length && bate === null)} onClick={() => mandar({ pronto: true, trocas: todas, batedor: bate })}>{todas.length ? 'Trocar e voltar ao jogo' : 'Confirmar e voltar ao jogo'}</button>
            <button disabled={ocupado} onClick={() => mandar({ pronto: true, trocas: [] })}>Seguir com o programado</button>
          </>
        ) : <button className="principal" disabled={ocupado || !trocas.length || !!jogo.acabou} onClick={() => mandar({ trocas })}>Trocar agora</button>}
      </div>
    </Janela>
  )
}
