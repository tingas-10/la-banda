// Premios: armar las categorías y cambiar las reglas. Lo usan el presidente y Agus desde el panel del presidente
// (pedido de Agus, 2/12/2026). No muestra votos ni resultados.
import { ArrowDownUp, ChevronDown, ChevronUp, Pencil, Plus, SlidersHorizontal, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { NOBODY_LABEL, reglasTexto, type AwardRules } from '../content/premios'
import { useSession } from '../data/DataContext'
import { errorText } from '../data/actions'
import { awardRulesOf, createAward, editAward, moveAward, removeAward, saveAwardRules, type AwardDraft } from '../data/awards'
import type { Award, Edition } from '../data/types'
import { Button, ConfirmDialog, Field, Input, Modal, Notice, Textarea } from '../ui/components'
import { useToast } from '../ui/toast'
import { awardTitle } from './Premios'

function stateText(a: Award): string | null {
  switch (a.state) {
    case 'ROUND1_OPEN':
      return 'En votación'
    case 'ROUND2_OPEN':
      return 'En ballotage'
    case 'RUNOFF_READY':
      return 'Contada, va a ballotage'
    case 'SEALED':
      return 'Contada'
    default:
      return null
  }
}

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="w-10 h-10 grid place-items-center rounded-lg muted hover:bg-soft hover:text-[var(--text)] disabled:opacity-30">
      {children}
    </button>
  )
}

