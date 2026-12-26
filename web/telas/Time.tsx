import { useState, type FormEvent } from 'react'
import type { Condicao, Jogador, Ordens, Troca } from '../../motor/tipos.ts'
import type { PropsDeTela, VisaoEmJogo } from './Jogo.tsx'
import { bancoPadrao, disponivel, erroNaEscalacao, escalar, escalarMelhor, FORMACOES, media, ORDEM } from '../../motor/elenco.ts'
import { CONDUTAS } from '../../motor/dados.ts'
import { faseDe, puxao, referencia } from '../../motor/evolucao.ts'
import { REGRAS } from '../../motor/regras.ts'
import { resumoDasForcas } from '../../motor/partida.ts'
import { impedimento, LUGARES, precoIngresso, publicoDe, razaoDoPreco, tabelaDaEtapa, valorDe } from '../../motor/dinheiro.ts'
import { Apito, comCentavos, Dialogo, grana, Janela, num, Placa, POSICOES } from '../pecas.tsx'

const CONDICOES: Record<Condicao, string> = { sempre: 'de qualquer jeito', perdendo: 'se estiver perdendo', empatando: 'se estiver empatando', vencendo: 'se estiver vencendo', lesao: 'se quem sai se machucar', expulsao: 'se alguém do time for expulso' }

/** O preco, digitado com centavos ou arrastado. O que vale e guardado e a % da tabela. */
function Ingresso({ tabela, razao, mudar }: { tabela: number; razao: number; mudar: (razao: number) => void }) {
  const [digitando, setDigitando] = useState<string | null>(null)
  const minimo = precoIngresso(tabela, 50), maximo = precoIngresso(tabela, 300), preco = precoIngresso(tabela, razao)
  const vale = (p: number) => p >= minimo && p <= maximo
  return (
    <>
      <label className="campo">Preço do ingresso (R$)
        <input type="number" inputMode="decimal" step={0.01} min={minimo} max={maximo} value={digitando ?? preco.toFixed(2)} aria-invalid={digitando !== null && !vale(Number(digitando))} onBlur={() => setDigitando(null)}
          onChange={(e) => { setDigitando(e.target.value); if (e.target.value && vale(Number(e.target.value))) mudar(razaoDoPreco(tabela, Number(e.target.value))) }} />
        <small>De {comCentavos(minimo)} a {comCentavos(maximo)}. O de tabela é {comCentavos(tabela)}.</small>
      </label>
      <label className="campo">{Math.round(razao)}% da tabela<input type="range" min={50} max={300} step={1} value={razao} onChange={(e) => { setDigitando(null); mudar(e.target.valueAsNumber) }} /></label>
    </>
  )
}

const umaCasa = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })

