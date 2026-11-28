// Popup del día del Tucán Open (pedido de Agus, 28/11/2026), con el look de noche de copa y el trofeo arriba.
// A Agus (id 'owner') le sale el día de la vista previa y el día del torneo, una vez por día.
// Al resto le sale el día del torneo, una sola vez (por celular o compu). El botón lleva directo al torneo.
import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { TUCAN_POPUP } from '../content/padel'
import { useSession } from '../data/DataContext'
import { IS_DEMO } from '../data/env'
import { useDoc } from '../data/hooks'
import { P } from '../data/paths'
import type { PadelTournament } from '../data/types'
import { fmtDayLong, msToLocalParts } from '../domain/format'

const tournamentId = IS_DEMO ? TUCAN_POPUP.demoTournamentId : TUCAN_POPUP.tournamentId
const today = () => msToLocalParts(Date.now()).date

function seen(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}
function markSeen(key: string) {
  try {
    localStorage.setItem(key, '1')
  } catch {
    /* sin almacenamiento: puede volver a salir, no pasa nada */
  }
}

/** ¿Hoy toca el popup del torneo? (para que no se le encime otro popup ese día) */
export function tucanPopupDay(memberId: string | null): boolean {
  const d = today()
  return d === TUCAN_POPUP.dia || (memberId === 'owner' && TUCAN_POPUP.vistaPreviaAgus.includes(d))
}

export function TucanPopup() {
  const { memberId } = useSession()
  const navigate = useNavigate()
  const doc = useDoc<PadelTournament>(P.padelTournament(tournamentId))
  const [open, setOpen] = useState(false)
  const [closed, setClosed] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const t = doc.data
  const d = today()
  const day = t?.date ? msToLocalParts(t.date).date : TUCAN_POPUP.dia
  const isAgus = memberId === 'owner'
  const due = d === day || (isAgus && TUCAN_POPUP.vistaPreviaAgus.includes(d))
  const key = isAgus ? `cerrucho-popup-tucan-agus-${d}` : `cerrucho-popup-tucan-${tournamentId}`

  useEffect(() => {
    if (closed || open || doc.loading || !t || !due || seen(key)) return
    markSeen(key)
    setOpen(true)
  }, [closed, open, doc.loading, t, due, key])

  const close = () => {
    setOpen(false)
    setClosed(true)
  }

  useEffect(() => {
    if (!open) return
    ref.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open])

  if (!open || !t) return null
  const trophy = t.look?.trophy ? import.meta.env.BASE_URL + t.look.trophy : null
  const groups = t.groups?.length ?? 0
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pt-28" role="presentation">
      <div className="absolute inset-0 bg-black/75 backdrop-blur-[3px]" onClick={close} aria-hidden />
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={`Hoy es el ${t.name}`}
        className="copa copa-bg relative w-full max-w-[400px] rounded-[24px] border border-[#d4af37]/80 text-center px-6 pb-6 shadow-[0_20px_60px_rgba(0,0,0,.6)] pop-in outline-none"
      >
        <button type="button" onClick={close} className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 grid place-items-center z-10" aria-label="Cerrar">
          <X size={18} />
        </button>
        {trophy ? <img src={trophy} alt={`Copa del ${t.name}`} className="block mx-auto h-[200px] w-auto -mt-[112px] drop-shadow-[0_12px_26px_rgba(212,175,55,.4)]" /> : <div className="pt-8" />}
        {/* A Agus le sale el día antes como vista previa: igual que lo van a ver todos el día del torneo. */}
        <p className="copa-eyebrow mt-3">{fmtDayLong(t.date ?? Date.now())}</p>
        <p className="copa-title text-[28px] mt-2 text-[#f5f5f0]">Hoy se juega el</p>
        <h2 className="copa-title copa-gold-text text-[58px] leading-[0.9] mt-0.5">{t.name}</h2>
        <p className="text-[15px] text-[#f5f5f0]/85 mt-3">El torneo de pádel de la gloria eterna.</p>
        <p className="text-[14px] text-[#f5f5f0]/60 mt-1">
          {t.pairs.length} parejas{groups ? `, ${groups} grupos` : ''} y una sola copa.
        </p>
        <button
          type="button"
          onClick={() => {
            close()
            navigate(`/padel/torneo/${t.id}`)
          }}
          className="btn btn-copa w-full !min-h-[50px] !text-base mt-5"
        >
          Ir al {t.name}
        </button>
        <button type="button" onClick={close} className="mt-2 min-h-[40px] text-[14px] text-[#f5f5f0]/60 hover:text-[#f5f5f0]">
          Ahora no
        </button>
      </div>
    </div>
  )
}
