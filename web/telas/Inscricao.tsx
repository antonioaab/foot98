import { useEffect, useState } from 'react'
import { nomeDoMundo } from '../../motor/dados.ts'
import { REGRAS } from '../../motor/regras.ts'
import type { ConviteFeito } from '../../servidor/convites.ts'
import type { Visao } from '../../servidor/salas.ts'
import { pedir } from '../api.ts'
import { agendaTexto, Campo, Copiar, Dialogo, Formulario, Janela, ritmoTexto } from '../pecas.tsx'
import type { Fazer, Trocar } from '../App.tsx'

interface Pendente { id: number; nome: string; email: string | null; celular: string | null; vencido: boolean }

function Convites({ codigo, avisar, gente, contar }: { codigo: string; avisar: (r: string) => void; gente: number; contar: (nomes: string[]) => void }) {
  const base = `/ligas/${codigo}/convites`
  const [lista, setLista] = useState<Pendente[]>([])
  const [quem, setQuem] = useState({ nome: '', email: '', celular: '' })
  const [feito, setFeito] = useState<(ConviteFeito & { nome: string }) | null>(null)
  const carregar = () => pedir<Pendente[]>('GET', base).then((l) => { setLista(l); contar(l.filter((c) => !c.vencido).map((c) => c.nome)) }, (e) => avisar(e.message))
  useEffect(() => { void carregar() }, [gente]) // alguem aceitou: a lista encolhe
  const tentar = (f: () => Promise<void>) => f().catch((e) => avisar(e.message))
  return (
    <>
      <Janela titulo="Convidar">
        <Formulario botao="Criar convite" enviar={async () => { const r = await pedir<ConviteFeito>('POST', base, quem); setFeito({ ...r, nome: quem.nome }); setQuem({ nome: '', email: '', celular: '' }); await carregar() }}>
          <Campo nome="Nome" valor={quem.nome} mudar={(nome) => setQuem({ ...quem, nome })} required minLength={2} maxLength={24} autoComplete="off" />
          <Campo nome="E-mail" valor={quem.email} mudar={(email) => setQuem({ ...quem, email })} type="email" autoComplete="off" />
          <Campo nome="Celular, com DDD" valor={quem.celular} mudar={(celular) => setQuem({ ...quem, celular })} type="tel" autoComplete="off" dica="Basta um dos dois." />
        </Formulario>
        {feito && (
          <div className="recado">
            <p><b>{feito.nome}:</b> {feito.recado}</p>
            <div className="botoes">
              {feito.whatsapp && <a className="botao principal" href={feito.whatsapp} target="_blank" rel="noreferrer">Mandar pelo WhatsApp</a>}
              {feito.mailto && <a className="botao" href={feito.mailto}>Mandar por e-mail</a>}
            </div>
            <Copiar texto={feito.link} avisar={avisar}>Copiar link</Copiar>
          </div>
        )}
      </Janela>
      {lista.length > 0 && (
        <Janela titulo={`Esperando resposta: ${lista.length}`}>
          <ul className="pendentes">{lista.map((c) => (
            <li key={c.id}><span><b>{c.nome}</b> <small>{[c.email, c.celular && `+${c.celular}`].filter(Boolean).join(' · ')}{c.vencido && ' · venceu'}</small></span>
              <span className="botoes">
                <button onClick={() => tentar(async () => setFeito({ ...(await pedir<ConviteFeito>('POST', `${base}/${c.id}/reenviar`)), nome: c.nome }))}>Mandar de novo</button>
                <button onClick={() => tentar(async () => { await pedir('DELETE', `${base}/${c.id}`); setFeito(null); await carregar() })}>Cancelar</button>
              </span></li>
          ))}</ul>
          <small>"Mandar de novo" cria outro link e o antigo deixa de valer.</small>
        </Janela>
      )}
    </>
  )
}

export function Inscricao({ v, fazer, avisar, trocar }: { v: Visao; fazer: Fazer; avisar: (r: string) => void; trocar: Trocar }) {
  const n = v.tecnicos.length, so = n === 1
  const [esperando, setEsperando] = useState<string[]>([]) // convidados que ainda nao entraram
  const [perguntar, setPerguntar] = useState(false)
  return (
    <main className="entrada">
      <div className="barra">{trocar()}</div>
      <h1 className="logo">{v.sala.nome}</h1>
      <p className="lema">{agendaTexto(v.sala.agenda)} · times: {nomeDoMundo(v.sala.mundo, v.sala.epoca)} · regras {REGRAS[v.sala.regras].nome} · {ritmoTexto(v.sala.ritmo)}</p>
      <Janela titulo={`Técnicos: ${n} de 8`}>
        <ul className="inscritos">{v.tecnicos.map((t, i) => <li key={i}>{t.nome}</li>)}</ul>
        <p>Cada um recebe, por sorteio, um clube da 4ª divisão.</p>
        {v.eu.dono && <p><b>{so && 'Por enquanto é só você. '}Convide os amigos antes de começar: depois, ninguém mais entra.</b></p>}
        {v.eu.dono ? <button className={so ? '' : 'principal'} onClick={() => setPerguntar(true)}>Começar a liga com {n} {n === 1 ? 'técnico' : 'técnicos'}</button> : <p>Esperando {v.tecnicos[0].nome} começar a liga.</p>}
      </Janela>
      {v.eu.dono && <Convites codigo={v.sala.codigo} avisar={avisar} gente={n} contar={setEsperando} />}
      {perguntar && (
        <Dialogo titulo={so ? 'Começar só com você?' : `Começar com ${n} técnicos?`} fechar={() => setPerguntar(false)}>
          <p>{so ? 'Ninguém mais entrou na liga ainda.' : `Estão na liga: ${v.tecnicos.map((t) => t.nome).join(', ')}.`} <b>Depois de começar, ninguém mais entra</b>, e não dá para desfazer.</p>
          {esperando.length > 0 && <p>Vão ficar de fora, porque ainda não aceitaram o convite: <b>{esperando.join(', ')}</b>.</p>}
          {so && <p>Os outros clubes ficam com o computador. Para jogar com amigos, volte, convide e espere todos entrarem.</p>}
          <div className="botoes"><button className={so || esperando.length ? 'principal' : ''} onClick={() => setPerguntar(false)}>{so ? 'Voltar e convidar' : 'Voltar'}</button><button className={so || esperando.length ? '' : 'principal'} onClick={() => { setPerguntar(false); void fazer('POST', '/comecar', {}) }}>{so ? 'Começar assim mesmo' : 'Começar'}</button></div>
        </Dialogo>
      )}
    </main>
  )
}
