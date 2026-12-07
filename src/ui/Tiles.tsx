// Botones grandes con ícono y una línea al día. Los usan la portada y la pantalla de cada sección
// (portada: pedido de Agus 26/11/2026; secciones: 2/12/2026).
import { ChevronLeft } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router-dom'

export interface Tile {
  to: string
  title: string
  sub: string
  icon: ReactNode
  tone: string // colores del ícono
  live?: string | null // cartel rojo: en vivo, en cancha
  todo?: string | null // cartel dorado: algo que te toca hacer
}

/** Colores de ícono de la portada. */
export const TONES = {
  gold: 'bg-[#d9b45f]/20 text-[#9a7420] dark:text-[#e7c877]',
  fmo: 'bg-[#1b7f3b]/15 text-[#1b7f3b] dark:text-[#7bd88f]',
  padel: 'bg-[#06112a] text-[#d6f21d]',
  golf: 'bg-[#2f6b3f]/15 text-[#2f6b3f] dark:text-[#8fd4a0]',
  red: 'bg-[#b42318]/12 text-[#b42318] dark:text-[#ff8a80]',
  pink: 'bg-[#d63384]/12 text-[#b0246b] dark:text-[#f38ab8]',
  blue: 'bg-[#2364b8]/12 text-[#1d58a5] dark:text-[#8ab6f0]',
  violet: 'bg-[#6d4bc4]/12 text-[#5b3db0] dark:text-[#b9a4f2]',
  copa: 'bg-[#0d0e12] ring-1 ring-[#d4af37]/70',
  futtenis: 'bg-[#c2410c]/12 text-[#c2410c] dark:text-[#fdba74]',
} as const

/** Para las secciones: un color distinto por botón, empezando por el de la sección. */
export function toneCycle(first: string): string[] {
  const rest = [TONES.gold, TONES.blue, TONES.fmo, TONES.pink, TONES.violet, TONES.red].filter((t) => t !== first)
  return [first, ...rest]
}

/** Pantalla de botones: en el celular ocupa justo el alto entre la barra de arriba y la de abajo. */
export function TilePage({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3 h-[calc(100dvh-188px)] min-h-[420px] md:h-auto md:min-h-0 md:gap-4">{children}</div>
}

/** Banner de arriba. `bg` es el fondo (foto o degradé); `back` agrega el link a la portada. */
export function TileHero({ title, sub, bg, back, aside, art }: { title: string; sub?: ReactNode; bg: string; back?: boolean; aside?: ReactNode; art?: ReactNode }) {
  return (
    <div
      className="relative rounded-[20px] overflow-hidden shrink-0 h-[clamp(80px,14dvh,124px)] md:h-[190px] flex items-end justify-between gap-3 px-5 pb-3.5 md:px-8 md:pb-6 text-white"
      style={{ background: bg }}
    >
      {back ? (
        <Link to="/" className="absolute top-2.5 left-3.5 md:top-4 md:left-7 flex items-center gap-0.5 text-[12.5px] md:text-sm font-semibold text-[#f2e7c8]/90 hover:text-white">
          <ChevronLeft size={16} aria-hidden /> Inicio
        </Link>
      ) : null}
      {art ? <span className="absolute right-4 md:right-8 top-1/2 -translate-y-1/2 opacity-20 pointer-events-none" aria-hidden>{art}</span> : null}
      <div className="min-w-0 relative">
        <h1 className="font-extrabold tracking-[-0.04em] leading-[0.95] text-[28px] short:text-[24px] md:text-[52px]">{title}</h1>
        {sub ? <p className="text-[#f2e7c8] text-sm md:text-base mt-1 truncate">{sub}</p> : null}
      </div>
      {aside}
    </div>
  )
}

export function TileGrid({ tiles, label, compact = false }: { tiles: Tile[]; label: string; compact?: boolean }) {
  const rows = Math.ceil(tiles.length / 2)
  // Con tres filas o más, los botones se estiran hasta llenar la pantalla del celular; con menos, tienen su alto.
  // Una fila nunca queda más baja que su contenido: si no entra, la página baja un poco en vez de cortar el texto.
  const fill = rows >= 3
  // compact: en el celular el ícono va al costado del texto (como en los celulares bajos), para que entren muchos botones.
  const c = (cls: string) => (compact ? cls : '')
  return (
    <nav
      aria-label={label}
      style={{ '--rows': rows } as CSSProperties}
      className={`grid grid-cols-2 lg:grid-cols-4 gap-2.5 md:gap-3 ${fill ? 'flex-1 min-h-0 grid-rows-[repeat(var(--rows),minmax(min-content,1fr))] md:flex-none md:grid-rows-none' : ''}`}
    >
      {tiles.map((t) => (
        <Link
          key={t.to + t.title}
          to={t.to}
          className={`card relative min-h-0 overflow-hidden flex flex-col short:flex-row short:items-center gap-2 short:gap-2 p-3 short:p-2.5 md:p-4 md:min-h-[150px] hover:border-[var(--gold)] active:scale-[.98] transition ${fill ? '' : 'min-h-[128px] short:min-h-[72px]'} ${c('max-md:flex-row max-md:items-center max-md:p-2.5 max-md:min-h-[72px]')}`}
        >
          {t.live ? (
            <span className={`tour-live absolute top-2 right-2 !text-[10px] !px-1.5 short:hidden ${c('max-md:hidden')}`}>{t.live}</span>
          ) : t.todo ? (
            <span className={`absolute top-2 right-2 rounded-full bg-[var(--gold)] text-[#1a1408] text-[10px] font-extrabold uppercase tracking-wide px-1.5 py-0.5 short:hidden ${c('max-md:hidden')}`}>{t.todo}</span>
          ) : null}
          <span className={`relative shrink-0 w-11 h-11 short:w-9 short:h-9 short:rounded-xl short:[&>svg]:w-5 short:[&>svg]:h-5 md:w-14 md:h-14 rounded-2xl grid place-items-center ${t.tone} ${c('max-md:w-9 max-md:h-9 max-md:rounded-xl max-md:[&>svg]:w-5 max-md:[&>svg]:h-5')}`}>
            {t.icon}
            {/* En celulares bajos, en vez del cartel, un punto sobre el ícono */}
            {t.live ? (
              <span className={`hidden short:block absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#e5262b] ring-2 ring-[var(--card)] animate-pulse ${c('max-md:block')}`} aria-label={t.live} />
            ) : t.todo ? (
              <span className={`hidden short:block absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[var(--gold)] ring-2 ring-[var(--card)] ${c('max-md:block')}`} aria-label={t.todo} />
            ) : null}
          </span>
          <span className={`mt-auto short:mt-0 min-w-0 ${c('max-md:mt-0')}`}>
            <span className={`block font-extrabold text-[17px] short:text-[14.5px] md:text-xl leading-tight line-clamp-2 ${c('max-md:text-[14.5px]')}`}>{t.title}</span>
            <span className={`block text-[12.5px] short:text-[12px] md:text-sm muted leading-snug truncate short:whitespace-normal short:line-clamp-2 ${c('max-md:whitespace-normal max-md:line-clamp-2 max-md:text-[12px]')}`}>{t.sub}</span>
          </span>
        </Link>
      ))}
    </nav>
  )
}
