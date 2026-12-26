import type { DatabaseSync } from 'node:sqlite'

// Os numeros de uso. O historico sai das tabelas do jogo; o resto, da tabela `eventos` (medicao.ts).
// So le, e so devolve contagens: nenhum nome de pessoa, e-mail ou celular.

const DIA = 24 * 3600_000

/** Uma linha tem um valor so, ou os dois: dos ultimos dias e desde sempre. */
export interface Linha { nome: string; valor?: string; recente?: number; total?: number }
export interface Secao { titulo: string; linhas: Linha[] }
export interface Uso { quando: number; desde: number; dias: number; secoes: Secao[] } // desde: 0 enquanto nao ha medicao

const data = (t: number) => new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-')
const parte = (n: number, de: number) => (de ? `${n} de ${de} (${Math.round((100 * n) / de)}%)` : 'sem dados')

/** `dias`: quantos dias atras contam como "recente". */
export function uso(db: DatabaseSync, agora: number, dias = 7): Uso {
  const corte = agora - dias * DIA
  const um = (sql: string, ...v: (string | number)[]) => Number(Object.values(db.prepare(sql).get(...v) ?? {})[0] ?? 0)
  const secoes: Secao[] = []
  const titulo = (t: string) => secoes.push({ titulo: t, linhas: [] })
  const linha = (nome: string, valor: string | number) => secoes.at(-1)!.linhas.push({ nome, valor: String(valor) })
  const dois = (nome: string, recente: number, total: number) => secoes.at(-1)!.linhas.push({ nome, recente, total })

  const medindo = !!db.prepare(`SELECT 1 FROM sqlite_master WHERE name = 'eventos'`).get()
  const inicio = medindo ? um('SELECT min(quando) FROM eventos') : 0
  const eventos = (nome: string, desde = 0) => (medindo ? um('SELECT count(*) FROM eventos WHERE nome = ? AND quando >= ?', nome, desde) : 0)

  titulo('CONTAS E LIGAS')
  dois('Contas criadas', um('SELECT count(*) FROM contas WHERE criada >= ?', corte), um('SELECT count(*) FROM contas'))
  linha('Com e-mail confirmado', parte(um('SELECT count(*) FROM contas WHERE confirmado = 1 AND email IS NOT NULL'), um('SELECT count(*) FROM contas WHERE email IS NOT NULL')))
  linha('Vieram por convite', parte(um('SELECT count(DISTINCT conta_id) FROM convites WHERE conta_id IS NOT NULL'), um('SELECT count(*) FROM contas')))
  // das ligas o jogo nao guarda a data: os ultimos dias so contam o que a medicao viu
  dois('Ligas criadas', eventos('liga_criada', corte), um('SELECT count(*) FROM salas'))
  dois('Ligas começadas', eventos('liga_comecada', corte), um('SELECT count(*) FROM salas WHERE liga IS NOT NULL'))
  if (medindo) dois('Pessoas que abriram o jogo', um(`SELECT count(DISTINCT conta_id) FROM eventos WHERE nome = 'visita' AND quando >= ?`, corte), um(`SELECT count(DISTINCT conta_id) FROM eventos WHERE nome = 'visita'`))
  linha('Técnicos por liga (média)', um('SELECT round(count(*) * 1.0 / max(1, (SELECT count(*) FROM salas)), 1) FROM tecnicos'))

  titulo('CONVITES (agora)')
  linha('Aceitos', um('SELECT count(*) FROM convites WHERE usado = 1'))
  linha('Esperando resposta', um('SELECT count(*) FROM convites WHERE usado = 0 AND expira > ?', agora))
  linha('Vencidos sem uso', um('SELECT count(*) FROM convites WHERE usado = 0 AND expira <= ?', agora))
  if (inicio) {
    // o caminho de cada convite criado desde a medicao: quantos chegaram a cada passo
    const passos = (nome: string) => new Set(db.prepare(`SELECT dados ->> '$.convite' AS c FROM eventos WHERE nome = ?`).all(nome).map((r) => r.c as number))
    const criados = [...passos('convite_criado')], abertos = passos('convite_aberto'), aceitos = passos('convite_aceito')
    linha('Criados desde a medição', criados.length)
    linha('  abertos', parte(criados.filter((c) => abertos.has(c) || aceitos.has(c)).length, criados.length))
    linha('  aceitos', parte(criados.filter((c) => aceitos.has(c)).length, criados.length))
    linha('  mandados de novo', eventos('convite_reenviado'))
    linha('  cancelados', eventos('convite_cancelado'))
  }

  titulo('RODADAS')
  dois('Jogadas', um('SELECT count(*) FROM rodadas WHERE quando >= ?', corte), um('SELECT count(*) FROM rodadas'))
  linha('Com ordens enviadas (técnico x rodada)', parte(
    um('SELECT count(*) FROM rodadas r JOIN ordens o ON o.codigo = r.codigo AND o.turno = r.turno'),
    um('SELECT count(*) FROM rodadas r JOIN tecnicos t ON t.codigo = r.codigo')))

  if (inicio) detalhes(um, db, titulo, linha, inicio)
  return { quando: agora, desde: inicio, dias, secoes }
}

