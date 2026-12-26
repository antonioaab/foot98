import type { ClubePublico } from '../../servidor/salas.ts'
import { CONDUTAS } from '../../motor/dados.ts'
import { LUGARES } from '../../motor/dinheiro.ts'
import { media, ORDEM } from '../../motor/elenco.ts'
import { num, POSICOES } from '../pecas.tsx'

/** O elenco de qualquer clube, so para olhar. */
export function Plantel({ clube }: { clube: ClubePublico }) {
  const js = [...clube.jogadores].sort((a, b) => ORDEM[a.pos] - ORDEM[b.pos] || b.forca - a.forca)
  return (
    <>
      <p>{clube.divisao}ª divisão · força média {media(js).toFixed(1).replace('.', ',')} · estádio de {num(clube.estadio * LUGARES)} lugares</p>
      {clube.titulos.length > 0 && <p>Títulos: {clube.titulos.join('; ')}</p>}
      <div className="rolar">
        <table>
          <thead><tr><th>Pos</th><th>Jogador</th><th className="n">Força</th><th>Conduta</th><th className="n">Gols</th></tr></thead>
          <tbody>{js.map((j) => <tr key={j.id} className={`pos-${j.pos}`}><td>{POSICOES[j.pos]}</td><td>{j.nome}{j.craque && ' ★'}{j.pais !== clube.pais && <small> {j.pais}</small>}{j.suspenso > 0 && <em className="fora"> suspenso</em>}{j.lesionado > 0 && <em className="fora"> lesionado</em>}</td><td className="n"><b>{j.forca}</b></td><td>{CONDUTAS[j.conduta]}</td><td className="n">{j.gols}</td></tr>)}</tbody>
        </table>
      </div>
    </>
  )
}
