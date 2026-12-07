// Premios desde el panel del presidente (pedido de Agus, 7/12/2026: "que Facu pueda gestionar todo como un administrador").
// Cada categoría con su botón: abrir (la que él elija), cerrar y contar, abrir el ballotage o abrir de nuevo una que
// ya cerró. "Ver resultados" muestra cómo va cada votación en vivo y lo ya contado (sólo el presidente y Agus): a todos
// con sus votos, no sólo al ganador, y en los ballotages también la primera vuelta (pedido de Agus, 7/12/2026).
// "Votación en vivo": premio nuevo con nombre, apertura y cierre, que se abre solo a esa hora.
import { Eye, EyeOff, Plus, Trophy } from 'lucide-react'
import { useState } from 'react'
import { NOBODY, VAO_ACTIVO } from '../content/premios'
import { useSession } from '../data/DataContext'
import { errorText } from '../data/actions'
import { awardRulesOf, closeAwardNow, countAward, createLiveAward, liveCounts, needsCount, openAward } from '../data/awards'
import { useCollection, useDoc, useMembers, useNow } from '../data/hooks'
import { P } from '../data/paths'
import type { Award, Ballot, Edition, SealedResult } from '../data/types'
import { fmtDateTime, localToMs, msToLocalParts } from '../domain/format'
import { Button, ConfirmDialog, Field, Input, Modal, Notice, Textarea } from '../ui/components'
import { useToast } from '../ui/toast'
import { awardPhase, awardTitle } from './Premios'
import { AwardsEditor } from './PremiosConfig'

function useRun() {
  const toast = useToast()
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
  return { busy, run }
}

const votes = (n: number) => (n === 1 ? '1 voto' : `${n} votos`)

/** Lo ya contado, en una línea. */
function sealedText(s: SealedResult, aliasOf: (id: string) => string): string {
  const names = (ids: string[]) => ids.map(aliasOf).join(' y ')
  switch (s.outcome) {
    case 'WINNER':
      return `Ganó ${aliasOf(s.winner ?? '')} (${votes(s.counts[s.winner ?? ''] ?? 0)})`
    case 'TIE':
      return `Empate: ${names(s.tied ?? [])} (${votes(s.counts[(s.tied ?? [])[0]] ?? 0)} cada uno)`
    case 'DESERTED':
      return `Nadie lo merece (${votes(s.counts[NOBODY] ?? 0)})`
    case 'RUNOFF_REQUIRED':
      return `Va a ballotage entre ${names(s.finalists ?? [])}`
    default:
      return 'Sin votos'
  }
}

/** Todos con sus votos, de mayor a menor (los empatados comparten el puesto); los que no sacaron votos, en una línea. */
function VoteCounts({ title, counts, options, participation, electorate }: { title: string; counts: Record<string, number>; options: string[]; participation: number; electorate: number }) {
  const members = useMembers()
  const alias = members.aliasOf
  const all = Array.from(new Set([...options, ...Object.keys(counts)]))
  const n = (k: string) => counts[k] ?? 0
  const withVotes = all.filter((k) => n(k) > 0).sort((x, y) => n(y) - n(x) || alias(x).localeCompare(alias(y), 'es'))
  const zero = all.filter((k) => n(k) === 0).sort((x, y) => alias(x).localeCompare(alias(y), 'es'))
  return (
    <div className="mt-1.5 rounded-lg bg-soft/60 px-2.5 py-2">
      <p className="tiny font-semibold muted mb-1">
        {title} · {participation === 1 ? 'votó 1' : `votaron ${participation}`} de {electorate}
      </p>
      {withVotes.length === 0 ? (
        <p className="small muted">Todavía nadie votó</p>
      ) : (
        <ol className="small">
          {withVotes.map((k) => (
            <li key={k} className="flex items-center justify-between gap-3 py-0.5">
              <span className="truncate">
                <span className="muted tabular-nums">{1 + withVotes.filter((x) => n(x) > n(k)).length}.</span> {alias(k)}
              </span>
              <span className="font-semibold tabular-nums shrink-0">{votes(n(k))}</span>
            </li>
          ))}
        </ol>
      )}
      {zero.length ? <p className="tiny muted mt-1">Sin votos: {zero.map(alias).join(', ')}</p> : null}
    </div>
  )
}

