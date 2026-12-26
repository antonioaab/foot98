import { useState } from 'react'
import { REGRAS } from '../../motor/regras.ts'
import type { EuConta } from '../api.ts'
import { Dialogo, quando } from '../pecas.tsx'

type Liga = EuConta['ligas'][number]

/** Primeiro onde um jogo espera a pessoa, depois onde ha algo a fazer, por ordem de prazo. */
const ordem = (l: Liga) => (l.ja ? 0 : l.fase === 'aovivo' ? 1 : l.fazer.length ? 2 : 3)
export const porUrgencia = (ligas: Liga[]) => [...ligas].sort((a, b) => ordem(a) - ordem(b) || (a.prazo ?? Infinity) - (b.prazo ?? Infinity))

export function Ligas({ ligas, abrir, atual }: { ligas: Liga[]; abrir: (codigo: string) => void; atual?: string }) {
  return (
    <ul className="ligas">{porUrgencia(ligas).map((l) => (
      <li key={l.codigo}><button className={l.fazer.length ? 'com-fazer' : ''} aria-current={l.codigo === atual ? 'true' : undefined} onClick={() => abrir(l.codigo)}>
        <b>{l.nome}{l.codigo === atual && ' (aberta)'}</b>
        <span>{l.clube ?? 'Inscrições abertas'} · regras {REGRAS[l.regras].nome}</span>
        {l.fase === 'aovivo' ? <span className="alerta">Rodada ao vivo agora</span> : l.prazo && <span>Próxima rodada: {quando(l.prazo)}</span>}
        {l.fazer.map((f) => <span key={f} className={l.ja ? 'fazer ja' : 'fazer'}>{f}</span>)}
      </button></li>
    ))}</ul>
  )
}

/** O nome da liga aberta, que tambem troca de liga; o numero conta as outras em que ha algo a fazer. */
export function TrocarLiga({ eu, codigo, abrir, todas, podeSair = () => true }: { eu: EuConta; codigo: string; abrir: (codigo: string) => void; todas: () => void; podeSair?: () => boolean }) {
  const [aberto, setAberto] = useState(false)
  const outras = eu.ligas.filter((l) => l.codigo !== codigo), pendentes = outras.filter((l) => l.fazer.length), ja = outras.find((l) => l.ja)
  const ir = (f: () => void) => { if (podeSair()) { setAberto(false); f() } }
  return (
    <>
      {ja && <button className="urgente" onClick={() => ir(() => abrir(ja.codigo))}>{ja.nome}: seu jogo está parado. Ir</button>}
      <button className="nu volta" aria-haspopup="dialog" onClick={() => (outras.length ? setAberto(true) : ir(todas))}>
        {eu.ligas.find((l) => l.codigo === codigo)?.nome ?? 'Suas ligas'}{outras.length > 0 && ' ▾'}
        {pendentes.length > 0 && <b className="bolinha" aria-label={`${pendentes.length} ${pendentes.length === 1 ? 'outra liga tem' : 'outras ligas têm'} algo a fazer`}>{pendentes.length}</b>}
      </button>
      {aberto && (
        <Dialogo titulo="Trocar de liga" fechar={() => setAberto(false)}>
          <Ligas ligas={eu.ligas} atual={codigo} abrir={(c) => (c === codigo ? setAberto(false) : ir(() => abrir(c)))} />
          <button onClick={() => ir(todas)}>Início e nova liga</button>
        </Dialogo>
      )}
    </>
  )
}
