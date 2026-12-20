import { useMemo, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router'
import { toast } from 'sonner'
import { Archive, ArchiveRestore, Copy, Eye, Pencil, Plus, Printer, Send, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { createTemplateService, templatesService, updateTemplateService } from '../services/cards.service'
import { useCardSample } from '../hooks/useCardSample'
import { AUDIENCES, KINDS, SIZES, audienceOfKind, blankDesign, isCardSize, isDocumentKind, isPrintoutKind } from '../utils/design'
import { PRESETS } from '../utils/presets'
import CardThumb from '../components/CardThumb'

// Cards & certificates → Templates: the campus's own designs (+ shared ones for both campuses) and
// the ready-made KPS designs. "Use this" copies a ready-made design into a new template.
export default function TemplatesPage() {
  const { campusId, canDesign, canIssue, withCampus } = useOutletContext()
  const navigate = useNavigate()
  const sample = useCardSample(campusId)
  const [archived, setArchived] = useState(false)
  const [busy, setBusy] = useState(false)
  const [blankOpen, setBlankOpen] = useState(false)
  const [preview, setPreview] = useState(null)
  const presets = useMemo(() => PRESETS.map((p) => ({ ...p, design: p.make() })), [])
  const list = useFeeQuery(`card-templates:${campusId}:${archived}`, () => templatesService(campusId, archived))
  const templates = list.data?.templates ?? []
  const canShare = Boolean(list.data?.canShare)

  const open = (t) => navigate(withCampus(`/portal/cards/templates/${t.id}`))
  const create = async (body) => {
    setBusy(true)
    const r = await createTemplateService(campusId, body)
    setBusy(false)
    if (!r.success) { toast.error(r.message); return null }
    return r.data.template
  }
  const startFromPreset = async (p) => {
    const t = await create({ name: p.name, kind: p.kind, audience: p.audience, design: p.make() })
    if (t) { toast.success('Copied: change it as you like'); open(t) }
  }
  const copy = async (t) => {
    const c = await create({ name: `${t.name} (copy)`.slice(0, 120), kind: t.kind, audience: t.audience, design: t.design })
    if (c) { toast.success('Copy made'); list.reload() }
  }
  const setArchivedFlag = async (t, value) => {
    const r = await updateTemplateService(campusId, t.id, { archived: value })
    if (!r.success) { toast.error(r.message); return }
    toast.success(value ? 'Put away: find it under "Show put away"' : 'Back in the list')
    list.reload()
  }
  const mayEdit = (t) => canDesign && (!t.shared || canShare)

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">{archived ? 'Put away templates' : 'Your templates'}</h2>
            <p className="text-xs text-muted-foreground">Edit a design, then issue it to a class, the whole campus or the staff.</p>
          </div>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <Switch checked={archived} onCheckedChange={setArchived} /> Show put away
            </label>
            {canDesign && <Button size="sm" onClick={() => setBlankOpen(true)}><Plus /> New blank design</Button>}
          </div>
        </div>

        {list.loading ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-64 rounded-xl" />)}</div>
        ) : list.error ? (
          <p className="text-sm text-destructive">{list.error}</p>
        ) : !templates.length ? (
          <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            {archived ? 'Nothing put away.' : canDesign ? 'No templates yet. Start from a ready-made design below, or a blank one.' : 'No templates yet.'}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {templates.map((t) => (
              <div key={t.id} className="flex flex-col overflow-hidden rounded-xl border bg-card">
                <button type="button" className="flex h-52 items-center justify-center bg-muted/40 p-3" onClick={() => setPreview(t)} title="Bigger preview">
                  <CardThumb design={t.design} data={sample} box={isCardSize(t.design.size) ? 150 : 180} sides={isCardSize(t.design.size) ? 'both' : 'front'} />
                </button>
                <div className="flex flex-1 flex-col gap-2 p-3">
                  <div>
                    <p className="font-medium leading-tight">{t.name}</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      <Badge variant="secondary">{KINDS[t.kind]}</Badge>
                      {isPrintoutKind(t.kind) ? <Badge variant="outline">Printout</Badge> : <Badge variant="outline">{AUDIENCES[t.audience]}</Badge>}
                      {t.shared && <Badge variant="outline" className="border-primary/40 text-primary">Both campuses</Badge>}
                    </div>
                    {t.updatedBy && <p className="mt-1 text-[11px] text-muted-foreground">Last changed by {t.updatedBy}</p>}
                  </div>
                  <div className="mt-auto flex flex-wrap gap-1.5">
                    {mayEdit(t) && !archived && <Button size="sm" variant="outline" onClick={() => open(t)}><Pencil /> Edit</Button>}
                    {!mayEdit(t) && <Button size="sm" variant="outline" onClick={() => setPreview(t)}><Eye /> View</Button>}
                    {canIssue && !archived && !isPrintoutKind(t.kind) && !isDocumentKind(t.kind) && (
                      <Button size="sm" onClick={() => navigate(withCampus('/portal/cards/issue', { template: t.id }))}><Send /> Issue</Button>
                    )}
                    {!archived && isPrintoutKind(t.kind) && (
                      <Button size="sm" variant="secondary" onClick={() => navigate(withCampus('/portal/cards/printouts'))} title="Choose where it is used"><Printer /> Use</Button>
                    )}
                    {!archived && isDocumentKind(t.kind) && (
                      <Button size="sm" variant="secondary" onClick={() => navigate(withCampus(`/portal/cards/printouts/documents/${t.id}`))} title="Print it for students or staff"><Printer /> Print</Button>
                    )}
                    {canDesign && !archived && <Button size="sm" variant="ghost" disabled={busy} onClick={() => copy(t)} title="Make a copy"><Copy /></Button>}
                    {mayEdit(t) && (
                      <Button size="sm" variant="ghost" onClick={() => setArchivedFlag(t, !archived)} title={archived ? 'Bring back' : 'Put away (issued cards are kept)'}>
                        {archived ? <><ArchiveRestore /> Bring back</> : <Archive />}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {canDesign && !archived && (
        <section className="space-y-3">
          <div>
            <h2 className="flex items-center gap-1.5 text-base font-semibold"><Sparkles className="size-4 text-primary" /> Ready-made designs</h2>
            <p className="text-xs text-muted-foreground">In the school&apos;s colours. "Use this" makes your own copy to change: text, colours, pictures, positions, everything. Admit card, result card, fee card and roll slip designs are chosen in the Printouts tab.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {presets.map((p) => {
              const { design } = p
              return (
                <div key={p.key} className="flex flex-col overflow-hidden rounded-xl border bg-card">
                  <div className="flex h-52 items-center justify-center bg-muted/40 p-3">
                    <CardThumb design={design} data={sample} box={isCardSize(design.size) ? 150 : 180} sides={isCardSize(design.size) ? 'both' : 'front'} />
                  </div>
                  <div className="flex flex-1 flex-col gap-2 p-3">
                    <div>
                      <p className="font-medium leading-tight">{p.name}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{p.note}</p>
                    </div>
                    <Button size="sm" variant="outline" className="mt-auto self-start" disabled={busy} onClick={() => startFromPreset(p)}>Use this</Button>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      <BlankDialog open={blankOpen} onOpenChange={setBlankOpen} busy={busy} onCreate={async (body) => {
        const t = await create(body)
        if (t) { setBlankOpen(false); open(t) }
      }} />

      <Dialog open={Boolean(preview)} onOpenChange={(v) => !v && setPreview(null)}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{preview?.name}</DialogTitle>
            <DialogDescription>Shown with made-up details; each person&apos;s own details go in when it is issued.</DialogDescription>
          </DialogHeader>
          {preview && (
            <div className="flex max-h-[70vh] justify-center overflow-auto rounded-lg bg-muted/40 p-4">
              <CardThumb design={preview.design} data={sample} box={isCardSize(preview.design.size) ? 300 : 560} sides="both" className="flex-wrap" />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function BlankDialog({ open, onOpenChange, busy, onCreate }) {
  const [form, setForm] = useState({ name: '', kind: 'id_card', audience: 'student', size: 'card-l' })
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const submit = (e) => {
    e.preventDefault()
    if (!form.name.trim()) { toast.error('Name the template'); return }
    const s = SIZES.find((x) => x.key === form.size) ?? SIZES[1]
    onCreate({ name: form.name.trim(), kind: form.kind, audience: form.audience, design: blankDesign(s.w, s.h) })
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>New blank design</DialogTitle>
            <DialogDescription>Choose the size; everything else is added in the designer.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="tpl-name">Name</Label>
            <Input id="tpl-name" value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Library card" maxLength={120} autoFocus />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label>What it is</Label>
              <Select value={form.kind} onValueChange={(v) => set({ kind: v, size: v === 'id_card' ? 'card-l' : ['result_card', 'date_sheet'].includes(v) ? 'a4-p' : v === 'fee_challan' ? 'a4-l' : isPrintoutKind(v) ? 'a5-l' : 'a4-l', ...(isPrintoutKind(v) ? { audience: audienceOfKind(v, 'student') } : {}) })}>
                <SelectTrigger><SelectValue>{(v) => KINDS[v]}</SelectValue></SelectTrigger>
                <SelectContent>{Object.entries(KINDS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className={isPrintoutKind(form.kind) ? 'hidden' : 'grid gap-1.5'}>
              <Label>For</Label>
              <Select value={form.audience} onValueChange={(v) => set({ audience: v })}>
                <SelectTrigger><SelectValue>{(v) => AUDIENCES[v]}</SelectValue></SelectTrigger>
                <SelectContent>{Object.entries(AUDIENCES).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label>Size</Label>
            <Select value={form.size} onValueChange={(v) => set({ size: v })}>
              <SelectTrigger><SelectValue>{(v) => SIZES.find((s) => s.key === v)?.label}</SelectValue></SelectTrigger>
              <SelectContent>{SIZES.map((s) => <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>Create and design</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
