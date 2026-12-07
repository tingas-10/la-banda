// Pantalla de cada sección con un botón por subsección, como la portada (pedido de Agus, 2/12/2026).
// Los botones salen del mismo menú (`useNav` en Shell.tsx): si se suma una subsección al menú, aparece acá sola.
import { Flag, Goal, Spade, Volleyball } from 'lucide-react'
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { EDICION_ACTUAL } from '../content/config'
import { FOTOS } from '../content/galeria'
import { VAO_ACTIVO } from '../content/premios'
import { useSession } from '../data/DataContext'
import { needsCount } from '../data/awards'
import { giftVotePhase } from '../data/giftVote'
import { useCollection, useDoc, useDocs, useEdition, useMembers, useNow } from '../data/hooks'
import { P } from '../data/paths'
import type { Award, Ballot, GiftCampaign, GiftVote, GiftVoteBallot } from '../data/types'
import { computeStats, ranking, upcomingMatches, yearOf } from '../domain/fmo'
import { splitRanking } from '../domain/beach'
import { countdown, fmtDayShort, fmtTime } from '../domain/format'
import { meritTable, upcomingRounds } from '../domain/golf'
import { computePadelStats, padelRanking } from '../domain/padel'
import { allFixtures, tournamentState as padelTournamentState } from '../domain/padelTorneo'
import { computeTrucoStats, trucoRanking } from '../domain/truco'
import { computeFutTenisStats, futtenisRanking } from '../domain/futtenis'
import { Loading } from '../ui/components'
import { PadelIcon, useNav, type NavItem } from '../ui/Shell'
import { TONES, TileGrid, TileHero, TilePage, toneCycle, type Tile } from '../ui/Tiles'
import { useFmoMatches, useFmoPlayers } from './fmo/fmoShared'
import { useGolfConfig, useGolfCourses, useGolfRounds } from './golf/golfShared'
import { usePadelMatches } from './padel/padelShared'
import { isCopa, lookAsset, usePadelTournaments } from './padel/padelTorneoShared'
import { teamLabel, useTrucoMatches, useTrucoTournaments } from './truco/trucoShared'
import { useFutTenisMatches } from './futtenis/futtenisShared'

const BASE = import.meta.env.BASE_URL

type Extra = Partial<Pick<Tile, 'title' | 'sub' | 'todo' | 'live' | 'to'>>

/** Arma los botones a partir del menú: ícono grande, un color por botón y la línea al día de cada uno. */
function tilesFrom(items: NavItem[], tone: string, extra: Record<string, Extra>, fallback = ''): Tile[] {
  const tones = toneCycle(tone)
  return items.map((i, n) => {
    const x = extra[i.to] ?? {}
    const icon = isValidElement(i.icon) ? cloneElement(i.icon as ReactElement<{ size?: number }>, { size: 26 }) : i.icon
    return { to: x.to ?? i.to, title: x.title ?? i.label, sub: x.sub ?? fallback, icon, tone: tones[n % tones.length], todo: x.todo ?? null, live: x.live ?? null }
  })
}

/** Banner de color con el ícono de la sección de fondo (para las secciones sin foto propia). */
function sportBg(from: string, to: string) {
  return `linear-gradient(135deg, ${from}, ${to})`
}

function Hub({ title, sub, bg, art, tiles }: { title: string; sub?: ReactNode; bg: string; art?: ReactNode; tiles: Tile[] }) {
  return (
    <TilePage>
      <TileHero title={title} sub={sub} bg={bg} art={art} back />
      <TileGrid tiles={tiles} label={title} compact={tiles.length > 6} />
    </TilePage>
  )
}

export function Seccion() {
  const { key } = useParams()
  switch (key) {
    case 'comida':
      return <ComidaHub />
    case 'fmo':
      return <FmoHub />
    case 'padel':
      return <PadelHub />
    case 'golf':
      return <GolfHub />
    case 'truco':
      return <TrucoHub />
    case 'futbol-tenis':
      return <FutTenisHub />
    default:
      return <Navigate to="/" replace />
  }
}

