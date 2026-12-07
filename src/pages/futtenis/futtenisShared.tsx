// Piezas compartidas de Fútbol tenis: partidos, pestañas y nombres de equipo.
import { NavLink } from 'react-router-dom'
import { useCollection } from '../../data/hooks'
import { P } from '../../data/paths'
import type { FutTenisMatch } from '../../data/types'
import { teamOf, type Team } from '../../domain/futtenis'
import type { FmoPlayers } from '../fmo/fmoShared'

export const FT = '/futbol-tenis'

export function useFutTenisMatches() {
  return useCollection<FutTenisMatch>(P.futtenisMatches)
}

const TABS = [
  { to: FT, label: 'Partidos', end: true },
  { to: `${FT}/ranking`, label: 'Ranking' },
]

export function FutTenisTabs() {
  return (
    <nav className="flex gap-1 overflow-x-auto pb-2 mb-4 -mx-1 px-1" aria-label="Secciones de Fútbol tenis">
      {TABS.map((t) => (
        <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => `nav-link whitespace-nowrap ${isActive ? 'active' : ''}`}>
          {t.label}
        </NavLink>
      ))}
    </nav>
  )
}

export function teamName(m: FutTenisMatch, side: Team, players: FmoPlayers): string {
  const ids = teamOf(m, side)
  return ids.length ? ids.map(players.nameOf).join(' / ') : side === 'A' ? 'Equipo 1' : 'Equipo 2'
}
