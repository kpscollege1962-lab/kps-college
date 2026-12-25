import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useBlocker, useNavigate, useOutletContext, useParams } from 'react-router'
import { toast } from 'sonner'
import { ArrowLeft, Maximize, Redo2, Save, Send, Undo2, UserRound, X, ZoomIn, ZoomOut } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { personService, templateService, templatesService, updateTemplateService, uploadAssetService } from '../services/cards.service'
import { useCardSample } from '../hooks/useCardSample'
import { EXAM_KINDS, usePreviewExams, usePreviewLists } from '../hooks/usePreviewLists'
import { useSessionContext } from '@/shells/portal/hooks/useSessionContext'
import { useDesignHistory } from '../hooks/useDesignHistory'
import {
  AUDIENCES, KINDS, PX_PER_MM, addElement, audienceOfKind, blankSide, clone, isCardSize, isDocumentKind, isPrintoutKind, moveElement, SIGNATURE_SRC, signaturesForKind, newImage, newPhoto, newQr, newShape, passportBox,
  newTable, newText, removeElement, round1, uid, updateElement,
} from '../utils/design'
import { EXTRA_SOURCES_OF_KIND, SOURCE_OF_KIND, columnsFor, detailsRowsFor, fieldsFor } from '../utils/fields'
import DesignCanvas from '../components/designer/DesignCanvas'
import AddPanel from '../components/designer/AddPanel'
import { CardInspector, ElementInspector } from '../components/designer/Inspector'
import PersonPicker from '../components/PersonPicker'

// /portal/cards/templates/:templateId: the drag-and-drop designer. Left: add things + layers;
// middle: the card (front / back); right: what is chosen (or the card itself). Ctrl+S saves,
// Ctrl+Z / Ctrl+Y undo / redo, Delete removes, arrows nudge (Shift = 5 mm), Ctrl+D duplicates,
// Ctrl+C / Ctrl+V copy between sides or designs.
const isTyping = (t) => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)
let clipboard = null // copied element (kept while the portal is open)

export default function DesignerPage() {
  const { templateId } = useParams()
  const { campusId, canDesign, canIssue, withCampus } = useOutletContext()
  const navigate = useNavigate()
  const loaded = useFeeQuery(`card-template:${campusId}:${templateId}`, () => templateService(campusId, templateId))
  const shareInfo = useFeeQuery(`card-templates:${campusId}:false`, () => templatesService(campusId, false))
  const tpl = loaded.data?.template

  if (loaded.error) return <p className="text-sm text-destructive">{loaded.error}</p>
  if (!tpl || !shareInfo.data) return <Skeleton className="h-[70vh] rounded-xl" />
  const canShare = Boolean(shareInfo.data.canShare)
  return (
    <Designer
      key={tpl.id}
      tpl={tpl}
      campusId={campusId}
      readOnly={!canDesign || (tpl.shared && !canShare)}
      canShare={canShare}
      canIssue={canIssue}
      onBack={() => navigate(withCampus('/portal/cards'))}
      onIssue={() => navigate(withCampus('/portal/cards/issue', { template: tpl.id }))}
    />
  )
}

