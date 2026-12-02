// Premios: abrir la votación, contar y abrir el ballotage (lo usan Administración → Premios y el panel del presidente).
import { NOBODY } from '../content/premios'
import { countBallots, resolveRound1, resolveRound2 } from '../domain/awards'
import { fmtDateTime } from '../domain/format'
import { logAudit, pushNews, setDecision } from './actions'
import { DataError, type DataAdapter } from './adapter'
import { P } from './paths'
import type { Award, Ballot, SealedResult } from './types'

function checkWindow(openAtMs: number | null, closeAtMs: number | null): asserts openAtMs is number {
  if (!openAtMs || !closeAtMs) throw new DataError('VALIDATION_ERROR', 'Completá cuándo abre y cuándo cierra.')
  if (closeAtMs <= openAtMs) throw new DataError('VALIDATION_ERROR', 'El cierre tiene que ser después de la apertura.')
  if (closeAtMs <= Date.now()) throw new DataError('VALIDATION_ERROR', 'El cierre tiene que ser en el futuro.')
}

/** Abre (o programa) la primera vuelta de las categorías dadas. Devuelve cuántas abrió. */
export async function openAwardsVoting(
  db: DataAdapter,
  slug: string,
  by: string,
  awards: Award[],
  electorate: string[],
  candidatesFor: (a: Award) => string[],
  openAtMs: number | null,
  closeAtMs: number | null,
): Promise<number> {
  checkWindow(openAtMs, closeAtMs)
  if (electorate.length === 0) throw new DataError('VALIDATION_ERROR', 'No hay miembros activos para votar.')
  let opened = 0
  for (const a of awards) {
    const candidates = candidatesFor(a)
    if (candidates.length === 0) continue
    await db.updateDoc(P.award(slug, a.code), { state: 'ROUND1_OPEN', candidates, electorate, round1: { openAt: openAtMs, closeAt: closeAtMs }, updatedAt: Date.now(), version: a.version + 1 })
    opened++
  }
  await setDecision(db, slug, 'premios', { status: 'VOTING' })
  await pushNews(db, slug, `Votación de premios: abre ${fmtDateTime(openAtMs)} y cierra ${fmtDateTime(closeAtMs)}.`)
  await logAudit(db, slug, by, 'awards.open', `${opened} categorías`)
  return opened
}

/** La ronda en juego ya cerró por fecha y falta contarla. */
export function needsCount(a: Award, now: number): boolean {
  const r = a.state === 'ROUND1_OPEN' ? a.round1 : a.state === 'ROUND2_OPEN' ? a.round2 : null
  return !!r && now >= r.closeAt
}

/** Cuenta las boletas válidas de una ronda: sólo las del electorado y por opciones permitidas. */
async function tally(db: DataAdapter, slug: string, a: Award, round: 1 | 2) {
  const ballots = await db.getCollection<Ballot>(P.ballots(slug, a.code))
  const electorate = new Set(a.electorate)
  const allowed = new Set(round === 1 ? [...a.candidates, NOBODY] : (a.finalists ?? []))
  const choices = ballots.filter((b) => electorate.has(b.id)).map((b) => (round === 1 ? b.r1 : b.r2))
  return { counts: countBallots(choices, allowed), participation: choices.filter((c) => c && allowed.has(c)).length }
}

/** Cuenta una categoría y guarda el resultado sellado, que lee sólo Agus. Cuentan Agus o el presidente
 *  (pedido de Agus, 2/12/2026); el presidente cuenta sin ver quién ganó. Devuelve null si ya estaba contada. */
export async function countAward(db: DataAdapter, slug: string, by: string, a: Award, round: 1 | 2): Promise<SealedResult['outcome'] | null> {
  const { counts, participation } = await tally(db, slug, a, round)
  let sealed: SealedResult
  if (round === 1) {
    const r = resolveRound1(counts)
    sealed = { round: 1, counts, outcome: r.outcome, winner: r.winner ?? null, finalists: r.finalists, participation, electorateSize: a.electorate.length, computedAt: Date.now() }
  } else {
    const r = resolveRound2(counts)
    sealed = { round: 2, counts, outcome: r.outcome, winner: r.winner ?? null, tied: r.tied, participation, electorateSize: a.electorate.length, computedAt: Date.now() }
  }
  let done = false
  await db.runTransaction(async (tx) => {
    const cur = await tx.get<Award>(P.award(slug, a.code))
    if (!cur) throw new DataError('NOT_FOUND')
    if (cur.state !== (round === 1 ? 'ROUND1_OPEN' : 'ROUND2_OPEN')) return
    tx.set(P.sealed(slug, a.code), sealed)
    tx.update(P.award(slug, a.code), { state: sealed.outcome === 'RUNOFF_REQUIRED' ? 'RUNOFF_READY' : 'SEALED', updatedAt: Date.now(), version: cur.version + 1 })
    done = true
  })
  if (!done) return null
  await logAudit(db, slug, by, round === 1 ? 'award.count1' : 'award.count2', a.code)
  return sealed.outcome
}

/** Abre el ballotage de las categorías que lo necesitan. Los finalistas salen de volver a contar la primera vuelta
 *  (después de contar, las boletas ya no cambian), así el presidente lo abre sin leer el resultado sellado. */
export async function openRunoffs(db: DataAdapter, slug: string, by: string, awards: Award[], openAtMs: number | null, closeAtMs: number | null): Promise<number> {
  checkWindow(openAtMs, closeAtMs)
  let opened = 0
  for (const a of awards) {
    if (a.state !== 'RUNOFF_READY') continue
    const r = resolveRound1((await tally(db, slug, a, 1)).counts)
    if (!r.finalists?.length) continue
    await db.updateDoc(P.award(slug, a.code), { state: 'ROUND2_OPEN', finalists: r.finalists, round2: { openAt: openAtMs, closeAt: closeAtMs }, updatedAt: Date.now(), version: a.version + 1 })
    opened++
  }
  if (opened) await pushNews(db, slug, `Ballotage de premios: abre ${fmtDateTime(openAtMs)} y cierra ${fmtDateTime(closeAtMs)}.`)
  await logAudit(db, slug, by, 'awards.runoff', `${opened} categorías`)
  return opened
}
