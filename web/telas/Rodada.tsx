import { useEffect, useState } from 'react'
import type { Evento, JogoRelatorio, Relatorio } from '../../motor/tipos.ts'
import type { ClubePublico } from '../../servidor/salas.ts'
import type { VisaoEmJogo } from './Jogo.tsx'
import { relatorio, rodadas } from '../api.ts'
import { Apito, grana, Janela, LinhaDeNegocio, num, Placa, POSICOES, publicoTexto } from '../pecas.tsx'

export const FRASES: Record<Evento['tipo'], (e: Evento) => string> = {
  gol: (e) => `GOL! ${e.jogador}`,
  'penalti-gol': (e) => `GOL de pênalti! ${e.jogador}`,
  'penalti-perdido': (e) => `${e.jogador} perde o pênalti`,
  anulado: (e) => `O juiz anula o gol de ${e.jogador}`,
  defesa: (e) => `${e.jogador} chuta, o goleiro defende`,
  trave: (e) => `${e.jogador} acerta a trave`,
  fora: (e) => `${e.jogador} chuta para fora`,
  amarelo: (e) => `Amarelo para ${e.jogador}`,
  vermelho: (e) => `Vermelho! ${e.jogador} está fora`,
  lesao: (e) => `${e.jogador} se machuca`,
  troca: (e) => `Sai ${e.jogador}, entra ${e.outro}`,
}
export const minutoTexto = (e: { minuto: number; extra?: number }) => `${e.minuto}${e.extra ? `+${e.extra}` : ''}'`
export const ehGol = (e: Evento) => e.tipo === 'gol' || e.tipo === 'penalti-gol'
/** Os lances que mudam o jogo; chutes, amarelos e trocas ficam de fora. */
const CURTAS: Partial<Record<Evento['tipo'], (nome: string) => string>> = {
  gol: (n) => `Gol de ${n}`, 'penalti-gol': (n) => `Gol de ${n}, de pênalti`, 'penalti-perdido': (n) => `${n} perde pênalti`, anulado: (n) => `Gol anulado de ${n}`, vermelho: (n) => `Vermelho para ${n}`, lesao: (n) => `${n} se machuca`,
}
export const importante = (e: Evento) => e.tipo in CURTAS

export interface LinhaDeJogo { chave: number; divisao: number; casa: ClubePublico; fora: ClubePublico; gols: [number, number]; penaltis?: [number, number]; publico: number; minuto?: string; ultimo?: Evento; brilha: boolean; ver?: () => void }
/** Os outros jogos da rodada, por divisao, a de quem olha na frente: placar, publico e o ultimo lance importante de cada um. */
export function Placares({ lista, minha, comMinuto = false }: { lista: LinhaDeJogo[]; minha: number; comMinuto?: boolean }) {
  const amigos = (j: LinhaDeJogo) => Number(j.casa.humano) + Number(j.fora.humano)
  const divisoes = [...new Set(lista.map((j) => j.divisao))].sort((a, b) => Number(b === minha) - Number(a === minha) || a - b)
  return divisoes.map((d) => (
    <section key={d} className="divisao">
      {d > 0 && <h3>{d}ª divisão{d === minha && <small> (a sua)</small>}</h3>}
      <ul className={`jogos ${comMinuto ? 'com-minuto' : ''}`}>{lista.filter((j) => j.divisao === d).sort((a, b) => amigos(b) - amigos(a)).map(({ chave, casa, fora, gols, penaltis, publico, minuto, ultimo, brilha, ver }) => (
        <li key={chave} className={brilha ? 'saiu-gol' : ''}>
          {comMinuto && <span className="min">{minuto}</span>}
          <span className="casa"><Placa nome={casa.nome} cores={casa.cores} /></span>
          <span className="placarzinho">{gols.join(' × ')}{penaltis && <small> ({penaltis.join('–')})</small>}</span>
          <span className="fora"><Placa nome={fora.nome} cores={fora.cores} /></span>
          <span className="publico">{publicoTexto(publico, casa.estadio)}</span>
          <span className="ultimo">{ultimo && <><b>{minutoTexto(ultimo)}</b> {CURTAS[ultimo.tipo]!(ultimo.jogador)} <small>{(ultimo.lado === 0 ? casa : fora).nome}</small></>}</span>
          {ver && <button className="pequeno" onClick={ver}>Ver</button>}
        </li>
      ))}</ul>
    </section>
  ))
}

