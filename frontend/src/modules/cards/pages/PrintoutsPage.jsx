import { useMemo, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router'
import { toast } from 'sonner'
import { Archive, FilePlus2, FolderOpen, Pencil, Printer, Sparkles, Tag } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { createTemplateService, setUseService, templatesService, updateTemplateService, usesService } from '../services/cards.service'
import { useCardSample } from '../hooks/useCardSample'
import { AUDIENCES, PRINTOUTS, PRINTOUT_KINDS, SIZES, isCardSize, isDocumentKind } from '../utils/design'
import { documentStarter, presetFor } from '../utils/presets'
import CardThumb from '../components/CardThumb'

// the old built-in layouts (a choice; the ready-made design is the default since Dec 2026)
const BUILT_IN = {
  admit_card: 'The software\'s own admit card (two per A4 page).',
  result_card: 'The software\'s own DMC (A4).',
  fee_card: 'The ready-made KPS fee card (two per A4 page).',
  roll_slip: 'The software\'s own roll number slip (two per A4 page).',
  fee_challan: 'The software\'s own challan (A4 lying, three copies).',
  fee_receipt: 'The software\'s own receipt (parent and school copy on one A4 page).',
  payslip: 'The software\'s own payslip.',
  clearance_slip: 'The software\'s own clearance slip (student and office copy on one A4 page).',
  answer_cover: 'The software\'s own answer sheet cover (two per A4 page).',
  date_sheet: 'The software\'s own date sheet (several classes side by side on one page).',
}

// the printouts, by the part of the software that prints them
const PRINTOUT_GROUPS = [
  { label: 'Fees and accounts', kinds: ['fee_challan', 'fee_receipt', 'fee_card', 'clearance_slip', 'payslip'] },
  { label: 'Examination', kinds: ['admit_card', 'result_card', 'date_sheet', 'answer_cover'] },
  { label: 'Admissions', kinds: ['roll_slip'] },
]

// Cards & certificates → Printouts: which design each printout uses at this campus: the READY-MADE
// design (default: nothing chosen), a design made in Templates, or the old built-in layout. The
// pages that print them (Exams, Fees, Entry tests, Payroll) use the choice at once.
export default function PrintoutsPage() {
  const { campusId, canDesign, withCampus } = useOutletContext()
  const navigate = useNavigate()
  const sample = useCardSample(campusId)
  const uses = useFeeQuery(`card-uses:${campusId}`, () => usesService(campusId))
  const list = useFeeQuery(`card-templates:${campusId}:false`, () => templatesService(campusId, false))
  const [busy, setBusy] = useState(null)
  const presets = useMemo(() => Object.fromEntries(PRINTOUT_KINDS.map((k) => [k, presetFor(k)?.make()])), [])
  const templates = list.data?.templates ?? []
  const canShare = Boolean(list.data?.canShare)
  const documents = templates.filter((t) => isDocumentKind(t.kind))
  // the documents' categories (A→Z), each with its documents; documents without one come last
  // a document may go under one of the printout sections above (Fees and accounts, Examination,
  // Admissions: listed there after the printouts) or under a category of the school's own
  const sectionOf = (cat) => PRINTOUT_GROUPS.find((g) => g.label.toLowerCase() === String(cat ?? '').toLowerCase())?.label ?? null
  const inSection = (label) => documents.filter((t) => sectionOf(t.category) === label)
  const ownDocs = documents.filter((t) => !sectionOf(t.category))
  const ownCategories = [...new Set(ownDocs.map((t) => t.category).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  const categories = [...PRINTOUT_GROUPS.map((g) => g.label), ...ownCategories]
  const docGroups = [
    ...ownCategories.map((c) => ({ key: c, label: c, list: ownDocs.filter((t) => t.category === c) })),
    ...(ownDocs.some((t) => !t.category) ? [{ key: '', label: ownCategories.length ? 'Other documents' : '', list: ownDocs.filter((t) => !t.category) }] : []),
  ]
  const [adding, setAdding] = useState(false)
  const [moving, setMoving] = useState(null)
  const putAway = async (t) => {
    if (!window.confirm(`Put away "${t.name}"? It can be brought back from Templates → Put away.`)) return
    const r = await updateTemplateService(campusId, t.id, { archived: true })
    if (!r.success) { toast.error(r.message); return }
    toast.success('Put away')
    list.reload()
  }

  // templateId: a design id | 'builtin' | null (the ready-made default)
  const choose = async (purpose, templateId) => {
    setBusy(purpose)
    const r = await setUseService(campusId, purpose, templateId)
    setBusy(null)
    if (!r.success) { toast.error(r.message); return }
    toast.success(templateId === 'builtin' ? 'Saved: the old built-in layout is printed' : templateId ? 'Saved: this design is printed from now on' : 'Saved: the ready-made design is printed')
    uses.setData(r.data)
  }
  // a copy of the ready-made design to change, used at once
  const makeOwn = async (purpose) => {
    const p = presetFor(purpose)
    setBusy(purpose)
    const r = await createTemplateService(campusId, { name: p.name, kind: p.kind, audience: p.audience, design: p.make() })
    if (!r.success) { setBusy(null); toast.error(r.message); return }
    const s = await setUseService(campusId, purpose, r.data.template.id)
    setBusy(null)
    if (!s.success) { toast.error(s.message); return }
    navigate(withCampus(`/portal/cards/templates/${r.data.template.id}`))
  }

  const docCard = (t) => {
    // a document's tile (Print, Edit design, Category, Put away)
    const mayEdit = canDesign && (!t.shared || canShare)
    return (
      <div key={t.id} className="flex flex-col overflow-hidden rounded-xl border bg-card">
        <button type="button" className="flex h-48 items-center justify-center bg-muted/40 p-3" onClick={() => navigate(withCampus(`/portal/cards/printouts/documents/${t.id}`))} title="Print it">
          <CardThumb design={t.design} data={{ ...sample, title: t.name }} box={isCardSize(t.design.size) ? 140 : 170} sides="front" />
        </button>
        <div className="flex flex-1 flex-col gap-2 p-3">
          <div>
            <p className="font-medium leading-tight">{t.name}</p>
            <div className="mt-1 flex flex-wrap gap-1">
              <Badge variant="outline">{AUDIENCES[t.audience]}</Badge>
              {t.shared && <Badge variant="outline" className="border-primary/40 text-primary">Both campuses</Badge>}
            </div>
          </div>
          <div className="mt-auto flex flex-wrap gap-1.5">
            <Button size="sm" onClick={() => navigate(withCampus(`/portal/cards/printouts/documents/${t.id}`))}><Printer /> Print</Button>
            {mayEdit && <Button size="sm" variant="outline" onClick={() => navigate(withCampus(`/portal/cards/templates/${t.id}`))}><Pencil /> Edit design</Button>}
            {mayEdit && <Button size="sm" variant="ghost" onClick={() => setMoving(t)} title="Category: move it to another one or a new one"><Tag /></Button>}
            {mayEdit && <Button size="sm" variant="ghost" onClick={() => putAway(t)} title="Put away"><Archive /></Button>}
          </div>
        </div>
      </div>
    )
  }

  if (uses.loading || list.loading) return <div className="grid gap-3 lg:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-56 rounded-xl" />)}</div>
  if (uses.error || list.error) return <p className="text-sm text-destructive">{uses.error || list.error}</p>

  return (
    <div className="space-y-3">
      <div>
        <h2 className="flex items-center gap-1.5 text-base font-semibold"><Printer className="size-4" /> Printouts</h2>
        <p className="text-xs text-muted-foreground">
          Every printout uses its ready-made design unless you choose another: your own design made in Templates, or the old built-in layout. Printing anywhere in the software uses the choice at once.
        </p>
      </div>
      {PRINTOUT_GROUPS.map((group) => (
      <div key={group.label} className="space-y-2">
      <p className="pt-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{group.label}</p>
      <div className="grid gap-3 lg:grid-cols-2">
        {group.kinds.map((purpose) => {
          const use = (uses.data?.uses ?? []).find((u) => u.purpose === purpose)
          const options = templates.filter((t) => t.kind === purpose)
          const chosen = options.find((t) => t.id === use?.templateId) ?? null
          const builtin = use?.mode === 'builtin' && purpose !== 'fee_card'
          const design = chosen?.design ?? (builtin ? null : presets[purpose])
          const value = chosen ? String(chosen.id) : builtin ? 'builtin' : 'default'
          const mayEdit = chosen && canDesign && (!chosen.shared || canShare)
          return (
            <div key={purpose} className="flex flex-col overflow-hidden rounded-xl border bg-card sm:flex-row">
              <div className="flex h-48 shrink-0 items-center justify-center bg-muted/40 p-3 sm:h-auto sm:w-52">
                {design
                  ? <CardThumb design={design} data={sample} box={isCardSize(design.size) ? 140 : 180} sides="front" />
                  : <span className="px-3 text-center text-xs text-muted-foreground">Built-in layout</span>}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-2 p-3">
                <div>
                  <p className="font-medium">{PRINTOUTS[purpose].label}</p>
                  <p className="text-[11px] text-muted-foreground">Printed from {PRINTOUTS[purpose].where}.</p>
                </div>
                <Select value={value} disabled={!canDesign || busy === purpose}
                  onValueChange={(v) => v != null && v !== value && choose(purpose, v === 'default' ? null : v === 'builtin' ? 'builtin' : Number(v))}>
                  <SelectTrigger className="h-8 w-full"><SelectValue>{(v) => (v === 'default' ? 'Ready-made design (default)' : v === 'builtin' ? 'Built-in layout (old)' : options.find((t) => String(t.id) === v)?.name ?? use?.templateName ?? 'Design')}</SelectValue></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">Ready-made design (default)</SelectItem>
                    {purpose !== 'fee_card' && <SelectItem value="builtin">Built-in layout (old)</SelectItem>}
                    {options.map((t) => <SelectItem key={t.id} value={String(t.id)}>{t.name}{t.shared ? ' (both campuses)' : ''}</SelectItem>)}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  {chosen ? <>Using <b>{chosen.name}</b>{chosen.shared && <Badge variant="outline" className="ml-1 h-4 px-1 text-[10px]">Both campuses</Badge>}</>
                    : builtin ? BUILT_IN[purpose] : <>Using the ready-made <b>{presetFor(purpose)?.name}</b>, the same look as Cards &amp; certificates.</>}
                </p>
                {canDesign && (
                  <div className="mt-auto flex flex-wrap gap-1.5">
                    {mayEdit && <Button size="sm" variant="outline" onClick={() => navigate(withCampus(`/portal/cards/templates/${chosen.id}`))}><Pencil /> Edit this design</Button>}
                    <Button size="sm" variant={chosen ? 'ghost' : 'outline'} disabled={busy === purpose} onClick={() => makeOwn(purpose)}>
                      <Sparkles /> Make my own from the ready-made
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
      {inSection(group.label).length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{inSection(group.label).map(docCard)}</div>
      )}
      </div>
      ))}

      <div className="flex flex-wrap items-end justify-between gap-2 pt-4">
        <div>
          <h2 className="flex items-center gap-1.5 text-base font-semibold"><FilePlus2 className="size-4" /> School&apos;s own documents</h2>
          <p className="text-xs text-muted-foreground">
            Any form, letter or slip the school needs (admission form, bonafide letter, library card, leave slip …): add it, design it, then print it for the students or staff you tick, each filled with their own details.
          </p>
        </div>
        {canDesign && <Button size="sm" onClick={() => setAdding(true)}><FilePlus2 /> Add document</Button>}
      </div>
      {!ownDocs.length ? (
        <div className="rounded-xl border border-dashed py-8 text-center text-sm text-muted-foreground">
          {documents.length ? 'Every document is listed under a printout section above.' : 'No documents yet.'}{canDesign ? ' Press “Add document” to make the first one.' : ''}
        </div>
      ) : (
        <div className="space-y-4">
        {docGroups.map((g) => (
        <div key={g.key || 'none'} className="space-y-2">
          {g.label && (
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
              <FolderOpen className="size-4" /> {g.label} <span className="font-normal">({g.list.length})</span>
            </h3>
          )}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {g.list.map(docCard)}
        </div>
        </div>
        ))}
        </div>
      )}
      {adding && (
        <AddDocumentDialog campusId={campusId} canShare={canShare} categories={categories} onClose={() => setAdding(false)}
          onCreated={(id) => { setAdding(false); navigate(withCampus(`/portal/cards/templates/${id}`)) }} />
      )}
      {moving && (
        <CategoryDialog campusId={campusId} template={moving} categories={categories} onClose={() => setMoving(null)}
          onSaved={() => { setMoving(null); list.reload() }} />
      )}
    </div>
  )
}

// Add document: a name, who it is for and the paper size; it starts from a plain layout
// (letterhead, name of the document, date, the person's details, signature) and opens the designer.
function AddDocumentDialog({ campusId, canShare, categories, onClose, onCreated }) {
  const [form, setForm] = useState({ name: '', audience: 'student', size: 'a4-p', w: '', h: '', shared: false })
  const [category, setCategory] = useState(() => startCategory(categories, null))
  const [busy, setBusy] = useState(false)
  const set = (p) => setForm((f) => ({ ...f, ...p }))
  const custom = form.size === 'custom'
  const dims = custom ? { w: Number(form.w), h: Number(form.h) } : SIZES.find((x) => x.key === form.size)
  const badSize = custom && !(dims.w >= 30 && dims.w <= 600 && dims.h >= 30 && dims.h <= 600)
  const create = async () => {
    if (!form.name.trim()) { toast.error('Name the document'); return }
    if (badSize) { toast.error('Width and height: 30 to 600 mm'); return }
    if (category.pick === NEW && !category.typed.trim()) { toast.error('Type the new category, or pick an existing one'); return }
    setBusy(true)
    const r = await createTemplateService(campusId, {
      name: form.name.trim(), kind: 'document', audience: form.audience,
      design: documentStarter(dims.w, dims.h, form.audience === 'staff' ? 'staff' : 'student'),
      ...(canShare && form.shared ? { shared: true } : {}),
      category: categoryValue(category),
    })
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success('Document added: change the design, save, then print it')
    onCreated(r.data.template.id)
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add a document</DialogTitle>
          <DialogDescription>It starts from a plain layout on the campus letterhead; change anything in the designer.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="doc-name">Name</Label>
            <Input id="doc-name" autoFocus value={form.name} maxLength={120} placeholder="e.g. Admission form, Bonafide letter, Library card" onChange={(e) => set({ name: e.target.value })} />
          </div>
          <CategoryPicker categories={categories} value={category} onChange={setCategory} />
          <div className="grid gap-1.5">
            <Label>For</Label>
            <Select value={form.audience} onValueChange={(v) => v && set({ audience: v })}>
              <SelectTrigger className="w-full"><SelectValue>{(v) => AUDIENCES[v]}</SelectValue></SelectTrigger>
              <SelectContent>{Object.entries(AUDIENCES).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label>Paper size</Label>
            <Select value={form.size} onValueChange={(v) => v && set({ size: v })}>
              <SelectTrigger className="w-full"><SelectValue>{(v) => (v === 'custom' ? 'My own size' : SIZES.find((x) => x.key === v)?.label)}</SelectValue></SelectTrigger>
              <SelectContent>
                {SIZES.map((x) => <SelectItem key={x.key} value={x.key}>{x.label}</SelectItem>)}
                <SelectItem value="custom">My own size</SelectItem>
              </SelectContent>
            </Select>
            {custom && (
              <div className="flex items-center gap-2">
                <Input type="number" min="30" max="600" placeholder="Width mm" value={form.w} onChange={(e) => set({ w: e.target.value })} />
                <span className="text-muted-foreground">×</span>
                <Input type="number" min="30" max="600" placeholder="Height mm" value={form.h} onChange={(e) => set({ h: e.target.value })} />
              </div>
            )}
          </div>
          {canShare && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.shared} onChange={(e) => set({ shared: e.target.checked })} /> Use at both campuses
            </label>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={busy} onClick={create}><FilePlus2 /> {busy ? 'Adding…' : 'Add and design'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── Document categories ("Letters", "Forms" …): pick an existing one or type a new one ──
const NEW = '__new__'
const NONE = '__none__'
// a new document starts with no category (listed under "School's own documents")
const startCategory = (categories, current) => ({ pick: current && (current === NONE || categories.includes(current)) ? current : NONE, typed: '' })
const SECTION_LABELS = new Set(PRINTOUT_GROUPS.map((g) => g.label))
const categoryValue = (c) => (c.pick === NEW ? c.typed.trim() || null : c.pick === NONE ? null : c.pick)

function CategoryPicker({ categories, value, onChange }) {
  const label = (v) => (v === NEW ? 'New category…' : v === NONE ? 'No category' : v)
  return (
    <div className="grid gap-1.5">
      <Label>Category</Label>
      <Select value={value.pick} onValueChange={(v) => v && onChange({ ...value, pick: v })}>
        <SelectTrigger className="w-full"><SelectValue>{label}</SelectValue></SelectTrigger>
        <SelectContent>
          {categories.map((c) => (
            <SelectItem key={c} value={c}>{c}{SECTION_LABELS.has(c) && <span className="ml-1 text-xs text-muted-foreground">(printout section)</span>}</SelectItem>
          ))}
          <SelectItem value={NEW}>New category…</SelectItem>
          <SelectItem value={NONE}>No category</SelectItem>
        </SelectContent>
      </Select>
      {value.pick === NEW && (
        <Input autoFocus maxLength={60} placeholder="e.g. Letters, Forms, Slips" value={value.typed}
          onChange={(e) => onChange({ ...value, typed: e.target.value })} aria-label="New category" />
      )}
      <p className="text-[11px] text-muted-foreground">A printout section lists it there with the printouts; your own categories are listed under School&apos;s own documents.</p>
    </div>
  )
}

// Move a document to another category (or a new one)
function CategoryDialog({ campusId, template, categories, onClose, onSaved }) {
  const [value, setValue] = useState(() => startCategory(categories, template.category ?? NONE))
  const [busy, setBusy] = useState(false)
  const save = async () => {
    if (value.pick === NEW && !value.typed.trim()) { toast.error('Type the new category, or pick an existing one'); return }
    setBusy(true)
    const r = await updateTemplateService(campusId, template.id, { category: categoryValue(value) })
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success(r.data?.template?.category ? `Moved to "${r.data.template.category}"` : 'Category removed')
    onSaved()
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Category of “{template.name}”</DialogTitle>
          <DialogDescription>Put it in a category that is already used, or start a new one.</DialogDescription>
        </DialogHeader>
        <CategoryPicker categories={categories} value={value} onChange={setValue} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
