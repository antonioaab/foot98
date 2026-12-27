import { type ReactNode, useEffect, useRef, useState } from 'react'
import { type ChaveEpoca, clubesDe, EPOCAS, nomeDoMundo, PAISES, VAGAS } from '../../motor/dados.ts'
import { REGRAS, type ChaveRegras } from '../../motor/regras.ts'
import type { Agenda } from '../../servidor/agenda.ts'
import type { Ritmo } from '../../servidor/aovivo.ts'
import { doSite, type EuConta, pedir } from '../api.ts'
import { agendaTexto, Campo, EscolherAgenda, EscolherRitmo, Formulario, Janela, ritmoTexto } from '../pecas.tsx'
import { Ligas } from './Ligas.tsx'

export function Logo({ children = 'Você ajusta o time quando puder. A rodada acontece no dia marcado.' }: { children?: string }) {
  return <><h1 className="logo">Foot 98</h1><p className="lema">{children}</p></>
}

export function Entrar({ entrou, avisar }: { entrou: () => void; avisar: (r: string) => void }) {
  const [login, setLogin] = useState('')
  const [senha, setSenha] = useState('')
  const [esqueci, setEsqueci] = useState(false)
  return (
    <Janela titulo={esqueci ? 'Esqueci a senha' : 'Entrar'}>
      <Formulario botao={esqueci ? 'Mandar o link' : 'Entrar'} extra={<button type="button" onClick={() => setEsqueci(!esqueci)}>{esqueci ? 'Voltar' : 'Esqueci a senha'}</button>}
        enviar={async () => {
          const r = await pedir<{ recado: string }>('POST', esqueci ? '/senha/esqueci' : '/entrar', { login, senha })
          if (esqueci) { avisar(r.recado); setEsqueci(false) } else entrou()
        }}>
        <Campo nome="E-mail ou celular" valor={login} mudar={setLogin} required autoComplete="username" autoCapitalize="none" />
        {!esqueci && <Campo nome="Senha" valor={senha} mudar={setSenha} type="password" required autoComplete="current-password" />}
      </Formulario>
    </Janela>
  )
}

/** O que o jogo guarda, em portugues. O contato vem do servidor (EMAIL_CONTATO). */
export function Privacidade() {
  const [contato, setContato] = useState<string | null>(null)
  useEffect(() => { doSite().then((s) => setContato(s.contato), () => {}) }, [])
  return (
    <details className="privacidade">
      <summary>Privacidade: o que o jogo guarda</summary>
      <p>Seu nome, e-mail, celular e senha embaralhada, para você entrar e receber avisos. Os outros técnicos veem só o seu nome; quem convidou você vê o contato que digitou, até o convite ser usado.</p>
      <p>Para melhorar o jogo, anotamos o que cada conta faz nele, como abrir a liga, mandar ordens e assistir à rodada, sem nome, e-mail ou celular. Apagamos essas anotações depois de 13 meses.</p>
      <p>Tudo fica no nosso servidor, que é da Amazon, nos Estados Unidos. Não há anúncios, e não vendemos nem passamos seus dados a ninguém.</p>
      <p>Para ver, corrigir ou apagar os seus dados, {contato ? <>escreva para <a href={`mailto:${contato}`}>{contato}</a></> : 'fale com quem cuida deste site'}.</p>
    </details>
  )
}

/** A pagina de quem ainda nao entrou. */
export function Entrada({ entrou, avisar, aviso }: { entrou: () => void; avisar: (r: string) => void; aviso?: string }) {
  const [nova, setNova] = useState(false)
  return (
    <main className="entrada">
      <Logo>Seja o técnico de um clube da 4ª divisão, numa liga com os seus amigos. É grátis.</Logo>
      {aviso && <p className="recado" role="status">{aviso}</p>}
      {nova ? <CriarConta feito={entrou} extra={<button type="button" onClick={() => setNova(false)}>Já tenho conta</button>} /> : (
        <>
          <Entrar entrou={entrou} avisar={avisar} />
          <Janela titulo="Primeira vez aqui?"><p>Crie sua conta, monte uma liga e chame os amigos. Para entrar na liga de alguém, abra o link do convite que a pessoa mandar.</p><button className="principal" onClick={() => setNova(true)}>Criar conta</button></Janela>
        </>
      )}
      <Privacidade />
    </main>
  )
}

