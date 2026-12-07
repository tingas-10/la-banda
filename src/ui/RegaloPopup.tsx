// Popup de la entrega de premios (pedido de Agus, 4/12/2026): cuando abre la votación de mejor y peor regalo
// (el lunes 7/12 a las 13 h), a todos los que tienen la web abierta o la abren les sale una vez por celular o compu,
// con un botón que lleva directo a votar. No sale a quien ya votó ni en la pantalla de la votación.
import { Gift, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useSession } from '../data/DataContext'
import { giftVotePhase } from '../data/giftVote'
import { useDoc, useNow } from '../data/hooks'
import { P } from '../data/paths'
import type { GiftVote } from '../data/types'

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

/** ¿Está abierta la votación de regalos? Mientras lo está, este popup reemplaza a los otros. */
export function useGiftVoteLive(): boolean {
  const { slug } = useSession()
  const now = useNow(15000)
  const v = useDoc<GiftVote>(P.giftVote(slug))
  return giftVotePhase(v.data, now) === 'open'
}

export function RegaloPopup() {
  const { slug, memberId, isMember } = useSession()
  const navigate = useNavigate()
  const location = useLocation()
  const voter = useDoc<{ at: number }>(isMember && memberId ? P.giftVoteVoter(slug, memberId) : null)
  const [open, setOpen] = useState(false)
  const [closed, setClosed] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const key = `cerrucho-popup-mejor-regalo-${slug}`
  const to = `/e/${slug}/mejor-regalo`
  const onVotePage = location.pathname === to

  useEffect(() => {
    if (closed || open || voter.loading || seen(key)) return
    markSeen(key)
    // Ya está votando o ya votó: no hace falta el aviso.
    if (onVotePage || voter.data) return
    setOpen(true)
  }, [closed, open, voter.loading, voter.data, key, onVotePage])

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

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="presentation">
      <div className="absolute inset-0 bg-black/75 backdrop-blur-[3px]" onClick={close} aria-hidden />
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Votá el mejor y el peor regalo"
        className="relative w-full max-w-[400px] rounded-[24px] border border-[#d9b45f]/70 bg-[#12141c] text-white text-center px-6 pt-8 pb-6 shadow-[0_20px_60px_rgba(0,0,0,.6)] pop-in outline-none"
      >
        <button type="button" onClick={close} className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 grid place-items-center" aria-label="Cerrar">
          <X size={18} />
        </button>
        <span className="mx-auto w-20 h-20 rounded-full grid place-items-center text-[#191409]" style={{ background: 'linear-gradient(135deg, #f8e3a0, #b8862b 60%, #f1d27a)' }} aria-hidden>
          <Gift size={40} />
        </span>
        <p className="text-[11px] uppercase tracking-[.18em] font-bold text-[#e7c877] mt-4 flex items-center justify-center gap-2">
          <span className="tour-live !text-[10px] !px-1.5">En vivo</span> Entrega de premios
        </p>
        <h2 className="text-[30px] font-extrabold leading-[1.02] tracking-[-0.03em] mt-2">Votá el mejor y el peor regalo</h2>
        <p className="text-[15px] text-white/80 mt-3">Se vota mientras se abren los regalos. Con el último regalo se cierra la votación y se ven los ganadores de los premios.</p>
        <button
          type="button"
          onClick={() => {
            close()
            navigate(to)
          }}
          className="btn btn-gold w-full !min-h-[50px] !text-base mt-5"
        >
          Votar ahora
        </button>
        <button type="button" onClick={close} className="mt-2 min-h-[40px] text-[14px] text-white/60 hover:text-white">
          Ahora no
        </button>
      </div>
    </div>
  )
}
