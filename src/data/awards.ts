// Premios: abrir la votación, contar y abrir el ballotage (lo usan Administración → Premios y el panel del presidente).
import { NOBODY, REGLAS_PREMIOS_INICIALES, VAO_ACTIVO, type AwardRules } from '../content/premios'
import { countBallots, publicResult, resolveRound1, resolveRound2 } from '../domain/awards'
import { fmtDateTime } from '../domain/format'
import { logAudit, pushNews, setDecision } from './actions'
import { DataError, type DataAdapter } from './adapter'
import { P } from './paths'
import type { Award, Ballot, Edition, SealedResult } from './types'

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

/** Reglas de los premios de una edición (lo que no se tocó, con los valores iniciales). */
export function awardRulesOf(e: Pick<Edition, 'awardRules'> | null | undefined): AwardRules {
  return { ...REGLAS_PREMIOS_INICIALES, ...(e?.awardRules ?? {}) }
}

async function rulesFor(db: DataAdapter, slug: string): Promise<AwardRules> {
  return awardRulesOf(await db.getDoc<Edition>(P.edition(slug)))
}

/** Cuenta las boletas válidas de una ronda: sólo las del electorado y por opciones permitidas. Con las reglas
 *  actuales: si se sacó "Nadie lo merece" o votarse a sí mismo, esos votos no cuentan. */
async function tally(db: DataAdapter, slug: string, a: Award, round: 1 | 2, rules: AwardRules) {
  return liveCounts(a, await db.getCollection<Ballot>(P.ballots(slug, a.code)), rules, round)
}

/** Cuenta boletas ya leídas (lo usa también el panel del presidente para ver cómo va en vivo). */
export function liveCounts(a: Award, ballots: Array<Ballot & { id: string }>, rules: AwardRules, round: 1 | 2) {
  const electorate = new Set(a.electorate)
  const allowed = new Set(round === 1 ? [...a.candidates, ...(rules.allowNobody ? [NOBODY] : [])] : (a.finalists ?? []))
  const choices = ballots
    .filter((b) => electorate.has(b.id))
    .map((b) => {
      const c = round === 1 ? b.r1 : b.r2
      return !rules.allowSelf && c === b.id ? null : c
    })
  return { counts: countBallots(choices, allowed), participation: choices.filter((c) => c && allowed.has(c)).length }
}

/** Cuenta una categoría y guarda el resultado sellado, que lee sólo Agus. Cuentan Agus o el presidente
 *  (pedido de Agus, 2/12/2026); el presidente cuenta sin ver quién ganó. Devuelve null si ya estaba contada. */
