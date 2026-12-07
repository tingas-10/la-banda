// Aviso de versión nueva (7/12/2026): una pestaña abierta desde antes de publicar sigue con el código viejo y no ve
// los cambios (le pasó a Agus con los resultados de premios en la comida). Cada minuto, y al volver a la pestaña,
// se baja el index.html publicado sin caché y se compara su script con el que está cargado. Si cambió, sale el aviso
// con un botón para recargar. No recarga solo: alguien puede estar votando o cargando un partido.
import { RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from './components'

const SCRIPT = /assets\/index-[\w-]+\.js/

function loadedScript(): string | null {
  for (const s of Array.from(document.querySelectorAll('script[src]'))) {
    const m = (s.getAttribute('src') ?? '').match(SCRIPT)
    if (m) return m[0]
  }
  return null
}

async function publishedScript(): Promise<string | null> {
  const r = await fetch(`${import.meta.env.BASE_URL}index.html?v=${Date.now()}`, { cache: 'no-store' })
  if (!r.ok) return null
  return (await r.text()).match(SCRIPT)?.[0] ?? null
}

export function UpdateBanner() {
  const [stale, setStale] = useState(false)

  useEffect(() => {
    // En desarrollo no hay index.html armado para comparar.
    if (import.meta.env.DEV) return
    const mine = loadedScript()
    if (!mine) return
    let stop = false
    const check = async () => {
      if (stop || document.visibilityState !== 'visible') return
      try {
        const published = await publishedScript()
        if (!stop && published && published !== mine) setStale(true)
      } catch {
        /* sin conexión: se vuelve a probar en el próximo minuto */
      }
    }
    const t = window.setInterval(() => void check(), 60_000)
    const onVisible = () => void check()
    document.addEventListener('visibilitychange', onVisible)
    void check()
    return () => {
      stop = true
      window.clearInterval(t)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  if (!stale) return null
  return (
    <div
      className="fixed left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-24px)] max-w-md card flex items-center gap-3 px-4 py-3 shadow-lg pop-in"
      style={{ top: 'max(12px, env(safe-area-inset-top))' }}
      role="status"
      aria-live="polite"
    >
      <RefreshCw size={18} className="shrink-0 text-gold" aria-hidden />
      <p className="small font-semibold flex-1">Hay una versión nueva.</p>
      <Button size="sm" variant="gold" onClick={() => window.location.reload()}>
        Actualizar
      </Button>
    </div>
  )
}