/** Com `convite`, a conta ja nasce ligada a ele. */
function CriarConta({ convite, inicial, feito, extra }: { convite?: string; inicial?: { nome: string; email: string; celular: string }; feito: () => unknown; extra?: ReactNode }) {
  const [eu, setEu] = useState({ nome: '', email: '', celular: '', senha: '', ...inicial })
  return (
    <Janela titulo="Criar sua conta">
      <Formulario botao="Criar conta" extra={extra} enviar={async () => { await pedir('POST', '/contas', { ...eu, convite }); await feito() }}>
        <Campo nome="Seu nome" valor={eu.nome} mudar={(nome) => setEu({ ...eu, nome })} required minLength={2} maxLength={24} autoComplete="name" dica="É como os outros técnicos vão ver você." />
        <Campo nome="E-mail" valor={eu.email} mudar={(email) => setEu({ ...eu, email })} type="email" autoComplete="email" dica="Para receber os avisos e recuperar a senha." />
        <Campo nome="Celular" valor={eu.celular} mudar={(celular) => setEu({ ...eu, celular })} type="tel" autoComplete="tel" dica="Basta um dos dois. Os outros técnicos não veem seu contato." />
        <Campo nome="Senha" valor={eu.senha} mudar={(senha) => setEu({ ...eu, senha })} type="password" required minLength={8} autoComplete="new-password" dica="8 letras ou mais." />
      </Formulario>
    </Janela>
  )
}

/** O link que chega por e-mail para provar que o endereco e da pessoa. */
export function Confirmar({ chave, seguir }: { chave: string; seguir: () => void }) {
  const [r, setR] = useState<{ texto: string; erro: boolean } | null>(null)
  const pediu = useRef(false) // o link vale uma vez, e o React de desenvolvimento chama duas
  useEffect(() => {
    if (pediu.current) return
    pediu.current = true
    pedir<{ recado: string }>('POST', '/email/confirmar', { chave }).then((x) => setR({ texto: `${x.recado} Os avisos das suas ligas vão chegar nele.`, erro: false }), (e) => setR({ texto: e.message, erro: true }))
  }, [chave])
  return <main className="entrada"><Logo>{r ? undefined : 'Confirmando seu e-mail…'}</Logo>{r && <><p className={`recado ${r.erro ? 'erro' : ''}`} role={r.erro ? 'alert' : 'status'}>{r.texto}</p><button className="principal" onClick={seguir}>Ir para o início</button></>}</main>
}

interface VerConvite {
  nome: string; email: string | null; celular: string | null; temConta: boolean; eu: { nome: string; jaEsta: boolean } | null
  liga: { codigo: string; nome: string; fase: string; agenda: Agenda; ritmo: Ritmo; regras: ChaveRegras; mundo: string; epoca: ChaveEpoca; dono: string; tecnicos: string[] }
}

export function Convite({ chave, entrou, avisar }: { chave: string; entrou: (destino: string) => void; avisar: (r: string) => void }) {
  const [c, setC] = useState<VerConvite | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [tenho, setTenho] = useState(false)
  const ver = async () => {
    try {
      const v = await pedir<VerConvite>('POST', '/convites/ver', { chave })
      setC(v); setTenho(v.temConta)
    } catch (e) { setErro((e as Error).message) }
  }
  useEffect(() => { void ver() }, [chave])
  const aceitar = async () => { const r = await pedir<{ codigo: string }>('POST', '/convites/aceitar', { chave }); entrou(`/liga/${r.codigo}`) }

  if (erro) return <main className="entrada"><Logo /><p className="recado erro" role="alert">{erro}</p><button onClick={() => entrou('/')}>Ir para o início</button></main>
  if (!c) return <main className="entrada"><Logo>Abrindo o convite…</Logo></main>
  return (
    <main className="entrada">
      <Logo>{`${c.liga.dono} chamou você para jogar.`}</Logo>
        <Janela titulo={c.liga.nome}>
          <p>Rodadas: {agendaTexto(c.liga.agenda)}, {ritmoTexto(c.liga.ritmo)}. Times: {nomeDoMundo(c.liga.mundo, c.liga.epoca)}.</p>
          <p>Regras: <b>{REGRAS[c.liga.regras].nome}</b>. {REGRAS[c.liga.regras].resumo}</p>
          <p>Já estão: {c.liga.tecnicos.join(', ')}.</p>
          {c.eu && (c.eu.jaEsta ? <button className="principal" onClick={() => entrou(`/liga/${c.liga.codigo}`)}>Abrir a liga</button>
            : <Formulario botao={`Entrar como ${c.eu.nome}`} enviar={aceitar} extra={<button type="button" onClick={() => void pedir('POST', '/sair').then(ver)}>Usar outra conta</button>}><p>Seu clube da 4ª divisão sai por sorteio quando a liga começar.</p></Formulario>)}
        </Janela>
      {!c.eu && (tenho ? <><Entrar entrou={() => void ver()} avisar={avisar} />{!c.temConta && <button onClick={() => setTenho(false)}>Ainda não tenho conta</button>}</> : (
        <CriarConta convite={chave} inicial={{ nome: c.nome, email: c.email ?? '', celular: c.celular ? `+${c.celular}` : '' }} feito={aceitar} extra={<button type="button" onClick={() => setTenho(true)}>Já tenho conta</button>} />
      ))}
    </main>
  )
}

