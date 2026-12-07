// Premios: se vota dentro del período que abre el presidente. Hasta la comida, los resultados los ven sólo Agus y
// el presidente. Cuando Agus cierra la votación de mejor y peor regalo (`VotoRegalos.tsx`), acá se ven los ganadores
// de cada premio, sin la cantidad de votos (pedido de Agus, 4/12/2026). Antes, cada uno ve el estado y su propio voto.
import { Trophy } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { TEXTOS } from '../content/config'
import { NOBODY, NOBODY_LABEL, VAO_ACTIVO, reglasTexto } from '../content/premios'
import { useSession } from '../data/DataContext'
import { errorText } from '../data/actions'
import { awardRulesOf } from '../data/awards'
import { DataError } from '../data/adapter'
import { useCollection, useDocs, useEdition, useMembers, useNow } from '../data/hooks'
import { P } from '../data/paths'
import type { Award, Ballot, PublicAwardResult } from '../data/types'
import { stableShuffle } from '../domain/awards'
import { fmtDateTime, timeLeft } from '../domain/format'
import { Card, Empty, Loading, LoginPrompt, MemberAvatar, Notice, PageHeader, Pill, Progress } from '../ui/components'
import { useToast } from '../ui/toast'

export function awardTitle(a: Award, year: number): string {
  return a.anioSiguiente ? `${a.label} ${year + 1}` : a.label
}

/** Cómo se lee un resultado: quiénes salen con foto y el texto de al lado. */
function resultView(r: PublicAwardResult | null, runoff: boolean, aliasOf: (id: string) => string): { ids: string[]; text: string } {
  const names = (ids: string[]) => (ids.length <= 1 ? ids.map(aliasOf).join('') : `${ids.slice(0, -1).map(aliasOf).join(', ')} y ${aliasOf(ids[ids.length - 1])}`)
  if (!r) return { ids: [], text: 'Sin resultado' }
  const people = r.winners.filter((k) => k !== NOBODY)
  switch (r.outcome) {
    case 'WINNER':
      return { ids: people, text: names(r.winners) }
    case 'TIE':
      return { ids: people, text: `Empate: ${names(r.winners)}` }
    case 'DESERTED':
      return { ids: [], text: NOBODY_LABEL }
    case 'UNDECIDED':
      return { ids: people, text: `${runoff ? 'Ballotage' : 'Sin definir'} entre ${names(r.winners)}` }
    default:
      return { ids: [], text: 'Sin votos' }
  }
}

/** Ganadores de cada premio. `results`: si se pasa, manda sobre el resultado público (el presidente y Agus lo ven
 *  antes de la comida); `votes` agrega cuántos votos sacó el ganador. */
