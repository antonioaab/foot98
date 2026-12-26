import { useState } from 'react'
import type { ClubePublico } from '../../servidor/salas.ts'
import type { VisaoEmJogo } from './Jogo.tsx'
import { classificacao, vencedor } from '../../motor/calendario.ts'
import { JOGOS_DE_PAZ, MORAL_DE_QUEDA } from '../../motor/tecnicos.ts'
import { Janela, Placa } from '../pecas.tsx'

const situacao = (c: ClubePublico) => (c.moral >= 1.5 ? 'Em alta' : c.moral >= 0.8 ? 'Normal' : c.moral > MORAL_DE_QUEDA ? 'Em baixa' : c.carreira.jogos < JOGOS_DE_PAZ ? 'Em crise' : 'Por um fio')

export function Tabela({ v, abrir }: { v: VisaoEmJogo; abrir: (c: ClubePublico) => void }) {
  const { liga, clube: eu } = v
  const [d, setD] = useState(eu.divisao)
  const clube = (id: number) => liga.clubes.find((c) => c.id === id)!
  const Nome = ({ id }: { id: number }) => <button className="nu" onClick={() => abrir(clube(id))}><Placa nome={clube(id).nome} cores={clube(id).cores} /></button>
  const linhas = classificacao(liga, d)
  const artilheiros = liga.clubes.filter((c) => c.divisao === d).flatMap((c) => c.jogadores.filter((j) => j.gols > 0).map((j) => ({ j, c }))).sort((a, b) => b.j.gols - a.j.gols).slice(0, 8)
  const meus = liga.calendario.map((e) => ({ e, j: e.jogos.find((j) => j.casa === eu.id || j.fora === eu.id) }))
  const fora = meus.some(({ e, j }) => e.tipo === 'copa' && e.jogos.length > 0 && (!j || (j.gols && vencedor(j) !== eu.id)))
  const copa = liga.calendario.filter((e) => e.tipo === 'copa' && e.jogos.length)

  return (
    <>
      <Janela titulo="Classificação">
        <div className="formacoes">{[1, 2, 3, 4].map((x) => <button key={x} aria-pressed={d === x} onClick={() => setD(x)}>{x}ª divisão</button>)}</div>
        <div className="rolar">
          <table className="classificacao">
            <thead><tr><th className="n">#</th><th>Clube</th><th className="n">P</th><th className="n">J</th><th className="n">V</th><th className="n">E</th><th className="n">D</th><th className="n">GP</th><th className="n">GC</th><th className="n">SG</th></tr></thead>
            <tbody>{linhas.map((l, i) => <tr key={l.clube} className={`${l.clube === eu.id ? 'eu' : ''} ${i < 2 && d > 1 ? 'sobe' : i >= 6 && d < 4 ? 'desce' : ''}`}><td className="n">{i + 1}</td><td><Nome id={l.clube} />{clube(l.clube).humano && <small> {clube(l.clube).tecnico}</small>}</td><td className="n"><b>{l.pontos}</b></td><td className="n">{l.jogos}</td><td className="n">{l.v}</td><td className="n">{l.e}</td><td className="n">{l.d}</td><td className="n">{l.gp}</td><td className="n">{l.gc}</td><td className="n">{l.gp - l.gc}</td></tr>)}</tbody>
          </table>
        </div>
        <small>{d > 1 && 'Faixa verde: sobe. '}{d < 4 && 'Faixa vermelha: desce.'}</small>
      </Janela>
      <div className="duas">
        <Janela titulo="Seu calendário">
          <ol className="calendario">{meus.map(({ e, j }, i) => {
            if (!j) return e.tipo === 'copa' ? <li key={i} className="vago"><span>{e.nome}</span><span>{fora ? 'eliminado' : 'a definir'}</span></li> : null
            const casa = j.casa === eu.id, g = j.gols && (casa ? j.gols : [j.gols[1], j.gols[0]]), p = j.penaltis && (casa ? j.penaltis : [j.penaltis[1], j.penaltis[0]])
            const [x, y] = p ?? g ?? [0, 0]
            return <li key={i} className={`${i === liga.rodada ? 'agora' : ''} ${g ? (x > y ? 'venceu' : x < y ? 'perdeu' : 'empatou') : ''}`}><span>{e.nome}</span><span>{j.neutro ? 'neutro' : casa ? 'casa' : 'fora'} <Nome id={casa ? j.fora : j.casa} /></span><b>{g ? `${g[0]} × ${g[1]}${p ? ` (${p[0]}–${p[1]})` : ''}` : ''}</b></li>
          })}</ol>
        </Janela>
        <div>
          <Janela titulo={`Artilheiros da ${d}ª divisão`}>{artilheiros.length === 0 ? <p>Ninguém marcou ainda.</p> : <ol className="lista">{artilheiros.map(({ j, c }) => <li key={j.id}><b>{j.gols}</b> {j.nome} <small>{c.nome}</small></li>)}</ol>}</Janela>
          <Janela titulo="Copa">{copa.length === 0 ? <p>A Copa ainda não foi sorteada.</p> : [...copa].reverse().map((e) => <details key={e.nome} open={e === copa.at(-1)}><summary>{e.nome}</summary><ul className="lista">{e.jogos.map((j) => <li key={j.casa} className={clube(j.casa).humano || clube(j.fora).humano ? 'amigo' : ''}>{clube(j.casa).nome} {j.gols ? `${j.gols[0]} × ${j.gols[1]}` : '×'} {clube(j.fora).nome}{j.penaltis && ` (${j.penaltis.join('–')})`}</li>)}</ul></details>)}</Janela>
          {liga.historico.length > 0 && <Janela titulo="Campeões">{liga.historico.map((h) => <details key={h.temporada}><summary>Temporada {h.temporada}</summary><ul className="lista">{h.campeoes.map((c, i) => <li key={i}>{i + 1}ª divisão: <b>{c}</b></li>)}<li>Copa: <b>{h.copa}</b></li><li>Artilheiro: {h.artilheiro}</li></ul></details>)}</Janela>}
        </div>
      </div>
      <div className="duas">
        <Janela titulo={`Técnicos da ${d}ª divisão`}>
          <table><thead><tr><th>Clube</th><th>Técnico</th><th className="n">Jogos</th><th>Situação</th></tr></thead>
            <tbody>{linhas.map((l) => clube(l.clube)).map((c) => <tr key={c.id} className={c.id === eu.id ? 'eu' : ''}><td><Nome id={c.id} /></td><td>{c.tecnico}</td><td className="n">{c.carreira.jogos}</td><td>{situacao(c)}</td></tr>)}</tbody>
          </table>
          <small>Quem não vence com a moral no chão é demitido, a partir do {JOGOS_DE_PAZ}º jogo no clube.</small>
        </Janela>
        <Janela titulo="Dança dos técnicos">
          {!liga.dancas?.length ? <p>Ninguém trocou de clube ainda. As demissões só começam depois de {JOGOS_DE_PAZ} jogos no cargo.</p> : <ul className="lista extrato">{liga.dancas.map((x, i) => <li key={i}><small>Temporada {x.temporada}, {x.rodada}</small><br />{x.texto}</li>)}</ul>}
        </Janela>
      </div>
    </>
  )
}
