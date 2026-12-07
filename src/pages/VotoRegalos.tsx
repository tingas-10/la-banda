// Mejor y peor regalo del amigo invisible: se vota en vivo en la comida, mientras se abren los regalos
// (pedido de Agus, 4/12/2026). Abre sola a la hora programada y la cierran Agus o el presidente (desde el 7/12) con el
// último regalo. Mientras se vota,
// la banda ve sólo quiénes ya votaron. Al cerrar, todos ven los resultados y los ganadores de los premios.
// Cada opción es quien hizo el regalo ("El regalo de Pato"); se puede votar el regalo propio.
import { Eye, EyeOff, Lock, ThumbsDown, ThumbsUp, Trophy } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useSession } from '../data/DataContext'
import { errorText } from '../data/actions'
import { closeGiftVote, giftVotePhase, publishGiftVote, scheduleGiftVote, voteGift } from '../data/giftVote'
import { useCollection, useDoc, useEdition, useMembers, useNow } from '../data/hooks'
import { P } from '../data/paths'
import type { Award, Edition, GiftCampaign, GiftVote, GiftVoteBallot, GiftVoteTally } from '../data/types'
import { fmtDayLong, fmtTime, localToMs, msToLocalParts } from '../domain/format'
import { tallyGiftVote } from '../domain/giftVote'
import { Button, Card, ConfirmDialog, Field, Input, Loading, LoginPrompt, MemberAvatar, Notice, PageHeader, Progress } from '../ui/components'
import { useToast } from '../ui/toast'
import { AwardWinners } from './Premios'