export function NovaSenha({ chave, entrou }: { chave: string; entrou: () => void }) {
  const [senha, setSenha] = useState('')
  return (
    <main className="entrada">
      <Logo />
      <Janela titulo="Escolher outra senha">
        <Formulario botao="Trocar a senha" enviar={async () => { await pedir('POST', '/senha/nova', { chave, senha }); entrou() }}>
          <Campo nome="Senha nova" valor={senha} mudar={setSenha} type="password" required minLength={8} autoComplete="new-password" dica="Os outros aparelhos vão sair da conta." />
        </Formulario>
      </Janela>
    </main>
  )
}

/** Como no original: a pessoa marca os paises, e os clubes mais fortes deles enchem a liga. */
function EscolherPaises({ epoca, valor, mudar }: { epoca: ChaveEpoca; valor: string[]; mudar: (p: string[]) => void }) {
  const n = clubesDe(valor, epoca), { clubes } = EPOCAS[epoca], todos = Object.keys(clubes), menores = todos.filter((p) => clubes[p] < 5)
  const Lista = (ps: string[]) => <div className="dias">{ps.map((p) => <label key={p} className="dia"><input type="checkbox" checked={valor.includes(p)} onChange={() => mudar(valor.includes(p) ? valor.filter((x) => x !== p) : [...valor, p])} /><span className="botao">{PAISES[p]} <small>{clubes[p]}</small></span></label>)}</div>
  return (
    <fieldset>
      <legend>Países</legend>
      {Lista(todos.filter((p) => clubes[p] >= 5))}
      <details><summary>Mais {menores.length} países, com poucos clubes{menores.some((p) => valor.includes(p)) && ` (${menores.filter((p) => valor.includes(p)).length} marcados)`}</summary>{Lista(menores)}</details>
      <div className="botoes"><button type="button" className="pequeno" onClick={() => mudar(todos)}>Marcar todos</button><button type="button" className="pequeno" onClick={() => mudar([])}>Limpar</button></div>
      <p className={n < VAGAS ? 'alerta' : ''} role="status">{n < VAGAS ? `${n} de ${VAGAS} clubes: marque mais países.` : n === VAGAS ? `${n} clubes: todos jogam.` : `${n} clubes: jogam os ${VAGAS} mais fortes.`}</p>
    </fieldset>
  )
}

