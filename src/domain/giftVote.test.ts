import { describe, expect, it } from 'vitest'
import { tallyGiftVote } from './giftVote'

const options = ['a', 'b', 'c']

describe('mejor y peor regalo', () => {
  it('gana el más votado en cada lista', () => {
    const r = tallyGiftVote(
      [
        { best: 'a', worst: 'c' },
        { best: 'a', worst: 'b' },
        { best: 'b', worst: 'c' },
      ],
      options,
    )
    expect(r.best.winners).toEqual(['a'])
    expect(r.best.counts).toEqual({ a: 2, b: 1 })
    expect(r.worst.winners).toEqual(['c'])
    expect(r.voters).toBe(3)
  })

  it('si empatan arriba, ganan los dos', () => {
    const r = tallyGiftVote([{ best: 'a' }, { best: 'b' }, { best: null, worst: 'a' }], options)
    expect(r.best.winners).toEqual(['a', 'b'])
    expect(r.worst.winners).toEqual(['a'])
  })

  it('se puede votar el regalo propio y el mismo en las dos listas', () => {
    const r = tallyGiftVote([{ best: 'a', worst: 'a' }], options)
    expect(r.best.winners).toEqual(['a'])
    expect(r.worst.winners).toEqual(['a'])
  })

  it('un voto a alguien que no regaló no cuenta', () => {
    const r = tallyGiftVote([{ best: 'z', worst: 'z' }, { best: 'c' }], options)
    expect(r.best.counts).toEqual({ c: 1 })
    expect(r.worst.winners).toEqual([])
    expect(r.voters).toBe(1)
  })

  it('sin votos no hay ganador', () => {
    const r = tallyGiftVote([], options)
    expect(r.best.winners).toEqual([])
    expect(r.worst.winners).toEqual([])
    expect(r.voters).toBe(0)
  })
})