/** O mesmo, em texto, para o comando `npm run uso`. */
export function numeros(db: DatabaseSync, agora: number, dias = 7): string {
  const { desde, secoes } = uso(db, agora, dias)
  const saida = [`Foot 98: uso em ${data(agora)}`, desde ? `Medição detalhada desde ${data(desde)}.` : 'Medição detalhada ainda sem dados.', `Com dois números: últimos ${dias} dias | total.`]
  for (const s of secoes) saida.push('', s.titulo, ...s.linhas.map((l) => `  ${l.nome}: ${l.valor ?? `${l.recente} | ${l.total}`}`))
  return `${saida.join('\n')}\n`
}

// Um resumo por tecnico e rodada, feito dentro do SQLite: com muitas ligas, os eventos nao cabem na memoria.
// presente: abriu a liga ou fez algo nela enquanto a rodada estava por vir ou ao vivo
const VEZES = `
  WITH feito AS (
    SELECT codigo, turno, conta_id,
      max(nome IN ('liga_aberta', 'ordens_enviadas', 'acao', 'ao_vivo_visto', 'troca_ao_vivo', 'parada_respondida', 'clube_trocado')) AS presente,
      max(nome = 'ordens_enviadas') AS guardou,
      max(nome IN ('acao', 'troca_ao_vivo', 'parada_respondida', 'clube_trocado')) AS agiu,
      max(nome = 'ao_vivo_visto') AS vivo,
      max(nome = 'resultado_aberto') AS resultado
    FROM eventos WHERE turno IS NOT NULL AND conta_id IS NOT NULL GROUP BY codigo, turno, conta_id
  ),
  -- das ordens guardadas mais de uma vez, vale a ultima
  ultimas AS (SELECT codigo, turno, conta_id, dados AS d, max(id) FROM eventos WHERE nome = 'ordens_enviadas' GROUP BY codigo, turno, conta_id),
  vez AS (
    SELECT r.codigo, r.turno, t.conta_id, u.d, f.presente, f.guardou, f.vivo, f.resultado,
      coalesce(f.agiu, 0) OR coalesce(u.d ->> '$.escalacao' OR u.d ->> '$.banco' OR u.d ->> '$.ingresso' OR u.d ->> '$.lances' > 0 OR u.d ->> '$.trocas' OR u.d ->> '$.batedor' OR u.d ->> '$.recusou', 0) AS mexeu
    FROM rodadas r JOIN tecnicos t ON t.codigo = r.codigo
    LEFT JOIN feito f ON f.codigo = r.codigo AND f.turno = r.turno AND f.conta_id = t.conta_id
    LEFT JOIN ultimas u ON u.codigo = r.codigo AND u.turno = r.turno AND u.conta_id = t.conta_id
    WHERE r.quando >= ?
  )`