const placar = (j: JogoRelatorio, min: number): [number, number] => [0, 1].map((l) => j.eventos.reduce((n, e) => n + (e.lado !== l || e.m > min ? 0 : ehGol(e) ? 1 : e.tipo === 'anulado' ? -1 : 0), 0)) as [number, number]

export function Rodada({ v, nova, viuAoVivo, assistida, irPara }: { v: VisaoEmJogo; nova: boolean; viuAoVivo: boolean; assistida: () => void; irPara: () => void }) {
  const [lista, setLista] = useState<Awaited<ReturnType<typeof rodadas>>>([])
  const [turno, setTurno] = useState(v.liga.turno - 1)
  const [rel, setRel] = useState<Relatorio | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => { rodadas(v.sala.codigo).then(setLista, (e) => setErro(e.message)); setTurno(v.liga.turno - 1) }, [v.liga.turno])
  useEffect(() => {
    if (turno < 0) return
    let vale = true
    setRel(null); setErro(null)
    relatorio(v.sala.codigo, turno).then((r) => vale && setRel(r), (e) => vale && setErro(e.message))
    return () => { vale = false }
  }, [turno])

  if (v.liga.turno === 0) return <Janela titulo="Rodada"><p>A primeira rodada ainda não foi jogada. Quando o prazo chegar, o jogo aparece aqui para você assistir.</p><button className="principal" onClick={irPara}>Montar o time</button></Janela>
  return (
    <>
      {erro && <p className="recado erro" role="alert">{erro}</p>}
      {!rel ? !erro && <p className="lema">Carregando a rodada…</p> : <Transmissao key={turno} v={v} rel={rel} doFim={viuAoVivo && turno === v.liga.turno - 1} aoFim={nova && turno === v.liga.turno - 1 ? assistida : undefined} />}
      {lista.length > 1 && !nova && <Janela titulo="Outras rodadas"><label className="campo">Rever<select value={turno} onChange={(e) => setTurno(Number(e.target.value))}>{lista.map((r) => <option key={r.turno} value={r.turno}>Temporada {r.temporada}: {r.nome}</option>)}</select></label></Janela>}
    </>
  )
}

function Transmissao({ v, rel, doFim, aoFim }: { v: VisaoEmJogo; rel: Relatorio; doFim: boolean; aoFim?: () => void }) {
  const [rodando, setRodando] = useState(false)
  const [passo, setPasso] = useState(300)
  const clube = (id: number): ClubePublico => v.liga.clubes.find((c) => c.id === id)!
  const meu = rel.jogos.find((j) => j.casa === v.clube.id || j.fora === v.clube.id)
  const fim = Math.max(90, meu?.minutos ?? 0, ...rel.jogos.map((j) => j.minutos))
  const [minuto, setMinuto] = useState(doFim ? fim : 0), acabou = minuto >= fim

  useEffect(() => {
    if (!rodando || acabou) return
    const t = setTimeout(() => setMinuto(minuto + 1), passo)
    return () => clearTimeout(t)
  }, [rodando, minuto, passo, acabou])
  useEffect(() => { if (acabou) aoFim?.() }, [acabou]) // uma vez, no apito final

  const outros = rel.jogos.filter((j) => j !== meu)
  return (
    <>
      <Janela titulo={`${rel.nome}, temporada ${rel.temporada}`}>
        <div className="controles">
          <span className="relogio" aria-label={`Minuto ${minuto}`}>{acabou ? 'Fim' : `${minuto}'`}</span>
          <progress max={fim} value={minuto} aria-hidden="true" />
          {acabou ? <button onClick={() => { setMinuto(0); setRodando(true) }}>Ver de novo</button> : (
            <>
              <button className="principal" onClick={() => setRodando(!rodando)}>{rodando ? 'Pausar' : minuto ? 'Continuar' : 'Apitar o começo'}</button>
              <button aria-pressed={passo < 300} onClick={() => setPasso(passo < 300 ? 300 : 90)}>Rápido</button>
              <button onClick={() => { setRodando(false); setMinuto(fim) }}>Ir para o fim</button>
            </>
          )}
        </div>
        {meu ? (
          <div className="telao">
            <div className="placar">
              <Placa nome={clube(meu.casa).nome} cores={clube(meu.casa).cores} /><strong aria-live="polite">{placar(meu, minuto).join(' × ')}</strong><Placa nome={clube(meu.fora).nome} cores={clube(meu.fora).cores} />
            </div>
            {acabou && meu.penaltis && <p className="nos-penaltis">Nos pênaltis: {meu.penaltis.join(' × ')}</p>}
            <Apito juiz={meu.juiz} regras={v.liga.regras} casa={clube(meu.casa)} fora={clube(meu.fora)} />
            {acabou && <p>Público de {num(meu.publico)}, renda de {grana(meu.renda)}.{meu.posse !== null && ` Posse de bola: ${meu.posse}% × ${100 - meu.posse}%.`}</p>}
            <ol className="lances" reversed>{meu.eventos.filter((e) => e.m <= minuto).reverse().map((e, i, l) => <li key={l.length - i} className={`${ehGol(e) ? 'gol' : e.tipo} lado${e.lado}`}><b>{minutoTexto(e)}</b> {FRASES[e.tipo](e)} <small>{clube(e.lado === 0 ? meu.casa : meu.fora).nome}</small></li>)}</ol>
          </div>
        ) : <p>Seu clube não jogou nesta rodada.</p>}
      </Janela>
      {outros.length > 0 && <Janela titulo="Outros jogos">
        <Placares minha={meu?.divisao ?? v.clube.divisao} lista={outros.map((j) => {
          const ultimo = j.eventos.findLast((e) => e.m <= minuto && importante(e))
          return { chave: j.casa, divisao: j.divisao, publico: j.publico, casa: clube(j.casa), fora: clube(j.fora), gols: placar(j, minuto), penaltis: acabou ? j.penaltis : undefined, ultimo, brilha: !!ultimo && ehGol(ultimo) && minuto - ultimo.m < 3 && !acabou }
        })} />
      </Janela>}
      {acabou && <Depois rel={rel} v={v} />}
    </>
  )
}