const inPlay = (a: Award) => a.state === 'ROUND1_OPEN' || a.state === 'ROUND2_OPEN'

export function AwardsPanel({ edition, awards }: { edition: Edition; awards: Award[] }) {
  const { db, slug, memberId, isAgus } = useSession()
  const members = useMembers()
  const now = useNow(10000)
  const [show, setShow] = useState(false)
  const [creating, setCreating] = useState(false)
  const [countingAll, setCountingAll] = useState(false)
  const { busy, run } = useRun()
  const list = awards.filter((a) => a.enabled && a.state !== 'VOID' && (VAO_ACTIVO || a.eligibility !== 'VAO')).sort((a, b) => a.order - b.order)
  const electorate = members.active.filter((m) => m.participating).map((m) => m.id)
  const toCount = list.filter((a) => needsCount(a, now))
  const other = isAgus ? 'el presidente' : 'Agus'

  return (
    <div>
      <div className="grid grid-cols-2 gap-2 mb-2">
        <Button variant="gold" onClick={() => setCreating(true)}>
          <Plus size={16} /> Votación en vivo
        </Button>
        <Button variant="line" onClick={() => setShow((s) => !s)} aria-pressed={show}>
          {show ? <EyeOff size={16} /> : <Eye size={16} />} {show ? 'Ocultar resultados' : 'Ver resultados'}
        </Button>
      </div>
      <p className="tiny muted mb-3">
        {show
          ? edition.awardsRevealedAt
            ? 'Lo contado ya lo ve toda la banda.'
            : `Los resultados los ven sólo vos y ${other}. La banda los ve cuando se cierra la votación de mejor y peor regalo.`
          : 'Los resultados están ocultos para que no se vean sin querer.'}
      </p>

      {toCount.length > 1 ? (
        <Button variant="gold" className="w-full mb-3" loading={countingAll} onClick={() => {
          setCountingAll(true)
          void run(async () => {
            for (const a of toCount) await countAward(db, slug, memberId!, a, a.state === 'ROUND2_OPEN' ? 2 : 1)
          }, 'Votos contados').finally(() => setCountingAll(false))
        }}>
          <Trophy size={16} /> Contar las {toCount.length} que cerraron
        </Button>
      ) : null}

      <ul>
        {list.map((a) => (
          <AwardRow key={a.code} a={a} edition={edition} show={show} now={now} electorate={electorate} />
        ))}
      </ul>
      {list.length === 0 ? <p className="small muted py-2">No hay categorías.</p> : null}

      <details className="mt-3">
        <summary className="small font-semibold cursor-pointer min-h-[40px] flex items-center">Armar las categorías y las reglas</summary>
        <div className="mt-2">
          <AwardsEditor edition={edition} awards={list} all={awards} />
        </div>
      </details>

      {creating ? (
        <WindowModal
          title="Votación en vivo"
          withName
          busy={busy}
          onClose={() => setCreating(false)}
          onSave={async (w) => {
            const ok = await run(
              () => createLiveAward(db, slug, memberId!, awards, { label: w.label, description: w.description, anioSiguiente: false }, electorate, w.openAt, w.closeAt),
              'Listo, la votación está creada',
            )
            if (ok) setCreating(false)
          }}
        />
      ) : null}
    </div>
  )
}