/** So das rodadas e dos eventos de quando ja havia medicao. */
function detalhes(um: (sql: string, ...v: number[]) => number, db: DatabaseSync, titulo: (t: string) => void, linha: (n: string, v: string | number) => void, inicio: number) {
  const soma = db.prepare(`${VEZES}
    SELECT count(*) AS vezes, sum(mexeu) AS mexeu, sum(coalesce(guardou, 0) AND NOT mexeu) AS guardou,
      sum(coalesce(vivo, 0)) AS vivo, sum(coalesce(resultado, 0) AND NOT coalesce(vivo, 0)) AS depois,
      count(d) AS enviadas, sum(d ->> '$.escalacao') AS escalacao, sum(d ->> '$.banco') AS banco, sum(d ->> '$.ingresso') AS ingresso,
      sum(d ->> '$.lances' > 0) AS lances, sum(d ->> '$.trocas') AS trocas, sum(d ->> '$.batedor') AS batedor, sum(d ->> '$.recusou') AS recusou
    FROM vez`).get(inicio) as Record<string, number | null>
  const n = (campo: string) => soma[campo] ?? 0

  const rodadas = um('SELECT count(*) FROM rodadas WHERE quando >= ?', inicio)
  const adiantadas = um(`SELECT count(*) FROM rodadas r WHERE r.quando >= ? AND (r.codigo, r.turno) IN (SELECT codigo, turno FROM eventos WHERE nome = 'rodada_adiantada')`, inicio)
  linha('Adiantadas pelo dono', parte(adiantadas, rodadas))
  linha('Saíram no horário marcado', parte(rodadas - adiantadas, rodadas))

  titulo('MEXERAM NO TIME? (técnico x rodada)')
  linha('Mexeram', parte(n('mexeu'), n('vezes')))
  linha('Só guardaram, sem mudar nada', parte(n('guardou'), n('vezes')))
  linha('Não fizeram nada', parte(n('vezes') - n('mexeu') - n('guardou'), n('vezes')))

  titulo('O QUE MUDARAM NAS ORDENS')
  for (const [nome, campo] of [['Escalação', 'escalacao'], ['Banco', 'banco'], ['Ingresso', 'ingresso'], ['Lance por jogador', 'lances'], ['Trocas programadas', 'trocas'], ['Batedor', 'batedor'], ['Recusou aumento', 'recusou']])
    linha(nome, parte(n(campo), n('enviadas')))

  titulo('COMO ACOMPANHARAM (técnico x rodada)')
  linha('Ao vivo', parte(n('vivo'), n('vezes')))
  linha('Abriram o resultado depois', parte(n('depois'), n('vezes')))
  linha('Não abriram (ainda)', parte(n('vezes') - n('vivo') - n('depois'), n('vezes')))
  linha('Trocas com a bola rolando', um(`SELECT count(*) FROM eventos WHERE nome = 'troca_ao_vivo'`))
  linha('Paradas respondidas', parte(um(`SELECT count(*) FROM eventos WHERE nome = 'parada_respondida'`), um(`SELECT count(*) FROM eventos WHERE nome = 'parada_vista'`)))

  titulo('VOLTARAM NA RODADA SEGUINTE?')
  const volta = db.prepare(`${VEZES}
    SELECT count(*) AS base, count(f.conta_id) AS voltaram FROM vez v
    LEFT JOIN feito f ON f.codigo = v.codigo AND f.turno = v.turno + 1 AND f.conta_id = v.conta_id AND f.presente
    WHERE v.presente AND EXISTS (SELECT 1 FROM rodadas r WHERE r.codigo = v.codigo AND r.turno = v.turno + 1)`).get(inicio) as { base: number; voltaram: number }
  linha('Voltaram', parte(volta.voltaram, volta.base))
}
