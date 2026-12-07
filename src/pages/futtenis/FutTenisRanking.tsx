// Fútbol tenis · Ranking (pedido de Agus, 7/12/2026): mismo sistema que los otros deportes, con "On the beach".
import { useMemo, useState } from 'react'
import { FUTTENIS, tamanoLabel } from '../../content/futtenis'
import { yearOf } from '../../domain/fmo'
import { computeFutTenisStats, futtenisRanking, futtenisYears } from '../../domain/futtenis'
import { Avatar, Card, Empty, Loading, PageHeader, Pill, Segmented } from '../../ui/components'
import { OnTheBeach, beachSplit } from '../../ui/OnTheBeach'
import { YearSelect, useFmoPlayers } from '../fmo/fmoShared'
import { FutTenisTabs, useFutTenisMatches } from './futtenisShared'

export function FutTenisRanking() {
  const { rows, loading } = useFutTenisMatches()
  const players = useFmoPlayers()
  const current = yearOf(Date.now())
  const [year, setYear] = useState<number | 'all'>(current)
  const [size, setSize] = useState<'all' | '2' | '3' | '4'>('all')
  const years = useMemo(() => futtenisYears(rows, current), [rows, current])
  const y = year === 'all' ? undefined : year
  const table = useMemo(() => futtenisRanking(computeFutTenisStats(rows, y, size === 'all' ? undefined : Number(size))), [rows, y, size])
  const { ranked, beach } = beachSplit(table, { played: (s) => s.played, id: (s) => s.id, name: (s) => players.nameOf(s.id), players })
  const p = FUTTENIS.puntos

  if (loading || players.loading) return <Loading />
  return (
    <div>
      <PageHeader
        eyebrow="Fútbol tenis"
        title="Ranking"
        intro={`Cada uno del equipo que gana suma ${p[1]} puntos a 1 set, ${p[3]} al mejor de 3 y ${p[5]} al mejor de 5. Perder suma 0.`}
        actions={<YearSelect value={year} onChange={setYear} years={years} allowAll />}
      />
      <FutTenisTabs />
      <div className="mb-3 flex justify-center sm:justify-start">
        <Segmented
          ariaLabel="Jugadores por equipo"
          value={size}
          onChange={setSize}
          options={[{ value: 'all', label: 'Todos' }, ...FUTTENIS.tamanos.map((n) => ({ value: String(n) as '2' | '3' | '4', label: tamanoLabel(n) }))]}
        />
      </div>
      {table.length === 0 ? (
        <Empty title={year === 'all' ? 'Todavía no hay partidos jugados' : `Todavía no hay partidos jugados en ${year}`} text="Guardá un partido y el ranking se arma solo." />
      ) : (
        <Card className="!p-3 sm:!p-5">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="tiny muted text-left">
                  <th className="py-2 pr-2 w-8">#</th>
                  <th className="py-2 pr-2">Jugador</th>
                  <th className="py-2 pr-2 text-right" title="Partidos jugados">PJ</th>
                  <th className="py-2 pr-2 text-right" title="Ganados">G</th>
                  <th className="py-2 pr-2 text-right" title="Perdidos">P</th>
                  <th className="py-2 pr-2 text-right" title="Sets ganados - perdidos">Sets</th>
                  <th className="py-2 text-right" title="Puntos">Pts</th>
                </tr>
              </thead>
              <tbody>
                {ranked.map((s, i) => (
                  <tr key={s.id} className={`border-t border-line ${i < 3 ? 'font-semibold' : ''}`}>
                    <td className="py-2 pr-2">{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}</td>
                    <td className="py-2 pr-2 max-w-[150px] sm:max-w-none">
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="hidden sm:inline-flex">
                          <Avatar id={s.id} alias={players.nameOf(s.id)} size={24} color={players.byId[s.id]?.color} photo={players.byId[s.id]?.photo} />
                        </span>
                        <span className="truncate">{players.nameOf(s.id)}</span>
                        {players.byId[s.id]?.guest ? <Pill tone="muted">Inv.</Pill> : null}
                      </span>
                    </td>
                    <td className="py-2 pr-2 text-right tabular-nums">{s.played}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">{s.won}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">{s.lost}</td>
                    <td className="py-2 pr-2 text-right tabular-nums whitespace-nowrap">
                      {s.setsWon}-{s.setsLost}
                    </td>
                    <td className="py-2 text-right tabular-nums text-accent font-extrabold">{s.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      <OnTheBeach rows={beach} />
    </div>
  )
}