function Designer({ tpl, campusId, readOnly, canShare, canIssue, onBack, onIssue }) {
  const sample = useCardSample(campusId)
  const history = useDesignHistory(tpl.design)
  const { design, change, live, checkpoint, undo, redo } = history
  const [meta, setMeta] = useState({ name: tpl.name, kind: tpl.kind, audience: tpl.audience, shared: tpl.shared })
  const [saved, setSaved] = useState(() => JSON.stringify({ design: tpl.design, meta: { name: tpl.name, kind: tpl.kind, audience: tpl.audience, shared: tpl.shared } }))
  const [side, setSide] = useState(0)
  const [selectedId, setSelectedId] = useState(null)
  const [zoom, setZoom] = useState(null) // null = fit the window, else pixels per mm
  const [fit, setFit] = useState(4)
  const [saving, setSaving] = useState(false)
  const [person, setPerson] = useState(null) // { name, data, ctx }
  // a printout previewed with a real student: their real lists (exam papers / result / fee months)
  const { activeSession } = useSessionContext()
  const [previewExamId, setPreviewExamId] = useState(null)
  const previewExams = usePreviewExams(campusId, meta.kind, Boolean(person?.ctx))
  const examForPreview = previewExamId ?? previewExams[0]?.id ?? null
  const lists = usePreviewLists({ campusId, sessionId: activeSession?.id, kind: meta.kind, ctx: person?.ctx, examId: examForPreview, common: sample })
  const [picking, setPicking] = useState(false)
  const stage = useRef(null)
  const textRef = useRef(null)

  const dirty = !readOnly && JSON.stringify({ design, meta }) !== saved
  const data = person ? { ...person.data, ...(lists.data ?? {}) } : sample
  const elements = design.sides[side]?.elements ?? []
  const selected = elements.find((e) => e.id === selectedId) ?? null
  const fieldGroups = useMemo(() => fieldsFor(meta.audience, meta.kind), [meta.audience, meta.kind])
  // printout designs (admit card, DMC, fee card, roll slip): filled by the page that prints them
  const printout = isPrintoutKind(meta.kind)
  const tableSource = SOURCE_OF_KIND[meta.kind] ?? null
  const extraSources = EXTRA_SOURCES_OF_KIND[meta.kind] ?? []
  const scale = zoom ?? fit
  const small = isCardSize(design.size)

  // fit the card into the middle area
  useLayoutEffect(() => {
    const node = stage.current
    if (!node) return undefined
    const measure = () => {
      const pad = 56
      const s = Math.min((node.clientWidth - pad) / design.size.w, (node.clientHeight - pad) / design.size.h)
      setFit(Math.max(0.5, Math.min(s, 14)))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(node)
    return () => ro.disconnect()
  }, [design.size.w, design.size.h])

  // ── changes ──
  const setEl = (patch, group) => selected && change((d) => updateElement(d, side, selected.id, patch), group ? `${selected.id}:${group}` : null)
  const add = (kind, src) => {
    const { w, h } = design.size
    const k = small ? 1 : Math.min(w, h) / 54 * 0.6
    let el
    if (kind === 'text') el = newText('Your text', { w: round1(40 * k), h: round1(8 * k), text: { size: round1((small ? 8 : 9 * k * 1.4)) } })
    else if (kind === 'field') el = newText(`{${src}}`, { w: round1(40 * k), h: round1(7 * k), text: { size: round1(small ? 7 : 9 * k * 1.4), weight: 600 } })
    else if (kind === 'photo') el = newPhoto(passportBox(design.size)) // passport size (35 × 45 mm), smaller cards: same shape
    else if (kind === 'qr') el = newQr({ w: round1(16 * k), h: round1(16 * k) })
    else if (kind === 'table') {
      const source = src ?? tableSource ?? 'papers'
      el = newTable(source, columnsFor(source), { w: round1(w * 0.85), h: round1(h * 0.4), table: { size: small ? 6 : 9 } })
    }
    else if (kind === 'details') {
      el = newTable('details', columnsFor('details').map((c) => ({ ...c, label: '', align: c.key === 'label' ? 'left' : 'left' })), {
        w: round1(w * 0.45), h: round1(Math.min(h * 0.2, 30)),
        table: { size: small ? 6 : 9, headFill: '', rows: detailsRowsFor(meta.kind) },
      })
    }
    else if (kind === 'image' && src === '{stamp}') el = newImage(src, { w: 22, h: 22, opacity: 0.9, rotate: -8 })
    else if (kind === 'image' && SIGNATURE_SRC[src]) el = newImage(src, { w: 40, h: 14 })
    else if (kind === 'image') el = newImage(src, src === '{letterhead}' ? { w: round1(w * 0.8), h: round1(w * 0.8 / 5) } : { w: round1(20 * k), h: round1(20 * k) })
    else el = newShape(kind, kind === 'line' ? { w: round1(40 * k), h: round1(0.4 * Math.max(1, k)) } : { w: round1(30 * k), h: round1(20 * k) })
    el.x = round1((w - el.w) / 2)
    el.y = round1((h - el.h) / 2)
    change((d) => addElement(d, side, el))
    setSelectedId(el.id)
  }
  const onField = (key) => {
    if (selected?.type === 'text') setEl({ text: { content: `${selected.text.content ?? ''}${selected.text.content ? ' ' : ''}{${key}}` } })
    else add('field', key)
  }
  const upload = async (file) => {
    const r = await uploadAssetService(campusId, file)
    if (!r.success) { toast.error(r.message); return null }
    return r.data.url
  }
  const remove = () => { if (selected) { change((d) => removeElement(d, side, selected.id)); setSelectedId(null) } }
  const duplicate = (el = selected) => {
    if (!el) return
    const copy = { ...clone(el), id: uid(), x: round1(el.x + 2), y: round1(el.y + 2), locked: false }
    change((d) => addElement(d, side, copy))
    setSelectedId(copy.id)
  }
  const order = (where) => {
    if (!selected) return
    if (where === 'center-x') setEl({ x: round1((design.size.w - selected.w) / 2) })
    else if (where === 'center-y') setEl({ y: round1((design.size.h - selected.h) / 2) })
    else change((d) => moveElement(d, side, selected.id, where))
  }
  const addBack = () => {
    change((d) => ({ ...d, sides: [d.sides[0], { ...blankSide(d.sides[0].background?.color?.startsWith('#') ? d.sides[0].background.color : '#ffffff') }] }))
    setSide(1)
    setSelectedId(null)
  }
  const removeBack = () => {
    if (!window.confirm('Remove the back side and everything on it?')) return
    change((d) => ({ ...d, sides: [d.sides[0]] }))
    setSide(0)
    setSelectedId(null)
  }

  const save = async () => {
    if (readOnly || saving) return false
    if (!meta.name.trim()) { toast.error('Name the template'); return false }
    setSaving(true)
    const body = { name: meta.name.trim(), kind: meta.kind, audience: meta.audience, design, ...(canShare ? { shared: meta.shared } : {}) }
    const r = await updateTemplateService(campusId, tpl.id, body)
    setSaving(false)
    if (!r.success) { toast.error(r.message); return false }
    setSaved(JSON.stringify({ design, meta }))
    toast.success('Saved')
    return true
  }

  // ── keyboard ──
  const keys = useRef(null)
  useLayoutEffect(() => { keys.current = { save, undo, redo, remove, duplicate, selected, setEl, side, design, change, readOnly } })
  useEffect(() => {
    const onKey = (e) => {
      const k = keys.current
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); k.save(); return }
      if (k.readOnly || isTyping(e.target)) return
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) k.redo(); else k.undo(); return }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); k.redo(); return }
      if (mod && e.key.toLowerCase() === 'c' && k.selected) { clipboard = clone(k.selected); return }
      if (mod && e.key.toLowerCase() === 'v' && clipboard) {
        e.preventDefault()
        const copy = { ...clone(clipboard), id: uid(), locked: false }
        copy.x = Math.min(copy.x, Math.max(0, k.design.size.w - copy.w))
        copy.y = Math.min(copy.y, Math.max(0, k.design.size.h - copy.h))
        k.change((d) => addElement(d, k.side, copy))
        setSelectedId(copy.id)
        return
      }
      if (!k.selected) return
      if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); k.duplicate(); return }
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); k.remove(); return }
      if (e.key === 'Escape') { setSelectedId(null); return }
      const step = e.shiftKey ? 5 : 0.5
      const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
      if (move && !k.selected.locked) {
        e.preventDefault()
        k.setEl({ x: round1(k.selected.x + move[0]), y: round1(k.selected.y + move[1]) }, 'nudge')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // ── leaving with unsaved changes ──
  useEffect(() => {
    if (!dirty) return undefined
    const warn = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  const leaving = useRef(false) // saved just before going to Issue: no question
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !leaving.current && currentLocation.pathname !== nextLocation.pathname)

  const pickPerson = async ({ type, id, name }) => {
    setPicking(false)
    const r = await personService(campusId, type, id)
    if (!r.success) { toast.error(r.message); return }
    const { _ctx, ...details } = r.data.data
    setPerson({ name, data: { ...sample, ...details }, ctx: _ctx ?? null })
  }

  return (
    <div className="flex h-[calc(100dvh-7rem)] min-h-[560px] flex-col overflow-hidden rounded-xl border bg-card">
      {/* top bar */}
      <div className="flex flex-wrap items-center gap-2 border-b px-2 py-1.5">
        <Button size="icon-sm" variant="ghost" onClick={onBack} title="Back to templates"><ArrowLeft /></Button>
        <Input className="h-8 w-56 font-medium" value={meta.name} maxLength={120} disabled={readOnly} onChange={(e) => setMeta((m) => ({ ...m, name: e.target.value }))} aria-label="Template name" />
        <Select value={meta.kind} disabled={readOnly} onValueChange={(v) => setMeta((m) => ({ ...m, kind: v, ...(isPrintoutKind(v) ? { audience: audienceOfKind(v, 'student') } : {}) }))}>
          <SelectTrigger className="h-8 w-40"><SelectValue>{(v) => KINDS[v]}</SelectValue></SelectTrigger>
          <SelectContent>{Object.entries(KINDS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
        </Select>
        {!printout && (
          <Select value={meta.audience} disabled={readOnly} onValueChange={(v) => setMeta((m) => ({ ...m, audience: v }))}>
            <SelectTrigger className="h-8 w-40"><SelectValue>{(v) => `For: ${AUDIENCES[v]}`}</SelectValue></SelectTrigger>
            <SelectContent>{Object.entries(AUDIENCES).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
          </Select>
        )}
        {canShare && !readOnly && (
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground" title="Both campuses can use (and issue) this design">
            <Switch checked={meta.shared} onCheckedChange={(v) => setMeta((m) => ({ ...m, shared: v }))} /> Both campuses
          </label>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-1">
          {!readOnly && (
            <>
              <Button size="icon-sm" variant="ghost" onClick={undo} disabled={!history.canUndo} title="Undo (Ctrl+Z)"><Undo2 /></Button>
              <Button size="icon-sm" variant="ghost" onClick={redo} disabled={!history.canRedo} title="Redo (Ctrl+Y)"><Redo2 /></Button>
              <span className="mx-1 h-5 w-px bg-border" />
            </>
          )}
          <Button size="icon-sm" variant="ghost" onClick={() => setZoom(Math.max(0.5, scale / 1.2))} title="Smaller"><ZoomOut /></Button>
          <button type="button" className="w-12 text-center text-xs tabular-nums text-muted-foreground hover:text-foreground" onClick={() => setZoom(PX_PER_MM)} title="Real size">
            {Math.round((scale / PX_PER_MM) * 100)}%
          </button>
          <Button size="icon-sm" variant="ghost" onClick={() => setZoom(Math.min(20, scale * 1.2))} title="Bigger"><ZoomIn /></Button>
          <Button size="icon-sm" variant="ghost" onClick={() => setZoom(null)} title="Fit the window"><Maximize /></Button>
          <span className="mx-1 h-5 w-px bg-border" />
          {person ? (
            <span className="flex items-center gap-1 rounded-full border bg-muted/50 py-0.5 pl-2 pr-0.5 text-xs">
              <UserRound className="size-3" /> <span className="max-w-32 truncate">{person.name}</span>
              <button type="button" className="rounded-full p-0.5 hover:bg-background" onClick={() => setPerson(null)} title="Back to made-up details"><X className="size-3" /></button>
            </span>
          ) : null}
          {person && printout && EXAM_KINDS.includes(meta.kind) && previewExams.length > 0 && (
            <Select value={examForPreview ? String(examForPreview) : ''} onValueChange={(v) => v && setPreviewExamId(Number(v))}>
              <SelectTrigger className="h-8 w-48 text-xs" title="The exam whose real papers / result are shown"><SelectValue>{(v) => previewExams.find((e) => String(e.id) === v)?.name ?? 'Exam'}</SelectValue></SelectTrigger>
              <SelectContent>{previewExams.map((e) => <SelectItem key={e.id} value={String(e.id)}>{e.name}</SelectItem>)}</SelectContent>
            </Select>
          )}
          {person && printout && lists.note && <span className="max-w-48 text-[11px] text-amber-700 dark:text-amber-400" title={lists.note}>{lists.note}</span>}
          {!person && meta.kind !== 'roll_slip' && (
            <Button size="sm" variant="ghost" onClick={() => setPicking(true)} title={printout ? 'See the design with a real student and their real lists (exam papers, result, fee months)' : 'See the design with a real student / staff member'}><UserRound /> Preview a person</Button>
          )}
          {canIssue && !printout && !isDocumentKind(meta.kind) && (
            <Button size="sm" variant="outline" onClick={async () => {
              if (dirty && !(await save())) return
              leaving.current = true
              onIssue()
            }} disabled={saving}><Send /> Issue</Button>
          )}
          {!readOnly && (
            <Button size="sm" onClick={save} disabled={!dirty || saving}><Save /> {saving ? 'Saving…' : dirty ? 'Save' : 'Saved'}</Button>
          )}
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        {!readOnly && (
          <aside className="hidden w-56 shrink-0 overflow-y-auto border-r md:block">
            <AddPanel
              extraSources={extraSources}
              onAdd={add}
              onUpload={upload}
              fieldGroups={fieldGroups}
              onField={onField}
              elements={elements}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onToggle={(id, patch) => change((d) => updateElement(d, side, id, patch))}
              tableSource={tableSource}
              signatures={signaturesForKind(meta.kind)}
            />
          </aside>
        )}

        <div className="flex min-w-0 flex-1 flex-col bg-muted/50">
          <div className="flex items-center justify-center gap-1 pt-2">
            {design.sides.map((_, i) => (
              <button key={i} type="button" onClick={() => { setSide(i); setSelectedId(null) }}
                className={cn('rounded-full px-3 py-1 text-xs', side === i ? 'bg-primary text-primary-foreground' : 'bg-background text-muted-foreground hover:text-foreground')}>
                {i === 0 ? 'Front' : 'Back'}
              </button>
            ))}
            {!readOnly && design.sides.length < 2 && (
              <button type="button" onClick={addBack} className="rounded-full border border-dashed px-3 py-1 text-xs text-muted-foreground hover:text-foreground">+ Back side</button>
            )}
          </div>
          <div
            ref={stage}
            className="flex min-h-0 flex-1 overflow-auto"
            onPointerDown={(e) => { if (e.target === e.currentTarget || e.target.dataset.stage) setSelectedId(null) }}
          >
            <div data-stage="1" className="m-auto p-7">
              <DesignCanvas
                design={design}
                side={side}
                data={data}
                scale={scale}
                selectedId={selectedId}
                onSelect={setSelectedId}
                onEditText={(id) => { setSelectedId(id); setTimeout(() => textRef.current?.focus(), 30) }}
                live={live}
                checkpoint={checkpoint}
                readOnly={readOnly}
              />
            </div>
          </div>
          <p className="px-3 pb-1.5 text-center text-[11px] text-muted-foreground">
            {readOnly
              ? 'View only.'
              : `${design.size.w} × ${design.size.h} mm · drag to move (Alt = no snapping) · Shift + corner keeps the shape · arrows nudge · double-click a text to type`}
          </p>
        </div>

        {!readOnly && (
          <aside className="w-64 shrink-0 overflow-y-auto border-l">
            {selected ? (
              <ElementInspector
                key={selected.id}
                el={selected}
                set={setEl}
                onRemove={remove}
                onDuplicate={() => duplicate()}
                onOrder={order}
                fieldGroups={fieldGroups}
                textRef={textRef}
                onUpload={upload}
                cardSize={design.size}
              />
            ) : (
              <CardInspector design={design} side={side} change={change} onUpload={upload} onAddBack={addBack} onRemoveBack={removeBack} />
            )}
          </aside>
        )}
      </div>

      <PersonPicker open={picking} onOpenChange={setPicking} campusId={campusId} audience={printout ? audienceOfKind(meta.kind, 'student') : meta.audience} onPick={pickPerson} />

      <AlertDialog open={blocker.state === 'blocked'} onOpenChange={(v) => !v && blocker.reset?.()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
            <AlertDialogDescription>The changes to this design are not saved yet.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => blocker.reset?.()}>Stay</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => blocker.proceed?.()}>Leave</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
