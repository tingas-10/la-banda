// "On the beach" (pedido de Agus, 7/12/2026): abajo de cada ranking, más chico, los que no entran. Primero los que
// jugaron poco (el 20% que menos jugó), con sus partidos, y después los de la banda que no jugaron ninguno.
import { TreePalm } from 'lucide-react'
import type { FmoPlayers } from '../pages/fmo/fmoShared'
import { splitRanking } from '../domain/beach'
import { Card } from './components'

interface BeachRow {
  id: string
  name: string
  played: number
}

/** Arma el ranking y la playa. `zero`: sumar a los de la banda sin partidos (en los rankings de a uno). */
export function beachSplit<T>(table: T[], opts: { played: (t: T) => number; id: (t: T) => string; name: (t: T) => string; players?: FmoPlayers }) {
  const { ranked, beach } = splitRanking(table, opts.played)
  const rows: BeachRow[] = beach.map((t) => ({ id: opts.id(t), name: opts.name(t), played: opts.played(t) }))
  const played = new Set(table.filter((t) => opts.played(t) > 0).map(opts.id))
  const zero = opts.players ? opts.players.list.filter((p) => !p.guest && !played.has(p.id)).map((p) => ({ id: p.id, name: p.name, played: 0 })) : []
  return { ranked, beach: [...rows, ...zero] }
}

export function OnTheBeach({ rows, className = '' }: { rows: BeachRow[]; className?: string }) {
  if (rows.length === 0) return null
  return (
    <Card className={`!p-3 sm:!p-4 mt-3 ${className}`}>
      <p className="text-sm font-bold flex items-center gap-2">
        <TreePalm size={16} className="text-accent shrink-0" /> On the beach
      </p>
      <p className="tiny muted mt-0.5 mb-2">Para entrar al ranking hay que jugar al menos un partido y estar entre el 80% que más jugó.</p>
      <ul className="flex flex-wrap gap-1.5">
        {rows.map((r) => (
          <li key={r.id} className={`tiny rounded-full px-2.5 py-1 ${r.played ? 'bg-soft' : 'border border-line muted'}`}>
            {r.name}
            {r.played ? ` · ${r.played === 1 ? '1 partido' : `${r.played} partidos`}` : ''}
          </li>
        ))}
      </ul>
    </Card>
  )
}