function AwardRow({ a, edition, show, now, electorate }: { a: Award; edition: Edition; show: boolean; now: number; electorate: string[] }) {
  const { db, slug, memberId } = useSession()
  const members = useMembers()
  const { busy, run } = useRun()
  const [opening, setOpening] = useState(false)
  const [closing, setClosing] = useState(false)
  const playing = inPlay(a)
  const round = a.state === 'ROUND2_OPEN' ? 2 : 1
  const { phase, openAt, closeAt } = awardPhase(a, now)
  const { rows: ballots } = useCollection<Ballot>(show && a.state !== 'DRAFT' ? P.ballots(slug, a.code) : null)
  const sealed = useDoc<SealedResult>(show && (a.state === 'SEALED' || a.state === 'RUNOFF_READY') ? P.sealed(slug, a.code) : null)
  const title = awardTitle(a, edition.year)

  const status =
    a.state === 'DRAFT'
      ? 'Sin abrir'
      : playing && phase === 'scheduled'
        ? `${round === 2 ? 'Ballotage' : 'Votación'} programada: abre ${fmtDateTime(openAt)}`
        : playing && phase === 'open'
          ? `${round === 2 ? 'Ballotage abierto' : 'Abierta'} hasta ${fmtDateTime(closeAt)}`
          : playing
            ? 'Cerró: falta contar'
            : a.state === 'RUNOFF_READY'
              ? 'Va a ballotage: falta abrirlo'
              : a.result
                ? 'Contada · ya la ve la banda'
                : 'Contada'

  // Resultados: lo contado sale del resultado guardado; la otra vuelta y lo que sigue abierto, de las boletas.
  const rules = awardRulesOf(edition)
  const hasR2 = a.state === 'ROUND2_OPEN' || (a.state === 'SEALED' && !!a.round2)
  const roundView = (r: 1 | 2) => {
    const s = sealed.data && sealed.data.round === r && !(playing && round === r) ? sealed.data : null
    const live = s ? null : liveCounts(a, ballots, rules, r)
    return { counts: s ? s.counts : live!.counts, participation: s ? s.participation : live!.participation }
  }
  const options1 = [...a.candidates, ...(rules.allowNobody ? [NOBODY] : [])]
  const headline = show && sealed.data && !playing ? sealedText(sealed.data, members.aliasOf) : null

  const openLabel = a.state === 'DRAFT' ? 'Abrir' : a.state === 'RUNOFF_READY' || sealed.data?.outcome === 'RUNOFF_REQUIRED' ? 'Abrir ballotage' : 'Abrir de nuevo'

  return (
    <li className="py-3 border-b border-line last:border-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold leading-snug">{title}</p>
          <p className={`tiny ${playing && phase === 'open' ? 'text-ok font-semibold' : 'muted'}`}>{status}</p>
        </div>
        <div className="shrink-0">
          {playing && phase !== 'closed' ? (
            <Button size="sm" variant="line" onClick={() => setClosing(true)}>
              Cerrar y contar
            </Button>
          ) : playing ? (
            <Button size="sm" variant="gold" loading={busy} onClick={() => void run(async () => void (await countAward(db, slug, memberId!, a, round)), 'Votos contados')}>
              Contar
            </Button>
          ) : (
            <Button size="sm" variant={a.state === 'SEALED' ? 'line' : 'gold'} onClick={() => setOpening(true)}>
              {openLabel}
            </Button>
          )}
        </div>
      </div>
      {show && a.state !== 'DRAFT' ? (
        <>
          {headline ? <p className="small font-semibold mt-1.5">{headline}</p> : null}
          {hasR2 ? <VoteCounts title={playing ? 'Ballotage, en vivo' : 'Ballotage'} options={a.finalists ?? []} electorate={a.electorate.length} {...roundView(2)} /> : null}
          <VoteCounts title={hasR2 ? 'Primera vuelta' : playing ? 'En vivo' : 'Votos'} options={options1} electorate={a.electorate.length} {...roundView(1)} />
        </>
      ) : null}

      {opening ? (
        <WindowModal
          title={`${openLabel}: ${title}`}
          text={
            a.state === 'DRAFT'
              ? 'Se vota entre todos los de la banda.'
              : openLabel === 'Abrir ballotage'
                ? 'Se vota entre los finalistas.'
                : 'Se vuelve a abrir la misma votación. Los votos que ya estaban siguen valiendo y cada uno puede cambiar el suyo.'
          }
          busy={busy}
          onClose={() => setOpening(false)}
          onSave={async (w) => {
            const ok = await run(async () => void (await openAward(db, slug, memberId!, a, electorate, w.openAt, w.closeAt)), 'Listo, está abierta')
            if (ok) setOpening(false)
          }}
        />
      ) : null}
      <ConfirmDialog
        open={closing}
        onClose={() => setClosing(false)}
        title={`Cerrar ${title}`}
        text="Se cierra ya la votación y se cuentan los votos. Después la podés volver a abrir si hace falta."
        confirmLabel="Cerrar y contar"
        loading={busy}
        onConfirm={async () => {
          const ok = await run(async () => void (await closeAwardNow(db, slug, memberId!, a)), 'Cerrada y contada')
          if (ok) setClosing(false)
        }}
      />
    </li>
  )
}

