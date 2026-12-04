// Mejor y peor regalo del amigo invisible (pedido de Agus, 4/12/2026). Reglas puras, con tests en giftVote.test.ts.
// Cada opción es quien hizo el regalo; se puede votar el regalo propio. Si empatan arriba, ganan todos los empatados.
import { countBallots, type Counts } from './awards'

export interface Tally {
  counts: Counts
  winners: string[]
}

function top(counts: Counts): string[] {
  const max = Math.max(0, ...Object.values(counts))
  if (max === 0) return []
  return Object.keys(counts)
    .filter((k) => counts[k] === max)
    .sort()
}

/** Cuenta las boletas. `options`: quienes hicieron un regalo (los del sorteo); un voto a otro no cuenta. */
export function tallyGiftVote(ballots: Array<{ best?: string | null; worst?: string | null }>, options: string[]): { best: Tally; worst: Tally; voters: number } {
  const allowed = new Set(options)
  const one = (key: 'best' | 'worst'): Tally => {
    const counts = countBallots(
      ballots.map((b) => b[key]),
      allowed,
    )
    return { counts, winners: top(counts) }
  }
  const voters = ballots.filter((b) => (b.best && allowed.has(b.best)) || (b.worst && allowed.has(b.worst))).length
  return { best: one('best'), worst: one('worst'), voters }
}
