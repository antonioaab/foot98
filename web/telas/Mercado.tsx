import { useEffect, useMemo, useState } from 'react'
import type { Jogador, Posicao } from '../../motor/tipos.ts'
import type { ClubePublico, RodadaDoMercado } from '../../servidor/salas.ts'
import { CONDUTAS } from '../../motor/dados.ts'
import { cabeNoElenco, lanceMinimo, salarioPedido, valorDe } from '../../motor/dinheiro.ts'
import { ELENCO_MAX, media } from '../../motor/elenco.ts'
import type { PropsDeTela, VisaoEmJogo } from './Jogo.tsx'
import { transferencias } from '../api.ts'
import { grana, Janela, LinhaDeNegocio, Placa, POSICOES } from '../pecas.tsx'

interface Oferta { j: Jogador; c: ClubePublico; minimo: number; leilao: boolean }
const MOSTRAR = 40

/** O historico do mercado, rodada a rodada. */
function Transferencias({ v }: { v: VisaoEmJogo }) {
  const { liga, clube } = v
  const [temporada, setTemporada] = useState(liga.temporada)
  const [so, setSo] = useState<'tudo' | 'vendidos' | 'meus'>('tudo')
  const [rodadas, setRodadas] = useState<RodadaDoMercado[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => {
    let vale = true
    setRodadas(null); setErro(null)
    transferencias(v.sala.codigo, temporada).then((r) => vale && setRodadas(r), (e) => vale && setErro(e.message))
    return () => { vale = false }
  }, [temporada, liga.turno])
  const lista = (rodadas ?? []).map((r) => ({ ...r, negocios: r.negocios.filter((n) => so === 'tudo' || (so === 'vendidos' ? n.comprador !== null : n.vendedor === clube.id || n.comprador === clube.id)) })).filter((r) => r.negocios.length)
  return (
    <Janela titulo="Últimas transferências">
      <div className="formacoes">{([['tudo', 'Tudo'], ['vendidos', 'Só vendidos'], ['meus', 'Meu clube']] as const).map(([k, n]) => <button key={k} aria-pressed={so === k} onClick={() => setSo(k)}>{n}</button>)}</div>
      {liga.temporada > 1 && <label className="campo curto">Temporada<select value={temporada} onChange={(e) => setTemporada(Number(e.target.value))}>{Array.from({ length: liga.temporada }, (_, i) => liga.temporada - i).map((t) => <option key={t} value={t}>{t}</option>)}</select></label>}
      {erro ? <p className="recado erro" role="alert">{erro}</p> : !rodadas ? <p>Carregando…</p> : lista.length === 0 ? <p>{so === 'meus' ? 'Seu clube ainda não negociou nesta temporada.' : 'Nenhum negócio nesta temporada ainda.'}</p> : (
        <div className="extrato historico">{lista.map((r) => <section key={r.turno}><h3>{r.nome}</h3><ul className="lista">{r.negocios.map((n, i) => <LinhaDeNegocio key={i} n={n} clubes={liga.clubes} />)}</ul></section>)}</div>
      )}
    </Janela>
  )
}

