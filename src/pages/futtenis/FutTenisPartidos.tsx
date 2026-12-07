// Fútbol tenis · Partidos: historial y armado de un partido nuevo (pedido de Agus, 7/12/2026).
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FUTTENIS, formatoLabel, tamanoLabel } from '../../content/futtenis'
import { useSession } from '../../data/DataContext'
import { errorText } from '../../data/actions'
import { P } from '../../data/paths'
import type { FutTenisMatch } from '../../data/types'
import { fmtDayLong } from '../../domain/format'
import { futtenisPoints, playersOf, setsText, tally, winnerOf } from '../../domain/futtenis'
import { Button, Card, Empty, Loading, PageHeader, Pill, Section } from '../../ui/components'
import { useToast } from '../../ui/toast'
import { useFmoPlayers } from '../fmo/fmoShared'
import { FT, FutTenisTabs, teamName, useFutTenisMatches } from './futtenisShared'

export function FutTenisPartidos() {
  const { db, memberId, isMember } = useSession()
  const toast = useToast()
  const navigate = useNavigate()
  const { rows, loading } = useFutTenisMatches()
  const players = useFmoPlayers()
  const [busy, setBusy] = useState(false)
  const p = FUTTENIS.puntos

  async function create() {
    if (!memberId) return
    setBusy(true)
    try {
      const id = db.newId()
      const now = Date.now()
      const size = FUTTENIS.tamanoDefault
      const m: FutTenisMatch = {
        id,
        playedAt: now,
        teamSize: size,
        bestOf: FUTTENIS.formatoDefault,
        setPoints: FUTTENIS.puntosSetDefault,
        teamA: Array(size).fill(''),
        teamB: Array(size).fill(''),
        sets: [{ a: 0, b: 0 }],
        status: 'DRAFT',
        notes: '',
        createdBy: memberId,
        updatedBy: memberId,
        createdAt: now,
        updatedAt: now,
        revision: 1,
      }
      await db.setDoc(P.futtenisMatch(id), m)
      navigate(`${FT}/partido/${id}`)
    } catch (e) {
      toast.error(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  if (loading || players.loading) return <Loading />
  const drafts = rows.filter((m) => m.status === 'DRAFT').sort((a, b) => b.updatedAt - a.updatedAt)
  const played = rows.filter((m) => m.status === 'PLAYED').sort((a, b) => b.playedAt - a.playedAt)

  return (
    <div>
      <PageHeader
        eyebrow="Fútbol tenis"
        title="Partidos"
        intro={`Armá los equipos, elegí los sets y a cuántos puntos, cargá el resultado y guardá. Cada uno del equipo que gana suma ${p[1]} puntos a 1 set, ${p[3]} al mejor de 3 y ${p[5]} al mejor de 5.`}
        actions={
          isMember ? (
            <Button variant="gold" onClick={() => void create()} loading={busy}>
              Nuevo partido
            </Button>
          ) : null
        }
      />
      <FutTenisTabs />

      {isMember && drafts.length ? (
        <Section title="Armados, sin jugar" className="mt-0">
          <div className="grid sm:grid-cols-2 gap-3">
            {drafts.map((m) => (
              <Card key={m.id}>
                <div className="flex justify-between items-center gap-2">
                  <p className="font-bold truncate">
                    {teamName(m, 'A', players)} vs {teamName(m, 'B', players)}
                  </p>
                  <Pill tone="warn">Sin jugar</Pill>
                </div>
                <p className="small muted mt-1">
                  {playersOf(m).length} de {m.teamSize * 2} · {tamanoLabel(m.teamSize)} · {formatoLabel(m.bestOf)} a {m.setPoints}
                </p>
                <Link to={`${FT}/partido/${m.id}`} className="btn btn-sm mt-3">
                  Seguir armando
                </Link>
              </Card>
            ))}
          </div>
        </Section>
      ) : null}

      <Section title="Historial">
        {played.length === 0 ? (
          <Empty title="Todavía no hay partidos jugados" text="Cuando guarden el primero, queda acá con el resultado y los sets." />
        ) : (
          <div className="grid gap-3">
            {played.map((m) => {
              const t = tally(m)
              const w = winnerOf(m)
              return (
                <Card key={m.id}>
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <p className="tiny muted">
                      {fmtDayLong(m.playedAt)} · {tamanoLabel(m.teamSize)} · {formatoLabel(m.bestOf)} a {m.setPoints}
                    </p>
                    <Link to={`${FT}/partido/${m.id}`} className="text-link">
                      {isMember ? 'Ver o editar' : 'Ver'}
                    </Link>
                  </div>
                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 mt-2">
                    <p className={`text-right font-bold ${w === 'A' ? '' : 'muted'}`}>{teamName(m, 'A', players)}</p>
                    {m.resultOnly ? (
                      <p className="font-extrabold text-center">{w === 'A' ? '← Ganó' : w === 'B' ? 'Ganó →' : '—'}</p>
                    ) : (
                      <p className="text-3xl font-extrabold tracking-tight tabular-nums">
                        {t.a} – {t.b}
                      </p>
                    )}
                    <p className={`font-bold ${w === 'B' ? '' : 'muted'}`}>{teamName(m, 'B', players)}</p>
                  </div>
                  <p className="small muted text-center mt-2">
                    {setsText(m)}
                    {w ? ` · +${futtenisPoints(m)} c/u` : ''}
                  </p>
                </Card>
              )
            })}
          </div>
        )}
      </Section>
    </div>
  )
}
