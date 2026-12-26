/** Os paises de clubes e de juizes, pelo codigo do jogo original. */
export const PAISES: Record<string, string> = {
  AFS: 'África do Sul', ALE: 'Alemanha', ARG: 'Argentina', AUS: 'Austrália', AUT: 'Áustria', BEL: 'Bélgica', BIR: 'Mianmar', BLR: 'Belarus', BOL: 'Bolívia', BRA: 'Brasil', BUL: 'Bulgária',
  CHL: 'Chile', CHP: 'Chipre', COL: 'Colômbia', CRO: 'Croácia', DIN: 'Dinamarca', EGT: 'Egito', EQU: 'Equador', ESC: 'Escócia', ESP: 'Espanha', EUA: 'Estados Unidos', FRA: 'França',
  GRE: 'Grécia', HOL: 'Holanda', HUN: 'Hungria', ING: 'Inglaterra', IRL: 'Irlanda', ISR: 'Israel', ITA: 'Itália', JAP: 'Japão', LET: 'Letônia', MAL: 'Malásia', MAR: 'Marrocos',
  MEX: 'México', MLT: 'Malta', MOC: 'Moçambique', MRC: 'Ilhas Maurício', NOR: 'Noruega', PAR: 'Paraguai', PER: 'Peru', POL: 'Polônia', POR: 'Portugal', RCH: 'República Tcheca',
  ROM: 'Romênia', RUS: 'Rússia', SAL: 'El Salvador', SIN: 'Singapura', SUE: 'Suécia', SUI: 'Suíça', TND: 'Trinidad e Tobago', TUR: 'Turquia', UCR: 'Ucrânia', URU: 'Uruguai', VNT: 'Vanuatu',
  VNZ: 'Venezuela', VTM: 'Vietnã',
}
export const VAGAS = 32 // clubes numa liga

export type ChaveEpoca = '97' | '99' | '26'
/** Os elencos que existem e quantos clubes cada pais tem neles, do que tem mais para o que tem menos. */
export const EPOCAS: Record<ChaveEpoca, { nome: string; resumo: string; clubes: Record<string, number> }> = {
  // a ordem do arquivo ja poe na frente os 32 que jogam: 16 da serie A, 8 da B e 8 da C
  26: { nome: '2026', resumo: 'O futebol brasileiro no fim de 2026, pela classificação final: a Série A na 1ª e na 2ª divisão, a Série B na 3ª e a Série C na 4ª.', clubes: { BRA: 60 } },
  99: {
    nome: '1999', resumo: 'Um pacote da época, com bem mais clubes.',
    clubes: {
      BRA: 128, POR: 47, ITA: 46, ING: 45, ESP: 40, ALE: 36, ARG: 32, FRA: 26, HOL: 22, JAP: 19, MAL: 14, EUA: 12, BEL: 9, ESC: 9, COL: 7, AFS: 6, AUT: 6, MEX: 6, CHL: 5, EQU: 5, IRL: 5, PAR: 4,
      PER: 4, VNZ: 4, CRO: 3, POL: 3, URU: 3, BUL: 2, EGT: 2, GRE: 2, HUN: 2, ISR: 2, RUS: 2, SUE: 2, SUI: 2, TUR: 2, AUS: 1, BOL: 1, CHP: 1, DIN: 1, SAL: 1, LET: 1, MLT: 1, MOC: 1, NOR: 1,
      RCH: 1, ROM: 1, SIN: 1, UCR: 1, VTM: 1,
    },
  },
  97: {
    nome: '1997', resumo: 'Os times que vinham com o jogo original.',
    clubes: {
      BRA: 44, ING: 43, ITA: 41, POR: 41, FRA: 21, ESP: 20, ESC: 8, ALE: 7, BEL: 7, AFS: 5, AUT: 5, IRL: 5, CRO: 3, HOL: 3, POL: 3, GRE: 2, HUN: 2, ISR: 2, PER: 2, TUR: 2, ARG: 1, BUL: 1,
      DIN: 1, EGT: 1, LET: 1, MLT: 1, MOC: 1, NOR: 1, RCH: 1, ROM: 1, SIN: 1, SUE: 1, SUI: 1, UCR: 1, VTM: 1,
    },
  },
}

/** De onde sao os clubes: 'TODOS' ou codigos de pais, como 'BRA+ARG'. */
export const paisesDe = (mundo: string, epoca: ChaveEpoca) => (mundo === 'TODOS' ? Object.keys(EPOCAS[epoca].clubes) : mundo.split('+'))
export const clubesDe = (paises: string[], epoca: ChaveEpoca) => paises.reduce((t, p) => t + (EPOCAS[epoca].clubes[p] ?? 0), 0)
/** A escolha escrita sempre do mesmo jeito; null se nao vale ou se os clubes nao enchem a liga. */
export function mundoValido(m: unknown, epoca: ChaveEpoca): string | null {
  if (typeof m !== 'string') return null
  const pedidos = new Set(paisesDe(m, epoca)), todos = Object.keys(EPOCAS[epoca].clubes), paises = todos.filter((p) => pedidos.has(p))
  if (paises.length !== pedidos.size || clubesDe(paises, epoca) < VAGAS) return null
  return paises.length === todos.length ? 'TODOS' : paises.join('+')
}
export function nomeDoMundo(mundo: string, epoca: ChaveEpoca): string {
  const nomes = paisesDe(mundo, epoca).map((p) => PAISES[p])
  return `${nomes.length > 1 && mundo === 'TODOS' ? 'todos os países' : nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : nomes[0]}, elencos de ${EPOCAS[epoca].nome}`
}

export const CONDUTAS = ['Fair Play', 'Cordeirinho', 'Cavalheiro', 'Caneleiro', 'Caceteiro', 'Sarrafeiro']

/** Entre estes paises o jogador nao conta como estrangeiro (as listas de 1998 do jogo). */
const BLOCOS = ['POR ESP FRA ITA ALE AUT GRE ING ESC WAL ILN IRL DIN BEL HOL LUX FIN SUE', 'POR BRA ANG MOC CAV STP GBI GNE TIM'].map((l) => new Set(l.split(' ')))
export const parentesco = (a: string, b: string): 'mesmo' | 'bloco' | 'estrangeiro' => (a === b ? 'mesmo' : BLOCOS.some((l) => l.has(a) && l.has(b)) ? 'bloco' : 'estrangeiro')

/** So para os juniores que sobem quando faltam jogadores. */
export const NOMES_BASE = ['Alan', 'Betinho', 'Bruno', 'Cacá', 'Caio', 'Danilo', 'Dedé', 'Diego', 'Dudu', 'Edinho', 'Fabinho', 'Felipe', 'Gustavo', 'Igor', 'Jair', 'João', 'Juninho', 'Léo', 'Lucas', 'Maicon', 'Nando', 'Neto', 'Pedrinho', 'Rafael', 'Renan', 'Tiago', 'Toninho', 'Vágner', 'Wellington', 'Zé']
export const SOBRENOMES_BASE = ['Alves', 'Barbosa', 'Borges', 'Campos', 'Castro', 'Costa', 'Cruz', 'Dias', 'Farias', 'Gomes', 'Lopes', 'Melo', 'Moraes', 'Nunes', 'Pinto', 'Ramos', 'Reis', 'Rocha', 'Santos', 'Silva', 'Souza', 'Vieira']