export async function countAward(db: DataAdapter, slug: string, by: string, a: Award, round: 1 | 2): Promise<SealedResult['outcome'] | null> {
  const rules = await rulesFor(db, slug)
  const { counts, participation } = await tally(db, slug, a, round, rules)
  let sealed: SealedResult
  if (round === 1) {
    const r = resolveRound1(counts, rules.margin, rules.finalists)
    sealed = { round: 1, counts, outcome: r.outcome, winner: r.winner ?? null, finalists: r.finalists ?? [], participation, electorateSize: a.electorate.length, computedAt: Date.now() }
  } else {
    const r = resolveRound2(counts)
    sealed = { round: 2, counts, outcome: r.outcome, winner: r.winner ?? null, tied: r.tied ?? [], participation, electorateSize: a.electorate.length, computedAt: Date.now() }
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
  // Si los premios ya se revelaron, el resultado nuevo lo ve la banda al toque (sin la cantidad de votos).
  const e = await db.getDoc<Edition>(P.edition(slug))
  if (e?.awardsRevealedAt) await db.updateDoc(P.award(slug, a.code), { result: sealed.outcome === 'RUNOFF_REQUIRED' ? null : publicResult(sealed), revealedAt: Date.now() })
  await logAudit(db, slug, by, round === 1 ? 'award.count1' : 'award.count2', a.code)
  return sealed.outcome
}

/** Abre el ballotage de las categorías que lo necesitan. Los finalistas salen de volver a contar la primera vuelta
 *  (después de contar, las boletas ya no cambian), así el presidente lo abre sin leer el resultado sellado. */
export async function openRunoffs(db: DataAdapter, slug: string, by: string, awards: Award[], openAtMs: number | null, closeAtMs: number | null): Promise<number> {
  checkWindow(openAtMs, closeAtMs)
  const rules = await rulesFor(db, slug)
  let opened = 0
  for (const a of awards) {
    if (a.state !== 'RUNOFF_READY') continue
    const r = resolveRound1((await tally(db, slug, a, 1, rules)).counts, rules.margin, rules.finalists)
    if (!r.finalists?.length) continue
    await db.updateDoc(P.award(slug, a.code), { state: 'ROUND2_OPEN', finalists: r.finalists, round2: { openAt: openAtMs, closeAt: closeAtMs }, updatedAt: Date.now(), version: a.version + 1 })
    opened++
  }
  if (opened) await pushNews(db, slug, `Ballotage de premios: abre ${fmtDateTime(openAtMs)} y cierra ${fmtDateTime(closeAtMs)}.`)
  await logAudit(db, slug, by, 'awards.runoff', `${opened} categorías`)
  return opened
}

/** Publica los ganadores de todos los premios (pedido de Agus, 4/12/2026: se ven cuando él cierra la votación de
 *  mejor y peor regalo en la comida). Lo que seguía en votación se cuenta ahora, porque con esto termina la votación.
 *  En cada premio queda sólo quién ganó, sin la cantidad de votos. Lo hace Agus: lee los resultados sellados.
 *  Se puede repetir sin problema. Devuelve true la primera vez. */
export async function revealAwards(db: DataAdapter, slug: string, by: string): Promise<boolean> {
  const awards = await db.getCollection<Award>(P.awards(slug))
  const list = awards.filter((a) => a.enabled && a.state !== 'DRAFT' && a.state !== 'VOID' && (VAO_ACTIVO || a.eligibility !== 'VAO'))
  // Cuenta sólo las que ya cerraron: una votación en vivo que sigue abierta termina a su hora y se publica al contarla.
  for (const a of list) {
    if (needsCount(a, Date.now())) await countAward(db, slug, by, a, a.state === 'ROUND2_OPEN' ? 2 : 1)
  }
  const now = Date.now()
  let n = 0
  const fresh = await db.getCollection<Award>(P.awards(slug))
  for (const a of fresh.filter((x) => list.some((y) => y.code === x.code))) {
    // Una que sigue abierta (o se volvió a abrir) no muestra el conteo anterior: se publica cuando se cuente.
    if (a.state === 'ROUND1_OPEN' || a.state === 'ROUND2_OPEN') continue
    const s = await db.getDoc<SealedResult>(P.sealed(slug, a.code))
    if (!s) continue
    // Si quedó para ballotage y no se votó, se ve "ballotage entre…" y el presidente lo puede abrir.
    await db.updateDoc(P.award(slug, a.code), { result: publicResult(s), revealedAt: now, updatedAt: now })
    n++
  }
  const e = await db.getDoc<Edition>(P.edition(slug))
  if (e?.awardsRevealedAt) return false
  await db.updateDoc(P.edition(slug), { awardsRevealedAt: now, updatedAt: now })
  await logAudit(db, slug, by, 'awards.reveal', `${n} categorías`)
  return true
}

// ---------- Una categoría a la vez, desde el panel (pedido de Agus, 7/12/2026: Facu gestiona todo) ----------

/** Abre una categoría: sin abrir, la primera vuelta; si quedó para ballotage, el ballotage; si ya se contó,
 *  la vuelve a abrir (la misma ronda, con los votos que ya estaban; cada uno puede cambiar el suyo). */
export async function openAward(db: DataAdapter, slug: string, by: string, a: Award, electorate: string[], openAtMs: number | null, closeAtMs: number | null): Promise<'first' | 'runoff' | 'again'> {
  checkWindow(openAtMs, closeAtMs)
  const win = { openAt: openAtMs, closeAt: closeAtMs! }
  const ref = P.award(slug, a.code)
  const base = { result: null, revealedAt: null, updatedAt: Date.now(), version: a.version + 1 }
  const news = (t: string) => pushNews(db, slug, `${a.label}: ${t} hasta ${fmtDateTime(closeAtMs)}.`)
  if (a.state === 'DRAFT') {
    if (electorate.length === 0) throw new DataError('VALIDATION_ERROR', 'No hay miembros activos para votar.')
    await db.updateDoc(ref, { ...base, state: 'ROUND1_OPEN', candidates: electorate, electorate, round1: win })
    await news('se vota')
    await logAudit(db, slug, by, 'award.open', a.code)
    return 'first'
  }
  const sealed = a.state === 'SEALED' || a.state === 'RUNOFF_READY' ? await db.getDoc<SealedResult>(P.sealed(slug, a.code)) : null
  if (a.state === 'RUNOFF_READY' || (a.state === 'SEALED' && sealed?.outcome === 'RUNOFF_REQUIRED')) {
    const rules = await rulesFor(db, slug)
    const r = resolveRound1((await tally(db, slug, a, 1, rules)).counts, rules.margin, rules.finalists)
    const finalists = r.finalists?.length ? r.finalists : (sealed?.finalists ?? [])
    if (finalists.length === 0) throw new DataError('VALIDATION_ERROR', 'No hay finalistas para el ballotage.')
    await db.updateDoc(ref, { ...base, state: 'ROUND2_OPEN', finalists, round2: win })
    await news('ballotage')
    await logAudit(db, slug, by, 'award.runoff', a.code)
    return 'runoff'
  }
  if (a.state === 'SEALED') {
    await db.updateDoc(ref, a.round2 ? { ...base, state: 'ROUND2_OPEN', round2: win } : { ...base, state: 'ROUND1_OPEN', round1: win })
    await news(a.round2 ? 'se vuelve a votar el ballotage' : 'se vuelve a votar')
    await logAudit(db, slug, by, 'award.reopen', a.code)
    return 'again'
  }
  throw new DataError('STATE_CONFLICT', 'Esta categoría ya está abierta.')
}

/** Cierra ya la ronda en juego y la cuenta. */
export async function closeAwardNow(db: DataAdapter, slug: string, by: string, a: Award): Promise<SealedResult['outcome'] | null> {
  const round = a.state === 'ROUND2_OPEN' ? 2 : 1
  const w = round === 2 ? a.round2 : a.round1
  const now = Date.now()
  if (w && w.closeAt > now) await db.updateDoc(P.award(slug, a.code), { [round === 2 ? 'round2' : 'round1']: { openAt: Math.min(w.openAt, now), closeAt: now }, updatedAt: now })
  const cur = await db.getDoc<Award>(P.award(slug, a.code))
  return countAward(db, slug, by, cur ?? a, round)
}

/** Votación en vivo nueva: crea la categoría y la abre de una. */
export async function createLiveAward(db: DataAdapter, slug: string, by: string, all: Award[], d: AwardDraft, electorate: string[], openAtMs: number | null, closeAtMs: number | null): Promise<void> {
  checkDraft(d)
  checkWindow(openAtMs, closeAtMs)
  const code = await createAward(db, slug, by, all, d)
  const a = await db.getDoc<Award>(P.award(slug, code))
  if (!a) throw new DataError('NOT_FOUND')
  await openAward(db, slug, by, a, electorate, openAtMs, closeAtMs)
}

// ---------- Armar las categorías y las reglas (presidente y Agus, pedido de Agus 2/12/2026) ----------

export interface AwardDraft {
  label: string
  description: string
  anioSiguiente: boolean
}

function codeFor(label: string, taken: Set<string>): string {
  const base =
    label
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'premio'
  let code = base
  for (let i = 2; taken.has(code); i++) code = `${base}_${i}`
  return code
}

function checkDraft(d: AwardDraft) {
  if (d.label.trim().length < 2) throw new DataError('VALIDATION_ERROR', 'Poné el nombre del premio.')
  if (d.label.trim().length > 40) throw new DataError('VALIDATION_ERROR', 'El nombre es muy largo: hasta 40 letras.')
}

/** Categoría nueva, sin abrir. `all` son todas las categorías de la edición (para no repetir el código). Devuelve el código. */
export async function createAward(db: DataAdapter, slug: string, by: string, all: Award[], d: AwardDraft): Promise<string> {
  checkDraft(d)
  const code = codeFor(d.label, new Set(all.map((a) => a.code)))
  const now = Date.now()
  const a: Award = {
    code,
    label: d.label.trim(),
    description: d.description.trim(),
    eligibility: 'EDITION',
    order: Math.max(0, ...all.map((x) => x.order)) + 1,
    enabled: true,
    anioSiguiente: d.anioSiguiente,
    state: 'DRAFT',
    candidates: [],
    electorate: [],
    round1: null,
    round2: null,
    finalists: null,
    result: null,
    revealedAt: null,
    version: 1,
    completedCount: 0,
    createdAt: now,
    updatedAt: now,
  }
  await db.setDoc(P.award(slug, code), a)
  await logAudit(db, slug, by, 'award.create', code)
  return code
}

/** Nombre, descripción y si lleva el año que viene. Se puede en cualquier momento (no toca los votos). */
export async function editAward(db: DataAdapter, slug: string, by: string, a: Award, d: AwardDraft): Promise<void> {
  checkDraft(d)
  await db.updateDoc(P.award(slug, a.code), { label: d.label.trim(), description: d.description.trim(), anioSiguiente: d.anioSiguiente, updatedAt: Date.now() })
  await logAudit(db, slug, by, 'award.edit', a.code)
}

/** Sin abrir se borra; abierta o contada se anula (sale de todos lados y sus votos dejan de contar). */
export async function removeAward(db: DataAdapter, slug: string, by: string, a: Award): Promise<void> {
  if (a.state === 'DRAFT') await db.deleteDoc(P.award(slug, a.code))
  else await db.updateDoc(P.award(slug, a.code), { state: 'VOID', enabled: false, updatedAt: Date.now(), version: a.version + 1 })
  await logAudit(db, slug, by, a.state === 'DRAFT' ? 'award.delete' : 'award.void', a.code)
}

/** Sube o baja una categoría. `list` es la lista que se ve, ya ordenada. */
export async function moveAward(db: DataAdapter, slug: string, list: Award[], code: string, dir: -1 | 1): Promise<void> {
  const i = list.findIndex((a) => a.code === code)
  const j = i + dir
  if (i < 0 || j < 0 || j >= list.length) return
  const next = [...list]
  ;[next[i], next[j]] = [next[j], next[i]]
  const start = Math.min(...list.map((a) => a.order))
  for (let k = 0; k < next.length; k++) {
    if (next[k].order !== start + k) await db.updateDoc(P.award(slug, next[k].code), { order: start + k, updatedAt: Date.now() })
  }
}

export async function saveAwardRules(db: DataAdapter, slug: string, by: string, rules: AwardRules): Promise<void> {
  if (!Number.isInteger(rules.margin) || rules.margin < 1 || rules.margin > 21) throw new DataError('VALIDATION_ERROR', 'La diferencia tiene que ser un número entre 0 y 20.')
  await db.updateDoc(P.edition(slug), { awardRules: rules, updatedAt: Date.now() })
  await logAudit(db, slug, by, 'awards.rules', `ballotage con ${rules.margin - 1} o menos · ${rules.finalists} · nadie ${rules.allowNobody ? 'sí' : 'no'} · a sí mismo ${rules.allowSelf ? 'sí' : 'no'}`)
}
