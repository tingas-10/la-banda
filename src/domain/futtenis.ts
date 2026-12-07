// Reglas puras de fútbol tenis (pedido de Agus, 7/12/2026): validación, ganador por sets, estadísticas y ranking.
// Ranking: al que gana, 2 puntos a 1 set, 3 al mejor de 3 (vale también 2-0) y 4 al mejor de 5; el que pierde suma 0.
import { FUTTENIS } from '../content/futtenis'
import type { FutTenisMatch } from '../data/types'
import { yearOf } from './fmo'

export type Team = 'A' | 'B'

export function setsToWin(bestOf: number): number {
  return Math.floor(bestOf / 2) + 1
}

export function teamOf(m: FutTenisMatch, side: Team): string[] {
  return (side === 'A' ? m.teamA : m.teamB).filter(Boolean)
}

export function playersOf(m: FutTenisMatch): string[] {
  return [...teamOf(m, 'A'), ...teamOf(m, 'B')]
}

/** Sets ganados por cada equipo y tantos totales. */
export function tally(m: FutTenisMatch): { a: number; b: number; pointsA: number; pointsB: number } {
  if (m.resultOnly) return { a: 0, b: 0, pointsA: 0, pointsB: 0 }
  let a = 0
  let b = 0
  let pointsA = 0
  let pointsB = 0
  for (const s of m.sets) {
    pointsA += s.a
    pointsB += s.b
    if (s.a > s.b) a++
    else if (s.b > s.a) b++
  }
  return { a, b, pointsA, pointsB }
}

/** Equipo ganador si los sets definen el partido (o el que marcaron en "sólo sé quién ganó"); si no, null. */
export function winnerOf(m: FutTenisMatch): Team | null {
  if (m.resultOnly) return m.winner ?? null
  const t = tally(m)
  const need = setsToWin(m.bestOf)
  if (t.a >= need && t.a > t.b) return 'A'
  if (t.b >= need && t.b > t.a) return 'B'
  return null
}

/** Puntos del ranking para cada jugador del equipo que gana. */
export function futtenisPoints(m: Pick<FutTenisMatch, 'bestOf'>): number {
  return FUTTENIS.puntos[m.bestOf] ?? 0
}

/** Devuelve null si el partido se puede guardar como jugado, o el motivo. */
export function validateMatch(m: FutTenisMatch): string | null {
  if (!(FUTTENIS.tamanos as readonly number[]).includes(m.teamSize)) return 'Elegí cuántos juegan por equipo.'
  const a = teamOf(m, 'A')
  const b = teamOf(m, 'B')
  if (a.length < m.teamSize || b.length < m.teamSize) return `Faltan jugadores: son ${m.teamSize} por equipo.`
  const ids = [...a, ...b]
  if (new Set(ids).size < ids.length) return 'Hay un jugador repetido.'
  if (!(FUTTENIS.formatos as readonly number[]).includes(m.bestOf)) return 'Elegí cuántos sets se juegan.'
  if (!Number.isInteger(m.setPoints) || m.setPoints < 1 || m.setPoints > 99) return 'Poné a cuántos puntos es cada set.'
  if (m.resultOnly) return m.winner === 'A' || m.winner === 'B' ? null : 'Marcá qué equipo ganó.'
  if (m.sets.length === 0) return 'Cargá el resultado de los sets.'
  const need = setsToWin(m.bestOf)
  let wa = 0
  let wb = 0
  for (let i = 0; i < m.sets.length; i++) {
    const s = m.sets[i]
    if (!Number.isInteger(s.a) || !Number.isInteger(s.b) || s.a < 0 || s.b < 0 || s.a > 99 || s.b > 99) return `El set ${i + 1} tiene un número raro.`
    if (s.a === s.b) return `El set ${i + 1} está empatado: alguien lo tiene que ganar.`
    if (Math.max(s.a, s.b) < m.setPoints) return `El set ${i + 1} se gana llegando a ${m.setPoints} puntos.`
    if (wa === need || wb === need) return `El partido ya estaba definido antes del set ${i + 1}. Borrá los sets de más.`
    if (s.a > s.b) wa++
    else wb++
  }
  if (wa < need && wb < need) return m.bestOf === 1 ? 'Cargá el set.' : `Falta definir: alguien tiene que ganar ${need} sets.`
  return null
}

export interface FutTenisStats {
  id: string
  played: number
  won: number
  lost: number
  setsWon: number
  setsLost: number
  scored: number // tantos a favor
  conceded: number // tantos en contra
  points: number // puntos del ranking
}

export function emptyFutTenisStats(id: string): FutTenisStats {
  return { id, played: 0, won: 0, lost: 0, setsWon: 0, setsLost: 0, scored: 0, conceded: 0, points: 0 }
}

/** Partidos que cuentan: jugados, con ganador, del año y del tamaño de equipo pedidos. */
function counted(matches: FutTenisMatch[], year?: number, teamSize?: number): FutTenisMatch[] {
  return matches.filter((m) => m.status === 'PLAYED' && winnerOf(m) !== null && (year === undefined || yearOf(m.playedAt) === year) && (teamSize === undefined || m.teamSize === teamSize))
}

/** Estadísticas por jugador. */
export function computeFutTenisStats(matches: FutTenisMatch[], year?: number, teamSize?: number): Record<string, FutTenisStats> {
  const out: Record<string, FutTenisStats> = {}
  for (const m of counted(matches, year, teamSize)) {
    const t = tally(m)
    const w = winnerOf(m)
    for (const side of ['A', 'B'] as const) {
      for (const id of teamOf(m, side)) {
        const s = (out[id] ??= emptyFutTenisStats(id))
        s.played++
        if (w === side) {
          s.won++
          s.points += futtenisPoints(m)
        } else s.lost++
        s.setsWon += side === 'A' ? t.a : t.b
        s.setsLost += side === 'A' ? t.b : t.a
        s.scored += side === 'A' ? t.pointsA : t.pointsB
        s.conceded += side === 'A' ? t.pointsB : t.pointsA
      }
    }
  }
  return out
}

/** Ranking: puntos, después ganados, diferencia de sets, diferencia de tantos y menos partidos jugados. */
export function futtenisRanking(stats: Record<string, FutTenisStats>): FutTenisStats[] {
  return Object.values(stats).sort(
    (x, y) =>
      y.points - x.points ||
      y.won - x.won ||
      y.setsWon - y.setsLost - (x.setsWon - x.setsLost) ||
      y.scored - y.conceded - (x.scored - x.conceded) ||
      x.played - y.played ||
      x.id.localeCompare(y.id),
  )
}

export function futtenisYears(matches: FutTenisMatch[], currentYear: number): number[] {
  const set = new Set<number>([currentYear])
  for (const m of matches) if (m.status === 'PLAYED') set.add(yearOf(m.playedAt))
  return Array.from(set).sort((x, y) => y - x)
}

export function setsText(m: FutTenisMatch): string {
  if (m.resultOnly) return `Sin resultado · ${m.bestOf === 1 ? 'a 1 set' : `al mejor de ${m.bestOf}`}`
  return m.sets.map((s) => `${s.a}-${s.b}`).join(' · ')
}

/** Cambia la cantidad por equipo: recorta o agrega lugares vacíos. */
export function resizeTeam(team: string[], size: number): string[] {
  return Array.from({ length: size }, (_, i) => team[i] ?? '')
}
