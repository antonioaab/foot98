import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import type { Visao } from '../servidor/salas.ts'
import { ErroApi, type EuConta, pedir, quemSou, verLiga } from './api.ts'
import { Confirmar, Convite, Entrada, Inicio, Logo, NovaSenha } from './telas/Conta.tsx'
import { TrocarLiga } from './telas/Ligas.tsx'
import { Inscricao } from './telas/Inscricao.tsx'
import { Numeros } from './telas/Numeros.tsx'
import { Jogo, type VisaoEmJogo } from './telas/Jogo.tsx'
import { SemClube } from './telas/SemClube.tsx'

export type Fazer = (metodo: string, caminho: string, dados: object) => Promise<boolean>

/** A chave do convite e da senha vem depois do #: some da barra assim que a pagina le. */
function lerRota() {
  const pagina = /^\/(convite|senha|confirmar)$/.exec(location.pathname)?.[1], chave = location.hash.slice(1)
  if (pagina && chave) return { pagina, chave }
  const codigo = /^\/liga\/([A-Za-z0-9]{6})$/.exec(location.pathname)?.[1]
  return codigo ? { pagina: 'liga', codigo: codigo.toUpperCase() } : { pagina: location.pathname === '/numeros' ? 'numeros' : 'inicio' }
}

export function App() {
  const [rota, setRota] = useState<{ pagina: string; chave?: string; codigo?: string }>(lerRota)
  const [eu, setEu] = useState<EuConta | null | undefined>(undefined) // undefined: ainda nao sei
  const [recado, setRecado] = useState<{ texto: string; erro: boolean } | null>(null)
  const avisar = useCallback((texto: string) => setRecado({ texto, erro: false }), [])
  const reclamar = useCallback((texto: string) => setRecado({ texto, erro: true }), [])

  const carregar = useCallback(async (calado = false) => {
    try { setEu(await quemSou()) } catch (e) {
      if (e instanceof ErroApi && e.status === 401) setEu(null)
      else if (!calado) reclamar((e as Error).message)
    }
  }, [reclamar])
  const ir = useCallback((caminho: string) => { history.pushState(null, '', caminho); setRota(lerRota()); void carregar(); scrollTo(0, 0) }, [carregar])

  useEffect(() => {
    void carregar()
    const voltou = () => { setRota(lerRota()); void carregar() }
    addEventListener('popstate', voltou)
    return () => removeEventListener('popstate', voltou)
  }, [carregar])
  // o que ha a fazer nas ligas muda sozinho: um prazo chega, um jogo para
  const temLigas = !!eu?.ligas.length
  useEffect(() => {
    if (!temLigas) return
    const olhar = () => { if (!document.hidden) void carregar(true) }
    const t = setInterval(olhar, 15_000)
    document.addEventListener('visibilitychange', olhar)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', olhar) }
  }, [temLigas, carregar])
  useEffect(() => {
    if (!recado) return
    const t = setTimeout(() => setRecado(null), recado.erro ? 8000 : 5000)
    return () => clearTimeout(t)
  }, [recado])

  let tela
  if (rota.pagina === 'convite') tela = <Convite chave={rota.chave!} entrou={ir} avisar={avisar} />
  else if (rota.pagina === 'senha') tela = <NovaSenha chave={rota.chave!} entrou={() => { avisar('Senha trocada.'); ir('/') }} />
  else if (eu === undefined) tela = <main className="entrada"><Logo>Carregando…</Logo></main>
  else if (eu === null) tela = <Entrada entrou={() => void carregar()} avisar={avisar} aviso={rota.pagina === 'confirmar' ? 'Entre na sua conta para confirmar o e-mail. Se não foi você que criou a conta, feche esta página.' : undefined} />
  else if (rota.pagina === 'confirmar') tela = <Confirmar chave={rota.chave!} seguir={() => ir('/')} />
  else if (rota.pagina === 'numeros' && eu.admin) tela = <Numeros voltar={() => ir('/')} />
  else if (rota.pagina === 'liga') tela = <UmaLiga key={rota.codigo} codigo={rota.codigo!} avisar={avisar} reclamar={reclamar} voltar={() => ir('/')} caiu={() => setEu(null)} mexeu={() => void carregar(true)}
    trocar={(podeSair) => <TrocarLiga eu={eu} codigo={rota.codigo!} podeSair={podeSair} abrir={(c) => ir(`/liga/${c}`)} todas={() => ir('/')} />} />
  else tela = <Inicio eu={eu} avisar={avisar} abrir={(c) => ir(`/liga/${c}`)} atualizar={() => void carregar()} verNumeros={() => ir('/numeros')} sair={() => void pedir('POST', '/sair').then(() => setEu(null))} />

  return <>{tela}<div className="torradas" aria-live="polite">{recado && <p className={`recado ${recado.erro ? 'erro' : ''}`}>{recado.texto}</p>}</div></>
}

/** O botao de trocar de liga. `podeSair` pergunta antes, quando ha mudancas sem guardar. */
export type Trocar = (podeSair?: () => boolean) => ReactNode

function UmaLiga({ codigo, avisar, reclamar, voltar, caiu, mexeu, trocar }: { codigo: string; avisar: (r: string) => void; reclamar: (r: string) => void; voltar: () => void; caiu: () => void; mexeu: () => void; trocar: Trocar }) {
  const [v, setV] = useState<Visao | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const perto = useRef(false)
  perto.current = !!v && (v.sala.fase === 'inscricao' || (v.sala.prazo !== null && v.sala.prazo - v.sala.agora < 20_000))
  const atualizar = useCallback(async () => {
    try { setV(await verLiga(codigo)); setErro(null) } catch (e) {
      if (e instanceof ErroApi && e.status === 401) caiu()
      else setErro((e as Error).message)
    }
  }, [codigo])
  useEffect(() => {
    void atualizar()
    const olhar = () => { if (!document.hidden) void atualizar() }
    let voltas = 0
    // a cada 6 s; perto do prazo e enquanto a liga nao comeca, a cada 3: ninguem chega atrasado ao jogo
    const t = setInterval(() => { if (++voltas % 2 === 0 || perto.current) olhar() }, 3000)
    document.addEventListener('visibilitychange', olhar)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', olhar) }
  }, [atualizar])

  const fazer: Fazer = async (metodo, caminho, dados) => {
    try {
      avisar((await pedir<{ recado: string }>(metodo, `/ligas/${codigo}${caminho}`, dados)).recado)
      return true
    } catch (e) {
      reclamar((e as Error).message)
      return false
    } finally { await atualizar(); mexeu() }
  }
  if (!v) return <main className="entrada"><Logo>{erro ? 'Não deu para abrir a liga.' : 'Carregando…'}</Logo>{erro && <><p className="recado erro" role="alert">{erro}</p><button onClick={voltar}>Suas ligas</button></>}</main>
  if (v.liga && !v.clube) return <SemClube v={v} fazer={fazer} trocar={trocar} />
  return v.liga && v.clube ? <Jogo key={v.clube.id} v={v as VisaoEmJogo} fazer={fazer} trocar={trocar} atualizar={atualizar} /> : <Inscricao v={v} fazer={fazer} avisar={avisar} trocar={trocar} />
}
