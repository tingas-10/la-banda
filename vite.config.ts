import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// La web se publica en GitHub Pages bajo /la-banda/ (hasta el 29/11/2026 era /cerrucho-comida-anual-2026/,
// que ahora redirige acá desde el repo tingas-10/cerrucho-comida-anual-2026).
// Si algún día se mueve a un dominio propio, cambiar `base` a '/'.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: '/la-banda/',
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
  },
  test: {
    include: ['src/**/*.test.ts'],
  },
} as Parameters<typeof defineConfig>[0])
