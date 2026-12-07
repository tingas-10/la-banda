import { describe, expect, it } from 'vitest'
import { splitRanking } from './beach'

const rows = (...played: number[]) => played.map((p, i) => ({ id: 'j' + i, played: p }))
const ids = (x: Array<{ id: string }>) => x.map((r) => r.id)

describe('ranking · on the beach', () => {
  it('con 4 o menos jugadores entran todos los que jugaron', () => {
    const { ranked, beach } = splitRanking(rows(5, 1, 3, 2), (r) => r.played)
    expect(ids(ranked)).toEqual(['j0', 'j1', 'j2', 'j3'])
    expect(beach).toEqual([])
  })
  it('el que no jugó nunca entra', () => {
    const { ranked, beach } = splitRanking(rows(3, 0, 2), (r) => r.played)
    expect(ids(ranked)).toEqual(['j0', 'j2'])
    expect(beach).toEqual([])
  })
  it('con 5 jugadores, el que menos jugó va a la playa', () => {
    const { ranked, beach } = splitRanking(rows(9, 1, 4, 6, 3), (r) => r.played)
    expect(ids(ranked)).toEqual(['j0', 'j2', 'j3', 'j4'])
    expect(ids(beach)).toEqual(['j1'])
  })
  it('con 10 jugadores, los 2 que menos jugaron van a la playa, de más a menos partidos', () => {
    const { ranked, beach } = splitRanking(rows(10, 9, 8, 7, 6, 5, 4, 3, 1, 2), (r) => r.played)
    expect(ranked).toHaveLength(8)
    expect(ids(beach)).toEqual(['j9', 'j8'])
  })
  it('si empatan en el corte, entran todos los empatados', () => {
    const { ranked, beach } = splitRanking(rows(5, 2, 2, 2, 2), (r) => r.played)
    expect(ranked).toHaveLength(5)
    expect(beach).toEqual([])
    const b = splitRanking(rows(5, 4, 2, 2, 1, 1, 1, 1, 1, 1), (r) => r.played)
    expect(b.ranked).toHaveLength(10)
  })
  it('mantiene el orden de la tabla', () => {
    const t = [
      { id: 'a', played: 2, pts: 9 },
      { id: 'b', played: 8, pts: 5 },
      { id: 'c', played: 6, pts: 4 },
      { id: 'd', played: 7, pts: 3 },
      { id: 'e', played: 1, pts: 2 },
    ]
    expect(ids(splitRanking(t, (r) => r.played).ranked)).toEqual(['a', 'b', 'c', 'd'])
  })
})
