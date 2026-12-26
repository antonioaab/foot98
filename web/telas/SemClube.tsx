import { useState } from 'react'
import type { ClubePublico, Visao } from '../../servidor/salas.ts'
import { media } from '../../motor/elenco.ts'
import type { Fazer, Trocar } from '../App.tsx'
import { Dialogo, Janela, Placa, quando } from '../pecas.tsx'
import { Plantel } from './Plantel.tsx'

type ComLiga = Visao & { liga: NonNullable<Visao['liga']> }

/** Convites de outros clubes: para quem foi demitido e para quem esta em alta. */
export function Propostas({ v, fazer }: { v: ComLiga; fazer: Fazer }) {
  const [olhar, setOlhar] = useState<ClubePublico | null>(null)
  const clubes = v.eu.propostas.map((id) => v.liga.clubes.find((c) => c.id === id)!).filter((c) => !c.humano)
  if (!clubes.length) return null
  return (
    <Janela titulo={clubes.length === 1 ? 'Você recebeu um convite' : 'Você recebeu convites'} className="festa">
      <p>{v.clube ? `Se aceitar, você troca o ${v.clube.nome} na hora, e não dá para voltar atrás. Se não responder, fica onde está.` : 'Escolha o seu próximo clube. Se não responder até o prazo, você assume o primeiro da lista.'}</p>
      <ul className="pendentes">{clubes.map((c) => (
        <li key={c.id}><span><Placa nome={c.nome} cores={c.cores} /> {c.divisao}ª divisão, força média {media(c.jogadores).toFixed(0)}</span>
          <span className="botoes"><button onClick={() => setOlhar(c)}>Ver elenco</button><button className="principal" onClick={() => fazer('POST', '/convite-de-clube', { turno: v.liga.turno, clube: c.id })}>Aceitar</button></span></li>
      ))}</ul>
      {olhar && <Dialogo titulo={olhar.nome} fechar={() => setOlhar(null)}><Plantel clube={olhar} /></Dialogo>}
    </Janela>
  )
}

export function SemClube({ v, fazer, trocar }: { v: Visao; fazer: Fazer; trocar: Trocar }) {
  return (
    <main className="entrada">
      <div className="barra">{trocar()}</div>
      <h1 className="logo">{v.sala.nome}</h1>
      <p className="lema">Você foi demitido do seu clube.{v.sala.prazo && ` A próxima rodada é ${quando(v.sala.prazo)}.`}</p>
      <Propostas v={v as ComLiga} fazer={fazer} />
    </main>
  )
}