/** Apertura y cierre (y nombre, para una votación en vivo nueva). Por defecto abre ya y cierra en 30 minutos. */
function WindowModal({
  title,
  text,
  withName,
  busy,
  onClose,
  onSave,
}: {
  title: string
  text?: string
  withName?: boolean
  busy: boolean
  onClose: () => void
  onSave: (w: { label: string; description: string; openAt: number | null; closeAt: number | null }) => void
}) {
  const [start] = useState(() => msToLocalParts(Date.now()))
  const [end] = useState(() => msToLocalParts(Date.now() + 30 * 60000))
  const [label, setLabel] = useState('')
  const [description, setDescription] = useState('')
  const [openDate, setOpenDate] = useState(start.date)
  const [openTime, setOpenTime] = useState(start.time)
  const [closeDate, setCloseDate] = useState(end.date)
  const [closeTime, setCloseTime] = useState(end.time)
  const openAt = localToMs(openDate, openTime)
  const closeAt = localToMs(closeDate, closeTime)
  const bad = !openAt || !closeAt || closeAt <= openAt || closeAt <= Date.now()
  return (
    <Modal open onClose={onClose} title={title}>
      {text ? <p className="small muted mb-3">{text}</p> : null}
      {withName ? (
        <>
          <Field label="Nombre del premio" id="lv-name">
            <Input id="lv-name" value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} placeholder="ej. Mejor discurso" />
          </Field>
          <Field label="De qué se trata" id="lv-desc" hint="Opcional. Una línea.">
            <Textarea id="lv-desc" rows={2} value={description} maxLength={140} onChange={(e) => setDescription(e.target.value)} />
          </Field>
        </>
      ) : null}
      <p className="label">Abre</p>
      <div className="grid grid-cols-2 gap-2">
        <Input aria-label="Día en que abre" type="date" value={openDate} onChange={(e) => setOpenDate(e.target.value)} />
        <Input aria-label="Hora en que abre" type="time" value={openTime} onChange={(e) => setOpenTime(e.target.value)} />
      </div>
      <p className="label mt-3">Cierra</p>
      <div className="grid grid-cols-2 gap-2 mb-3">
        <Input aria-label="Día en que cierra" type="date" value={closeDate} onChange={(e) => setCloseDate(e.target.value)} />
        <Input aria-label="Hora en que cierra" type="time" value={closeTime} onChange={(e) => setCloseTime(e.target.value)} />
      </div>
      {closeAt && openAt && closeAt <= openAt ? <Notice tone="warn">El cierre tiene que ser después de la apertura.</Notice> : null}
      <p className="tiny muted mb-3">Abre sola a esa hora y cierra sola. Antes del cierre la podés cerrar con "Cerrar y contar".</p>
      <Button variant="gold" className="w-full" loading={busy} disabled={bad || (withName && label.trim().length < 2)} onClick={() => onSave({ label, description, openAt, closeAt })}>
        {withName ? 'Crear y abrir' : 'Abrir'}
      </Button>
    </Modal>
  )
}
