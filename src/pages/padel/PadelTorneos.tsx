// Pádel · Torneos: los que se están jugando y el historial con los campeones. Con el look de copa del Tucán Open (pedido de Agus 29/11).
import { Plus, Trophy } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { FORMATO_TORNEO } from '../../content/padel'
import { useSession } from '../../data/DataContext'
import { fmtDayLong } from '../../domain/format'
import { allFixtures, tournamentState } from '../../domain/padelTorneo'
import { Empty, Loading, Section } from '../../ui/components'
import { useFmoPlayers } from '../fmo/fmoShared'
import { PadelTabs, usePadelMatches } from './padelShared'
import { CopaHeader } from './padelCopa'
import { isCopa, lookAsset, pairNames, usePadelTournaments } from './padelTorneoShared'

export function PadelTorneos() {
  const { isMember } = useSession()
  const { rows, loading } = usePadelTournaments()
  const { rows: matches, loading: lm } = usePadelMatches()
  const players = useFmoPlayers()
  const list = useMemo(
    () =>
      rows
        .map((t) => ({ t, st: tournamentState(t, matches) }))
        .sort((x, y) => (y.t.date ?? y.t.createdAt) - (x.t.date ?? x.t.createdAt)),
    [rows, matches],
  )
  if (loading || lm || players.loading) return <Loading />
  const open = list.filter((x) => !x.st.champion)
  const done = list.filter((x) => x.st.champion)

  return (
    <div>
      <CopaHeader
        eyebrow="Pádel de la banda"
        title="Torneos"
        intro="Liga, eliminación directa o grupos con cuadro. Todos ven el torneo al día y cada partido suma al ranking."
        actions={
          isMember ? (
            <Link to="/padel/torneos/nuevo" className="btn btn-copa !min-h-[48px]">
              <Plus size={18} /> Nuevo torneo
            </Link>
          ) : null
        }
      />
      <PadelTabs />

      <Section title="En juego" className="mt-2">
        {open.length === 0 ? (
          <Empty title="No hay torneos en juego" text={isMember ? 'Tocá "Nuevo torneo" para armar uno: parejas, formato y reglas.' : 'Cuando armen uno, aparece acá.'} />
        ) : (
          <div className="grid md:grid-cols-2 gap-3">
            {open.map(({ t, st }) => {
              const live = allFixtures(st).filter((f) => f.live).length
              const pct = st.total ? Math.round((st.played / st.total) * 100) : 0
              const banner = isCopa(t) ? lookAsset(t, 'banner') : null
              if (banner)
                return (
                  <Link key={t.id} to={`/padel/torneo/${t.id}`} className="block rounded-[18px] overflow-hidden border border-[#d4af37]/70 bg-[#0d0e12] text-[#f5f5f0] hover:brightness-110 transition md:col-span-2">
                    <img src={banner} alt={t.name} className="block w-full h-auto" />
                    <div className="px-4 py-3 flex items-center gap-3 flex-wrap">
                      <span className="copa-eyebrow">
                        {FORMATO_TORNEO[t.format].label} · {t.pairs.length} parejas{t.date ? ` · ${fmtDayLong(t.date)}` : ''}
                      </span>
                      <span className="flex-1 min-w-[120px] h-2 rounded-full bg-white/15 overflow-hidden">
                        <span className="block h-full rounded-full bg-gradient-to-r from-[#8c6d46] to-[#d4af37]" style={{ width: `${pct}%` }} />
                      </span>
                      <span className="text-[13px] text-[#f5f5f0]/75 flex items-center gap-2">
                        {st.played} de {st.total} partidos
                        {live ? <span className="tour-live">{live === 1 ? '1 en cancha' : `${live} en cancha`}</span> : null}
                      </span>
                    </div>
                  </Link>
                )
              return (
                <Link key={t.id} to={`/padel/torneo/${t.id}`} className="copa copa-bg block rounded-[18px] border border-[#d4af37]/60 p-5 hover:brightness-110 transition">
                  <p className="copa-eyebrow">
                    {FORMATO_TORNEO[t.format].label} · {t.pairs.length} parejas
                  </p>
                  <p className="copa-title text-[32px] mt-1.5">{t.name}</p>
                  <p className="text-[14px] text-[#f5f5f0]/70 mt-1">{[t.date ? fmtDayLong(t.date) : null, t.place].filter(Boolean).join(' · ') || 'Sin fecha'}</p>
                  <div className="mt-3 h-2 rounded-full bg-white/15 overflow-hidden">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#8c6d46] to-[#d4af37]" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="text-[13px] text-[#f5f5f0]/75 mt-1.5 flex items-center gap-2 flex-wrap">
                    {st.played} de {st.total} partidos jugados
                    {live ? <span className="tour-live">{live === 1 ? '1 en cancha' : `${live} en cancha`}</span> : null}
                  </p>
                </Link>
              )
            })}
          </div>
        )}
      </Section>

      <Section title="Historial">
        {done.length === 0 ? (
          <Empty title="Todavía no terminó ningún torneo" text="Cuando termine uno, queda acá con sus campeones." />
        ) : (
          <div className="grid md:grid-cols-2 gap-3">
            {done.map(({ t, st }) => (
              <Link key={t.id} to={`/padel/torneo/${t.id}`} className="card p-4 flex items-center gap-4 hover:border-[#d4af37]">
                <span className="w-12 h-12 rounded-xl grid place-items-center bg-[#0d0e12] text-[#d4af37] ring-1 ring-[#d4af37]/60 shrink-0">
                  {lookAsset(t, 'logo') ? <img src={lookAsset(t, 'logo')!} alt="" className="w-10 h-10 object-contain" /> : <Trophy size={24} />}
                </span>
                <span className="min-w-0">
                  <span className="block font-copa font-bold text-[22px] leading-tight uppercase truncate">{t.name}</span>
                  <span className="block small muted truncate">
                    {[t.date ? fmtDayLong(t.date) : null, FORMATO_TORNEO[t.format].label].filter(Boolean).join(' · ')}
                  </span>
                  <span className="block small font-semibold truncate mt-0.5">Campeones: {pairNames(t, st.champion, players)}</span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </Section>
    </div>
  )
}
