import { useState } from 'react'
import type { Fazer } from '../App.tsx'
import type { VisaoEmJogo } from './Jogo.tsx'
import { BANCADAS_MAX, custoBancada, folha, JUROS, limiteEmprestimo, LUGARES } from '../../motor/dinheiro.ts'
import { agendaTexto, Dialogo, EscolherAgenda, EscolherRitmo, grana, Janela, num } from '../pecas.tsx'
import { REGRAS } from '../../motor/regras.ts'

export function MeuClube({ v, acao, fazer }: { v: VisaoEmJogo; acao: (a: object) => Promise<boolean>; fazer: Fazer }) {
  const { clube, liga } = v
  const credito = limiteEmprestimo(liga.inflacao, clube) - clube.divida, obra = custoBancada(liga.inflacao, clube), cheio = clube.estadio >= BANCADAS_MAX
  const [valor, setValor] = useState(500_000)
  const [agenda, setAgenda] = useState(v.sala.agenda)
  const [ritmo, setRitmo] = useState(v.sala.ritmo)
  const [perguntar, setPerguntar] = useState<'obra' | 'jogar' | null>(null)
  const inteiro = Math.trunc(valor) || 0

  return (
    <>
      <div className="duas">
        <Janela titulo="Finanças">
          <dl className="ficha"><dt>Caixa</dt><dd className={clube.caixa < 0 ? 'alerta' : ''}><b>{grana(clube.caixa)}</b></dd><dt>Folha</dt><dd>{grana(folha(clube))} por jogo</dd><dt>Dívida</dt><dd>{grana(clube.divida)}</dd><dt>Crédito</dt><dd>{grana(Math.max(0, credito))}</dd></dl>
          <label className="campo">Valor<input type="number" min={1} step={1} value={Number.isNaN(valor) ? '' : valor} onChange={(e) => setValor(e.target.valueAsNumber)} /></label>
          <div className="botoes"><button disabled={inteiro < 1 || inteiro > credito} onClick={() => acao({ tipo: 'emprestimo', valor: inteiro })}>Pegar emprestado</button><button disabled={inteiro < 1 || !clube.divida} onClick={() => acao({ tipo: 'pagar', valor: inteiro })}>Pagar ao banco</button></div>
          <small>Juros de {JUROS * 100}% por jogo.</small>
        </Janela>
        <Janela titulo="Estádio">
          <p><b>{num(clube.estadio * LUGARES)}</b> lugares. {cheio ? 'É o tamanho máximo.' : <>Mais {num(LUGARES)} custam <b>{grana(obra)}</b> e já valem para o próximo jogo em casa.</>}</p>
          <button disabled={cheio || obra > clube.caixa} onClick={() => setPerguntar('obra')}>Ampliar o estádio</button>
          {!cheio && obra > clube.caixa && <small> Falta caixa.</small>}
          <h3>Moral</h3><p>{clube.moral >= 1.5 ? 'Em alta' : clube.moral >= 0.8 ? 'Normal' : 'Em baixa'}. {clube.carreira.jogos} jogos no comando. Depois de 10, a moral no chão custa o emprego. Ganhar enche o estádio{REGRAS[liga.regras].partida === 'original' && ' e ajuda a fazer gols'}.</p>
          {clube.titulos.length > 0 && <><h3>Títulos</h3><ul className="lista">{clube.titulos.map((t) => <li key={t}>{t}</li>)}</ul></>}
        </Janela>
      </div>
      <Janela titulo="Extrato">
        {clube.extrato.length === 0 ? <p>Nada ainda. As contas são acertadas a cada rodada.</p> : <div className="rolar extrato"><table><tbody>{clube.extrato.map((x, i) => <tr key={i}><td><small>T{x.temporada}</small></td><td>{x.texto}</td><td className={`n ${x.valor < 0 ? 'saida' : 'entrada-valor'}`}>{grana(x.valor)}</td></tr>)}</tbody></table></div>}
      </Janela>
      <div className="duas">
        <Janela titulo="Regras da liga"><p><b>{REGRAS[liga.regras].nome}.</b> {REGRAS[liga.regras].resumo}</p></Janela>
        {v.eu.dono && (
          <Janela titulo="Você organiza a liga">
            <EscolherAgenda valor={agenda} mudar={setAgenda} />
            <EscolherRitmo valor={ritmo} mudar={setRitmo} />
            <button disabled={!agenda.dias.length || !agenda.hora || (agendaTexto(agenda) === agendaTexto(v.sala.agenda) && JSON.stringify(ritmo) === JSON.stringify(v.sala.ritmo))} onClick={() => fazer('PUT', '/agenda', { agenda, ritmo })}>Mudar as rodadas</button>
            <h3>Adiantar</h3>
            <button disabled={v.faltam.length > 0} onClick={() => setPerguntar('jogar')}>Jogar a rodada agora</button>
            <small>{v.faltam.length ? ` Só dá para adiantar com as ordens de todos. Faltam: ${v.faltam.join(', ')}.` : v.tecnicos.length > 1 ? ' Todos já mandaram ordens.' : ''}</small>
          </Janela>
        )}
      </div>
      {perguntar && (
        <Dialogo titulo={{ obra: 'Ampliar o estádio', jogar: 'Jogar a rodada agora' }[perguntar]} fechar={() => setPerguntar(null)}>
          <p>{perguntar === 'obra' ? `Gastar ${grana(obra)} em ${num(LUGARES)} lugares? Não dá para desfazer.`
            : `${v.tecnicos.length > 1 ? 'Todos já mandaram ordens.' : v.ordens ? 'Suas ordens estão guardadas.' : 'Você ainda não mandou ordens: joga o time da rodada passada.'} Não dá para desfazer.`}</p>
          <div className="botoes"><button className="principal" onClick={() => { setPerguntar(null); if (perguntar === 'obra') void acao({ tipo: 'ampliar' }); else void fazer('POST', '/jogar', { turno: liga.turno }) }}>{{ obra: 'Ampliar', jogar: 'Jogar agora' }[perguntar]}</button><button onClick={() => setPerguntar(null)}>Cancelar</button></div>
        </Dialogo>
      )}
    </>
  )
}
