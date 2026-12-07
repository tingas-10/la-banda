// ============================================================
// CONTENIDO EDITABLE · Fútbol tenis de la banda (pedido de Agus, 7/12/2026)
// Jugadores por equipo, sets, puntos para ganar el set y puntos del ranking.
// Todo se elige al armar cada partido; acá van las opciones y lo que viene marcado.
// ============================================================

export const FUTTENIS = {
  nombre: 'Fútbol tenis',
  // Jugadores por equipo: 2 vs 2, 3 vs 3 o 4 vs 4.
  tamanos: [2, 3, 4] as const,
  tamanoDefault: 2 as 2 | 3 | 4,
  // Sets del partido: a 1 set, al mejor de 3 o al mejor de 5.
  formatos: [1, 3, 5] as const,
  formatoDefault: 3 as 1 | 3 | 5,
  // Puntos para ganar un set (se puede cambiar en cada partido).
  puntosSetDefault: 15,
  // Puntos del ranking para cada jugador del equipo que gana (el que pierde suma 0).
  puntos: { 1: 2, 3: 3, 5: 4 } as Record<number, number>,
} as const

export function formatoLabel(bestOf: number): string {
  return bestOf === 1 ? 'A 1 set' : `Al mejor de ${bestOf}`
}

export function tamanoLabel(n: number): string {
  return `${n} vs ${n}`
}