export function Mercado({ v, ordens, mudar, abrir }: PropsDeTela) {
  const { liga, clube } = v
  const [pos, setPos] = useState<Posicao | ''>('')
  const [cabe, setCabe] = useState(true)
  const [mais, setMais] = useState(1)
  const todos = useMemo(() => liga.clubes.flatMap((c) => (c.id === clube.id ? [] : c.jogadores.flatMap((j): Oferta[] => {
    const minimo = lanceMinimo(liga, clube, c, j)
    return minimo && cabeNoElenco(clube, j) ? [{ j, c, minimo, leilao: liga.leiloes.some((l) => l.jogador === j.id) }] : []
  }))).sort((a, b) => b.j.forca - a.j.forca || a.minimo - b.minimo), [liga, clube])
  const daPos = (o: Oferta) => !pos || o.j.pos === pos
  const leiloes = todos.filter((o) => o.leilao && daPos(o))
  const diretos = todos.filter((o) => !o.leilao && daPos(o) && (!cabe || o.minimo <= clube.caixa))
  const meus = liga.leiloes.filter((l) => l.clube === clube.id)
  const total = ordens.lances.reduce((s, l) => s + (l.valor || 0), 0)
  const lance = (jogador: number, valor: number) => mudar({ lances: [...ordens.lances.filter((x) => x.jogador !== jogador), ...(valor > 0 ? [{ jogador, valor }] : [])] })
  const feitos = ordens.lances.flatMap((x) => { const o = todos.find((k) => k.j.id === x.jogador); return o ? [{ ...o, valor: x.valor }] : [] })

  // funcao, e nao componente: recriado a cada tecla, o campo do lance perderia o foco
  const lista = (itens: Oferta[]) => (
    <div className="rolar">
      <table className="mercado">
        <thead><tr><th>Pos</th><th>Jogador</th><th className="n">Força</th><th>Clube</th><th className="n">Salário</th><th>Conduta</th><th className="n">Mínimo</th><th>Seu lance</th></tr></thead>
        <tbody>{itens.map(({ j, c, minimo }) => {
          const meu = ordens.lances.find((x) => x.jogador === j.id)?.valor
          return (
            <tr key={j.id} className={`pos-${j.pos} ${meu ? 'time' : ''}`}>
              <td>{POSICOES[j.pos]}</td><td>{j.nome}{j.craque && ' ★'}{j.pais !== clube.pais && <small> {j.pais}</small>}{j.lesionado > 0 && <em className="fora"> lesionado</em>}</td><td className="n"><b>{j.forca}</b></td>
              <td><button className="nu" onClick={() => abrir(c)}><Placa nome={c.nome} cores={c.cores} /></button></td>
              <td className="n">{grana(salarioPedido(liga.inflacao, c.valor, j))}</td><td>{CONDUTAS[j.conduta]}</td><td className="n">{grana(minimo)}</td>
              <td className="lance"><input type="number" min={minimo} step={1} inputMode="numeric" aria-label={`Seu lance por ${j.nome}`} value={meu ?? ''} aria-invalid={meu !== undefined && meu < minimo} onChange={(e) => lance(j.id, Math.trunc(e.target.valueAsNumber))} />{!meu && <button onClick={() => lance(j.id, minimo)}>Mínimo</button>}</td>
            </tr>
          )
        })}</tbody>
      </table>
    </div>
  )

  return (
    <>
      <Janela titulo="Seus lances">
        <p>São secretos e só abrem quando a rodada for jogada. O maior leva e paga o que ofereceu. O reforço joga na rodada seguinte.</p>
        <p className={total > clube.caixa ? 'recado erro' : 'contagem'}>{feitos.length ? `Somam ${grana(total)}` : 'Nenhum ainda'}. O caixa tem {grana(clube.caixa)}.{total > clube.caixa && ' O que não couber no caixa cai.'}{clube.jogadores.length >= ELENCO_MAX && ` Seu elenco está cheio (${ELENCO_MAX}): venda antes de comprar.`}</p>
        {feitos.length > 0 && <ul className="lista">{feitos.map((o) => <li key={o.j.id}><b>{o.j.nome}</b> ({POSICOES[o.j.pos]}, {o.j.forca}, {o.c.nome}): {grana(o.valor)} <button className="pequeno" onClick={() => lance(o.j.id, 0)}>Tirar</button></li>)}</ul>}
        <small>Seu time tem força média {media(clube.jogadores).toFixed(1).replace('.', ',')}.</small>
      </Janela>
      <div className="formacoes filtro">{([['', 'Todos'], ['G', 'Goleiros'], ['D', 'Defensores'], ['M', 'Meias'], ['A', 'Atacantes']] as const).map(([p, n]) => <button key={p} aria-pressed={pos === p} onClick={() => { setPos(p); setMais(1) }}>{n}</button>)}</div>
      <Janela titulo={`Leilões abertos: ${leiloes.length}`}>
        <p>Aqui o computador também dá lance.</p>
        {leiloes.length === 0 ? <p>Ninguém em leilão {pos ? 'nesta posição ' : ''}agora.</p> : lista(leiloes)}
      </Janela>
      <Janela titulo={`Comprar de um clube: ${diretos.length}`}>
        <p>Os clubes do computador vendem pelo preço pedido. Se outro técnico quiser o mesmo jogador, leva quem oferecer mais.</p>
        <label className="opcao"><input type="checkbox" checked={cabe} onChange={(e) => { setCabe(e.target.checked); setMais(1) }} /><span>Só os que cabem no caixa</span></label>
        {diretos.length === 0 ? <p>Nenhum jogador {cabe ? 'ao alcance do seu caixa' : 'à venda'}.</p> : lista(diretos.slice(0, MOSTRAR * mais))}
        {diretos.length > MOSTRAR * mais && <button onClick={() => setMais(mais + 1)}>Mostrar mais</button>}
      </Janela>
      <Janela titulo="Seus jogadores à venda">
        {meus.length === 0 ? <p>Nenhum. Para vender, toque no nome do jogador na aba Time.</p> : <ul className="lista">{meus.map((l) => { const j = clube.jogadores.find((x) => x.id === l.jogador)!; return <li key={l.jogador}><b>{j.nome}</b> ({POSICOES[j.pos]}, {j.forca}, vale cerca de {grana(valorDe(liga.inflacao, j))}), mínimo {grana(l.minimo)}: {l.turno === liga.turno ? 'os lances abrem nesta rodada.' : 'aparece para os outros na próxima janela.'}</li> })}</ul>}
      </Janela>
      <Transferencias v={v} />
    </>
  )
}
