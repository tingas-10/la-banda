// Look "noche de copa" de un torneo de pádel (primero: Tucán Open, 28/11/2026): negro obsidiana, oro trofeo,
// bronce, verde cancha y blanco marfil; títulos en Barlow Condensed y lectura en Inter; chapitas metálicas
// para el cuadro y los campeones; banner, trofeo y logo propios del torneo (rutas en `look`).
import type { ReactNode } from 'react'
import { FORMATO_TORNEO } from '../../content/padel'
import type { PadelTournament } from '../../data/types'
import { formatPoints } from '../../domain/fmo'
import { fmtDayLong } from '../../domain/format'
import { allFixtures, fixtureTitle, type PRow, type PadelTState } from '../../domain/padelTorneo'
import type { FmoPlayers } from '../fmo/fmoShared'
import { Bracket, ScoreBox, formatLabel, lookAsset, pairNames } from './padelTorneoShared'

/** Encabezado con el look de copa (página de Torneos, pedido de Agus 29/11): título en oro y el trofeo del Tucán Open. */
export function CopaHeader({ eyebrow = 'Pádel · Circuito de la banda', title, intro, actions }: { eyebrow?: string; title: ReactNode; intro?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="copa copa-bg relative overflow-hidden rounded-[22px] border border-[#d4af37]/60 px-5 pt-5 pb-6 sm:px-8 sm:pt-6 sm:pb-7 mb-4 shadow-[0_12px_30px_rgba(0,0,0,.35)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 pt-1">
          <p className="copa-eyebrow">{eyebrow}</p>
          <h1 className="copa-title copa-gold-text text-[56px] sm:text-[78px] leading-[0.9] mt-2.5">{title}</h1>
          {intro ? <p className="text-[15px] text-[#f5f5f0]/80 mt-3 max-w-xl leading-relaxed">{intro}</p> : null}
        </div>
        <img src={import.meta.env.BASE_URL + 'padel/tucan/trofeo.webp'} alt="" aria-hidden className="shrink-0 h-[150px] sm:h-[190px] w-auto -mr-1 drop-shadow-[0_10px_24px_rgba(212,175,55,.4)]" />
      </div>
      {actions ? <div className="flex gap-2 flex-wrap mt-5 [&>*]:flex-1 sm:[&>*]:flex-none">{actions}</div> : null}
    </div>
  )
}

/** Banner del torneo, con borde de oro. */
export function CopaBanner({ t, className = '' }: { t: PadelTournament; className?: string }) {
  const src = lookAsset(t, 'banner')
  if (!src) return null
  return (
    <div className={`rounded-[18px] overflow-hidden border border-[#d4af37]/70 bg-[#0d0e12] shadow-[0_12px_30px_rgba(0,0,0,.35)] ${className}`}>
      <img src={src} alt={`${t.name}: el torneo de pádel de la gloria eterna`} className="block w-full h-auto" />
    </div>
  )
}