// ---------- Comida anual ----------
function ComidaHub() {
  const { slug, memberId: sid, isMember, isPresident, isAgus } = useSession()
  const memberId = isMember ? sid : null
  const nav = useNav()
  const now = useNow(60000)
  const { data: edition, loading } = useEdition()
  const { rows: awards } = useCollection<Award>(P.awards(slug))
  const gift = useDoc<GiftCampaign>(P.gift(slug))
  const list = awards.filter((a) => a.enabled && (VAO_ACTIVO || a.eligibility !== 'VAO'))
  const mine = list.filter((a) => (a.state === 'ROUND1_OPEN' || a.state === 'ROUND2_OPEN') && memberId && a.electorate.includes(memberId))
  const { docs: myBallots } = useDocs<Ballot>(memberId ? mine.map((a) => P.ballot(slug, a.code, memberId)) : [])
  const giftVote = useDoc<GiftVote>(P.giftVote(slug))
  const gvPhase = giftVotePhase(giftVote.data, now)
  const myGiftVote = useDoc<GiftVoteBallot>(memberId && gvPhase === 'open' ? P.giftVoteBallot(slug, memberId) : null)
  const members = useMembers()

  if (loading || !edition) return <Loading />
  const e = `/e/${slug}`
  const d = edition.decisions
  const startsAt = edition.date.startsAt

  // Panel del presidente: cuántas cosas le faltan confirmar o lanzar
  const g = gift.data
  const presLeft =
    [d.fecha, d.lugar, d.menu].filter((x) => x?.status !== 'CONFIRMED').length +
    (g && g.drawVersion > 0 ? 0 : 1) +
    (list.some((a) => a.state === 'DRAFT') ? 1 : 0) +
    (list.some((a) => needsCount(a, now) || a.state === 'RUNOFF_READY') ? 1 : 0)

  // Premios: en qué está la votación y si te falta votar
  const open1 = list.filter((a) => a.state === 'ROUND1_OPEN' && a.round1 && a.round1.openAt <= now && now < a.round1.closeAt)
  const open2 = list.filter((a) => a.state === 'ROUND2_OPEN' && a.round2 && a.round2.openAt <= now && now < a.round2.closeAt)
  const missing = memberId
    ? open1.filter((a) => mine.includes(a) && !myBallots[P.ballot(slug, a.code, memberId)]?.r1).length + open2.filter((a) => mine.includes(a) && !myBallots[P.ballot(slug, a.code, memberId)]?.r2).length
    : 0
  const premiosSub = edition.awardsRevealedAt
    ? 'Ya se ven los ganadores'
    : open2.length
    ? `Ballotage hasta el ${fmtDayShort(Math.min(...open2.map((a) => a.round2!.closeAt)))}`
    : open1.length
      ? `Abierta hasta el ${fmtDayShort(Math.min(...open1.map((a) => a.round1!.closeAt)))}`
      : list.length && list.every((a) => a.state === 'DRAFT')
        ? `${list.length} categorías, sin abrir`
        : 'Cerró · se anuncian en la comida'

  // Mejor y peor regalo: se vota en vivo en la comida (pedido de Agus, 4/12/2026)
  const gv = giftVote.data
  const gvDone = !!myGiftVote.data?.best && !!myGiftVote.data?.worst
  const bestNames = gv?.results?.best.winners.map(members.aliasOf).join(' y ')
  const gvTile: Extra =
    gvPhase === 'open'
      ? { sub: memberId ? (gvDone ? 'Ya votaste' : 'Votá ahora') : 'Se está votando', live: 'En vivo' }
      : gvPhase === 'scheduled' && gv
        ? { sub: `Abre ${fmtDayShort(gv.openAt)} ${fmtTime(gv.openAt)} h` }
        : gvPhase === 'closed'
          ? { sub: bestNames ? `Mejor: el de ${bestNames}` : 'Cerró la votación' }
          : { sub: 'Se vota en la comida' }

  const lugar = d.lugar?.label ?? edition.venue?.name ?? null

  const extra: Record<string, Extra> = {
    '/presidente': { sub: presLeft ? `Te ${presLeft === 1 ? 'falta una cosa' : `faltan ${presLeft} cosas`}` : 'Todo lanzado', todo: presLeft && (isPresident || isAgus) ? 'Falta' : null },
    [e]: { sub: 'Pendientes y novedades' },
    [`${e}/amigo-invisible`]: { sub: g && g.drawVersion > 0 ? 'Sorteado: mirá a quién le regalás' : 'Falta el sorteo' },
    [`${e}/mejor-regalo`]: gvTile,
    [`${e}/premios`]: { title: edition.awardsRevealedAt ? 'Premios' : 'Votación de premios', sub: premiosSub, todo: missing ? 'Votá' : null },
  }
  const cd = startsAt && startsAt > now ? countdown(startsAt, now) : null
  return (
    <Hub
      title={edition.title || EDICION_ACTUAL.titulo}
      sub={startsAt ? `${fmtDayShort(startsAt)}${cd ? ` · faltan ${cd.days} días` : ''}${lugar ? ` · ${lugar}` : ''}` : 'Votando fecha y lugar'}
      bg={`linear-gradient(0deg, rgba(8,10,17,.88), rgba(8,10,17,.15)), url(${BASE + (edition.heroPhoto ?? FOTOS[0].src)}) center 45% / cover`}
      tiles={tilesFrom(nav.comida, TONES.gold, extra).sort((a, b) => Number(!!b.live) - Number(!!a.live))}
    />
  )
}

