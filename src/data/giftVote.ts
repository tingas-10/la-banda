// Mejor y peor regalo: se vota en vivo en la comida (pedido de Agus, 4/12/2026). Abre sola a la hora programada,
// la cierran Agus o el presidente (desde el 7/12) con el último regalo y, al cerrarla, toda la banda ve los resultados y los ganadores de los premios.
import { fmtDateTime } from '../domain/format'
import { tallyGiftVote } from '../domain/giftVote'
import { logAudit, pushNews } from './actions'
import { DataError, type DataAdapter } from './adapter'
import { revealAwards } from './awards'
import { P } from './paths'
import type { GiftCampaign, GiftVote, GiftVoteBallot } from './types'

/** En qué está la votación: sin programar, programada (todavía no abrió), abierta o cerrada. */
export function giftVotePhase(v: GiftVote | null | undefined, now: number): 'none' | 'scheduled' | 'open' | 'closed' {
  if (!v) return 'none'
  if (v.state === 'CLOSED') return 'closed'
  return now < v.openAt ? 'scheduled' : 'open'
}

/** Programa (o cambia) cuándo abre. Agus o el presidente. */
export async function scheduleGiftVote(db: DataAdapter, slug: string, by: string, openAtMs: number | null): Promise<void> {
  if (!openAtMs) throw new DataError('VALIDATION_ERROR', 'Elegí el día y la hora.')
  const cur = await db.getDoc<GiftVote>(P.giftVote(slug))
  if (cur?.state === 'CLOSED') throw new DataError('STATE_CONFLICT', 'La votación ya cerró.')
  const now = Date.now()
  if (cur) await db.updateDoc(P.giftVote(slug), { openAt: openAtMs, updatedAt: now })
  else {
    const v: GiftVote = { state: 'OPEN', openAt: openAtMs, closedAt: null, closedBy: null, results: null, createdBy: by, createdAt: now, updatedAt: now }
    await db.setDoc(P.giftVote(slug), v)
  }
  await logAudit(db, slug, by, 'giftvote.schedule', fmtDateTime(openAtMs))
}

/** Guarda el voto de una lista. Deja además una marca pública sin el voto, para que se vea quiénes ya votaron. */
export async function voteGift(db: DataAdapter, slug: string, memberId: string, list: 'best' | 'worst', giverId: string): Promise<void> {
  await db.runTransaction(async (tx) => {
    const cur = await tx.get<GiftVoteBallot>(P.giftVoteBallot(slug, memberId))
    const next: GiftVoteBallot = { best: cur?.best ?? null, worst: cur?.worst ?? null, updatedAt: Date.now() }
    next[list] = giverId
    tx.set(P.giftVoteBallot(slug, memberId), next)
    tx.set(P.giftVoteVoter(slug, memberId), { at: Date.now() })
  })
}

/** Cierra la votación y publica todo. Agus o el presidente. */
export async function closeGiftVote(db: DataAdapter, slug: string, by: string): Promise<void> {
  await db.runTransaction(async (tx) => {
    const cur = await tx.get<GiftVote>(P.giftVote(slug))
    if (!cur) throw new DataError('NOT_FOUND', 'No hay votación de regalos.')
    if (cur.state === 'CLOSED') return
    tx.update(P.giftVote(slug), { state: 'CLOSED', closedAt: Date.now(), closedBy: by, updatedAt: Date.now() })
  })
  await publishGiftVote(db, slug, by)
}

/** Cuenta los votos de regalos (si falta) y revela los premios. Si algo se corta a mitad, se puede volver a correr. */
export async function publishGiftVote(db: DataAdapter, slug: string, by: string): Promise<void> {
  const v = await db.getDoc<GiftVote>(P.giftVote(slug))
  if (!v || v.state !== 'CLOSED') throw new DataError('STATE_CONFLICT', 'La votación todavía no cerró.')
  if (!v.results) {
    const gift = await db.getDoc<GiftCampaign>(P.gift(slug))
    const ballots = await db.getCollection<GiftVoteBallot>(P.giftVoteBallots(slug))
    const results = tallyGiftVote(ballots, gift?.roster ?? [])
    await db.updateDoc(P.giftVote(slug), { results, updatedAt: Date.now() })
    await logAudit(db, slug, by, 'giftvote.close', `${results.voters} votaron`)
  }
  const first = await revealAwards(db, slug, by)
  if (first) await pushNews(db, slug, 'Cerró la votación de mejor y peor regalo. Ya se ven los resultados y los ganadores de los premios.')
}
