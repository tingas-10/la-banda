// Prueba las reglas de Firestore contra el probador oficial de Firebase (no publica nada).
// Uso: GOOGLE_ACCESS_TOKEN=<token del dueño del proyecto> node scripts/test-rules.mjs
// El token se genera en la PC de Agus y nunca se guarda en el repo.
import fs from 'node:fs'

const PROJECT = 'cerrucho-comida-anual-2026'
if (!process.env.GOOGLE_ACCESS_TOKEN) {
  console.error('Falta GOOGLE_ACCESS_TOKEN (token de acceso de la cuenta dueña del proyecto de Firebase).')
  process.exit(1)
}
const tok = { access_token: process.env.GOOGLE_ACCESS_TOKEN }

const D = '/databases/(default)/documents'
const NOW = '2026-10-15T15:00:00Z'
const NOW_MS = Date.parse(NOW)

// Personas de prueba
const people = {
  agus: { uid: 'uAgus', id: 'owner', member: { status: 'active', role: 'owner' } },
  facu: { uid: 'uFacu', id: 'm-facu', member: { status: 'active', role: 'member' } },
  facuAdmin: { uid: 'uFacuA', id: 'm-facu', member: { status: 'active', role: 'owner' } }, // presidente y administrador (desde el 27/10)
  ana: { uid: 'uAna', id: 'm-ana', member: { status: 'active', role: 'member' } },
  susp: { uid: 'uSusp', id: 'm-susp', member: { status: 'suspended', role: 'member' } },
  pipe: { uid: 'uPipe', id: 'm-pipe', member: { status: 'active', role: 'member' } },
}

function mockGet(p, data) {
  return { function: 'get', args: [{ exactValue: D + p }], result: { value: { data } } }
}
function mockExists(p, v) {
  return { function: 'exists', args: [{ exactValue: D + p }], result: { value: v } }
}
function identityMocks(who) {
  if (!who) return []
  const p = people[who]
  return [mockExists(`/uids/${p.uid}`, true), mockGet(`/uids/${p.uid}`, { memberId: p.id }), mockGet(`/members/${p.id}`, p.member)]
}
const rolesMocks = [mockExists('/config/roles', true), mockGet('/config/roles', { presidentId: 'm-facu', golfCommission: ['m-ana', 'm-facu'] })]
const award = { candidates: ['m-ana', 'm-facu'], finalists: [], electorate: ['m-ana', 'm-facu', 'owner'], state: 'ROUND1_OPEN', round1: { openAt: NOW_MS - 3600000, closeAt: NOW_MS + 3600000 } }
const awardClosed = { ...award, round1: { openAt: NOW_MS - 7200000, closeAt: NOW_MS - 3600000 } }
const awardLater = { ...award, round1: { openAt: NOW_MS + 3600000, closeAt: NOW_MS + 7200000 } }
// Mejor y peor regalo
const GV = '/editions/2026/giftVote/main'
const gvMocks = (v) => [mockGet(GV, v), mockGet('/editions/2026/gift/campaign', { roster: ['m-ana', 'm-facu', 'owner'] })]
const gvOpen = { state: 'OPEN', openAt: NOW_MS - 60000 }
const gvLater = { state: 'OPEN', openAt: NOW_MS + 3600000 }
const gvClosed = { state: 'CLOSED', openAt: NOW_MS - 7200000 }

function tc(name, who, method, p, expectation, opts = {}) {
  const request = { path: D + p, method, time: NOW }
  if (who) request.auth = { uid: people[who].uid, token: { email: 'x@miembros.cerrucho.invalid' } }
  if (opts.data) request.resource = { data: opts.data }
  const t = { request, expectation, functionMocks: [...identityMocks(who), ...rolesMocks, ...(opts.mocks ?? [])] }
  if (opts.existing) t.resource = { data: opts.existing }
  return { name, t }
}