export function AwardWinners({
  awards,
  year,
  results,
  votes,
}: {
  awards: Award[]
  year: number
  results?: Record<string, PublicAwardResult | null>
  votes?: Record<string, Record<string, number>>
}) {
  const members = useMembers()
  const list = awards.filter((a) => a.enabled && a.state !== 'VOID' && a.state !== 'DRAFT' && (VAO_ACTIVO || a.eligibility !== 'VAO')).sort((a, b) => a.order - b.order)
  return (
    <ul className="grid sm:grid-cols-2 gap-2.5 mb-4">
      {list.map((a) => {
        const r = results ? (results[a.code] ?? null) : a.result
        const runoff = a.state === 'RUNOFF_READY' || a.state === 'ROUND2_OPEN'
        const { ids, text } = resultView(r, runoff, members.aliasOf)
        // Votos (sólo para el presidente y Agus): del ganador, o de cada uno si son varios
        const c = votes?.[a.code]
        const keys = r ? (r.outcome === 'DESERTED' ? [NOBODY] : r.winners) : []
        const v = (n: number) => (n === 1 ? '1 voto' : `${n} votos`)
        const voteLine =
          c && keys.length === 1
            ? v(c[keys[0]] ?? 0)
            : c && keys.length > 1
              ? [...keys].sort((x, y) => (c[y] ?? 0) - (c[x] ?? 0)).map((k) => `${members.aliasOf(k)} ${c[k] ?? 0}`).join(' · ')
              : null
        return (
          <li key={a.code} className="card p-3.5 flex items-center gap-3">
            {ids.length ? (
              <span className="flex -space-x-2 shrink-0">
                {ids.map((id) => (
                  <MemberAvatar key={id} id={id} size={44} />
                ))}
              </span>
            ) : (
              <span className="w-11 h-11 shrink-0 rounded-full bg-soft grid place-items-center muted" aria-hidden>
                <Trophy size={20} />
              </span>
            )}
            <span className="min-w-0">
              <span className="block eyebrow !text-[11px] leading-tight">{awardTitle(a, year)}</span>
              <span className="block font-extrabold leading-snug">{text}</span>
              {voteLine ? <span className="block tiny muted">{runoff ? `Primera vuelta: ${voteLine}` : voteLine}</span> : null}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

type Phase = 'draft' | 'scheduled' | 'open' | 'closed'

/** Estado de la votación de una categoría para mostrar (sin decir nada del resultado). */
export function awardPhase(a: Award, now: number): { phase: Phase; round: 1 | 2; openAt: number | null; closeAt: number | null } {
  const round = a.state === 'ROUND2_OPEN' || a.state === 'RUNOFF_READY' || (a.round2 && a.state === 'SEALED') ? 2 : 1
  const win = a.state === 'ROUND2_OPEN' ? a.round2 : a.round1
  if (a.state === 'ROUND1_OPEN' || a.state === 'ROUND2_OPEN') {
    const openAt = win?.openAt ?? null
    const closeAt = win?.closeAt ?? null
    if (openAt && now < openAt) return { phase: 'scheduled', round, openAt, closeAt }
    if (closeAt && now >= closeAt) return { phase: 'closed', round, openAt, closeAt }
    return { phase: 'open', round, openAt, closeAt }
  }
  if (a.state === 'DRAFT') return { phase: 'draft', round, openAt: null, closeAt: null }
  return { phase: 'closed', round, openAt: null, closeAt: null }
}

export function Premios() {
  const { db, slug, memberId, isMember } = useSession()
  const toast = useToast()
  const now = useNow()
  const { data: edition, loading } = useEdition()
  const members = useMembers()
  const { rows: awards } = useCollection<Award>(P.awards(slug))
  const list = useMemo(() => awards.filter((a) => a.enabled && a.state !== 'VOID' && (VAO_ACTIVO || a.eligibility !== 'VAO')).sort((a, b) => a.order - b.order), [awards])
  const { docs: ballots } = useDocs<Ballot>(isMember && memberId ? list.map((a) => P.ballot(slug, a.code, memberId)) : [])
  const [busy, setBusy] = useState<string | null>(null)

  if (loading || !edition) return <Loading />

  // Cerró la votación de regalos: se ven los ganadores. Si el presidente abre una votación (nueva o de nuevo) después
  // de eso, arriba se vota y abajo siguen los ganadores (pedido de Agus, 7/12/2026).
  const revealed = !!edition.awardsRevealedAt
  const playing = list.filter((a) => a.state === 'ROUND1_OPEN' || a.state === 'ROUND2_OPEN')
  const withResult = awards.filter((a) => !!a.result && a.state !== 'ROUND1_OPEN' && a.state !== 'ROUND2_OPEN')
  if (revealed && playing.length === 0) {
    return (
      <div>
        <PageHeader eyebrow={edition.title} title="Premios" intro="Los ganadores de este año." />
        <AwardWinners awards={withResult} year={edition.year} />
        <Link to={`/e/${slug}/mejor-regalo`} className="text-link">
          Ver el mejor y el peor regalo
        </Link>
      </div>
    )
  }

  const rules = awardRulesOf(edition)
  // Con las reglas actuales: si sacaron "Nadie lo merece" o votarse a uno mismo, ese voto ya no vale
  const valid = (k: string) => (rules.allowNobody || k !== NOBODY) && (rules.allowSelf || k !== memberId)
  const isElector = (a: Award) => !!memberId && a.electorate.includes(memberId)
  const rawChoice = (a: Award, round: 1 | 2) => {
    const b = ballots[P.ballot(slug, a.code, memberId ?? '')]
    return round === 2 ? (b?.r2 ?? null) : (b?.r1 ?? null)
  }
  const myChoice = (a: Award, round: 1 | 2) => {
    const c = rawChoice(a, round)
    return c && valid(c) ? c : null
  }
  const openNow = list.filter((a) => awardPhase(a, now).phase === 'open')
  const completed = openNow.filter((a) => isElector(a) && myChoice(a, awardPhase(a, now).round)).length
  const electorIn = openNow.filter(isElector).length
  const anyActive = list.some((a) => a.state !== 'DRAFT')

  async function vote(a: Award, key: string) {
    if (!memberId) return
    const { phase, round } = awardPhase(a, now)
    if (phase !== 'open') return toast.error('Esta categoría no está abierta para votar.')
    setBusy(a.code)
    try {
      await db.runTransaction(async (tx) => {
        const cur = await tx.get<Ballot>(P.ballot(slug, a.code, memberId))
        const next: Ballot = { r1: cur?.r1 ?? null, r2: cur?.r2 ?? null, revision: (cur?.revision ?? 0) + 1, updatedAt: Date.now() }
        if (round === 1) next.r1 = key
        else {
          if (!a.finalists?.includes(key)) throw new DataError('VALIDATION_ERROR', 'Ese no es finalista.')
          next.r2 = key
        }
        tx.set(P.ballot(slug, a.code, memberId), next)
      })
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
        title="Premios"
        intro={
          revealed
            ? `Hay una votación abierta.${withResult.length ? ' Los ganadores de los otros premios están más abajo.' : ''}`
            : 'Votá quién se ganó cada premio. Los ganadores se ven en la comida, cuando se cierra la votación de mejor y peor regalo.'
        }
      />

      {isMember && electorIn > 0 ? (
        <Card className="mb-4">
          <div className="flex items-center justify-between gap-3 flex-wrap mb-2">
            <p className="h3">Tu boleta</p>
            <Pill>
              {completed} de {electorIn} votadas
            </Pill>
          </div>
          <Progress value={completed} max={Math.max(1, electorIn)} />
          <p className="tiny muted mt-2">Podés cambiar tus votos hasta que cierre cada categoría.</p>
        </Card>
      ) : null}
      {!isMember ? (
        <div className="mb-4">
          <LoginPrompt text="Entrá para votar." />
        </div>
      ) : null}

      <details className="mb-4">
        <summary className="small font-semibold cursor-pointer min-h-[40px] flex items-center">Cómo funciona</summary>
        <ul className="small muted mt-2 grid gap-1 list-disc pl-5">
          <li>Un voto por categoría.</li>
          {reglasTexto(rules).map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <p className="small muted mt-1">Tu voto no se muestra a nadie de la banda. Los resultados los ven sólo Agus y el presidente hasta que se muestran los ganadores.</p>
      </details>

      {!anyActive ? <Empty title="Los premios todavía no abrieron" text="El presidente define cuándo arranca y cuándo cierra la votación." /> : null}

      {(revealed ? playing : list.filter((a) => a.state !== 'DRAFT')).map((a) => {
          const { phase, round, openAt, closeAt } = awardPhase(a, now)
          const chosen = isMember ? myChoice(a, round) : null
          const canVote = isMember && phase === 'open' && isElector(a)
          const options =
            round === 2 ? stableShuffle(a.finalists ?? [], (memberId ?? 'visita') + a.code) : [...a.candidates].sort((x, y) => members.aliasOf(x).localeCompare(members.aliasOf(y), 'es'))
          const includeNobody = rules.allowNobody && (round === 1 || (a.finalists ?? []).includes(NOBODY))
          const lost = isMember && !chosen && !!rawChoice(a, round)
          return (
            <Card key={a.code} className="mb-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="eyebrow">{round === 2 ? 'Ballotage' : 'Votación'}</p>
                  <p className="h2 mt-1">{awardTitle(a, edition.year)}</p>
                  <p className="small muted">{a.description}</p>
                </div>
                {phase === 'open' ? (
                  <Pill>{timeLeft(closeAt, now)}</Pill>
                ) : phase === 'scheduled' ? (
                  <Pill tone="warn">Abre {fmtDateTime(openAt)}</Pill>
                ) : (
                  <Pill tone="muted">Cerrada</Pill>
                )}
              </div>

              {phase === 'open' && isMember && !isElector(a) ? <Notice tone="warn">No estás en el padrón de esta categoría.</Notice> : null}

              {canVote ? (
                <>
                  <div className="grid sm:grid-cols-2 gap-2 mt-4" role="radiogroup" aria-label={a.label}>
                    {options
                      .filter((k) => k !== NOBODY && (rules.allowSelf || k !== memberId))
                      .map((k) => (
                        <button key={k} type="button" role="radio" aria-checked={chosen === k} className="choice" disabled={busy === a.code} onClick={() => void vote(a, k)}>
                          <MemberAvatar id={k} size={30} />
                          {members.aliasOf(k)}
                          {k === memberId ? <span className="tiny muted ml-auto">(vos)</span> : null}
                        </button>
                      ))}
                    {includeNobody ? (
                      <button type="button" role="radio" aria-checked={chosen === NOBODY} className="choice sm:col-span-2 justify-center" disabled={busy === a.code} onClick={() => void vote(a, NOBODY)}>
                        {NOBODY_LABEL}
                      </button>
                    ) : null}
                  </div>
                  <p className="tiny mt-3" aria-live="polite">
                    {chosen ? (
                      <span className="text-ok font-semibold">✓ Votaste a {members.aliasOf(chosen)}. Podés cambiarlo hasta el cierre.</span>
                    ) : lost ? (
                      <span className="text-warn font-semibold">Cambiaron las reglas y tu voto ya no vale. Votá de nuevo.</span>
                    ) : (
                      <span className="muted">Todavía no votaste.</span>
                    )}
                  </p>
                </>
              ) : isMember && chosen ? (
                <p className="small mt-3">
                  Tu voto: <b>{members.aliasOf(chosen)}</b>
                </p>
              ) : null}
              {phase === 'closed' ? (
                <p className="tiny muted mt-2">{revealed ? 'Cerró. El resultado aparece apenas se cuenten los votos.' : 'El resultado se ve en la comida, cuando se cierra la votación de mejor y peor regalo.'}</p>
              ) : null}
            </Card>
          )
        })}
      {revealed && withResult.length ? (
        <>
          <h2 className="h2 mt-6 mb-3">Ganadores</h2>
          <AwardWinners awards={withResult} year={edition.year} />
        </>
      ) : null}
      <p className="tiny muted">{TEXTOS.votoPrivado}</p>
    </div>
  )
}
