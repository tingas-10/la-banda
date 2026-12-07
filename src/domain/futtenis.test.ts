import { describe, expect, it } from 'vitest'
import type { FutTenisMatch } from '../data/types'
import { computeFutTenisStats, futtenisPoints, futtenisRanking, resizeTeam, validateMatch, winnerOf } from './futtenis'

let n = 0
function match(a: string[], b: string[], bestOf: 1 | 3 | 5, sets: Array<[number, number]>, extra: Partial<FutTenisMatch> = {}): FutTenisMatch {
  n++
  return { id: 'f' + n, playedAt: Date.UTC(2026, 11, 7, 18), teamSize: a.length as 2 | 3 | 4, bestOf, setPoints: 15, teamA: a, teamB: b, sets: sets.map(([x, y]) => ({ a: x, b: y })), status: 'PLAYED', createdBy: 'x', updatedBy: 'x', createdAt: 0, updatedAt: 0, revision: 1, ...extra }
}

describe('fútbol tenis · puntos', () => {
  it('2 a 1 set, 3 al mejor de 3 y 4 al mejor de 5', () => {
    expect(futtenisPoints({ bestOf: 1 })).toBe(2)
    expect(futtenisPoints({ bestOf: 3 })).toBe(3)
    expect(futtenisPoints({ bestOf: 5 })).toBe(4)
  })
  it('ganar 2-0 al mejor de 3 vale 3 puntos', () => {
    const m = match(['a', 'b'], ['c', 'd'], 3, [[15, 10], [15, 12]])
    expect(validateMatch(m)).toBeNull()
    expect(winnerOf(m)).toBe('A')
    const s = computeFutTenisStats([m])
    expect(s.a.points).toBe(3)
    expect(s.b.points).toBe(3)
    expect(s.c.points).toBe(0)
    expect(s.c.lost).toBe(1)
  })
})

describe('fútbol tenis · validación', () => {
  it('equipos completos y sin repetidos', () => {
    expect(validateMatch(match(['a', ''], ['c', 'd'], 1, [[15, 3]]))).toMatch(/Faltan jugadores/)
    expect(validateMatch(match(['a', 'b'], ['a', 'd'], 1, [[15, 3]]))).toMatch(/repetido/)
  })
  it('3 vs 3 y 4 vs 4', () => {
    expect(validateMatch(match(['a', 'b', 'c'], ['d', 'e', 'f'], 1, [[15, 9]]))).toBeNull()
    expect(validateMatch(match(['a', 'b', 'c', 'd'], ['e', 'f', 'g', 'h'], 1, [[9, 15]]))).toBeNull()
  })
  it('el set se gana llegando a los puntos elegidos', () => {
    expect(validateMatch(match(['a', 'b'], ['c', 'd'], 1, [[12, 10]]))).toMatch(/llegando a 15/)
    expect(validateMatch(match(['a', 'b'], ['c', 'd'], 1, [[12, 10]], { setPoints: 12 }))).toBeNull()
    expect(validateMatch(match(['a', 'b'], ['c', 'd'], 1, [[17, 15]]))).toBeNull()
  })
  it('sets empatados, de más o sin definir', () => {
    expect(validateMatch(match(['a', 'b'], ['c', 'd'], 1, [[15, 15]]))).toMatch(/empatado/)
    expect(validateMatch(match(['a', 'b'], ['c', 'd'], 3, [[15, 1], [15, 2], [3, 15]]))).toMatch(/ya estaba definido/)
    expect(validateMatch(match(['a', 'b'], ['c', 'd'], 5, [[15, 1], [15, 2]]))).toMatch(/ganar 3 sets/)
  })
  it('sólo sé quién ganó', () => {
    const m = match(['a', 'b'], ['c', 'd'], 5, [], { resultOnly: true, winner: 'B' })
    expect(validateMatch(m)).toBeNull()
    expect(computeFutTenisStats([m]).c.points).toBe(4)
    expect(validateMatch({ ...m, winner: null })).toMatch(/Marcá/)
  })
})

describe('fútbol tenis · ranking', () => {
  it('ordena por puntos y filtra por tamaño de equipo', () => {
    const m1 = match(['a', 'b'], ['c', 'd'], 1, [[15, 3]])
    const m2 = match(['c', 'd', 'e'], ['a', 'b', 'f'], 5, [[15, 3], [15, 4], [15, 5]])
    const all = futtenisRanking(computeFutTenisStats([m1, m2]))
    expect(all.slice(0, 3).map((s) => s.id)).toEqual(['e', 'c', 'd']) // e tiene mejor diferencia de sets
    const twos = futtenisRanking(computeFutTenisStats([m1, m2], undefined, 2))
    expect(twos.map((s) => s.id)).toEqual(['a', 'b', 'c', 'd'])
  })
  it('no cuentan los armados ni los de otro año', () => {
    const draft = match(['a', 'b'], ['c', 'd'], 1, [[15, 3]], { status: 'DRAFT' })
    const old = match(['a', 'b'], ['c', 'd'], 1, [[15, 3]], { playedAt: Date.UTC(2025, 5, 1) })
    expect(Object.keys(computeFutTenisStats([draft]))).toEqual([])
    expect(Object.keys(computeFutTenisStats([old], 2026))).toEqual([])
  })
  it('cambiar el tamaño agrega lugares vacíos o recorta', () => {
    expect(resizeTeam(['a', 'b'], 3)).toEqual(['a', 'b', ''])
    expect(resizeTeam(['a', 'b', 'c', 'd'], 2)).toEqual(['a', 'b'])
  })
})