/** Tabla de un grupo o de la liga, en filas tipo chapita: 1° oro, 2° bronce (si pasa), el resto con borde. */
export function CopaTable({ t, rows, players, qualify = 0, onGold }: { t: PadelTournament; rows: PRow[]; players: FmoPlayers; qualify?: number; onGold?: boolean }) {
  const pill = onGold ? 'border-black/25 bg-black/[.08]' : 'border-[#d4af37]/45 bg-white/[.03]'
  const head = onGold ? 'text-black/55' : 'text-[#f5f5f0]/55'
  const draws = rows.some((r) => r.pe)
  const cols = draws ? 'grid-cols-[minmax(0,1fr)_repeat(5,2.1rem)]' : 'grid-cols-[minmax(0,1fr)_repeat(4,2.1rem)]'
  return (
    <div>
      <div className={`grid ${cols} items-center gap-1 text-[12px] font-semibold ${head} px-1 pb-1.5`}>
        <span>
          <span className="inline-block w-7">#</span>Pareja
        </span>
        <span className="text-center" title="Partidos jugados">
          PJ
        </span>
        <span className="text-center" title="Ganados">
          PG
        </span>
        {draws ? (
          <span className="text-center" title="Empatados">
            PE
          </span>
        ) : null}
        <span className="text-center" title="Perdidos">
          PP
        </span>
        <span className="text-center" title="Puntos">
          Pts
        </span>
      </div>
      <div className="grid gap-1.5">
        {rows.map((r, i) => {
          const badge =
            i === 0
              ? 'bg-gradient-to-b from-[#f3d97c] to-[#b8902c] text-[#17130a] border-[#f3dd8c]'
              : i < qualify
                ? 'bg-gradient-to-b from-[#a8865a] to-[#6e5434] text-[#f5f5f0] border-[#c9a66e]'
                : onGold
                  ? 'border-black/40 text-black/80'
                  : 'border-[#d4af37]/60 text-[#f5f5f0]'
          return (
            <div key={r.id} className={`grid ${cols} items-center gap-1`}>
              <span className={`flex items-center gap-2 min-w-0 rounded-lg border ${pill} pl-1 pr-2 py-1`}>
                <span className={`shrink-0 w-6 h-6 rounded-md border grid place-items-center font-copa font-bold text-[15px] ${badge}`}>{i + 1}</span>
                <span className="truncate text-[14px] font-semibold">{pairNames(t, r.id, players)}</span>
              </span>
              <span className="text-center tabular-nums text-[14px]">{r.pj}</span>
              <span className="text-center tabular-nums text-[14px]">{r.pg}</span>
              {draws ? <span className="text-center tabular-nums text-[14px]">{r.pe}</span> : null}
              <span className="text-center tabular-nums text-[14px]">{r.pp}</span>
              <span className={`text-center font-copa font-bold text-[19px] ${onGold ? 'text-[#1b3b2b]' : 'text-[#d4af37]'}`}>{formatPoints(r.pts)}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** El torneo con el look de copa: logo y nombre, el cuadro con el trofeo y chapitas, y los grupos.
 *  Es la vista de entrada del torneo y también la de pantalla completa. `actions` va arriba a la derecha y `cta` abajo del título. */
export function CopaFull({ t, st, players, actions, cta, className = 'px-4 sm:px-8 pt-4 pb-12' }: { t: PadelTournament; st: PadelTState; players: FmoPlayers; actions?: ReactNode; cta?: ReactNode; className?: string }) {
  const logo = lookAsset(t, 'logo')
  const live = allFixtures(st).filter((f) => f.live)
  const k = t.advance === 'all' ? Infinity : (t.advance ?? 0)
  const meta = [FORMATO_TORNEO[t.format].label, t.date ? fmtDayLong(t.date) : null, t.place].filter(Boolean).join(' · ')
  const ko = st.knockout && st.knockout.length ? st.knockout : null
  const roundLabel = (n: number) => (n === 1 ? 'Final' : n === 2 ? 'Semis' : n === 4 ? 'Cuartos' : `Ronda de ${n * 2}`)

  return (
    <div className={`copa max-w-[1500px] mx-auto ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="copa-eyebrow">Pádel · Circuito de la banda</p>
          <div className="flex items-center gap-2.5 mt-1.5">
            {logo ? <img src={logo} alt="" className="w-12 h-12 sm:w-16 sm:h-16 shrink-0 drop-shadow-[0_4px_10px_rgba(212,175,55,.35)]" /> : null}
            <h1 className="copa-title text-[42px] sm:text-[72px] truncate">{t.name}</h1>
          </div>
          <p className="text-[14px] sm:text-[15px] text-[#f5f5f0]/75 mt-1.5">
            {meta} · {st.played} de {st.total} partidos
          </p>
        </div>
        {actions ? <div className="flex gap-2 shrink-0">{actions}</div> : null}
      </div>
      {cta ? <div className="mt-4">{cta}</div> : null}

      {st.champion ? (
        <div className="mt-5 flex justify-center">
          <div className="copa-plate gold px-6 py-2.5 text-center">
            <p className="copa-eyebrow !text-[#5c4614]">Campeones {t.name}</p>
            <p className="copa-title text-[26px] sm:text-[34px] mt-0.5">{pairNames(t, st.champion, players)}</p>
          </div>
        </div>
      ) : null}

      {live.length ? (
        <div className="mt-6">
          <p className="copa-eyebrow mb-2 flex items-center gap-2">
            <span className="tour-live">En vivo</span> En cancha ahora
          </p>
          <div className="flex gap-4 flex-wrap">
            {live.map((f) => (
              <div key={f.key}>
                <p className="text-[12px] text-[#f5f5f0]/60 mb-1">{fixtureTitle(f, st)}</p>
                <ScoreBox t={t} f={f} players={players} copa />
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {ko ? (
        <section className="mt-7">
          <div className="flex items-baseline justify-between gap-3 flex-wrap">
            <h2 className="copa-title text-[34px] sm:text-[40px]">Cuadro</h2>
            <p className="text-[13px] text-[#f5f5f0]/55">{ko.map((r) => `${roundLabel(r.length)}: ${formatLabel(r[0].format, t).toLowerCase()}`).join(' · ')}</p>
          </div>
          <div
            className="mt-2 rounded-[18px] border border-[#d4af37]/70"
            style={{
              background: 'radial-gradient(70% 90% at 50% 25%, rgba(212,175,55,.13), transparent 70%), rgba(255,255,255,.02)',
            }}
          >
            <Bracket t={t} rounds={ko} players={players} champion={st.champion} />
          </div>
          {ko.length >= 3 ? <p className="text-[12px] text-[#f5f5f0]/50 mt-2 sm:hidden">Con el celu acostado se ve más grande.</p> : null}
        </section>
      ) : null}

      {st.groups ? (
        <section className="mt-9">
          <h2 className="copa-title text-[34px] sm:text-[40px]">Grupos</h2>
          <p className="text-[14px] text-[#f5f5f0]/60 mt-1">
            {formatLabel(t.formats.rr, t)} · {t.advance === 'all' ? 'pasan todos' : t.advance === 1 ? 'pasa el 1°' : `pasan los ${t.advance} primeros`}
          </p>
          <div className={`grid gap-4 mt-4 ${st.groups.length > 1 ? 'md:grid-cols-2' : ''} ${st.groups.length > 2 ? 'xl:grid-cols-3' : ''}`}>
            {st.groups.map((g, gi) => {
              const gold = gi % 2 === 1
              return (
                <div key={g.name} className={`${gold ? 'copa-card-gold' : 'copa-card'} p-4 sm:p-5`}>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <p className={`copa-title text-[30px] ${gold ? 'text-[#17130a]' : 'copa-gold-text'}`}>{g.name}</p>
                    <span className={`text-[13px] ${gold ? 'text-black/60' : 'text-[#f5f5f0]/60'}`}>{g.done ? 'Terminado' : `${g.fixtures.filter((f) => f.result).length} de ${g.fixtures.length} partidos`}</span>
                  </div>
                  <CopaTable t={t} rows={g.table} players={players} qualify={k} onGold={gold} />
                </div>
              )
            })}
          </div>
        </section>
      ) : null}

      {st.league ? (
        <section className="mt-7 grid lg:grid-cols-[minmax(0,560px)_1fr] gap-6 items-start">
          <div className="copa-card p-4">
            <p className="copa-title text-[28px] copa-gold-text mb-2">Tabla</p>
            <CopaTable t={t} rows={st.league.table} players={players} />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {Array.from({ length: st.league.rounds }, (_, r) => (
              <div key={r}>
                <p className="copa-eyebrow mb-2">Fecha {r + 1}</p>
                <div className="grid gap-2">
                  {st
                    .league!.fixtures.filter((f) => f.round === r)
                    .map((f) => (
                      <ScoreBox key={f.key} t={t} f={f} players={players} wide copa />
                    ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  )
}
