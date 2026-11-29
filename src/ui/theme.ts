import { useCallback, useEffect, useState } from 'react'

// Tema de la web. Por defecto, oscuro (pedido de Agus, 29/11/2026). Sólo se recuerda el tema cuando
// alguien toca el botón de arriba: antes se guardaba solo al abrir la web, por eso la clave es nueva
// y la vieja ('cerrucho-theme') ya no se lee.
export type Theme = 'light' | 'dark'
const KEY = 'cerrucho-tema-elegido'

export function savedTheme(): Theme {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    /* nada */
  }
  return 'dark'
}

export function applyTheme(t: Theme) {
  document.documentElement.setAttribute('data-theme', t)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#0c0e14' : '#f5f6fa')
}

export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(savedTheme)
  useEffect(() => {
    applyTheme(theme)
  }, [theme])
  const toggle = useCallback(
    () =>
      setTheme((t) => {
        const next = t === 'dark' ? 'light' : 'dark'
        try {
          localStorage.setItem(KEY, next)
        } catch {
          /* nada */
        }
        return next
      }),
    [],
  )
  return [theme, toggle]
}
