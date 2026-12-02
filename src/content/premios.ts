// ============================================================
// CONTENIDO EDITABLE · Categorías iniciales de premios
// Se cargan como borrador al crear una edición. Después se editan desde Administración > Premios
// mientras la categoría no esté abierta. No agregar categorías acá para una edición ya creada:
// hacerlo desde el panel.
// ============================================================

export type Eligibilidad = 'VAO' | 'EDITION'

// El VAO (Viaje Anual Obligatorio) todavía no forma parte de la web. Con `false` se ocultan sus
// tres premios y la columna "Fue al VAO". Para sumarlo más adelante, pasar a `true`.
export const VAO_ACTIVO = false

export interface CategoriaInicial {
  code: string
  label: string
  description: string
  eligibility: Eligibilidad
  order: number
  // Si es true, el título muestra el año siguiente de la edición (ej. "Promesa 2027").
  anioSiguiente?: boolean
}

export const CATEGORIAS_INICIALES: CategoriaInicial[] = [
  { code: 'revelacion_vao', label: 'Revelación VAO', description: 'La sorpresa del Viaje Anual Obligatorio', eligibility: 'VAO', order: 1 },
  { code: 'mvp_vao', label: 'MVP VAO', description: 'El más valioso del Viaje Anual Obligatorio', eligibility: 'VAO', order: 2 },
  { code: 'rey_noche_vao', label: 'Rey de la noche VAO', description: 'El protagonista de las noches del VAO', eligibility: 'VAO', order: 3 },
  { code: 'the_rat', label: 'The Rat', description: 'El que más cuidó el bolsillo este año', eligibility: 'EDITION', order: 4 },
  { code: 'pollera', label: 'Pollera', description: 'El que más se ganó este título durante el año', eligibility: 'EDITION', order: 5 },
  { code: 'cerrucho', label: 'Cerru del año', description: 'El que más hizo honor al nombre del grupo', eligibility: 'EDITION', order: 6 },
  { code: 'promesa', label: 'Promesa', description: 'El que promete sorprendernos el año que viene', eligibility: 'EDITION', order: 7, anioSiguiente: true },
  { code: 'amigo_oro', label: 'Amigo de Oro', description: 'El que siempre estuvo cuando hizo falta', eligibility: 'EDITION', order: 8 },
  { code: 'presidente', label: 'Presidente', description: 'El elegido para representar y movilizar a la banda', eligibility: 'EDITION', order: 9, anioSiguiente: true },
  // Pedido de Facu (presidente 2026), 1/12/2026. No es del VAO aunque lo nombre: lo vota toda la banda.
  { code: 'presidente_vao', label: 'Presidente VAO', description: 'El elegido para organizar el Viaje Anual Obligatorio', eligibility: 'EDITION', order: 10, anioSiguiente: true },
  { code: 'deportista', label: 'Mejor deportista del año', description: 'El que más brilló en la cancha este año', eligibility: 'EDITION', order: 11 },
  { code: 'mal_vestiti', label: 'Mal vestiti', description: 'El que peor se vistió este año', eligibility: 'EDITION', order: 12 },
]

// Clave especial para "Nadie lo merece". No cambiar: la usan las reglas y el conteo.
export const NOBODY = 'NOBODY'
export const NOBODY_LABEL = 'Nadie lo merece'
// Diferencia mínima entre primero y segundo para ganar en primera ronda. Con 4 (audio de Agus, 1/12/2026):
// si el primero le saca 3 votos o menos al segundo, hay ballotage entre los que quedaron a 3 o menos del primero.
export const MARGEN_PRIMERA_RONDA = 4

// Reglas de los premios. Las cambian el presidente y Agus desde el panel del presidente (pedido de Agus, 2/12/2026)
// y se guardan en `editions/{slug}.awardRules`. Estos son los valores si nadie las tocó.
export interface AwardRules {
  margin: number // el primero gana directo si le saca esta diferencia o más al segundo (ballotage con margin - 1 o menos)
  finalists: 'within' | 'top2' // al ballotage: todos los que quedaron cerca del primero, o sólo los dos primeros
  allowNobody: boolean // "Nadie lo merece" es una opción
  allowSelf: boolean // cada uno se puede votar a sí mismo
}

export const REGLAS_PREMIOS_INICIALES: AwardRules = { margin: MARGEN_PRIMERA_RONDA, finalists: 'within', allowNobody: true, allowSelf: true }

const votos = (n: number) => (n === 1 ? 'un voto' : `${n} votos`)

/** Las reglas en castellano, una por renglón (página de Premios y panel del presidente). */
export function reglasTexto(r: AwardRules): string[] {
  const gap = r.margin - 1
  return [
    gap <= 0 ? 'Si el primero y el segundo empatan, hay ballotage.' : `Si el primero le saca ${votos(gap)} o menos al segundo, hay ballotage.`,
    r.finalists === 'top2'
      ? 'Al ballotage pasan los dos primeros y los que empaten con el segundo.'
      : gap <= 0
        ? 'Al ballotage pasan todos los empatados en el primer puesto.'
        : `Al ballotage pasan todos los que quedaron a ${votos(gap)} o menos del primero.`,
    'En el ballotage gana el más votado. Si empatan, queda empate.',
    r.allowNobody ? `Se puede votar "${NOBODY_LABEL}".` : `No está la opción "${NOBODY_LABEL}".`,
    r.allowSelf ? 'Te podés votar a vos mismo.' : 'No te podés votar a vos mismo.',
  ]
}
