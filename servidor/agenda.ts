export interface Agenda { dias: number[]; hora: string } // 0 = domingo; hora de Brasilia, "21:00"

// Brasilia nao tem horario de verao desde 2019: sempre UTC-3
const FUSO = 3 * 3600_000
const DIA = 24 * 3600_000

export function agendaValida(a: unknown): a is Agenda {
  const x = a as Agenda
  return !!x && Array.isArray(x.dias) && x.dias.length >= 1 && x.dias.length <= 7 && new Set(x.dias).size === x.dias.length &&
    x.dias.every((d) => Number.isInteger(d) && d >= 0 && d <= 6) && typeof x.hora === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x.hora)
}

/** O primeiro horario da agenda depois de `agora` (ms). */
export function proximoPrazo(a: Agenda, agora: number): number {
  const [h, m] = a.hora.split(':').map(Number)
  const hoje = Math.floor((agora - FUSO) / DIA) // dias desde 1970, em Brasilia
  for (let i = 0; i <= 7; i++) {
    const dia = hoje + i
    const quando = dia * DIA + FUSO + h * 3600_000 + m * 60_000
    if (a.dias.includes((dia + 4) % 7) && quando > agora) return quando // 1/1/1970 foi quinta
  }
  throw new Error('agenda sem dias')
}