export function Time({ v, ordens, mudar, acao, abrir }: PropsDeTela) {
  const { clube, liga } = v, regras = REGRAS[liga.regras]
  const [ficha, setFicha] = useState<Jogador | null>(null)
  const porId = new Map(clube.jogadores.map((j) => [j.id, j]))
  const time = ordens.escalacao.map((id) => porId.get(id)).filter((j) => j !== undefined)
  const n = (p: string) => time.filter((j) => j.pos === p).length
  const erro = erroNaEscalacao(regras, clube, ordens.escalacao)
  const formacao = `${n('D')}-${n('M')}-${n('A')}`

  /** Troca quem joga; as instrucoes que deixaram de fazer sentido saem junto. */
  const escalarTime = (escalacao: number[], reservas = ordens.reservas.filter((id) => !escalacao.includes(id))) => {
    const noJogo = new Set([...escalacao, ...reservas])
    mudar({ escalacao, reservas, trocas: ordens.trocas.filter((t) => noJogo.has(t.sai) && reservas.includes(t.entra)), batedor: ordens.batedor && escalacao.includes(ordens.batedor) ? ordens.batedor : null })
  }
  const pronta = (ids: number[] | null) => ids && escalarTime(ids, bancoPadrao(clube.jogadores, ids, regras.banco))
  const por = (j: Jogador, onde: 'time' | 'banco' | 'fora') => {
    // com o time cheio, entrar e sair e uma troca so: com o titular mais fraco (ou o reserva mais
    // forte) da mesma posicao
    const titular = ordens.escalacao.includes(j.id), reserva = ordens.reservas.includes(j.id)
    const daPosicao = (ids: number[]) => ids.map((id) => porId.get(id)).filter((x) => x?.pos === j.pos).sort((a, b) => a!.forca - b!.forca)
    const par = onde === 'time' && !titular && ordens.escalacao.length >= 11 ? daPosicao(ordens.escalacao)[0] : onde === 'banco' && titular ? daPosicao(ordens.reservas).at(-1) : undefined
    if (par) {
      const [sai, entra] = titular ? [j.id, par.id] : [par.id, j.id]
      const reservas = ordens.reservas.filter((id) => id !== entra)
      return escalarTime(ordens.escalacao.map((id) => (id === sai ? entra : id)), reserva || titular || reservas.length < regras.banco ? [...reservas, sai] : reservas)
    }
    escalarTime(
      onde === 'time' ? [...ordens.escalacao.filter((id) => id !== j.id), j.id] : ordens.escalacao.filter((id) => id !== j.id),
      onde === 'banco' ? [...ordens.reservas.filter((id) => id !== j.id), j.id] : ordens.reservas.filter((id) => id !== j.id),
    )
  }

  const etapa = liga.calendario[liga.rodada], copa = etapa.tipo === 'copa'
  const jogo = etapa.jogos.find((j) => j.casa === clube.id || j.fora === clube.id)
  const rival = jogo && liga.clubes.find((c) => c.id === (jogo.casa === clube.id ? jogo.fora : jogo.casa))!
  const emCasa = jogo && jogo.casa === clube.id
  const minha = resumoDasForcas(time, clube.pais)
  const dele = rival && resumoDasForcas(escalarMelhor(rival.jogadores).map((id) => rival.jogadores.find((j) => j.id === id)!), rival.pais)
  const razao = regras.escolheIngresso ? ordens.ingresso : 100
  const publico = rival && emCasa ? publicoDe(clube, rival, copa, razao) : 0
  const tabela = jogo ? tabelaDaEtapa(liga.inflacao, liga.clubes, etapa, jogo.divisao) : 0, preco = jogo ? precoIngresso(tabela, razao) : 0
  const pedido = clube.pedido && porId.get(clube.pedido.jogador)

  return (
    <>
      {pedido && (
        <Janela titulo="Pedido de aumento" className="festa">
          <p><b>{pedido.nome}</b> ({POSICOES[pedido.pos]}, força {pedido.forca}) ganha {grana(pedido.salario)} e quer <b>{grana(clube.pedido!.salario)}</b> por jogo. Se você não responder, a diretoria aceita.</p>
          <div className="botoes"><button aria-pressed={!ordens.recusarAumento} onClick={() => mudar({ recusarAumento: false })}>Dar o aumento</button><button aria-pressed={ordens.recusarAumento} onClick={() => mudar({ recusarAumento: true })}>Recusar: ele vai a leilão sem lance mínimo</button></div>
        </Janela>
      )}
      <div className="duas">
        <Janela titulo="Próximo jogo">
          {!jogo || !rival || !dele ? <p>Seu clube não joga nesta rodada: já saiu da Copa. Dá para mexer no mercado e nas finanças.</p> : (
            <>
              <p className="confronto">
                {jogo.neutro ? 'Campo neutro contra' : emCasa ? 'Em casa contra' : 'Fora de casa contra'}{' '}
                <button className="nu" onClick={() => abrir(rival)}><Placa nome={rival.nome} cores={rival.cores} /></button>
                {rival.humano && <small> de {rival.tecnico}</small>}
              </p>
              <table className="forcas">
                <thead><tr><th></th><th className="n">Você</th><th className="n">{rival.nome}*</th></tr></thead>
                <tbody>{([['Ataque', 'ataque'], ['Meio', 'meio'], ['Defesa', 'defesa']] as const).map(([nome, k]) => <tr key={k}><th scope="row">{nome}</th><td className="n"><b>{Math.round(minha[k])}</b></td><td className="n">{Math.round(dele[k])}</td></tr>)}</tbody>
              </table>
              <Apito juiz={jogo.juiz} regras={liga.regras} casa={emCasa ? clube : rival} fora={emCasa ? rival : clube} />
              <small>*Com o melhor time que ele pode escalar. A escalação de verdade é segredo.</small>
            </>
          )}
        </Janela>
        <Janela titulo="Ingresso e pênalti">
          {emCasa ? (
            <>
              {regras.escolheIngresso ? <Ingresso tabela={tabela} razao={ordens.ingresso} mudar={(ingresso) => mudar({ ingresso })} /> : <p>Ingresso de tabela: <b>{comCentavos(preco)}</b>.</p>}
              <p>Previsão: <b>{num(publico)}</b> pessoas de {num(clube.estadio * LUGARES)} lugares, renda de <b>{grana(copa ? (publico * preco) / 2 : publico * preco)}</b>{copa && ', já dividida'}.</p>
            </>
          ) : <p>{copa ? 'Na Copa, a renda é dividida.' : 'A bilheteria é de quem joga em casa.'}</p>}
          <label className="campo">Batedor de pênalti
            <select value={ordens.batedor ?? ''} onChange={(e) => mudar({ batedor: e.target.value ? Number(e.target.value) : null })}>
              <option value="">O melhor em campo</option>
              {time.filter((j) => j.pos !== 'G').map((j) => <option key={j.id} value={j.id}>{j.nome} ({POSICOES[j.pos]}, {j.forca}{j.craque ? ' ★' : ''})</option>)}
            </select>
          </label>
        </Janela>
      </div>

      <Janela titulo={`Elenco: ${formacao}`}>
        <div className="formacoes">
          <button onClick={() => pronta(escalarMelhor(clube.jogadores))}>Automático</button>
          {FORMACOES.map((f) => { const ids = escalar(clube.jogadores, f); return <button key={f.join()} disabled={!ids} aria-pressed={formacao === f.join('-')} onClick={() => pronta(ids)}>{f.join('-')}</button> })}
        </div>
        <p className={erro ? 'recado erro' : 'contagem'} role={erro ? 'alert' : undefined}>{erro ?? `11 escalados, ${ordens.reservas.length} de ${regras.banco} no banco.`}{ordens.escalacao.length !== 11 && ` Você tem ${ordens.escalacao.length}.`}</p>
        <div className="rolar">
          <table className="elenco">
            <thead><tr><th>Pos</th><th>Jogador</th><th className="n">Força</th><th>Joga</th><th className="n">Salário</th><th>Conduta</th><th className="n">Gols</th></tr></thead>
            <tbody>
              {[...clube.jogadores].sort((a, b) => ORDEM[a.pos] - ORDEM[b.pos] || b.forca - a.forca || a.id - b.id).map((j) => {
                const onde = ordens.escalacao.includes(j.id) ? 'time' : ordens.reservas.includes(j.id) ? 'banco' : 'fora'
                const leilao = liga.leiloes.some((l) => l.jogador === j.id)
                return (
                  <tr key={j.id} className={`pos-${j.pos} ${onde}`}>
                    <td>{POSICOES[j.pos]}</td>
                    <td><button className="nu nome" onClick={() => setFicha(j)}>{j.nome}{j.craque && ' ★'}</button>
                      {j.suspenso > 0 && <em className="fora"> suspenso</em>}{j.lesionado > 0 && <em className="fora"> lesão, {j.lesionado} {j.lesionado === 1 ? 'jogo' : 'jogos'}</em>}{j.amarelos > 0 && <span className="amarelos" title={`${j.amarelos} de ${regras.amarelos} amarelos`}>{'▮'.repeat(j.amarelos)}</span>}{leilao && <em className="venda"> em leilão</em>}</td>
                    <td className="n"><b>{j.forca}</b></td>
                    <td><div className="onde" role="group" aria-label={`${j.nome} joga onde`}>
                      {(['time', 'banco', 'fora'] as const).map((o) => <button key={o} aria-pressed={onde === o} disabled={o !== 'fora' && (!disponivel(j) || (o === 'banco' && onde !== 'banco' && ordens.reservas.length >= regras.banco && !(onde === 'time' && ordens.reservas.some((id) => porId.get(id)?.pos === j.pos))))} onClick={() => por(j, o)}>{o === 'time' ? 'Time' : o === 'banco' ? 'Banco' : 'Fora'}</button>)}
                    </div></td>
                    <td className="n">{grana(j.salario)}</td><td>{CONDUTAS[j.conduta]}</td><td className="n">{j.gols}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Janela>

      <Trocas limite={regras.trocas} ordens={ordens} porId={porId} mudar={(trocas) => mudar({ trocas })} />
      {ficha && porId.has(ficha.id) && <Ficha key={ficha.id} j={porId.get(ficha.id)!} v={v} acao={acao} fechar={() => setFicha(null)} />}
    </>
  )
}

function Trocas({ limite, ordens, porId, mudar }: { limite: number; ordens: Ordens; porId: Map<number, Jogador>; mudar: (t: Troca[]) => void }) {
  const nome = (id: number) => { const j = porId.get(id); return j ? `${POSICOES[j.pos]} ${j.nome} (${j.forca})` : '?' }
  const alterar = (i: number, p: Partial<Troca>) => mudar(ordens.trocas.map((t, k) => (k === i ? { ...t, ...p } : t)))
  const nova = () => {
    const banco = ordens.reservas.filter((id) => !ordens.trocas.some((t) => t.entra === id)).sort((a, b) => 'AMDG'.indexOf(porId.get(a)?.pos ?? 'G') - 'AMDG'.indexOf(porId.get(b)?.pos ?? 'G'))[0] ?? ordens.reservas[0]
    const pos = porId.get(banco)?.pos
    const sai = ordens.escalacao.filter((id) => !ordens.trocas.some((t) => t.sai === id)).sort((a, b) => Number(porId.get(b)?.pos === pos) - Number(porId.get(a)?.pos === pos) || (porId.get(a)?.forca ?? 0) - (porId.get(b)?.forca ?? 0))[0]
    mudar([...ordens.trocas, { minuto: 60, se: 'perdendo', sai: sai ?? ordens.escalacao[0], entra: banco }])
  }
  return (
    <Janela titulo="Trocas programadas">
      <p>É o que vale quando você não estiver acompanhando ao vivo, ou se não responder a uma parada a tempo. Valem até {limite} trocas, contando as de lesão.</p>
      <ol className="trocas">
        {ordens.trocas.map((t, i) => (
          <li key={i}>
            {t.se === 'lesao' || t.se === 'expulsao' ? null : <label>A partir do minuto <input type="number" min={1} max={90} value={t.minuto || ''} onChange={(e) => alterar(i, { minuto: Math.min(90, Math.max(0, Math.trunc(e.target.valueAsNumber) || 0)) })} /></label>}
            <select aria-label="Condição" value={t.se} onChange={(e) => alterar(i, { se: e.target.value as Condicao })}>{Object.entries(CONDICOES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
            <label>sai <select value={t.sai} onChange={(e) => alterar(i, { sai: Number(e.target.value) })}>{[...ordens.escalacao, ...ordens.reservas].map((id) => <option key={id} value={id}>{nome(id)}</option>)}</select></label>
            <label>entra <select value={t.entra} onChange={(e) => alterar(i, { entra: Number(e.target.value) })}>{ordens.reservas.map((id) => <option key={id} value={id}>{nome(id)}</option>)}</select></label>
            <button onClick={() => mudar(ordens.trocas.filter((_, k) => k !== i))}>Tirar</button>
          </li>
        ))}
      </ol>
      <button disabled={ordens.trocas.length >= 10 || !ordens.reservas.length} onClick={nova}>Programar uma troca</button>
    </Janela>
  )
}

function Ficha({ j, v, acao, fechar }: { j: Jogador; v: VisaoEmJogo; acao: (a: object) => Promise<boolean>; fechar: () => void }) {
  const valor = valorDe(v.liga.inflacao, j), puxa = puxao(v.clube.jogadores, j), fase = faseDe(v.clube.jogadores, j)
  const [minimo, setMinimo] = useState(Math.round(valor / 1000) * 1000)
  const leiloar = (e: FormEvent) => { e.preventDefault(); void acao({ tipo: 'leiloar', jogador: j.id, minimo }).then((ok) => ok && fechar()) }
  const leiloes = v.liga.leiloes.filter((l) => l.clube === v.clube.id), leilao = leiloes.some((l) => l.jogador === j.id), motivo = impedimento(v.clube, j, leiloes.length)
  return (
    <Dialogo titulo={j.nome} fechar={fechar}>
      <dl className="ficha">
        <dt>Posição</dt><dd>{POSICOES[j.pos]}{j.craque && ', craque ★'}</dd><dt>Força</dt><dd>{j.forca}</dd><dt>País</dt><dd>{j.pais}</dd><dt>Conduta</dt><dd>{CONDUTAS[j.conduta]}</dd>
        <dt>Salário</dt><dd>{grana(j.salario)} por jogo</dd><dt>Valor</dt><dd>cerca de {grana(valor)}</dd><dt>Temporada</dt><dd>{j.jogos} {j.jogos === 1 ? 'jogo' : 'jogos'}, {j.gols} {j.gols === 1 ? 'gol' : 'gols'}</dd>
      </dl>
      {REGRAS[v.liga.regras].evolucao === 'jogo' && <><h3>Como evolui</h3>
        <ul className="lista">
          {j.craque && <li><b>Craque ★:</b> cresce mais que os outros, principalmente jogando, e sente metade da queda.</li>}
          {fase === 'veterano' && <li><b>Veterano:</b> está bem acima da média do time ({umaCasa(media(v.clube.jogadores))}) e cansa mais quando joga.</li>}
          {fase === 'jovem' && <li><b>Promessa:</b> está bem abaixo da média do time ({umaCasa(media(v.clube.jogadores))}) e cresce mais rápido, principalmente jogando.</li>}
          <li>Os companheiros de posição têm média {umaCasa(referencia(v.clube.jogadores, j))}{puxa > 0.04 ? ' e puxam para cima' : puxa < -0.04 ? ' e puxam para baixo' : ''}.</li>
        </ul>
        <small>Vencer e descansar fazem bem, perder e jogar cansam, e há sempre um pouco de sorte.</small></>}
      <h3>Vender</h3>
      {leilao ? <p>Está em leilão.</p> : motivo ? <p>{motivo}</p> : (
        <form onSubmit={leiloar}>
          <label className="campo">Lance mínimo<input type="number" min={0} step={1} required value={Number.isNaN(minimo) ? '' : minimo} onChange={(e) => setMinimo(e.target.valueAsNumber)} /></label>
          <button>Pôr em leilão</button>
          <small> Não dá para desistir depois. Ele ainda joga esta rodada e a próxima.</small>
        </form>
      )}
    </Dialogo>
  )
}