/** Lista de categorías con agregar, editar, ordenar y borrar, más las reglas. `awards`: las que se ven, ordenadas. */
export function AwardsEditor({ edition, awards, all }: { edition: Edition; awards: Award[]; all: Award[] }) {
  const { db, slug, memberId } = useSession()
  const toast = useToast()
  const [editing, setEditing] = useState<Award | 'new' | null>(null)
  const [removing, setRemoving] = useState<Award | null>(null)
  const [rulesOpen, setRulesOpen] = useState(false)
  const [sorting, setSorting] = useState(false)
  const [busy, setBusy] = useState(false)
  const rules = awardRulesOf(edition)
  const voting = awards.some((a) => a.state !== 'DRAFT')

  async function run(fn: () => Promise<void>, ok: string): Promise<boolean> {
    setBusy(true)
    try {
      await fn()
      toast.ok(ok)
      return true
    } catch (e) {
      toast.error(errorText(e))
      return false
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mb-3">
      <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
        <p className="label !mb-0">Categorías ({awards.length})</p>
        <div className="flex gap-1.5">
          {awards.length > 1 ? (
            <Button size="sm" variant="line" onClick={() => setSorting((s) => !s)} aria-pressed={sorting}>
              <ArrowDownUp size={15} /> {sorting ? 'Listo' : 'Ordenar'}
            </Button>
          ) : null}
          <Button size="sm" variant="line" onClick={() => setEditing('new')}>
            <Plus size={15} /> Agregar
          </Button>
        </div>
      </div>
      <ul>
        {awards.map((a, i) => (
          <li key={a.code} className="flex items-center gap-1 py-1.5 border-b border-line last:border-0">
            <div className="min-w-0 flex-1 small">
              <p className="font-bold leading-snug">{awardTitle(a, edition.year)}</p>
              {a.description ? <p className="tiny muted leading-snug">{a.description}</p> : null}
              {stateText(a) ? <p className="tiny text-accent font-semibold">{stateText(a)}</p> : null}
            </div>
            {sorting ? (
              <div className="flex shrink-0">
                <IconButton label={`Subir ${a.label}`} disabled={busy || i === 0} onClick={() => void run(() => moveAward(db, slug, awards, a.code, -1), 'Orden guardado')}>
                  <ChevronUp size={18} />
                </IconButton>
                <IconButton label={`Bajar ${a.label}`} disabled={busy || i === awards.length - 1} onClick={() => void run(() => moveAward(db, slug, awards, a.code, 1), 'Orden guardado')}>
                  <ChevronDown size={18} />
                </IconButton>
              </div>
            ) : (
              <div className="flex shrink-0">
                <IconButton label={`Editar ${a.label}`} onClick={() => setEditing(a)}>
                  <Pencil size={17} />
                </IconButton>
                <IconButton label={`Borrar ${a.label}`} onClick={() => setRemoving(a)}>
                  <Trash2 size={17} />
                </IconButton>
              </div>
            )}
          </li>
        ))}
      </ul>
      {awards.length === 0 ? <p className="small muted py-2">No hay categorías. Agregá la primera.</p> : null}

      <div className="rounded-xl bg-soft/50 border border-line p-3 mt-3">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <p className="font-bold">Reglas</p>
          <Button size="sm" variant="line" onClick={() => setRulesOpen(true)}>
            <SlidersHorizontal size={15} /> Cambiar
          </Button>
        </div>
        <ul className="tiny muted grid gap-0.5 list-disc pl-4">
          {reglasTexto(rules).map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>

      {editing ? (
        <CategoryModal
          award={editing === 'new' ? null : editing}
          year={edition.year}
          voting={voting}
          onClose={() => setEditing(null)}
          onSave={async (d) => {
            const ok = await run(
              async () => void (editing === 'new' ? await createAward(db, slug, memberId!, all, d) : await editAward(db, slug, memberId!, editing, d)),
              editing === 'new' ? 'Categoría agregada' : 'Categoría guardada',
            )
            if (ok) setEditing(null)
          }}
          busy={busy}
        />
      ) : null}

      {rulesOpen ? (
        <RulesModal
          rules={rules}
          voting={voting}
          busy={busy}
          onClose={() => setRulesOpen(false)}
          onSave={async (r) => {
            const ok = await run(() => saveAwardRules(db, slug, memberId!, r), 'Reglas guardadas')
            if (ok) setRulesOpen(false)
          }}
        />
      ) : null}

      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        title="Borrar categoría"
        danger
        confirmLabel="Borrar"
        loading={busy}
        text={
          removing
            ? removing.state === 'DRAFT'
              ? `Se borra "${awardTitle(removing, edition.year)}".`
              : `"${awardTitle(removing, edition.year)}" ${removing.state === 'SEALED' || removing.state === 'RUNOFF_READY' ? 'ya está contada' : 'ya se está votando'}. Si la borrás, sale de la votación y sus votos dejan de contar. No se puede deshacer.`
            : ''
        }
        onConfirm={async () => {
          const a = removing!
          const ok = await run(() => removeAward(db, slug, memberId!, a), 'Categoría borrada')
          if (ok) setRemoving(null)
        }}
      />
    </div>
  )
}

function CategoryModal({ award, year, voting, busy, onClose, onSave }: { award: Award | null; year: number; voting: boolean; busy: boolean; onClose: () => void; onSave: (d: AwardDraft) => void }) {
  const [label, setLabel] = useState(award?.label ?? '')
  const [description, setDescription] = useState(award?.description ?? '')
  const [anioSiguiente, setAnioSiguiente] = useState(!!award?.anioSiguiente)
  return (
    <Modal open onClose={onClose} title={award ? 'Editar categoría' : 'Categoría nueva'}>
      <Field label="Nombre" id="aw-name">
        <Input id="aw-name" value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} placeholder="ej. Mejor asador" />
      </Field>
      <Field label="De qué se trata" id="aw-desc" hint="Una línea. La ve la banda al votar.">
        <Textarea id="aw-desc" rows={2} value={description} maxLength={140} onChange={(e) => setDescription(e.target.value)} placeholder="ej. El que mejor hizo el asado este año" />
      </Field>
      <label className="flex items-start gap-3 mb-4 min-h-[40px] cursor-pointer">
        <input type="checkbox" className="w-5 h-5 mt-0.5 shrink-0" checked={anioSiguiente} onChange={(e) => setAnioSiguiente(e.target.checked)} />
        <span className="small">
          Lleva el año que viene en el nombre
          <span className="tiny muted block">Queda "{[label.trim() || 'Presidente', anioSiguiente ? year + 1 : null].filter(Boolean).join(' ')}".</span>
        </span>
      </label>
      {!award && voting ? <Notice>La categoría nueva queda sin abrir. Después la abrís con "Abrir la votación".</Notice> : null}
      <Button variant="gold" className="w-full mt-2" loading={busy} disabled={label.trim().length < 2} onClick={() => onSave({ label, description, anioSiguiente })}>
        {award ? 'Guardar' : 'Agregar'}
      </Button>
    </Modal>
  )
}

function RulesModal({ rules, voting, busy, onClose, onSave }: { rules: AwardRules; voting: boolean; busy: boolean; onClose: () => void; onSave: (r: AwardRules) => void }) {
  const [gap, setGap] = useState(String(rules.margin - 1))
  const [finalists, setFinalists] = useState(rules.finalists)
  const [allowNobody, setAllowNobody] = useState(rules.allowNobody)
  const [allowSelf, setAllowSelf] = useState(rules.allowSelf)
  const n = Number(gap)
  const okGap = gap.trim() !== '' && Number.isInteger(n) && n >= 0 && n <= 20
  const draft: AwardRules = { margin: okGap ? n + 1 : rules.margin, finalists, allowNobody, allowSelf }
  return (
    <Modal open onClose={onClose} title="Reglas de los premios">
      <Field label="¿Con cuántos votos de diferencia o menos hay ballotage?" id="rl-gap" hint="Entre el primero y el segundo. Con 0, sólo hay ballotage si empatan.">
        <Input id="rl-gap" type="number" inputMode="numeric" min={0} max={20} value={gap} onChange={(e) => setGap(e.target.value)} />
      </Field>
      <p className="label">¿Quiénes pasan al ballotage?</p>
      <div className="grid gap-2 mb-4" role="radiogroup" aria-label="Quiénes pasan al ballotage">
        {(
          [
            ['within', 'Todos los que quedaron cerca del primero', 'A esa diferencia o menos'],
            ['top2', 'Sólo los dos primeros', 'Y los que empaten con el segundo'],
          ] as const
        ).map(([v, title, sub]) => (
          <button key={v} type="button" role="radio" aria-checked={finalists === v} className="choice !items-start flex-col !gap-0" onClick={() => setFinalists(v)}>
            <span className="font-semibold">{title}</span>
            <span className="tiny muted">{sub}</span>
          </button>
        ))}
      </div>
      <label className="flex items-center gap-3 mb-2 min-h-[40px] cursor-pointer">
        <input type="checkbox" className="w-5 h-5 shrink-0" checked={allowNobody} onChange={(e) => setAllowNobody(e.target.checked)} />
        <span className="small">Se puede votar "{NOBODY_LABEL}"</span>
      </label>
      <label className="flex items-center gap-3 mb-4 min-h-[40px] cursor-pointer">
        <input type="checkbox" className="w-5 h-5 shrink-0" checked={allowSelf} onChange={(e) => setAllowSelf(e.target.checked)} />
        <span className="small">Cada uno se puede votar a sí mismo</span>
      </label>
      {voting ? (
        <Notice tone="warn">La votación ya arrancó. Las reglas nuevas valen para lo que falta contar. Si sacás una opción, los votos que ya la eligieron dejan de contar.</Notice>
      ) : null}
      <div className="rounded-xl bg-soft/50 border border-line p-3 my-3">
        <p className="tiny font-bold mb-1">Así queda</p>
        <ul className="tiny muted grid gap-0.5 list-disc pl-4">
          {reglasTexto(draft).map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>
      <Button variant="gold" className="w-full" loading={busy} disabled={!okGap} onClick={() => onSave(draft)}>
        Guardar las reglas
      </Button>
    </Modal>
  )
}