function Depois({ rel, v }: { rel: Relatorio; v: VisaoEmJogo }) {
  const clube = (id: number) => v.liga.clubes.find((c) => c.id === id)!
  const vendidos = rel.negocios.filter((l) => l.comprador !== null)
  const mudou = (rel.forcas ?? []).filter((f) => f.clube === v.clube.id), subiram = mudou.filter((f) => f.para > f.de), cairam = mudou.filter((f) => f.para < f.de)
  const lista = (fs: typeof mudou) => fs.sort((a, b) => Math.abs(b.para - b.de) - Math.abs(a.para - a.de)).map((f) => `${f.jogador} (${POSICOES[f.pos]}, ${f.de} → ${f.para})`).join(', ')
  const encalhados = rel.negocios.filter((l) => l.comprador === null && clube(l.vendedor).humano)
  return (
    <div className="duas">
      {rel.fim && (
        <Janela titulo={`Fim da temporada ${rel.fim.temporada}`} className="festa">
          <ul className="lista">{rel.fim.campeoes.map((c, i) => <li key={i}>{i + 1}ª divisão: <b>{c}</b></li>)}<li>Copa: <b>{rel.fim.copa}</b></li><li>Artilheiro: <b>{rel.fim.artilheiro}</b></li></ul>
          <p>Subiram: {rel.fim.subiram.join(', ')}.</p><p>Desceram: {rel.fim.desceram.join(', ')}.</p>
        </Janela>
      )}
      {mudou.length > 0 && <Janela titulo="Força do seu time">
        {subiram.length > 0 && <p><b className="entrada-valor">Subiram:</b> {lista(subiram)}.</p>}
        {cairam.length > 0 && <p><b className="saida">Caíram:</b> {lista(cairam)}.</p>}
      </Janela>}
      <Janela titulo="Transferências">
        {vendidos.length + encalhados.length === 0 ? <p>Ninguém mudou de clube.</p> : (
          <ul className="lista">
            {[...vendidos, ...encalhados].map((n, i) => <LinhaDeNegocio key={i} n={n} clubes={v.liga.clubes} />)}
          </ul>
        )}
      </Janela>
      {rel.noticias.length > 0 && <Janela titulo="Notícias"><ul className="lista">{rel.noticias.map((n, i) => <li key={i}>{n}</li>)}</ul></Janela>}
    </div>
  )
}