export function VotoRegalos() {
  const { db, slug, memberId, isMember, isAgus, isPresident } = useSession()
  const canControl = isAgus || isPresident
  const toast = useToast()
  const now = useNow(15000)
  const { data: edition, loading } = useEdition()
  const members = useMembers()
  const gift = useDoc<GiftCampaign>(P.gift(slug))
  const vote = useDoc<GiftVote>(P.giftVote(slug))
  const phase = giftVotePhase(vote.data, now)
  const { rows: voters } = useCollection<{ at: number }>(phase === 'none' ? null : P.giftVoteVoters(slug))
  const mine = useDoc<GiftVoteBallot>(isMember && memberId && phase !== 'none' ? P.giftVoteBallot(slug, memberId) : null)
  const { rows: awards } = useCollection<Award>(phase === 'closed' ? P.awards(slug) : null)
  const [busy, setBusy] = useState<string | null>(null)

  if (loading || !edition || vote.loading) return <Loading />
  const v = vote.data
  const roster = gift.data?.roster ?? []
  const options = [...roster].sort((a, b) => members.aliasOf(a).localeCompare(members.aliasOf(b), 'es'))
  const of = (k: string) => (k === memberId ? 'tu regalo' : `el regalo de ${members.aliasOf(k)}`)

  async function pick(list: 'best' | 'worst', k: string) {
    if (!memberId) return
    setBusy(list)
    try {
      await voteGift(db, slug, memberId, list, k)
      toast.ok('Tu voto quedó guardado')
    } catch (e) {
      toast.error('No se guardó: ' + errorText(e))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow={edition.title}
        title="Mejor y peor regalo"
        intro="Se vota en vivo en la comida, mientras se abren los regalos. Con el último regalo se cierra la votación y ahí se ven los resultados y los ganadores de los premios."
      />

      {phase === 'none' ? <Notice>Se vota en vivo en la comida, mientras se abren los regalos.</Notice> : null}

      {phase === 'scheduled' && v ? (
        <Card className="mb-4 text-center">
          <p className="eyebrow">Abre</p>
          <p className="h2 mt-1">
            {fmtDayLong(v.openAt)} · {fmtTime(v.openAt)} h
          </p>
          <p className="small muted mt-1">Ese día entrás acá y votás desde el celular.</p>
        </Card>
      ) : null}

      {phase === 'open' ? (
        <>
          <Card className="mb-4">
            <div className="flex items-center justify-between gap-3 mb-2">
              <span className="tour-live">En vivo</span>
              <p className="small font-semibold">
                {voters.length} de {roster.length} ya votaron
              </p>
            </div>
            <Progress value={voters.length} max={Math.max(1, roster.length)} />
            {voters.length ? (
              <div className="flex flex-wrap gap-1 mt-3" aria-label="Ya votaron">
                {voters.map((x) => (
                  <span key={x.id} title={members.aliasOf(x.id)}>
                    <MemberAvatar id={x.id} size={26} />
                  </span>
                ))}
              </div>
            ) : null}
            <p className="tiny muted mt-3">Nadie ve los votos. Podés cambiar el tuyo hasta que se cierre.</p>
          </Card>
          {/* A Agus el botón de cerrar le queda arriba, sin bajar por las dos listas */}
          {canControl ? <GiftVoteControls edition={edition} vote={v} phase={phase} voters={voters.length} className="mb-4" /> : null}
          {!isMember ? (
            <div className="mb-4">
              <LoginPrompt text="Entrá para votar." />
            </div>
          ) : (
            <>
              <VoteList
                title="Mejor regalo"
                icon={<ThumbsUp size={20} />}
                options={options}
                me={memberId}
                chosen={mine.data?.best ?? null}
                disabled={busy === 'best'}
                onPick={(k) => void pick('best', k)}
                of={of}
              />
              <VoteList
                title="Peor regalo"
                icon={<ThumbsDown size={20} />}
                options={options}
                me={memberId}
                chosen={mine.data?.worst ?? null}
                disabled={busy === 'worst'}
                onPick={(k) => void pick('worst', k)}
                of={of}
              />
            </>
          )}
        </>
      ) : null}

      {phase === 'closed' && v ? (
        v.results ? (
          <>
            <div className="grid md:grid-cols-2 gap-4 mb-4">
              <TallyCard title="Mejor regalo" icon={<ThumbsUp size={20} />} tally={v.results.best} />
              <TallyCard title="Peor regalo" icon={<ThumbsDown size={20} />} tally={v.results.worst} />
            </div>
            <p className="tiny muted mb-6 text-center">
              {v.results.voters === 1 ? 'Votó una persona' : `Votaron ${v.results.voters}`}. Cada regalo lleva el nombre de quien lo hizo.
            </p>
            {edition.awardsRevealedAt ? (
              <>
                <p className="h2 flex items-center gap-2 mb-3">
                  <Trophy size={22} className="text-accent" /> Ganadores de los premios
                </p>
                <AwardWinners awards={awards} year={edition.year} />
                <Link to={`/e/${slug}/premios`} className="text-link mt-2">
                  Ir a Premios
                </Link>
              </>
            ) : null}
          </>
        ) : (
          <Notice>Cerró la votación. En un rato aparecen los resultados.</Notice>
        )
      ) : null}

      {canControl && phase !== 'open' ? <GiftVoteControls edition={edition} vote={v} phase={phase} voters={voters.length} className="mt-6" /> : null}
    </div>
  )
}

function VoteList({
  title,
  icon,
  options,
  me,
  chosen,
  disabled,
  onPick,
  of,
}: {
  title: string
  icon: ReactNode
  options: string[]
  me: string | null
  chosen: string | null
  disabled: boolean
  onPick: (k: string) => void
  of: (k: string) => string
}) {
  const members = useMembers()
  return (
    <Card className="mb-4">
      <p className="h3 flex items-center gap-2">
        <span className="text-accent">{icon}</span> {title}
      </p>
      <p className="tiny muted mb-3">Elegí quién hizo el regalo.</p>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={title}>
        {options.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={chosen === k} className="choice !gap-2 !px-2.5 !py-2" disabled={disabled} onClick={() => onPick(k)}>
            <MemberAvatar id={k} size={28} />
            <span className="min-w-0 leading-tight">
              <span className="block text-[12px] muted font-normal">{k === me ? 'Tu regalo' : 'El regalo de'}</span>
              <span className="block truncate">{members.aliasOf(k)}</span>
            </span>
          </button>
        ))}
      </div>
      <p className="tiny mt-3" aria-live="polite">
        {chosen ? <span className="text-ok font-semibold">✓ Elegiste {of(chosen)}.</span> : <span className="muted">Todavía no elegiste.</span>}
      </p>
    </Card>
  )
}

