// Fútbol tenis · Un partido (pedido de Agus, 7/12/2026). Cualquiera de la banda elige al armarlo cuántos juegan por
// equipo (2, 3 o 4), a cuántos puntos es cada set y cuántos sets se juegan; después carga el resultado.
import { Plus, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { FUTTENIS, formatoLabel, tamanoLabel } from '../../content/futtenis'
import { useSession } from '../../data/DataContext'
import { errorText } from '../../data/actions'
import { useDoc } from '../../data/hooks'
import { P } from '../../data/paths'
import type { FutTenisMatch } from '../../data/types'
import { fmtDayLong, localToMs, msToLocalParts } from '../../domain/format'
import { futtenisPoints, resizeTeam, setsToWin, tally, validateMatch, winnerOf, type Team } from '../../domain/futtenis'
import { Button, Card, ConfirmDialog, Field, Input, Loading, LoginPrompt, Notice, Pill, Segmented } from '../../ui/components'
import { useToast } from '../../ui/toast'
import { useFmoPlayers } from '../fmo/fmoShared'
import { PlayerPicker } from '../truco/trucoShared'
import { FT, teamName } from './futtenisShared'

export function FutTenisPartido() {
  const { id } = useParams()
  const { db, memberId, isMember } = useSession()
  const toast = useToast()
  const navigate = useNavigate()
  const remote = useDoc<FutTenisMatch>(id ? P.futtenisMatch(id) : null)
  const players = useFmoPlayers()
  const [m, setM] = useState<FutTenisMatch | null>(null)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  useEffect(() => {
    if (remote.data && !dirty) setM(remote.data)
  }, [remote.data, dirty])

  if (remote.loading || players.loading) return <Loading />
  if (!m) return <Notice tone="warn">Ese partido no existe (capaz lo borraron). <Link className="underline" to={FT}>Volver a Partidos</Link></Notice>

  const t = tally(m)
  const winner = winnerOf(m)
  const validation = validateMatch(m)
  const pts = futtenisPoints(m)
  const title = (
    <>
      {teamName(m, 'A', players)} {m.resultOnly ? <span className="muted">vs</span> : <span className="tabular-nums text-accent">{t.a} – {t.b}</span>} {teamName(m, 'B', players)}
    </>
  )

  function change(patch: Partial<FutTenisMatch>) {
    setDirty(true)
    setM((cur) => (cur ? { ...cur, ...patch } : cur))
  }

  function setResultOnly(on: boolean) {
    setDirty(true)
    setM((cur) => {
      if (!cur) return cur
      const next: FutTenisMatch = { ...cur, resultOnly: on }
      delete next.winner
      return next
    })
  }

  function setPlayer(side: Team, i: number, pid: string) {
    if (!m) return
    const team = [...(side === 'A' ? m.teamA : m.teamB)]
    team[i] = pid
    change(side === 'A' ? { teamA: team } : { teamB: team })
  }

  function setSet(i: number, side: 'a' | 'b', value: string) {
    const v = Math.max(0, Math.min(99, Math.floor(Number(value) || 0)))
    change({ sets: m!.sets.map((s, j) => (j === i ? { ...s, [side]: v } : s)) })
  }

  async function save(status: FutTenisMatch['status']) {
    if (!memberId || !m) return
    if (status === 'PLAYED' && validation) {
      toast.error(validation)
      return
    }
    setBusy(true)
    try {
      const next: FutTenisMatch = { ...m, status, updatedBy: memberId, updatedAt: Date.now(), revision: (m.revision ?? 0) + 1 }
      await db.setDoc(P.futtenisMatch(m.id), next)
      setM(next)
      setDirty(false)
      toast.ok(status === 'PLAYED' ? 'Partido guardado. Ya cuenta para el ranking.' : 'Armado guardado')
    } catch (e) {
      toast.error(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  const result = winner ? (
    <Notice tone="ok">
      Gana <b>{teamName(m, winner, players)}</b>
      {m.resultOnly ? ' (sin sets cargados)' : ` ${winner === 'A' ? `${t.a}–${t.b}` : `${t.b}–${t.a}`}`}: suma {pts} {pts === 1 ? 'punto' : 'puntos'} cada uno.
    </Notice>
  ) : null
  const meta = `${tamanoLabel(m.teamSize)} · ${formatoLabel(m.bestOf)} · sets a ${m.setPoints}`

  if (!isMember) {
    return (
      <div>
        <Link to={FT} className="back-link">
          ← Partidos
        </Link>
        <h1 className="h2 mt-1 mb-1">{title}</h1>
        <p className="small muted mb-4">
          {m.status === 'PLAYED' ? fmtDayLong(m.playedAt) : 'Todavía no se jugó'} · {meta}
        </p>
        <Card>
          <SetsTable m={m} players={players} />
          {result ? <div className="mt-3">{result}</div> : null}
        </Card>
        <div className="mt-4">
          <LoginPrompt text="Entrá para armar o editar partidos." />
        </div>
      </div>
    )
  }

  const taken = [...m.teamA, ...m.teamB].filter(Boolean)
  return (
    <div>
      <div className="flex items-start justify-between gap-3 flex-wrap mb-4">
        <div className="min-w-0">
          <Link to={FT} className="back-link">
            ← Partidos
          </Link>
          <h1 className="h2 mt-1">{title}</h1>
          <p className="small muted">{meta}</p>
        </div>
        <span className="flex items-center gap-2">
          {m.status === 'PLAYED' ? <Pill tone="ok">Jugado</Pill> : <Pill tone="warn">Sin jugar</Pill>}
          {dirty ? <Pill tone="danger">Cambios sin guardar</Pill> : null}
        </span>
      </div>

      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <div className="grid gap-4">
          <Card>
            <p className="h3 mb-3">Cómo se juega</p>
            <p className="label">Jugadores por equipo</p>
            <Segmented
              ariaLabel="Jugadores por equipo"
              value={String(m.teamSize) as '2' | '3' | '4'}
              onChange={(v) => {
                const size = Number(v) as FutTenisMatch['teamSize']
                change({ teamSize: size, teamA: resizeTeam(m.teamA, size), teamB: resizeTeam(m.teamB, size) })
              }}
              options={FUTTENIS.tamanos.map((n) => ({ value: String(n) as '2' | '3' | '4', label: tamanoLabel(n) }))}
            />
            <div className="grid grid-cols-2 gap-3 mt-3">
              <Field label="Puntos para ganar el set" id="ft-setpoints">
                <Input
                  id="ft-setpoints"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={99}
                  value={m.setPoints || ''}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => change({ setPoints: Math.max(0, Math.min(99, Math.floor(Number(e.target.value) || 0))) })}
                />
              </Field>
              <Field label="Sets" id="ft-format">
                <select
                  id="ft-format"
                  className="input"
                  value={m.bestOf}
                  onChange={(e) => {
                    const bestOf = Number(e.target.value) as FutTenisMatch['bestOf']
                    change({ bestOf, sets: m.sets.slice(0, bestOf) })
                  }}
                >
                  {FUTTENIS.formatos.map((n) => (
                    <option key={n} value={n}>
                      {formatoLabel(n)} · {FUTTENIS.puntos[n]} pts
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Día que se jugó" id="ft-date">
              <Input id="ft-date" type="date" value={msToLocalParts(m.playedAt).date} onChange={(e) => change({ playedAt: localToMs(e.target.value, '19:00') ?? m.playedAt })} />
            </Field>
          </Card>

          <Card>
            <p className="h3 mb-3">Equipos</p>
            <div className="grid sm:grid-cols-2 gap-4">
              {(['A', 'B'] as const).map((side) => (
                <div key={side}>
                  <p className="label">{side === 'A' ? 'Equipo 1' : 'Equipo 2'}</p>
                  <div className="grid gap-2">
                    {(side === 'A' ? m.teamA : m.teamB).map((pid, i) => (
                      <PlayerPicker key={i} value={pid} onChange={(v) => setPlayer(side, i, v)} players={players} exclude={taken} label={`${side === 'A' ? 'Equipo 1' : 'Equipo 2'}, jugador ${i + 1}`} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div className="grid gap-4">
          <Card>
            <p className="h3 mb-2">Resultado</p>
            <Segmented
              ariaLabel="Cómo se carga el resultado"
              value={m.resultOnly ? 'winner' : 'sets'}
              onChange={(v) => setResultOnly(v === 'winner')}
              options={[
                { value: 'sets', label: 'Con los sets' },
                { value: 'winner', label: 'Sólo sé quién ganó' },
              ]}
            />
            {m.resultOnly ? (
              <div className="mt-3">
                <p className="small mb-2">¿Qué equipo ganó?</p>
                <div className="grid gap-2">
                  {(['A', 'B'] as const).map((side) => (
                    <button key={side} type="button" aria-pressed={m.winner === side} onClick={() => change({ winner: side })} className={`btn justify-start ${m.winner === side ? 'btn-gold' : 'btn-line'}`}>
                      {teamName(m, side, players)}
                    </button>
                  ))}
                </div>
                <p className="tiny muted mt-2">Suma los puntos del formato elegido ({formatoLabel(m.bestOf)}), pero no cuenta sets ni tantos.</p>
                {result ? <div className="mt-3">{result}</div> : null}
              </div>
            ) : (
              <div className="mt-3">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <p className="small font-semibold">Sets</p>
                  <span className="tiny muted">{m.bestOf === 1 ? `Gana el set, a ${m.setPoints}` : `Gana el primero en ganar ${setsToWin(m.bestOf)}, a ${m.setPoints}`}</span>
                </div>
                <div className="grid grid-cols-[3.5rem_1fr_auto_1fr_2.5rem] items-center gap-2 tiny muted py-1">
                  <span />
                  <span className="text-center truncate">{teamName(m, 'A', players)}</span>
                  <span />
                  <span className="text-center truncate">{teamName(m, 'B', players)}</span>
                  <span />
                </div>
                {m.sets.map((s, i) => (
                  <div key={i} className="grid grid-cols-[3.5rem_1fr_auto_1fr_2.5rem] items-center gap-2 py-1.5 border-t border-line">
                    <span className="small font-semibold">Set {i + 1}</span>
                    <input className="input text-center tabular-nums" type="number" inputMode="numeric" min={0} max={99} value={s.a} onFocus={(e) => e.target.select()} onChange={(e) => setSet(i, 'a', e.target.value)} aria-label={`Set ${i + 1}, puntos de ${teamName(m, 'A', players)}`} />
                    <span className="muted">–</span>
                    <input className="input text-center tabular-nums" type="number" inputMode="numeric" min={0} max={99} value={s.b} onFocus={(e) => e.target.select()} onChange={(e) => setSet(i, 'b', e.target.value)} aria-label={`Set ${i + 1}, puntos de ${teamName(m, 'B', players)}`} />
                    {i === m.sets.length - 1 ? (
                      <button type="button" className="btn btn-line btn-sm px-2" aria-label={`Borrar set ${i + 1}`} onClick={() => change({ sets: m.sets.slice(0, -1) })}>
                        <X size={14} />
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                ))}
                <Button size="sm" variant="line" className="mt-2" disabled={m.sets.length >= m.bestOf || !!winner} onClick={() => change({ sets: [...m.sets, { a: 0, b: 0 }] })}>
                  <Plus size={14} /> {m.sets.length ? 'Agregar set' : 'Cargar el primer set'}
                </Button>
                <div className="mt-3">{result ?? (m.sets.length ? <p className="tiny muted">{validation}</p> : null)}</div>
              </div>
            )}
          </Card>

          <div className="sticky bottom-[calc(76px+env(safe-area-inset-bottom))] md:static z-10 flex gap-2 flex-wrap items-center rounded-xl border border-line bg-card p-2 shadow-lg md:border-0 md:bg-transparent md:p-0 md:shadow-none">
            <Button variant="gold" onClick={() => void save('PLAYED')} loading={busy}>
              {m.status === 'PLAYED' ? 'Guardar cambios' : 'Guardar partido'}
            </Button>
            {m.status !== 'PLAYED' ? (
              <Button variant="line" onClick={() => void save('DRAFT')} loading={busy}>
                Guardar armado
              </Button>
            ) : null}
            <Button variant="line" onClick={() => setDeleteOpen(true)} aria-label="Eliminar partido">
              <Trash2 size={16} /> Eliminar
            </Button>
          </div>
          <p className="tiny muted">"Guardar partido" lo deja en el historial y suma al ranking. Se puede editar después.</p>
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Eliminar partido"
        text="Se borra el partido y deja de contar en el ranking."
        danger
        confirmLabel="Eliminar"
        onConfirm={async () => {
          try {
            await db.deleteDoc(P.futtenisMatch(m.id))
            navigate(FT)
          } catch (e) {
            toast.error(errorText(e))
          }
        }}
      />
    </div>
  )
}

function SetsTable({ m, players }: { m: FutTenisMatch; players: ReturnType<typeof useFmoPlayers> }) {
  if (m.resultOnly) return <p className="small muted">Se cargó sólo quién ganó, sin los sets.</p>
  if (!m.sets.length) return <p className="small muted">Sin sets cargados.</p>
  return (
    <div>
      {(['A', 'B'] as const).map((side) => (
        <div key={side} className="flex items-center justify-between gap-3 py-2 border-b border-line last:border-0">
          <span className={`small truncate ${winnerOf(m) === side ? 'font-bold' : ''}`}>{teamName(m, side, players)}</span>
          <span className="flex gap-3 tabular-nums font-bold">
            {m.sets.map((s, i) => (
              <span key={i} className={(side === 'A' ? s.a > s.b : s.b > s.a) ? '' : 'muted'}>
                {side === 'A' ? s.a : s.b}
              </span>
            ))}
          </span>
        </div>
      ))}
    </div>
  )
}