// ---------- FMO ----------
function FmoHub() {
  const nav = useNav()
  const now = useNow(60000)
  const year = yearOf(now)
  const players = useFmoPlayers()
  const { rows } = useFmoMatches()
  const next = upcomingMatches(rows).find((m) => m.playedAt >= now - 12 * 3600000)
  const played = rows.filter((m) => m.status === 'PLAYED' && yearOf(m.playedAt) === year).length
  const leader = splitRanking(ranking(computeStats(rows, year)), (s) => s.played).ranked[0]
  const extra: Record<string, Extra> = {
    '/fmo': { sub: next ? `Próximo: ${fmtDayShort(next.playedAt)}` : `${played} jugados en ${year}` },
    '/fmo/ranking': { sub: leader ? `Puntero: ${players.nameOf(leader.playerId)}` : 'Todavía sin partidos' },
    '/fmo/jugadores': { sub: `${players.list.length} jugadores` },
    '/fmo/versus': { sub: 'Compará a dos jugadores' },
  }
  return <Hub title="FMO" sub="Fútbol de la banda" bg={sportBg('#0f4d24', '#1b7f3b')} art={<Goal size={110} />} tiles={tilesFrom(nav.fmo, TONES.fmo, extra)} />
}

// ---------- Pádel ----------
function PadelHub() {
  const nav = useNav()
  const now = useNow(60000)
  const year = yearOf(now)
  const players = useFmoPlayers()
  const { rows } = usePadelMatches()
  const { rows: tours } = usePadelTournaments()
  const played = rows.filter((m) => m.status === 'PLAYED' && yearOf(m.playedAt) === year).length
  const leader = splitRanking(padelRanking(computePadelStats(rows, year)), (s) => s.played).ranked[0]
  const tour = tours
    .map((t) => ({ t, st: padelTournamentState(t, rows) }))
    .filter((x) => !x.st.champion)
    .sort((a, b) => b.t.createdAt - a.t.createdAt)[0]
  const live = tour && allFixtures(tour.st).some((f) => f.live) ? 'En cancha' : null
  const extra: Record<string, Extra> = {
    '/padel': { sub: `${played} jugados en ${year}` },
    '/padel/torneos': { sub: tour ? `${tour.t.name} en juego` : `${tours.length} ${tours.length === 1 ? 'torneo' : 'torneos'}` },
    '/padel/ranking': { sub: leader ? `Puntero: ${players.nameOf(leader.id)}` : 'Todavía sin partidos' },
    '/padel/parejas': { sub: 'Las duplas que más ganan' },
    '/padel/jugadores': { sub: 'La ficha de cada uno' },
    '/padel/versus': { sub: 'Compará a dos jugadores' },
  }
  const tiles = tilesFrom(nav.padel, TONES.padel, extra)
  // El torneo en juego va primero, con su logo
  if (tour) {
    const logo = isCopa(tour.t) ? lookAsset(tour.t, 'logo') : null
    tiles.unshift({
      to: `/padel/torneo/${tour.t.id}`,
      title: tour.t.name,
      sub: 'El torneo y la carga de resultados',
      icon: logo ? <img src={logo} alt="" className="w-[78%] h-[78%] object-contain" /> : <PadelIcon size={26} />,
      tone: isCopa(tour.t) ? TONES.copa : TONES.padel,
      live,
    })
  }
  return <Hub title="Pádel" sub="Circuito de la banda" bg={sportBg('#06112a', '#12306b')} art={<PadelIcon size={110} />} tiles={tiles} />
}

