import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { Juiz, Negocio, Posicao } from '../motor/tipos.ts'
import { PAISES } from '../motor/dados.ts'
import { LUGARES } from '../motor/dinheiro.ts'
import { fraseDoJuiz } from '../motor/juizes.ts'
import type { ChaveRegras } from '../motor/regras.ts'
import type { ClubePublico } from '../servidor/salas.ts'
import type { Agenda } from '../servidor/agenda.ts'
import { DURACOES, PARADAS, type Ritmo } from '../servidor/aovivo.ts'

export const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
export const POSICOES: Record<Posicao, string> = { G: 'Gol', D: 'Def', M: 'Mei', A: 'Ata' }
export const grana = (v: number) => `${v < 0 ? '−' : ''}R$\u00a0${Math.abs(Math.round(v)).toLocaleString('pt-BR')}`
export const comCentavos = (v: number) => `R$\u00a0${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
export const num = (v: number) => v.toLocaleString('pt-BR')
/** 12,3 mil pessoas; diz se a casa encheu. */
export const publicoTexto = (n: number, estadio: number) => `${n >= 1000 ? `${(n / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : n} pessoas${n >= estadio * LUGARES ? ', lotado' : ''}`
export const quando = (ms: number) => new Date(ms).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })
export const agendaTexto = (a: Agenda) => `${a.dias.map((d) => DIAS[d]).join(', ')} às ${a.hora}`

export function Janela({ titulo, children, className = '', acoes }: { titulo: ReactNode; children: ReactNode; className?: string; acoes?: ReactNode }) {
  return (
    <section className={`janela ${className}`}>
      <header><h2>{titulo}</h2>{acoes}</header>
      <div className="corpo">{children}</div>
    </section>
  )
}

export const Placa = ({ nome, cores, className = '' }: { nome: string; cores: [string, string]; className?: string }) => (
  <span className={`placa ${className}`} style={pintura(cores)}>{nome}</span>
)

/** Uma transferencia, ou um leilao que nao deu em nada. */
export function LinhaDeNegocio({ n, clubes }: { n: Negocio; clubes: ClubePublico[] }) {
  const clube = (id: number) => clubes.find((c) => c.id === id)!, de = clube(n.vendedor), para = n.comprador === null ? null : clube(n.comprador)
  const minimo = n.minimo === undefined ? '' : n.leilao ? (n.minimo ? `, mínimo ${grana(n.minimo)}` : ', sem mínimo') : `, preço pedido ${grana(n.minimo)}`
  return (
    <li className={de.humano || para?.humano ? 'amigo' : ''}>
      <b>{n.jogador}</b> ({POSICOES[n.pos]}, {n.forca}): {para ? <>{de.nome} → {para.nome} por <b>{grana(n.valor)}</b></> : <>ficou no {de.nome}, {n.lances ? 'nenhum lance tinha fundos' : 'sem lances'}</>}
      <small className="detalhe">{n.leilao ? 'Leilão' : 'Compra direta'}{minimo}{n.lances > 0 && `, ${n.lances} ${n.lances === 1 ? 'lance' : 'lances'}`}</small>
    </li>
  )
}

/** Quem apita e para quem costuma puxar. */
export const Apito = ({ juiz, regras, casa, fora }: { juiz: Juiz | undefined; regras: ChaveRegras; casa: ClubePublico; fora: ClubePublico }) => (juiz ? <p className="apito">Juiz: <b>{juiz.nome}</b> ({PAISES[juiz.pais]}). {fraseDoJuiz(regras, juiz, casa, fora)}</p> : null)

export function Dialogo({ titulo, children, fechar }: { titulo: string; children: ReactNode; fechar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} className="janela" onClose={fechar} onClick={(e) => { if (e.target === ref.current) ref.current.close() }} aria-label={titulo}>
      <header><h2>{titulo}</h2><button type="button" className="fechar" aria-label="Fechar" onClick={() => ref.current?.close()}>×</button></header>
      <div className="corpo">{children}</div>
    </dialog>
  )
}

