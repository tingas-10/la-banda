// Portada de La Banda del cerrucho: una sola pantalla con un botón por sección (pedido de Agus, 26/11/2026).
// Cada botón tiene su ícono y una línea al día (próximo partido, puntero, torneo en juego, próximo cumpleaños…).
// Comida, FMO, Pádel, Golf y Truco llevan a la pantalla de la sección, con un botón por subsección (2/12/2026).
import { Archive, Cake, Flag, Goal, ImageIcon, LogIn, Spade, Users, UtensilsCrossed } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { EDICION_ACTUAL } from '../content/config'
import { FOTOS } from '../content/galeria'
import { useSession } from '../data/DataContext'
import { useEdition, useMembers, useNow } from '../data/hooks'
import { upcoming } from '../domain/birthdays'
import { computeStats, ranking, upcomingMatches, yearOf } from '../domain/fmo'
import { splitRanking } from '../domain/beach'
import { fmtDayShort } from '../domain/format'
import { meritTable, upcomingRounds } from '../domain/golf'
import { computePadelStats, padelRanking } from '../domain/padel'
import { allFixtures, tournamentState as padelTournamentState } from '../domain/padelTorneo'
import { computeTrucoStats, trucoRanking } from '../domain/truco'
import { PadelIcon } from '../ui/Shell'
import { TONES, TileGrid, TileHero, TilePage, type Tile } from '../ui/Tiles'
import { useFmoMatches, useFmoPlayers } from './fmo/fmoShared'
import { useGolfConfig, useGolfRounds } from './golf/golfShared'
import { usePadelMatches } from './padel/padelShared'
import { isCopa, lookAsset, usePadelTournaments } from './padel/padelTorneoShared'
import { teamLabel, useTrucoMatches } from './truco/trucoShared'

const BASE = import.meta.env.BASE_URL

export function BandaHome() {
  const { isMember, member } = useSession()
  const now = useNow(60000)
  const year = yearOf(now)
  const { data: edition } = useEdition()
  const members = useMembers()
  const players = useFmoPlayers()
  const { rows: fmo } = useFmoMatches()
  const { rows: padel } = usePadelMatches()
  const { rows: padelTours } = usePadelTournaments()
  const { rows: golfRounds } = useGolfRounds()
  const golfCfg = useGolfConfig()
  const { rows: truco } = useTrucoMatches()

  const tiles = useMemo<Tile[]>(() => {
    const soon = (ms: number) => ms >= now - 12 * 3600000
    const fmoNext = upcomingMatches(fmo).find((m) => soon(m.playedAt))
    const fmoLeader = splitRanking(ranking(computeStats(fmo, year)), (s) => s.played).ranked[0]
    const tour = padelTours
      .map((t) => ({ t, st: padelTournamentState(t, padel) }))
      .filter((x) => !x.st.champion)
      .sort((a, b) => b.t.createdAt - a.t.createdAt)[0]
    const padelLeader = splitRanking(padelRanking(computePadelStats(padel, year)), (s) => s.played).ranked[0]
    const golfNext = upcomingRounds(golfRounds).find((r) => soon(r.playedAt))
    const golfLeader = splitRanking(meritTable(golfRounds, golfCfg.points, year), (s) => s.rounds).ranked[0]
    const trucoLive = truco.filter((m) => m.status === 'LIVE').sort((a, b) => b.updatedAt - a.updatedAt)[0]
    const trucoLeader = splitRanking(trucoRanking(computeTrucoStats(truco, year)), (s) => s.played).ranked[0]
    const bday = upcoming(members.list.filter((m) => m.status !== 'suspended'), 1, now)[0]
    const lead = (id: string | undefined) => (id ? `Puntero: ${players.nameOf(id)}` : 'Todavía sin partidos')
    return [
      {
        to: '/seccion/comida',
        title: edition?.title || EDICION_ACTUAL.titulo,
        sub: edition?.date.startsAt ? fmtDayShort(edition.date.startsAt) : 'Votando fecha y lugar',
        icon: <UtensilsCrossed size={26} />,
        tone: TONES.gold,
      },
      {
        to: '/seccion/fmo',
        title: 'FMO',
        sub: fmoNext ? `Próximo: ${fmtDayShort(fmoNext.playedAt)}` : lead(fmoLeader?.playerId),
        icon: <Goal size={26} />,
        tone: TONES.fmo,
      },
      {
        to: '/seccion/padel',
        title: 'Pádel',
        sub: tour ? `${tour.t.name} en juego` : lead(padelLeader?.id),
        icon: tour && isCopa(tour.t) && lookAsset(tour.t, 'logo') ? <img src={lookAsset(tour.t, 'logo')!} alt="" className="w-[78%] h-[78%] object-contain" /> : <PadelIcon size={26} />,
        tone: tour && isCopa(tour.t) ? TONES.copa : TONES.padel,
        live: tour && allFixtures(tour.st).some((f) => f.live) ? 'En cancha' : null,
      },
      {
        to: '/seccion/golf',
        title: 'Golf',
        sub: golfNext ? `Próximo: ${fmtDayShort(golfNext.playedAt)}` : lead(golfLeader?.playerId),
        icon: <Flag size={26} />,
        tone: TONES.golf,
      },
      {
        to: '/seccion/truco',
        title: 'Truco',
        sub: trucoLive ? `${teamLabel(trucoLive, 'A', players)} ${trucoLive.scoreA} a ${trucoLive.scoreB} ${teamLabel(trucoLive, 'B', players)}` : lead(trucoLeader?.id),
        icon: <Spade size={26} />,
        tone: TONES.red,
        live: trucoLive ? 'En vivo' : null,
      },
      {
        to: '/cumples',
        title: 'Cumpleaños',
        sub: bday ? `${bday.alias} · ${bday.days === 0 ? 'hoy' : bday.days === 1 ? 'mañana' : `en ${bday.days} días`}` : 'Cargá el tuyo',
        icon: <Cake size={26} />,
        tone: TONES.pink,
      },
      {
        to: '/galeria',
        title: 'Galería',
        sub: 'Fotos de la banda',
        icon: <ImageIcon size={26} />,
        tone: TONES.blue,
      },
      isMember
        ? { to: '/miembros', title: 'Miembros', sub: `${members.list.filter((m) => m.status !== 'suspended').length} en la banda`, icon: <Users size={26} />, tone: TONES.violet }
        : { to: '/archivo', title: 'Archivo', sub: 'Comidas anteriores', icon: <Archive size={26} />, tone: TONES.violet },
    ]
  }, [edition, fmo, padel, padelTours, golfRounds, golfCfg.points, truco, members.list, players, now, year, isMember])

  const hero = BASE + (edition?.heroPhoto ?? FOTOS[0].src)

  return (
    <TilePage>
      <TileHero
        title="La Banda del cerrucho."
        sub={isMember && member ? `Hola, ${member.alias}.` : 'Elegí a dónde ir.'}
        bg={`linear-gradient(0deg, rgba(8,10,17,.88), rgba(8,10,17,.15)), url(${hero}) center 45% / cover`}
        aside={
          !isMember ? (
            <Link to="/entrar" className="btn btn-gold btn-sm shrink-0 relative">
              <LogIn size={16} /> Entrar
            </Link>
          ) : null
        }
      />
      <TileGrid tiles={tiles} label="Secciones" />
    </TilePage>
  )
}
