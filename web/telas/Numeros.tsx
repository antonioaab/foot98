import { useEffect, useState } from 'react'
import type { Linha, Secao, Uso } from '../../servidor/numeros.ts'
import { usoDoJogo } from '../api.ts'
import { Janela } from '../pecas.tsx'
import { Logo } from './Conta.tsx'

const quando = (t: number) => new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(/\//g, '-').replace(',', ' às')
const titulo = (t: string) => t.charAt(0) + t.slice(1).toLowerCase()

/** So para quem cuida do jogo: quanto se usa, em contagens. Nenhum nome aparece. */
export function Numeros({ voltar }: { voltar: () => void }) {
  const [dias, setDias] = useState(7)
  const [u, setU] = useState<Uso | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => {
    let vale = true // a resposta de um periodo que ja foi trocado nao conta
    setErro(null)
    usoDoJogo(dias).then((x) => { if (vale) setU(x) }, (e) => { if (vale) setErro((e as Error).message) })
    return () => { vale = false }
  }, [dias])
  return (
    <main className="entrada numeros">
      <Logo>Números de uso</Logo>
      <div className="barra"><button className="volta nu" onClick={voltar}>Voltar</button></div>
      <div className="botoes">{[7, 30].map((d) => <button key={d} aria-pressed={dias === d} onClick={() => setDias(d)}>{d} dias</button>)}</div>
      {erro && <p className="recado erro" role="alert">{erro}</p>}
      {!u ? !erro && <p className="recado">Contando…</p> : (
        <>
          <p className="recado">{u.desde ? `Contado em ${quando(u.quando)}. A medição detalhada começa em ${quando(u.desde)}.` : `Contado em ${quando(u.quando)}. A medição detalhada ainda não tem dados.`}</p>
          {u.secoes.map((s) => <Quadro key={s.titulo} s={s} dias={u.dias} />)}
        </>
      )}
    </main>
  )
}

function Quadro({ s, dias }: { s: Secao; dias: number }) {
  const duas = s.linhas.filter((l) => l.valor === undefined), uma = s.linhas.filter((l) => l.valor !== undefined)
  const nome = (l: Linha) => <td className={l.nome.startsWith('  ') ? 'dentro' : undefined}>{l.nome.trim()}</td>
  return (
    <Janela titulo={titulo(s.titulo)}>
      {duas.length > 0 && <table><thead><tr><th></th><th className="n">{dias} dias</th><th className="n">Total</th></tr></thead><tbody>{duas.map((l) => <tr key={l.nome}>{nome(l)}<td className="n">{l.recente}</td><td className="n">{l.total}</td></tr>)}</tbody></table>}
      {uma.length > 0 && <table><tbody>{uma.map((l) => <tr key={l.nome}>{nome(l)}<td className="n">{l.valor}</td></tr>)}</tbody></table>}
    </Janela>
  )
}