export function Inicio({ eu, abrir, sair, avisar, atualizar, verNumeros }: { eu: EuConta; abrir: (codigo: string) => void; sair: () => void; avisar: (r: string) => void; atualizar: () => void; verNumeros: () => void }) {
  const [criando, setCriando] = useState(false)
  const [nome, setNome] = useState('')
  const [regras, setRegras] = useState<ChaveRegras>('melhorada')
  const [epoca, setEpoca] = useState<ChaveEpoca>('99')
  const [paises, setPaises] = useState(['BRA'])
  const [agenda, setAgenda] = useState<Agenda>({ dias: [2, 5], hora: '21:00' })
  const [ritmo, setRitmo] = useState<Ritmo>({ duracao: 15, parada: 60 })
  const [avisos, setAvisos] = useState(eu.avisos)
  const [senhas, setSenhas] = useState({ atual: '', nova: '' })
  return (
    <main className="entrada">
      <Logo>{`Olá, ${eu.nome}.`}</Logo>
      {eu.confirmar && <p className="recado">Falta confirmar seu e-mail: abra o link que mandamos para {eu.email}. Até lá, os avisos não chegam e seus convites não saem por e-mail. <button className="pequeno" onClick={() => void pedir<{ recado: string }>('POST', '/email/reenviar').then((r) => avisar(r.recado), (e) => { avisar(e.message); atualizar() })}>Mandar outro link</button></p>}
      <Janela titulo="Suas ligas">
        {eu.ligas.length === 0 ? <p>Nenhuma ainda. Crie a sua e chame os amigos, ou abra o link do convite que você recebeu.</p> : <Ligas ligas={eu.ligas} abrir={abrir} />}
        {!criando && <button className="principal" onClick={() => setCriando(true)}>Criar liga</button>}
      </Janela>
      {criando && (
        <Janela titulo="Nova liga">
          <Formulario botao="Criar liga" extra={<button type="button" onClick={() => setCriando(false)}>Cancelar</button>} enviar={async () => abrir((await pedir<{ codigo: string }>('POST', '/ligas', { nome, regras, epoca, mundo: paises.join('+'), agenda, ritmo })).codigo)}>
            <Campo nome="Nome da liga" valor={nome} mudar={setNome} required minLength={2} maxLength={40} />
            <fieldset>
              <legend>Regras</legend>
              {(Object.keys(REGRAS) as ChaveRegras[]).map((k) => <label key={k} className="opcao"><input type="radio" name="regras" checked={regras === k} onChange={() => setRegras(k)} /><span><b>{REGRAS[k].nome}.</b> {REGRAS[k].resumo}</span></label>)}
            </fieldset>
            <fieldset>
              <legend>Elencos</legend>
              {(['26', '99', '97'] as const).map((k) => <label key={k} className="opcao"><input type="radio" name="epoca" checked={epoca === k} onChange={() => { setEpoca(k); setPaises(k === '26' ? ['BRA'] : paises.filter((p) => EPOCAS[k].clubes[p])) }} /><span><b>De {EPOCAS[k].nome}.</b> {EPOCAS[k].resumo}{k !== '26' && ` São ${clubesDe(Object.keys(EPOCAS[k].clubes), k)}, ${EPOCAS[k].clubes.BRA} do Brasil.`}</span></label>)}
            </fieldset>
            {Object.keys(EPOCAS[epoca].clubes).length > 1 && <EscolherPaises key={epoca} epoca={epoca} valor={paises} mudar={setPaises} />}
            <EscolherAgenda valor={agenda} mudar={setAgenda} />
            <EscolherRitmo valor={ritmo} mudar={setRitmo} />
          </Formulario>
        </Janela>
      )}
      <Janela titulo="Sua conta">
        <p>{[eu.email, eu.celular && `+${eu.celular}`].filter(Boolean).join(' · ')}</p>
        {eu.email && <label className="opcao"><input type="checkbox" checked={avisos} onChange={(e) => { const sim = e.target.checked; setAvisos(sim); pedir<{ recado: string }>('PUT', '/avisos', { sim }).then((r) => avisar(r.recado), (x) => { setAvisos(!sim); avisar(x.message) }) }} /><span>Receber por e-mail o começo da rodada, lesões, pênaltis e expulsões do meu jogo, e os resultados</span></label>}
        <details>
          <summary>Trocar a senha</summary>
          <Formulario botao="Trocar" enviar={async () => { avisar((await pedir<{ recado: string }>('POST', '/senha/trocar', senhas)).recado); setSenhas({ atual: '', nova: '' }) }}>
            <Campo nome="Senha atual" valor={senhas.atual} mudar={(atual) => setSenhas({ ...senhas, atual })} type="password" required autoComplete="current-password" />
            <Campo nome="Senha nova" valor={senhas.nova} mudar={(nova) => setSenhas({ ...senhas, nova })} type="password" required minLength={8} autoComplete="new-password" />
          </Formulario>
        </details>
        <div className="botoes">{eu.admin && <button onClick={verNumeros}>Números de uso</button>}<button onClick={sair}>Sair da conta</button></div>
      </Janela>
    </main>
  )
}