function TallyCard({ title, icon, tally }: { title: string; icon: ReactNode; tally: GiftVoteTally }) {
  const members = useMembers()
  const rows = Object.entries(tally.counts).sort((a, b) => b[1] - a[1] || members.aliasOf(a[0]).localeCompare(members.aliasOf(b[0]), 'es'))
  const votes = (n: number) => (n === 1 ? '1 voto' : `${n} votos`)
  return (
    <Card className="text-center">
      <p className="eyebrow flex items-center justify-center gap-1.5">
        {icon} {title}
      </p>
      {tally.winners.length === 0 ? (
        <p className="h3 mt-3 muted">Nadie votó</p>
      ) : (
        <>
          {tally.winners.length > 1 ? <p className="small font-semibold mt-2">Empate</p> : null}
          <div className="flex flex-wrap justify-center gap-4 mt-3">
            {tally.winners.map((w) => (
              <div key={w} className="flex flex-col items-center gap-1.5 pop-in">
                <MemberAvatar id={w} size={64} />
                <p className="h3 leading-tight">
                  <span className="block small muted font-normal">El regalo de</span>
                  {members.aliasOf(w)}
                </p>
              </div>
            ))}
          </div>
          <p className="small muted mt-2">
            {votes(tally.counts[tally.winners[0]] ?? 0)}
            {tally.winners.length > 1 ? ' cada uno' : ''}
          </p>
        </>
      )}
      {rows.length > 1 ? (
        <details className="mt-3 text-left">
          <summary className="small font-semibold cursor-pointer min-h-[40px] flex items-center justify-center">Todos los votos</summary>
          <ul className="small mt-1">
            {rows.map(([k, n]) => (
              <li key={k} className="flex items-center justify-between gap-3 py-1.5 border-b border-line last:border-0">
                <span className="flex items-center gap-2 min-w-0">
                  <MemberAvatar id={k} size={24} />
                  <span className="truncate">El regalo de {members.aliasOf(k)}</span>
                </span>
                <span className="font-semibold shrink-0">{votes(n)}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </Card>
  )
}

/** Agus y el presidente (desde el 7/12/2026): programan la hora, abren antes si hace falta, ven cómo va y cierran.
 *  `plain`: sin tarjeta ni título (para el panel del presidente, que ya lo pone en su caja). */
export function GiftVoteControls({ edition, vote, phase, voters, className = '', plain = false }: { edition: Edition; vote: GiftVote | null; phase: ReturnType<typeof giftVotePhase>; voters: number; className?: string; plain?: boolean }) {
  const { db, slug, memberId, isAgus } = useSession()
  const members = useMembers()
  const gift = useDoc<GiftCampaign>(P.gift(slug))
  const [peek, setPeek] = useState(false)
  const { rows: ballots } = useCollection<GiftVoteBallot>(peek && phase === 'open' ? P.giftVoteBallots(slug) : null)
  const live = tallyGiftVote(ballots, gift.data?.roster ?? [])
  // Todos los regalos con sus votos, no sólo el que va ganando (pedido de Agus, 7/12/2026)
  const roster = gift.data?.roster ?? []
  const byVotes = (c: Record<string, number>) => {
    const n = (k: string) => c[k] ?? 0
    const alpha = (x: string, y: string) => members.aliasOf(x).localeCompare(members.aliasOf(y), 'es')
    return { withVotes: roster.filter((k) => n(k) > 0).sort((x, y) => n(y) - n(x) || alpha(x, y)), zero: roster.filter((k) => n(k) === 0).sort(alpha), n }
  }
  const allVotes = (title: string, icon: ReactNode, c: Record<string, number>) => {
    const { withVotes, zero, n } = byVotes(c)
    return (
      <div className="py-1">
        <p className="font-semibold flex items-center gap-1.5">
          {icon} {title}
        </p>
        {withVotes.length === 0 ? (
          <p className="muted">Nadie todavía</p>
        ) : (
          <ol>
            {withVotes.map((k) => (
              <li key={k} className="flex items-center justify-between gap-3 py-0.5">
                <span className="truncate">
                  <span className="muted tabular-nums">{1 + withVotes.filter((x) => n(x) > n(k)).length}.</span> El regalo de {members.aliasOf(k)}
                </span>
                <span className="font-semibold tabular-nums shrink-0">{n(k) === 1 ? '1 voto' : `${n(k)} votos`}</span>
              </li>
            ))}
          </ol>
        )}
        {zero.length ? <p className="tiny muted">Sin votos: {zero.map(members.aliasOf).join(', ')}</p> : null}
      </div>
    )
  }
  const toast = useToast()
  // Por defecto, el día de la comida a las 13 h (pedido de Agus, 4/12/2026)
  const initial = vote ? msToLocalParts(vote.openAt) : { date: msToLocalParts(edition.date.startsAt ?? Date.now()).date, time: '13:00' }
  const [date, setDate] = useState(initial.date)
  const [time, setTime] = useState(initial.time)
  const [editing, setEditing] = useState(phase === 'none')
  const [closing, setClosing] = useState(false)
  const [busy, setBusy] = useState(false)

  async function run(fn: () => Promise<void>, ok: string): Promise<boolean> {
    setBusy(true)
    try {
      await fn()
      toast.ok(ok)
      return true
    } catch (e) {
      toast.error(errorText(e))
      return false
    } finally {
      setBusy(false)
    }
  }

  return (
    <Wrap plain={plain} className={className}>
      {plain ? null : (
        <p className="h3 flex items-center gap-2 mb-1">
          <Lock size={18} className="text-accent" /> Sólo vos y {isAgus ? 'el presidente' : 'Agus'}
        </p>
      )}
      {phase === 'none' || phase === 'scheduled' ? (
        <>
          <p className="small muted mb-3">
            {phase === 'scheduled' && vote ? `Abre sola el ${fmtDayLong(vote.openAt).toLowerCase()} a las ${fmtTime(vote.openAt)} h. Se cierra con el último regalo.` : 'Elegí cuándo abre. Se abre sola a esa hora y se cierra con el último regalo.'}
          </p>
          {editing ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Día" id="gv-date">
                  <Input id="gv-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                </Field>
                <Field label="Hora" id="gv-time">
                  <Input id="gv-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
                </Field>
              </div>
              <Button
                variant="gold"
                className="w-full sm:w-auto"
                loading={busy}
                disabled={!date || !time}
                onClick={async () => {
                  const ok = await run(() => scheduleGiftVote(db, slug, memberId!, localToMs(date, time)), 'Listo, la votación quedó programada')
                  if (ok) setEditing(false)
                }}
              >
                {phase === 'none' ? 'Programar la votación' : 'Guardar la hora'}
              </Button>
            </>
          ) : (
            <div className="flex gap-2 flex-wrap">
              <Button variant="line" onClick={() => setEditing(true)}>
                Cambiar la hora
              </Button>
              <Button variant="line" loading={busy} onClick={() => void run(() => scheduleGiftVote(db, slug, memberId!, Date.now()), 'La votación está abierta')}>
                Abrir ahora
              </Button>
            </div>
          )}
        </>
      ) : phase === 'open' ? (
        <>
          <p className="small muted mb-3">Cuando se abra el último regalo, cerrá la votación. Ahí toda la banda ve los resultados y los ganadores de los premios.</p>
          {peek ? (
            <div className="rounded-xl border border-[var(--border)] px-3 py-2 mb-3 small">
              {allVotes('Mejor regalo', <ThumbsUp size={14} />, live.best.counts)}
              {allVotes('Peor regalo', <ThumbsDown size={14} />, live.worst.counts)}
              <p className="muted">{live.voters === 1 ? 'Votó una persona' : `Votaron ${live.voters}`}. Esto lo ven sólo Agus y el presidente.</p>
            </div>
          ) : null}
          <div className="flex gap-2 flex-wrap">
            <Button variant="gold" className="w-full sm:w-auto" onClick={() => setClosing(true)}>
              <Trophy size={16} /> Cerrar y mostrar los resultados
            </Button>
            <Button variant="line" onClick={() => setPeek((x) => !x)}>
              {peek ? <EyeOff size={16} /> : <Eye size={16} />} {peek ? 'Ocultar cómo va' : 'Ver cómo va'}
            </Button>
          </div>
        </>
      ) : vote && !vote.results ? (
        <>
          <p className="small muted mb-3">La votación cerró pero faltan publicar los resultados.</p>
          <Button variant="gold" loading={busy} onClick={() => void run(() => publishGiftVote(db, slug, memberId!), 'Resultados publicados')}>
            Publicar los resultados
          </Button>
        </>
      ) : edition.awardsRevealedAt ? (
        <p className="small muted">Cerraste la votación. La banda ya ve los resultados y los ganadores de los premios.</p>
      ) : (
        <>
          <p className="small muted mb-3">Faltan publicar los ganadores de los premios.</p>
          <Button variant="gold" loading={busy} onClick={() => void run(() => publishGiftVote(db, slug, memberId!), 'Ganadores publicados')}>
            Publicar los ganadores
          </Button>
        </>
      )}
      <ConfirmDialog
        open={closing}
        onClose={() => setClosing(false)}
        title="Cerrar la votación"
        text={`${voters === 1 ? 'Votó una persona' : `Votaron ${voters}`}. Se cierra la votación y toda la banda ve los resultados y los ganadores de los premios. No se puede deshacer.`}
        confirmLabel="Cerrar y mostrar"
        loading={busy}
        onConfirm={async () => {
          const ok = await run(() => closeGiftVote(db, slug, memberId!), 'Listo, ya se ven los resultados')
          if (ok) setClosing(false)
        }}
      />
    </Wrap>
  )
}

function Wrap({ plain, className, children }: { plain: boolean; className: string; children: ReactNode }) {
  return plain ? <div className={className}>{children}</div> : <Card className={`border-[var(--gold)] ${className}`}>{children}</Card>
}
