// "On the beach" (pedido de Agus, 7/12/2026), en TODOS los rankings: para entrar hay que haber jugado al menos un
// partido y estar dentro del 80% de los que más jugaron esa disciplina (con el año y el filtro que se esté mirando).
// El 20% que menos jugó queda afuera; si varios empatan en el corte, entran todos los empatados.

/** Qué porcentaje de los que jugaron queda afuera del ranking (los que menos jugaron). */
export const PORCENTAJE_PLAYA = 20

/** Separa la tabla (ya ordenada) en los que entran al ranking y los que van a la playa. Mantiene el orden. */
export function splitRanking<T>(table: T[], played: (t: T) => number): { ranked: T[]; beach: T[] } {
  const withGames = table.filter((t) => played(t) > 0)
  const n = withGames.length
  if (n === 0) return { ranked: [], beach: [] }
  const out = Math.floor((n * PORCENTAJE_PLAYA) / 100)
  if (out === 0) return { ranked: withGames, beach: [] }
  // Partidos del último que se queda: entra todo el que jugó eso o más.
  const threshold = withGames.map(played).sort((a, b) => b - a)[n - out - 1]
  return {
    ranked: withGames.filter((t) => played(t) >= threshold),
    beach: withGames.filter((t) => played(t) < threshold).sort((a, b) => played(b) - played(a)),
  }
}