// ---------- Golf ----------
function GolfHub() {
  const nav = useNav()
  const now = useNow(60000)
  const year = yearOf(now)
  const players = useFmoPlayers()
  const { rows } = useGolfRounds()
  const cfg = useGolfConfig()
  const courses = useGolfCourses()
  const next = upcomingRounds(rows).find((r) => r.playedAt >= now - 12 * 3600000)
  const played = rows.filter((r) => r.status === 'PLAYED' && yearOf(r.playedAt) === year).length
  const leader = splitRanking(meritTable(rows, cfg.points, year), (s) => s.rounds).ranked[0]
  const extra: Record<string, Extra> = {
    '/golf': { sub: next ? `Próximo: ${fmtDayShort(next.playedAt)}` : `${played} jugados en ${year}` },
    '/golf/ranking': { sub: leader ? `Puntero: ${players.nameOf(leader.playerId)}` : 'Todavía sin partidos' },
    '/golf/jugadores': { sub: 'Hándicap de cada uno' },
    '/golf/modalidades': { sub: '1 vs 1, Four ball y Laguneada' },
    '/golf/canchas': { sub: `${courses.active.length} canchas` },
    '/golf/comision': { sub: 'Propuestas y decisiones' },
  }
  return <Hub title="Golf" sub="La comisión y los partidos" bg={sportBg('#1d4429', '#2f6b3f')} art={<Flag size={110} />} tiles={tilesFrom(nav.golf, TONES.golf, extra)} />
}

// ---------- Truco ----------
function TrucoHub() {
  const nav = useNav()
  const now = useNow(60000)
  const year = yearOf(now)
  const players = useFmoPlayers()
  const { rows } = useTrucoMatches()
  const { rows: tours } = useTrucoTournaments()
  const played = rows.filter((m) => m.status === 'PLAYED' && yearOf(m.playedAt) === year).length
  const leader = splitRanking(trucoRanking(computeTrucoStats(rows, year)), (s) => s.played).ranked[0]
  const liveMatch = rows.filter((m) => m.status === 'LIVE').sort((a, b) => b.updatedAt - a.updatedAt)[0]
  const extra: Record<string, Extra> = {
    '/truco': { sub: `${played} jugados en ${year}` },
    '/truco/ranking': { sub: leader ? `Puntero: ${players.nameOf(leader.id)}` : 'Todavía sin partidos' },
    '/truco/torneos': { sub: `${tours.length} ${tours.length === 1 ? 'torneo' : 'torneos'}` },
    '/truco/versus': { sub: 'Compará y simulá un partido' },
    '/truco/reglas': { sub: 'El reglamento' },
  }
  const tiles = tilesFrom(nav.truco, TONES.red, extra)
  if (liveMatch) {
    tiles.unshift({
      to: `/truco/partido/${liveMatch.id}`,
      title: 'Partido en vivo',
      sub: `${teamLabel(liveMatch, 'A', players)} ${liveMatch.scoreA} a ${liveMatch.scoreB} ${teamLabel(liveMatch, 'B', players)}`,
      icon: <Spade size={26} />,
      tone: TONES.red,
      live: 'En vivo',
    })
  }
  return <Hub title="Truco" sub="Fósforos, torneos y ranking" bg={sportBg('#5c1009', '#b42318')} art={<Spade size={110} />} tiles={tiles} />
}

// ---------- Fútbol tenis (pedido de Agus, 7/12/2026) ----------
function FutTenisHub() {
  const nav = useNav()
  const now = useNow(60000)
  const year = yearOf(now)
  const players = useFmoPlayers()
  const { rows } = useFutTenisMatches()
  const played = rows.filter((m) => m.status === 'PLAYED' && yearOf(m.playedAt) === year).length
  const leader = splitRanking(futtenisRanking(computeFutTenisStats(rows, year)), (s) => s.played).ranked[0]
  const extra: Record<string, Extra> = {
    '/futbol-tenis': { sub: `${played} jugados en ${year}` },
    '/futbol-tenis/ranking': { sub: leader ? `Puntero: ${players.nameOf(leader.id)}` : 'Todavía sin partidos' },
  }
  return <Hub title="Fútbol tenis" sub="2 vs 2, 3 vs 3 o 4 vs 4" bg={sportBg('#7c2d12', '#ea580c')} art={<Volleyball size={110} />} tiles={tilesFrom(nav.futtenis, TONES.futtenis, extra)} />
}