const cases = [
  // Visitante: mira lo público, no toca nada
  tc('visitante lee miembros', null, 'get', '/members/m-ana', 'ALLOW', { existing: { alias: 'Ana' } }),
  tc('visitante lee FMO', null, 'get', '/fmoMatches/x', 'ALLOW', { existing: {} }),
  tc('visitante mira el truco en vivo', null, 'get', '/trucoMatches/x', 'ALLOW', { existing: { status: 'LIVE' } }),
  tc('visitante NO anota truco', null, 'update', '/trucoMatches/x', 'DENY', { existing: { size: 1, target: 30, status: 'LIVE', teamA: ['a'], teamB: ['b'] }, data: { size: 1, target: 30, status: 'LIVE', teamA: ['a'], teamB: ['b'], scoreA: 1 } }),
  tc('miembro anota un punto de truco', 'ana', 'update', '/trucoMatches/x', 'ALLOW', { existing: { size: 1, target: 30, status: 'LIVE', teamA: ['a'], teamB: ['b'], scoreA: 0 }, data: { size: 1, target: 30, status: 'LIVE', teamA: ['a'], teamB: ['b'], scoreA: 1 } }),
  tc('miembro NO guarda un truco con equipos rotos', 'ana', 'create', '/trucoMatches/y', 'DENY', { data: { size: 2, target: 30, status: 'DRAFT', teamA: ['a'], teamB: ['b', 'c'] } }),
  tc('miembro NO guarda un truco a 40', 'ana', 'create', '/trucoMatches/y', 'DENY', { data: { size: 1, target: 40, status: 'DRAFT', teamA: ['a'], teamB: ['b'] } }),
  tc('miembro arma un torneo de truco', 'ana', 'create', '/trucoTournaments/t1', 'ALLOW', { data: { name: 'Copa', createdBy: 'm-ana' } }),
  tc('miembro NO arma un torneo a nombre de otro', 'ana', 'create', '/trucoTournaments/t1', 'DENY', { data: { name: 'Copa', createdBy: 'm-pipe' } }),
  tc('miembro NO borra el torneo de otro', 'ana', 'delete', '/trucoTournaments/t1', 'DENY', { existing: { name: 'Copa', createdBy: 'm-pipe' } }),
  tc('el que armó el torneo lo borra', 'pipe', 'delete', '/trucoTournaments/t1', 'ALLOW', { existing: { name: 'Copa', createdBy: 'm-pipe' } }),
  tc('visitante NO carga FMO', null, 'create', '/fmoMatches/x', 'DENY', { data: { a: 1 } }),
  tc('visitante NO ve asignaciones del regalo', null, 'get', '/editions/2026/giftAssignments/m-ana', 'DENY', { existing: { receiverId: 'm-facu' } }),
  tc('visitante NO lee datos privados', null, 'get', '/memberPrivate/m-ana', 'DENY', { existing: { username: 'ana' } }),
  tc('visitante busca un usuario para entrar', null, 'get', '/logins/ana', 'ALLOW', { existing: { memberId: 'm-ana', email: 'x' } }),
  tc('nadie lista todos los usuarios', null, 'list', '/logins/ana', 'DENY', { existing: {} }),
  tc('visitante NO ve tareas', null, 'get', '/editions/2026/tasks/t1', 'DENY', { existing: {} }),

  // Miembro: lo propio sí, lo ajeno no
  tc('miembro carga FMO', 'ana', 'create', '/fmoMatches/x', 'ALLOW', { data: { a: 1 } }),
  tc('miembro edita su perfil', 'ana', 'update', '/members/m-ana', 'ALLOW', { existing: { alias: 'Ana', role: 'member', status: 'active' }, data: { alias: 'Anita', role: 'member', status: 'active', giftPrefs: 'libros' } }),
  tc('miembro NO se hace administrador', 'ana', 'update', '/members/m-ana', 'DENY', { existing: { alias: 'Ana', role: 'member', status: 'active' }, data: { alias: 'Ana', role: 'owner', status: 'active' } }),
  tc('miembro NO edita el perfil de otro', 'ana', 'update', '/members/m-facu', 'DENY', { existing: { alias: 'Facu', role: 'member' }, data: { alias: 'Facundo', role: 'member' } }),
  tc('miembro ve su asignación', 'ana', 'get', '/editions/2026/giftAssignments/m-ana', 'ALLOW', { existing: { receiverId: 'm-facu' } }),
  tc('miembro NO ve la asignación de otro', 'ana', 'get', '/editions/2026/giftAssignments/m-facu', 'DENY', { existing: { receiverId: 'm-ana' } }),
  tc('miembro NO se vincula una cuenta', 'ana', 'create', '/uids/uOtra', 'DENY', { data: { memberId: 'm-ana' } }),
  tc('miembro NO confirma la fecha', 'ana', 'update', '/editions/2026', 'DENY', { existing: { title: 'x', date: { startsAt: null } }, data: { title: 'x', date: { startsAt: 1 } } }),
  tc('miembro NO lee resultados de premios', 'ana', 'get', '/editions/2026/awards/the_rat/private/sealed', 'DENY', { existing: { counts: {} } }),
  tc('miembro NO lee boletas ajenas', 'ana', 'get', '/editions/2026/awards/the_rat/ballots/m-facu', 'DENY', { existing: { r1: 'm-ana' } }),
  tc('miembro vota dentro del período', 'ana', 'create', '/editions/2026/awards/the_rat/ballots/m-ana', 'ALLOW', {
    data: { r1: 'm-facu', r2: null, revision: 1 },
    mocks: [mockGet('/editions/2026/awards/the_rat', award)],
  }),
  tc('miembro cambia su voto dentro del período', 'ana', 'update', '/editions/2026/awards/the_rat/ballots/m-ana', 'ALLOW', {
    existing: { r1: 'm-facu', r2: null, revision: 1 },
    data: { r1: 'NOBODY', r2: null, revision: 2 },
    mocks: [mockGet('/editions/2026/awards/the_rat', award)],
  }),
  tc('miembro NO mete voto de ballotage en primera ronda', 'ana', 'update', '/editions/2026/awards/the_rat/ballots/m-ana', 'DENY', {
    existing: { r1: 'm-facu', r2: null, revision: 1 },
    data: { r1: 'm-facu', r2: 'm-facu', revision: 2 },
    mocks: [mockGet('/editions/2026/awards/the_rat', award)],
  }),
  tc('miembro NO vota después del cierre', 'ana', 'create', '/editions/2026/awards/the_rat/ballots/m-ana', 'DENY', {
    data: { r1: 'm-facu', r2: null, revision: 1 },
    mocks: [mockGet('/editions/2026/awards/the_rat', awardClosed)],
  }),
  tc('miembro NO vota antes de que abra', 'ana', 'create', '/editions/2026/awards/the_rat/ballots/m-ana', 'DENY', {
    data: { r1: 'm-facu', r2: null, revision: 1 },
    mocks: [mockGet('/editions/2026/awards/the_rat', awardLater)],
  }),
  tc('miembro NO vota por otro', 'ana', 'create', '/editions/2026/awards/the_rat/ballots/m-facu', 'DENY', {
    data: { r1: 'm-ana', r2: null, revision: 1 },
    mocks: [mockGet('/editions/2026/awards/the_rat', award)],
  }),
  tc('miembro vota una propuesta con su propio voto', 'ana', 'update', '/editions/2026/proposals/p1', 'ALLOW', {
    existing: { label: 'Galpón', votes: { 'm-facu': 'up' }, authorId: 'owner', state: 'PENDING' },
    data: { label: 'Galpón', votes: { 'm-facu': 'up', 'm-ana': 'up' }, authorId: 'owner', state: 'PENDING' },
  }),
  tc('miembro NO cambia el voto de otro', 'ana', 'update', '/editions/2026/proposals/p1', 'DENY', {
    existing: { label: 'Galpón', votes: { 'm-facu': 'up' }, authorId: 'owner', state: 'PENDING' },
    data: { label: 'Galpón', votes: { 'm-facu': 'down' }, authorId: 'owner', state: 'PENDING' },
  }),
  tc('suspendido NO carga FMO', 'susp', 'create', '/fmoMatches/x', 'DENY', { data: { a: 1 } }),

  // Golf: rondas de cualquiera; jugadas se corrigen 48 h; después, la comisión con 2 aprobaciones
  tc('visitante lee rondas de golf', null, 'get', '/golfRounds/r1', 'ALLOW', { existing: {} }),
  tc('visitante NO arma rondas', null, 'create', '/golfRounds/r1', 'DENY', { data: { status: 'DRAFT', voided: false } }),
  tc('miembro arma una ronda', 'pipe', 'create', '/golfRounds/r1', 'ALLOW', { data: { status: 'DRAFT', voided: false } }),
  tc('miembro NO crea una ronda ya jugada', 'pipe', 'create', '/golfRounds/r1', 'DENY', { data: { status: 'PLAYED', voided: false } }),
  tc('miembro guarda el resultado con 48 h para corregir', 'pipe', 'update', '/golfRounds/r1', 'ALLOW', { existing: { status: 'DRAFT', voided: false }, data: { status: 'PLAYED', voided: false, editableUntil: NOW_MS + 48 * 3600000 } }),
  tc('miembro NO se da una semana para corregir', 'pipe', 'update', '/golfRounds/r1', 'DENY', { existing: { status: 'DRAFT', voided: false }, data: { status: 'PLAYED', voided: false, editableUntil: NOW_MS + 7 * 86400000 } }),
  tc('miembro corrige dentro del plazo', 'pipe', 'update', '/golfRounds/r1', 'ALLOW', { existing: { status: 'PLAYED', voided: false, editableUntil: NOW_MS + 3600000 }, data: { status: 'PLAYED', voided: false, editableUntil: NOW_MS + 3600000, cards: { a: 1 } } }),
  tc('miembro NO corrige pasado el plazo', 'pipe', 'update', '/golfRounds/r1', 'DENY', { existing: { status: 'PLAYED', voided: false, editableUntil: NOW_MS - 1000 }, data: { status: 'PLAYED', voided: false, editableUntil: NOW_MS - 1000, cards: { a: 1 } } }),
  tc('miembro NO anula una ronda', 'pipe', 'update', '/golfRounds/r1', 'DENY', { existing: { status: 'PLAYED', voided: false, editableUntil: NOW_MS + 3600000 }, data: { status: 'PLAYED', voided: true, editableUntil: NOW_MS + 3600000 } }),
  tc('comisión corrige con 2 aprobaciones', 'ana', 'update', '/golfRounds/r1', 'ALLOW', { existing: { status: 'PLAYED', voided: false, editableUntil: NOW_MS - 1000 }, data: { status: 'PLAYED', voided: false, editableUntil: NOW_MS - 1000, cards: { a: 2 }, lastProposal: 'gp1' }, mocks: [mockGet('/golfProposals/gp1', { status: 'OPEN', type: 'round_fix', approvals: { 'm-ana': 1, 'm-facu': 2 }, payload: { roundId: 'r1', cards: { a: 2 } } })] }),
  tc('comisión NO corrige con 1 sola aprobación', 'ana', 'update', '/golfRounds/r1', 'DENY', { existing: { status: 'PLAYED', voided: false, editableUntil: NOW_MS - 1000 }, data: { status: 'PLAYED', voided: false, editableUntil: NOW_MS - 1000, cards: { a: 2 }, lastProposal: 'gp1' }, mocks: [mockGet('/golfProposals/gp1', { status: 'OPEN', type: 'round_fix', approvals: { 'm-ana': 1 }, payload: { roundId: 'r1', cards: { a: 2 } } })] }),
  tc('comisión NO aplica una tarjeta distinta a la aprobada', 'ana', 'update', '/golfRounds/r1', 'DENY', { existing: { status: 'PLAYED', voided: false, editableUntil: NOW_MS - 1000 }, data: { status: 'PLAYED', voided: false, editableUntil: NOW_MS - 1000, cards: { a: 9 }, lastProposal: 'gp1' }, mocks: [mockGet('/golfProposals/gp1', { status: 'OPEN', type: 'round_fix', approvals: { 'm-ana': 1, 'm-facu': 2 }, payload: { roundId: 'r1', cards: { a: 2 } } })] }),
  tc('comisión corrige los puestos de un partido sin tarjetas', 'ana', 'update', '/golfRounds/r1', 'ALLOW', { existing: { status: 'PLAYED', voided: false, editableUntil: NOW_MS - 1000, resultOnly: true, places: { a: 1, b: 2 } }, data: { status: 'PLAYED', voided: false, editableUntil: NOW_MS - 1000, resultOnly: true, cards: {}, places: { a: 2, b: 1 }, lastProposal: 'gp1' }, mocks: [mockGet('/golfProposals/gp1', { status: 'OPEN', type: 'round_fix', approvals: { 'm-ana': 1, 'm-facu': 2 }, payload: { roundId: 'r1', cards: {}, places: { a: 2, b: 1 } } })] }),
  tc('comisión NO aplica puestos distintos a los aprobados', 'ana', 'update', '/golfRounds/r1', 'DENY', { existing: { status: 'PLAYED', voided: false, editableUntil: NOW_MS - 1000, resultOnly: true, places: { a: 1, b: 2 } }, data: { status: 'PLAYED', voided: false, editableUntil: NOW_MS - 1000, resultOnly: true, cards: {}, places: { a: 1, b: 1 }, lastProposal: 'gp1' }, mocks: [mockGet('/golfProposals/gp1', { status: 'OPEN', type: 'round_fix', approvals: { 'm-ana': 1, 'm-facu': 2 }, payload: { roundId: 'r1', cards: {}, places: { a: 2, b: 1 } } })] }),
  tc('fuera de la comisión NO usa una propuesta aprobada', 'pipe', 'update', '/golfRounds/r1', 'DENY', { existing: { status: 'PLAYED', voided: false, editableUntil: NOW_MS - 1000 }, data: { status: 'PLAYED', voided: false, editableUntil: NOW_MS - 1000, cards: { a: 2 }, lastProposal: 'gp1' }, mocks: [mockGet('/golfProposals/gp1', { status: 'OPEN', type: 'round_fix', approvals: { 'm-ana': 1, 'm-facu': 2 }, payload: { roundId: 'r1', cards: { a: 2 } } })] }),
  tc('miembro carga su hándicap', 'pipe', 'update', '/golfPlayers/m-pipe', 'ALLOW', { existing: { hcp: 20 }, data: { hcp: 18 } }),
  tc('miembro carga el hándicap de un invitado', 'pipe', 'create', '/golfPlayers/g-primo', 'ALLOW', { data: { hcp: 30 } }),
  tc('miembro NO cambia el hándicap de otro', 'pipe', 'update', '/golfPlayers/m-ana', 'DENY', { existing: { hcp: 20 }, data: { hcp: 2 } }),
  tc('comisión cambia un hándicap aprobado', 'ana', 'update', '/golfPlayers/m-pipe', 'ALLOW', { existing: { hcp: 20 }, data: { hcp: 16, lastProposal: 'gp2' }, mocks: [mockGet('/golfProposals/gp2', { status: 'OPEN', type: 'hcp', approvals: { 'm-ana': 1, 'm-facu': 2 }, payload: { playerId: 'm-pipe', hcp: 16 } })] }),
  tc('comisionado propone', 'ana', 'create', '/golfProposals/gp3', 'ALLOW', { data: { proposedBy: 'm-ana', status: 'OPEN', approvals: { 'm-ana': 1 }, rejections: {} } }),
  tc('fuera de la comisión NO propone', 'pipe', 'create', '/golfProposals/gp3', 'DENY', { data: { proposedBy: 'm-pipe', status: 'OPEN', approvals: { 'm-pipe': 1 }, rejections: {} } }),
  tc('nadie propone con aprobaciones ajenas', 'ana', 'create', '/golfProposals/gp3', 'DENY', { data: { proposedBy: 'm-ana', status: 'OPEN', approvals: { 'm-ana': 1, 'm-facu': 1 }, rejections: {} } }),
  tc('otro comisionado aprueba', 'facu', 'update', '/golfProposals/gp3', 'ALLOW', { existing: { proposedBy: 'm-ana', status: 'OPEN', approvals: { 'm-ana': 1 }, rejections: {}, updatedAt: 1 }, data: { proposedBy: 'm-ana', status: 'OPEN', approvals: { 'm-ana': 1, 'm-facu': 2 }, rejections: {}, updatedAt: 2 } }),
  tc('NO se aprueba en nombre de otro', 'facu', 'update', '/golfProposals/gp3', 'DENY', { existing: { proposedBy: 'm-ana', status: 'OPEN', approvals: { 'm-ana': 1 }, rejections: {}, updatedAt: 1 }, data: { proposedBy: 'm-ana', status: 'OPEN', approvals: { 'm-ana': 1, 'm-otro': 2 }, rejections: {}, updatedAt: 2 } }),
  tc('NO se marca aplicada con 1 aprobación', 'ana', 'update', '/golfProposals/gp3', 'DENY', { existing: { proposedBy: 'm-ana', status: 'OPEN', approvals: { 'm-ana': 1 }, rejections: {}, updatedAt: 1 }, data: { proposedBy: 'm-ana', status: 'APPLIED', approvals: { 'm-ana': 1 }, rejections: {}, updatedAt: 2, appliedAt: 2, appliedBy: 'm-ana' } }),
  tc('comisión cambia el sistema de puntos aprobado', 'ana', 'update', '/config/golf', 'ALLOW', { existing: { points: { participation: 1, positions: [10, 6, 4] } }, data: { points: { participation: 2, positions: [12, 8] }, lastProposal: 'gp4' }, mocks: [mockGet('/golfProposals/gp4', { status: 'OPEN', type: 'points', approvals: { 'm-ana': 1, 'm-facu': 2 }, payload: { points: { participation: 2, positions: [12, 8] } } })] }),
  tc('comisión NO pone puntos distintos a los aprobados', 'ana', 'update', '/config/golf', 'DENY', { existing: { points: { participation: 1, positions: [10, 6, 4] } }, data: { points: { participation: 50, positions: [12, 8] }, lastProposal: 'gp4' }, mocks: [mockGet('/golfProposals/gp4', { status: 'OPEN', type: 'points', approvals: { 'm-ana': 1, 'm-facu': 2 }, payload: { points: { participation: 2, positions: [12, 8] } } })] }),
  tc('miembro NO cambia el sistema de puntos', 'pipe', 'update', '/config/golf', 'DENY', { existing: { points: {} }, data: { points: { participation: 9, positions: [] } } }),

  // Golf: desafíos
  tc('miembro desafía', 'pipe', 'create', '/golfChallenges/c1', 'ALLOW', { data: { createdBy: 'm-pipe', challengers: ['m-pipe'], challenged: ['m-ana'], status: 'PENDING', mode: 'match' } }),
  tc('NO se desafía en nombre de otro', 'pipe', 'create', '/golfChallenges/c1', 'DENY', { data: { createdBy: 'm-pipe', challengers: ['m-ana'], challenged: ['m-facu'], status: 'PENDING', mode: 'match' } }),
  tc('el desafiado acepta', 'ana', 'update', '/golfChallenges/c1', 'ALLOW', { existing: { createdBy: 'm-pipe', challengers: ['m-pipe'], challenged: ['m-ana'], status: 'PENDING', mode: 'match' }, data: { createdBy: 'm-pipe', challengers: ['m-pipe'], challenged: ['m-ana'], status: 'ACCEPTED', mode: 'match', roundId: 'r9' } }),
  tc('quien desafió NO acepta por el otro', 'pipe', 'update', '/golfChallenges/c1', 'DENY', { existing: { createdBy: 'm-pipe', challengers: ['m-pipe'], challenged: ['m-ana'], status: 'PENDING', mode: 'match' }, data: { createdBy: 'm-pipe', challengers: ['m-pipe'], challenged: ['m-ana'], status: 'ACCEPTED', mode: 'match' } }),
  tc('quien desafió cancela', 'pipe', 'update', '/golfChallenges/c1', 'ALLOW', { existing: { createdBy: 'm-pipe', challengers: ['m-pipe'], challenged: ['m-ana'], status: 'PENDING', mode: 'match' }, data: { createdBy: 'm-pipe', challengers: ['m-pipe'], challenged: ['m-ana'], status: 'CANCELLED', mode: 'match' } }),
  tc('un tercero NO responde', 'facu', 'update', '/golfChallenges/c1', 'DENY', { existing: { createdBy: 'm-pipe', challengers: ['m-pipe'], challenged: ['m-ana'], status: 'PENDING', mode: 'match' }, data: { createdBy: 'm-pipe', challengers: ['m-pipe'], challenged: ['m-ana'], status: 'DECLINED', mode: 'match' } }),
  tc('en vivo: un jugador guarda su tarjeta', 'pipe', 'update', '/golfRounds/r1', 'ALLOW', { existing: { status: 'DRAFT', voided: false, live: true }, data: { status: 'DRAFT', voided: false, live: true, cards: { 'm-pipe': { strokes: [4] } } } }),

  // Pádel: cualquiera mira, los miembros cargan
  tc('visitante lee pádel', null, 'get', '/padelMatches/x', 'ALLOW', { existing: {} }),
  tc('visitante NO carga pádel', null, 'create', '/padelMatches/x', 'DENY', { data: { bestOf: 3, status: 'DRAFT', pairA: ['', ''], pairB: ['', ''] } }),
  tc('miembro carga pádel', 'ana', 'create', '/padelMatches/x', 'ALLOW', { data: { bestOf: 3, status: 'DRAFT', pairA: ['m-ana', ''], pairB: ['', ''] } }),
  tc('miembro NO carga pádel a 2 sets', 'ana', 'create', '/padelMatches/x', 'DENY', { data: { bestOf: 2, status: 'DRAFT', pairA: ['', ''], pairB: ['', ''] } }),
  tc('miembro borra un partido de pádel', 'ana', 'delete', '/padelMatches/x', 'ALLOW', { existing: { bestOf: 3 } }),
  // Fútbol tenis (7/12/2026)
  tc('visitante lee fútbol tenis', null, 'get', '/futtenisMatches/x', 'ALLOW', { existing: {} }),
  tc('visitante NO carga fútbol tenis', null, 'create', '/futtenisMatches/x', 'DENY', { data: { teamSize: 2, bestOf: 3, setPoints: 15, status: 'DRAFT', teamA: ['m-ana', ''], teamB: ['', ''] } }),
  tc('miembro carga fútbol tenis 2 vs 2', 'ana', 'create', '/futtenisMatches/x', 'ALLOW', { data: { teamSize: 2, bestOf: 3, setPoints: 15, status: 'DRAFT', teamA: ['m-ana', ''], teamB: ['', ''] } }),
  tc('miembro carga fútbol tenis 4 vs 4 al mejor de 5', 'ana', 'update', '/futtenisMatches/x', 'ALLOW', { existing: { teamSize: 2, bestOf: 3, setPoints: 15, status: 'DRAFT', teamA: ['m-ana', ''], teamB: ['', ''] }, data: { teamSize: 4, bestOf: 5, setPoints: 21, status: 'PLAYED', teamA: ['m-ana', 'owner', 'm-facu', 'm-pipe'], teamB: ['a', 'b', 'c', 'd'] } }),
  tc('miembro NO carga fútbol tenis 5 vs 5', 'ana', 'create', '/futtenisMatches/x', 'DENY', { data: { teamSize: 5, bestOf: 3, setPoints: 15, status: 'DRAFT', teamA: ['', '', '', '', ''], teamB: ['', '', '', '', ''] } }),
  tc('miembro NO carga fútbol tenis con equipos de otro tamaño', 'ana', 'create', '/futtenisMatches/x', 'DENY', { data: { teamSize: 3, bestOf: 3, setPoints: 15, status: 'DRAFT', teamA: ['', ''], teamB: ['', ''] } }),
  tc('miembro NO carga fútbol tenis a 2 sets', 'ana', 'create', '/futtenisMatches/x', 'DENY', { data: { teamSize: 2, bestOf: 2, setPoints: 15, status: 'DRAFT', teamA: ['', ''], teamB: ['', ''] } }),
  tc('miembro NO carga fútbol tenis sets a 0 puntos', 'ana', 'create', '/futtenisMatches/x', 'DENY', { data: { teamSize: 2, bestOf: 3, setPoints: 0, status: 'DRAFT', teamA: ['', ''], teamB: ['', ''] } }),
  tc('miembro borra un partido de fútbol tenis', 'ana', 'delete', '/futtenisMatches/x', 'ALLOW', { existing: { teamSize: 2, bestOf: 3, setPoints: 15, status: 'DRAFT', teamA: ['m-ana', ''], teamB: ['', ''] } }),
  tc('suspendido NO carga pádel', 'susp', 'create', '/padelMatches/x', 'DENY', { data: { bestOf: 3, status: 'DRAFT', pairA: ['', ''], pairB: ['', ''] } }),
  tc('miembro marca un partido de torneo en cancha', 'ana', 'create', '/padelMatches/x', 'ALLOW', { data: { bestOf: 1, games: 4, status: 'LIVE', pairA: ['a', 'b'], pairB: ['c', 'd'], tournamentId: 't1' } }),
  tc('miembro carga el resultado de un partido de torneo que marcó otro', 'ana', 'update', '/padelMatches/x', 'ALLOW', { existing: { bestOf: 1, games: 4, status: 'LIVE', pairA: ['a', 'b'], pairB: ['c', 'd'], tournamentId: 't1', createdBy: 'owner' }, data: { bestOf: 1, games: 4, status: 'PLAYED', pairA: ['a', 'b'], pairB: ['c', 'd'], tournamentId: 't1', createdBy: 'owner', updatedBy: 'm-ana' } }),
  tc('miembro NO carga un set a 5 games', 'ana', 'create', '/padelMatches/x', 'DENY', { data: { bestOf: 1, games: 5, status: 'PLAYED', pairA: ['a', 'b'], pairB: ['c', 'd'] } }),
  tc('visitante lee un torneo de pádel', null, 'get', '/padelTournaments/t1', 'ALLOW', { existing: { name: 'Tucan Open' } }),
  tc('miembro arma un torneo de pádel', 'ana', 'create', '/padelTournaments/t1', 'ALLOW', { data: { name: 'Tucan Open', format: 'groups', createdBy: 'm-ana' } }),
  tc('miembro NO arma un torneo de pádel a nombre de otro', 'ana', 'create', '/padelTournaments/t1', 'DENY', { data: { name: 'Tucan Open', format: 'groups', createdBy: 'm-pipe' } }),
  tc('visitante NO arma un torneo de pádel', null, 'create', '/padelTournaments/t1', 'DENY', { data: { name: 'Tucan Open', format: 'groups', createdBy: 'm-ana' } }),
  tc('miembro cambia las reglas de un torneo de pádel', 'ana', 'update', '/padelTournaments/t1', 'ALLOW', { existing: { name: 'Tucan Open', format: 'groups', createdBy: 'm-pipe' }, data: { name: 'Tucan Open', format: 'groups', createdBy: 'm-pipe', deuce: 'oro' } }),
  tc('miembro NO se adueña del torneo de pádel de otro', 'ana', 'update', '/padelTournaments/t1', 'DENY', { existing: { name: 'Tucan Open', format: 'groups', createdBy: 'm-pipe' }, data: { name: 'Tucan Open', format: 'groups', createdBy: 'm-ana' } }),
  tc('miembro NO borra el torneo de pádel de otro', 'ana', 'delete', '/padelTournaments/t1', 'DENY', { existing: { name: 'Tucan Open', createdBy: 'm-pipe' } }),
  tc('el que armó el torneo de pádel lo borra', 'pipe', 'delete', '/padelTournaments/t1', 'ALLOW', { existing: { name: 'Tucan Open', createdBy: 'm-pipe' } }),

  // Presidente: confirma fecha, lugar y comida; nada más
  tc('presidente confirma la fecha', 'facu', 'update', '/editions/2026', 'ALLOW', { existing: { title: 'x', date: { startsAt: null }, decisions: {} }, data: { title: 'x', date: { startsAt: 1 }, decisions: { fecha: { status: 'CONFIRMED' } } } }),
  tc('presidente NO cambia el título de la edición', 'facu', 'update', '/editions/2026', 'DENY', { existing: { title: 'x' }, data: { title: 'y' } }),
  tc('presidente ve resultados de premios (desde el 4/12)', 'facu', 'get', '/editions/2026/awards/the_rat/private/sealed', 'ALLOW', { existing: { counts: {} } }),
  tc('presidente NO ve asignaciones ajenas', 'facu', 'get', '/editions/2026/giftAssignments/m-ana', 'DENY', { existing: { receiverId: 'm-facu' } }),
  tc('presidente NO crea cuentas', 'facu', 'create', '/uids/uNueva', 'DENY', { data: { memberId: 'm-facu' } }),

  // Agus
  tc('Agus ve resultados de premios', 'agus', 'get', '/editions/2026/awards/the_rat/private/sealed', 'ALLOW', { existing: { counts: {} } }),
  tc('Facu administrador sortea (escribe asignaciones)', 'facuAdmin', 'create', '/editions/2026/giftAssignments/m-ana', 'ALLOW', { data: { receiverId: 'm-pipe', version: 1 } }),
  tc('Facu administrador NO ve asignaciones ajenas', 'facuAdmin', 'get', '/editions/2026/giftAssignments/m-ana', 'DENY', { existing: { receiverId: 'm-facu' } }),
  tc('Facu administrador ve la suya', 'facuAdmin', 'get', '/editions/2026/giftAssignments/m-facu', 'ALLOW', { existing: { receiverId: 'm-ana' } }),
  tc('Facu administrador y presidente ve resultados de premios', 'facuAdmin', 'get', '/editions/2026/awards/cerrucho/private/sealed', 'ALLOW', { existing: { winner: 'm-ana' } }),
  tc('Facu administrador abre la votación de premios', 'facuAdmin', 'update', '/editions/2026/awards/cerrucho', 'ALLOW', { existing: { state: 'DRAFT' }, data: { state: 'ROUND1_OPEN' } }),
  tc('Agus hace administrador a Facu', 'agus', 'update', '/members/m-facu', 'ALLOW', { existing: { alias: 'Facu', role: 'member', status: 'active' }, data: { alias: 'Facu', role: 'owner', status: 'active' } }),
  tc('Facu administrador NO nombra otro administrador', 'facuAdmin', 'update', '/members/m-ana', 'DENY', { existing: { alias: 'Ana', role: 'member', status: 'active' }, data: { alias: 'Ana', role: 'owner', status: 'active' } }),
  tc('Facu administrador NO toca la ficha de Agus', 'facuAdmin', 'update', '/members/owner', 'DENY', { existing: { alias: 'Tingas', role: 'owner', status: 'active' }, data: { alias: 'Tingas', role: 'owner', status: 'suspended' } }),
  tc('Facu administrador edita a un miembro', 'facuAdmin', 'update', '/members/m-ana', 'ALLOW', { existing: { alias: 'Ana', role: 'member', status: 'active' }, data: { alias: 'Anita', role: 'member', status: 'active' } }),
  tc('Facu administrador NO crea un administrador', 'facuAdmin', 'create', '/members/m-nuevo', 'DENY', { data: { alias: 'Nuevo', role: 'owner', status: 'draft' } }),
  tc('Facu administrador crea un miembro', 'facuAdmin', 'create', '/members/m-nuevo', 'ALLOW', { data: { alias: 'Nuevo', role: 'member', status: 'draft' } }),
  tc('presidente sortea el amigo invisible', 'facu', 'create', '/editions/2026/giftAssignments/m-ana', 'ALLOW', { data: { receiverId: 'm-pipe', version: 1 } }),
  tc('presidente publica el sorteo', 'facu', 'update', '/editions/2026/gift/campaign', 'ALLOW', { existing: { state: 'DRAFT', drawVersion: 0 }, data: { state: 'DRAW_PUBLISHED', drawVersion: 1 } }),
  tc('miembro NO sortea', 'ana', 'create', '/editions/2026/giftAssignments/m-pipe', 'DENY', { data: { receiverId: 'm-ana', version: 1 } }),
  tc('presidente abre la votación de premios', 'facu', 'update', '/editions/2026/awards/cerrucho', 'ALLOW', { existing: { state: 'DRAFT', version: 1 }, data: { state: 'ROUND1_OPEN', version: 2, candidates: ['m-ana'], electorate: ['m-ana'], round1: { openAt: 1, closeAt: 2 } } }),
  tc('presidente cuenta un premio sin fecha de cierre (7/12)', 'facu', 'update', '/editions/2026/awards/cerrucho', 'ALLOW', { existing: { state: 'ROUND1_OPEN', version: 2 }, data: { state: 'SEALED', version: 3 } }),
  tc('presidente cierra y cuenta con la votación abierta (7/12)', 'facu', 'update', '/editions/2026/awards/cerrucho', 'ALLOW', { existing: { ...award, version: 2 }, data: { ...award, state: 'SEALED', version: 3 } }),
  tc('presidente cuenta cuando cerró la votación', 'facu', 'update', '/editions/2026/awards/cerrucho', 'ALLOW', { existing: { ...awardClosed, version: 2 }, data: { ...awardClosed, state: 'RUNOFF_READY', version: 3 } }),
  tc('presidente toca candidatos al contar (7/12)', 'facu', 'update', '/editions/2026/awards/cerrucho', 'ALLOW', { existing: { ...awardClosed, version: 2 }, data: { ...awardClosed, candidates: ['m-facu'], state: 'SEALED', version: 3 } }),
  tc('presidente abre el ballotage', 'facu', 'update', '/editions/2026/awards/cerrucho', 'ALLOW', { existing: { ...awardClosed, state: 'RUNOFF_READY', version: 3 }, data: { ...awardClosed, state: 'ROUND2_OPEN', finalists: ['m-ana', 'm-facu'], round2: { openAt: NOW_MS, closeAt: NOW_MS + 3600000 }, version: 4 } }),
  tc('miembro NO abre el ballotage', 'ana', 'update', '/editions/2026/awards/cerrucho', 'DENY', { existing: { ...awardClosed, state: 'RUNOFF_READY', version: 3 }, data: { ...awardClosed, state: 'ROUND2_OPEN', finalists: ['m-ana'], version: 4 } }),
  tc('presidente lee las boletas para contar cuando cerró', 'facu', 'get', '/editions/2026/awards/the_rat/ballots/m-ana', 'ALLOW', { existing: { r1: 'm-facu' }, mocks: [mockGet('/editions/2026/awards/the_rat', awardClosed)] }),
  tc('presidente lista las boletas para contar cuando cerró', 'facu', 'list', '/editions/2026/awards/the_rat/ballots/m-ana', 'ALLOW', { existing: { r1: 'm-facu' }, mocks: [mockGet('/editions/2026/awards/the_rat', awardClosed)] }),
  tc('presidente lee boletas con la votación abierta, en vivo (7/12)', 'facu', 'get', '/editions/2026/awards/the_rat/ballots/m-ana', 'ALLOW', { existing: { r1: 'm-facu' }, mocks: [mockGet('/editions/2026/awards/the_rat', award)] }),
  tc('presidente lee boletas ya contadas (7/12)', 'facu', 'get', '/editions/2026/awards/the_rat/ballots/m-ana', 'ALLOW', { existing: { r1: 'm-facu' }, mocks: [mockGet('/editions/2026/awards/the_rat', { ...awardClosed, state: 'SEALED' })] }),
  tc('miembro NO lee boletas ajenas aunque cerró', 'ana', 'get', '/editions/2026/awards/the_rat/ballots/m-facu', 'DENY', { existing: { r1: 'm-ana' }, mocks: [mockGet('/editions/2026/awards/the_rat', awardClosed)] }),
  tc('presidente guarda el resultado al contar', 'facu', 'create', '/editions/2026/awards/the_rat/private/sealed', 'ALLOW', { data: { counts: {}, outcome: 'WINNER' }, mocks: [mockGet('/editions/2026/awards/the_rat', awardClosed)] }),
  tc('presidente vuelve a contar un resultado (7/12)', 'facu', 'update', '/editions/2026/awards/the_rat/private/sealed', 'ALLOW', { existing: { outcome: 'WINNER' }, data: { outcome: 'TIE' }, mocks: [mockGet('/editions/2026/awards/the_rat', { ...awardClosed, state: 'SEALED' })] }),
  tc('presidente crea una categoría sin abrir', 'facu', 'create', '/editions/2026/awards/nuevo', 'ALLOW', { data: { label: 'Nuevo', state: 'DRAFT', candidates: [], electorate: [] } }),
  tc('presidente crea una votación en vivo ya abierta (7/12)', 'facu', 'create', '/editions/2026/awards/nuevo', 'ALLOW', { data: { label: 'Nuevo', state: 'ROUND1_OPEN', candidates: ['m-facu'], electorate: ['m-facu'] } }),
  tc('miembro NO crea categorías', 'ana', 'create', '/editions/2026/awards/nuevo', 'DENY', { data: { label: 'Nuevo', state: 'DRAFT', candidates: [], electorate: [] } }),
  tc('presidente borra una categoría sin abrir', 'facu', 'delete', '/editions/2026/awards/nuevo', 'ALLOW', { existing: { state: 'DRAFT' } }),
  tc('presidente borra una categoría abierta (7/12)', 'facu', 'delete', '/editions/2026/awards/the_rat', 'ALLOW', { existing: { ...award } }),
  tc('presidente anula una categoría abierta', 'facu', 'update', '/editions/2026/awards/the_rat', 'ALLOW', { existing: { ...award, enabled: true, version: 2 }, data: { ...award, state: 'VOID', enabled: false, version: 3 } }),
  tc('presidente edita nombre y descripción', 'facu', 'update', '/editions/2026/awards/the_rat', 'ALLOW', { existing: { ...award, label: 'The Rat', description: 'x' }, data: { ...award, label: 'La Rata', description: 'y', order: 2 } }),
  tc('presidente cambia candidatos al editar (7/12)', 'facu', 'update', '/editions/2026/awards/the_rat', 'ALLOW', { existing: { ...award, label: 'The Rat' }, data: { ...award, label: 'La Rata', candidates: ['m-facu'] } }),
  tc('miembro NO edita categorías', 'ana', 'update', '/editions/2026/awards/the_rat', 'DENY', { existing: { ...award, label: 'The Rat' }, data: { ...award, label: 'La Rata' } }),
  tc('presidente cambia las reglas de premios', 'facu', 'update', '/editions/2026', 'ALLOW', { existing: { title: 'x' }, data: { title: 'x', awardRules: { margin: 3, finalists: 'top2', allowNobody: false, allowSelf: true } } }),
  tc('miembro NO cambia las reglas de premios', 'ana', 'update', '/editions/2026', 'DENY', { existing: { title: 'x' }, data: { title: 'x', awardRules: { margin: 3 } } }),
  tc('miembro NO guarda resultados', 'ana', 'create', '/editions/2026/awards/the_rat/private/sealed', 'DENY', { data: { counts: {} }, mocks: [mockGet('/editions/2026/awards/the_rat', awardClosed)] }),
  tc('miembro NO abre la votación de premios', 'ana', 'update', '/editions/2026/awards/cerrucho', 'DENY', { existing: { state: 'DRAFT', version: 1 }, data: { state: 'ROUND1_OPEN', version: 2 } }),
  // Mejor y peor regalo, en vivo en la comida (4/12/2026)
  tc('visitante ve la votación de regalos', null, 'get', GV, 'ALLOW', { existing: gvOpen }),
  tc('miembro NO programa la votación de regalos', 'ana', 'create', GV, 'DENY', { data: gvOpen }),
  tc('presidente cierra la votación de regalos (7/12)', 'facu', 'update', GV, 'ALLOW', { existing: gvOpen, data: gvClosed }),
  tc('Agus cierra la votación de regalos', 'agus', 'update', GV, 'ALLOW', { existing: gvOpen, data: gvClosed }),
  tc('miembro vota el mejor y el peor regalo', 'ana', 'create', GV + '/ballots/m-ana', 'ALLOW', { data: { best: 'm-facu', worst: 'owner', updatedAt: 1 }, mocks: gvMocks(gvOpen) }),
  tc('miembro vota su propio regalo', 'ana', 'update', GV + '/ballots/m-ana', 'ALLOW', { existing: { best: 'm-facu', worst: null, updatedAt: 1 }, data: { best: 'm-ana', worst: null, updatedAt: 2 }, mocks: gvMocks(gvOpen) }),
  tc('miembro NO vota el regalo antes de que abra', 'ana', 'create', GV + '/ballots/m-ana', 'DENY', { data: { best: 'm-facu', worst: null, updatedAt: 1 }, mocks: gvMocks(gvLater) }),
  tc('miembro NO vota el regalo con la votación cerrada', 'ana', 'update', GV + '/ballots/m-ana', 'DENY', { existing: { best: 'm-facu', worst: null, updatedAt: 1 }, data: { best: 'owner', worst: null, updatedAt: 2 }, mocks: gvMocks(gvClosed) }),
  tc('miembro NO vota a alguien que no regaló', 'ana', 'create', GV + '/ballots/m-ana', 'DENY', { data: { best: 'm-pipe', worst: null, updatedAt: 1 }, mocks: gvMocks(gvOpen) }),
  tc('miembro NO vota el regalo por otro', 'ana', 'create', GV + '/ballots/m-facu', 'DENY', { data: { best: 'm-ana', worst: null, updatedAt: 1 }, mocks: gvMocks(gvOpen) }),
  tc('miembro NO mete otros datos en la boleta de regalos', 'ana', 'create', GV + '/ballots/m-ana', 'DENY', { data: { best: 'm-facu', worst: null, updatedAt: 1, extra: 1 }, mocks: gvMocks(gvOpen) }),
  tc('visitante NO vota el regalo', null, 'create', GV + '/ballots/m-ana', 'DENY', { data: { best: 'm-facu', worst: null, updatedAt: 1 }, mocks: gvMocks(gvOpen) }),
  tc('miembro ve su boleta de regalos', 'ana', 'get', GV + '/ballots/m-ana', 'ALLOW', { existing: { best: 'm-facu' }, mocks: gvMocks(gvOpen) }),
  tc('miembro NO ve la boleta de regalos de otro', 'ana', 'get', GV + '/ballots/m-facu', 'DENY', { existing: { best: 'm-ana' }, mocks: gvMocks(gvClosed) }),
  tc('Agus ve las boletas de regalos con la votación abierta, en vivo (7/12)', 'agus', 'get', GV + '/ballots/m-ana', 'ALLOW', { existing: { best: 'm-facu' }, mocks: gvMocks(gvOpen) }),
  tc('Agus ve las boletas de regalos cuando cerró', 'agus', 'get', GV + '/ballots/m-ana', 'ALLOW', { existing: { best: 'm-facu' }, mocks: gvMocks(gvClosed) }),
  tc('presidente ve las boletas de regalos (7/12)', 'facu', 'get', GV + '/ballots/m-ana', 'ALLOW', { existing: { best: 'm-facu' }, mocks: gvMocks(gvClosed) }),
  tc('visitante ve quiénes ya votaron', null, 'get', GV + '/voters/m-ana', 'ALLOW', { existing: { at: 1 } }),
  tc('miembro marca que ya votó', 'ana', 'create', GV + '/voters/m-ana', 'ALLOW', { data: { at: 1 }, mocks: gvMocks(gvOpen) }),
  tc('miembro NO marca que votó otro', 'ana', 'create', GV + '/voters/m-facu', 'DENY', { data: { at: 1 }, mocks: gvMocks(gvOpen) }),
  tc('miembro NO marca que votó con la votación cerrada', 'ana', 'create', GV + '/voters/m-ana', 'DENY', { data: { at: 1 }, mocks: gvMocks(gvClosed) }),
  tc('Agus publica el ganador de un premio', 'agus', 'update', '/editions/2026/awards/the_rat', 'ALLOW', { existing: { ...awardClosed, state: 'SEALED', result: null }, data: { ...awardClosed, state: 'SEALED', result: { outcome: 'WINNER', winners: ['m-ana'], round: 1 } } }),
  tc('presidente publica el ganador de un premio (7/12)', 'facu', 'update', '/editions/2026/awards/the_rat', 'ALLOW', { existing: { ...awardClosed, state: 'SEALED', result: null }, data: { ...awardClosed, state: 'SEALED', result: { outcome: 'WINNER', winners: ['m-ana'], round: 1 } } }),
  tc('presidente revela los premios (7/12)', 'facu', 'update', '/editions/2026', 'ALLOW', { existing: { title: 'x' }, data: { title: 'x', awardsRevealedAt: 1 } }),
  tc('Agus revela los premios', 'agus', 'update', '/editions/2026', 'ALLOW', { existing: { title: 'x' }, data: { title: 'x', awardsRevealedAt: 1 } }),
  // El presidente maneja premios y regalos como un administrador (pedido de Agus, 7/12/2026); la banda sigue sin ver votos
  tc('presidente programa la votación de regalos', 'facu', 'create', GV, 'ALLOW', { data: gvOpen }),
  tc('presidente ve las boletas de regalos en vivo', 'facu', 'get', GV + '/ballots/m-ana', 'ALLOW', { existing: { best: 'm-facu' }, mocks: gvMocks(gvOpen) }),
  tc('presidente lista las boletas de regalos en vivo', 'facu', 'list', GV + '/ballots/m-ana', 'ALLOW', { existing: { best: 'm-facu' }, mocks: gvMocks(gvOpen) }),
  tc('presidente vuelve a abrir un premio contado', 'facu', 'update', '/editions/2026/awards/the_rat', 'ALLOW', { existing: { ...awardClosed, state: 'SEALED', result: { outcome: 'WINNER' } }, data: { ...award, state: 'ROUND1_OPEN', result: null } }),
  tc('presidente lista las boletas con la votación abierta', 'facu', 'list', '/editions/2026/awards/the_rat/ballots/m-ana', 'ALLOW', { existing: { r1: 'm-facu' }, mocks: [mockGet('/editions/2026/awards/the_rat', award)] }),
  tc('miembro NO cierra la votación de regalos', 'ana', 'update', GV, 'DENY', { existing: gvOpen, data: gvClosed }),
  tc('miembro NO ve la boleta de regalos de otro en vivo', 'ana', 'get', GV + '/ballots/m-facu', 'DENY', { existing: { best: 'm-ana' }, mocks: gvMocks(gvOpen) }),
  tc('miembro NO lista las boletas de regalos', 'ana', 'list', GV + '/ballots/m-facu', 'DENY', { existing: { best: 'm-ana' }, mocks: gvMocks(gvOpen) }),
  tc('miembro NO lee boletas de premios ajenas en vivo', 'ana', 'get', '/editions/2026/awards/the_rat/ballots/m-facu', 'DENY', { existing: { r1: 'm-ana' }, mocks: [mockGet('/editions/2026/awards/the_rat', award)] }),
  tc('miembro NO lee el resultado contado', 'ana', 'get', '/editions/2026/awards/the_rat/private/sealed', 'DENY', { existing: { outcome: 'WINNER' } }),
  tc('miembro NO borra una categoría', 'ana', 'delete', '/editions/2026/awards/the_rat', 'DENY', { existing: { ...award } }),
  tc('miembro NO revela los premios', 'ana', 'update', '/editions/2026', 'DENY', { existing: { title: 'x' }, data: { title: 'x', awardsRevealedAt: 1 } }),
  tc('presidente NO cambia el título al revelar los premios', 'facu', 'update', '/editions/2026', 'DENY', { existing: { title: 'x' }, data: { title: 'y', awardsRevealedAt: 1 } }),
  tc('Agus ve todas las asignaciones', 'agus', 'get', '/editions/2026/giftAssignments/m-ana', 'ALLOW', { existing: { receiverId: 'm-facu' } }),
  tc('Agus crea accesos', 'agus', 'create', '/uids/uNueva', 'ALLOW', { data: { memberId: 'm-ana' } }),
  tc('Agus cambia el presidente', 'agus', 'update', '/config/roles', 'ALLOW', { existing: { presidentId: 'm-facu' }, data: { presidentId: 'm-ana' } }),
]

const source = fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')
const res = await fetch(`https://firebaserules.googleapis.com/v1/projects/${PROJECT}:test`, {
  method: 'POST',
  headers: { authorization: `Bearer ${tok.access_token}`, 'content-type': 'application/json' },
  body: JSON.stringify({ source: { files: [{ name: 'firestore.rules', content: source }] }, testSuite: { testCases: cases.map((c) => c.t) } }),
})
const out = await res.json()
if (!res.ok || out.issues?.some((i) => i.severity === 'ERROR')) {
  console.log('ERROR', res.status, JSON.stringify(out.issues ?? out, null, 1).slice(0, 3000))
  process.exit(1)
}
let fail = 0
out.testResults.forEach((r, i) => {
  const ok = r.state === 'SUCCESS'
  if (!ok) fail++
  console.log(`${ok ? '✓' : '✗'} ${cases[i].name}${ok ? '' : `  → ${(r.debugMessages ?? []).join(' | ').slice(0, 300)}`}`)
})
console.log(`\n${cases.length - fail} de ${cases.length} OK`)
process.exit(fail ? 1 : 0)