export function EscolherAgenda({ valor, mudar }: { valor: Agenda; mudar: (a: Agenda) => void }) {
  return (
    <fieldset>
      <legend>Dias das rodadas</legend>
      <div className="dias">
        {DIAS.map((d, i) => (
          <label key={d} className="dia">
            <input type="checkbox" checked={valor.dias.includes(i)} onChange={(e) => mudar({ ...valor, dias: e.target.checked ? [...valor.dias, i].sort() : valor.dias.filter((x) => x !== i) })} />
            <span>{d}</span>
          </label>
        ))}
      </div>
      <label className="campo curto">Horário de Brasília<input type="time" required value={valor.hora} onChange={(e) => mudar({ ...valor, hora: e.target.value })} /></label>
    </fieldset>
  )
}

export function Copiar({ texto, children, avisar }: { texto: string; children: string; avisar: (r: string) => void }) {
  return (
    <div className="copiar">
      <input readOnly value={texto} aria-label={children} onFocus={(e) => e.target.select()} />
      <button type="button" onClick={() => navigator.clipboard.writeText(texto).then(() => avisar('Link copiado.'), () => avisar('Não consegui copiar. Selecione o link e copie.'))}>{children}</button>
    </div>
  )
}

/** Um formulario que espera a resposta e mostra o erro nele mesmo. */
export function Formulario({ enviar, botao, children, extra }: { enviar: () => Promise<unknown>; botao: string; children: ReactNode; extra?: ReactNode }) {
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const mandar = async (e: FormEvent) => {
    e.preventDefault()
    setErro(null); setOcupado(true)
    try { await enviar() } catch (x) { setErro((x as Error).message) } finally { setOcupado(false) }
  }
  return (
    <form onSubmit={mandar}>
      {erro && <p className="recado erro" role="alert">{erro}</p>}
      {children}
      <div className="botoes"><button className="principal" disabled={ocupado}>{botao}</button>{extra}</div>
    </form>
  )
}

export function Campo({ nome, valor, mudar, dica, ...resto }: { nome: string; valor: string; mudar: (v: string) => void; dica?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  return <label className="campo">{nome}<input value={valor} onChange={(e) => mudar(e.target.value)} {...resto} />{dica && <small>{dica}</small>}</label>
}

const segundos = (s: number) => (s < 60 ? `${s} segundos` : `${s / 60} ${s === 60 ? 'minuto' : 'minutos'}`)
export const ritmoTexto = (r: Ritmo) => (r.duracao ? `ao vivo, ${r.duracao} minutos por jogo, paradas de até ${segundos(r.parada)}` : 'resultado na hora')

export function EscolherRitmo({ valor, mudar }: { valor: Ritmo; mudar: (r: Ritmo) => void }) {
  const relogio = Math.round((valor.parada * 90) / (valor.duracao * 60))
  return (
    <fieldset>
      <legend>Jogo ao vivo</legend>
      <label className="campo">Duração de cada jogo<select value={valor.duracao} onChange={(e) => mudar({ ...valor, duracao: Number(e.target.value) })}>{DURACOES.map((d) => <option key={d} value={d}>{d === 0 ? 'Na hora: só o resultado, para assistir depois' : d === 90 ? '90 minutos: tempo real' : `${d} minutos`}</option>)}</select></label>
      {valor.duracao > 0 && <label className="campo">Parada em lesão, pênalti e expulsão<select value={valor.parada} onChange={(e) => mudar({ ...valor, parada: Number(e.target.value) })}>{PARADAS.map((p) => <option key={p} value={p}>Até {segundos(p)}</option>)}</select><small>O relógio não para: uma parada inteira dá {relogio < 1 ? 'menos de 1' : relogio} min de acréscimo neste ritmo.</small></label>}
    </fieldset>
  )
}

const brilho = (cor: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(cor.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contraste = (a: string, b: string) => { const [x, y] = [brilho(a), brilho(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
/** As cores do clube. Algumas de 1998 nao dao leitura (azul no preto): ai a letra vira branca ou preta. */
export function pintura([fundo, letra]: [string, string]) {
  return { background: fundo, color: contraste(fundo, letra) >= 3 ? letra : contraste(fundo, '#ffffff') > contraste(fundo, '#000000') ? '#ffffff' : '#000000' }
}
