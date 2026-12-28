import { useState } from 'react'
import { useOutletContext } from 'react-router'
import { toast } from 'sonner'
import { useAbility } from '@casl/react'
import { ArrowDown, ArrowUp, Pencil, Plus, Printer, Trash2 } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { usePrintJob } from '@/modules/fees/components/FeePrint'
import { useSheetBranding } from '@/modules/homework/hooks/useSheetBranding'
import ReportTitle from '@/components/print/ReportTitle'
import { rulesService, createRuleService, updateRuleService, deleteRuleService } from '../services/discipline.service'

// The campus's disciplinary rules and regulations: everyone reads the shown ones; the Chief Proctor
// and the admins add / edit / reorder / hide them; only the Super Admin deletes one. Print = the list.
export default function RulesPage() {
  const { campusId, campusName } = useOutletContext()
  const ability = useAbility(AbilityContext)
  const canAdd = ability.can('create', 'DisciplineRule')
  const canEdit = ability.can('update', 'DisciplineRule')
  const canDelete = ability.can('delete', 'DisciplineRule')
  const q = useFeeQuery(`${campusId}|discipline-rules|${canEdit}`, () => rulesService(campusId, canEdit ? { all: true } : undefined))
  const rules = q.data ?? []
  const shown = rules.filter((r) => r.isActive)
  const [editing, setEditing] = useState(null) // {} = new, rule = edit
  const [removing, setRemoving] = useState(null)
  const printer = usePrintJob()
  const branding = useSheetBranding(campusId)

  const patch = async (rule, data, msg) => {
    const res = await updateRuleService(campusId, rule.id, data)
    if (!res.success) { toast.error(res.message); return }
    if (msg) toast.success(msg)
    q.reload()
  }
  const move = async (i, dir) => {
    const a = rules[i]
    const b = rules[i + dir]
    if (!a || !b) return
    // swap their places (the numbers follow the order)
    const [ra, rb] = await Promise.all([
      updateRuleService(campusId, a.id, { sortOrder: b.sortOrder === a.sortOrder ? b.sortOrder + dir : b.sortOrder }),
      updateRuleService(campusId, b.id, { sortOrder: a.sortOrder }),
    ])
    if (!ra.success || !rb.success) toast.error((ra.success ? rb : ra).message)
    q.reload()
  }
  const print = () => printer.print(
    <div className="fee-page report-print text-black">
      <ReportTitle titleUrl={branding.titleUrl} branding={branding} campusName={campusName} />
      <h2 className="mb-3 text-center text-base font-bold uppercase">Disciplinary rules and regulations</h2>
      <ol className="list-decimal space-y-2 pl-6 text-[11px]">
        {shown.map((r) => <li key={r.id}><p className="font-semibold">{r.title}</p>{r.body && <p className="whitespace-pre-line">{r.body}</p>}</li>)}
      </ol>
    </div>,
  )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {canAdd && <Button type="button" size="sm" onClick={() => setEditing({})}><Plus className="mr-1 size-4" />Add a rule</Button>}
        <Button type="button" size="sm" variant="outline" className="ml-auto" disabled={!shown.length || printer.printing} onClick={print}><Printer className="mr-1 size-4" />Print</Button>
      </div>
      {q.loading && <Skeleton className="h-40 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {q.data && !rules.length && <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">No rules written yet.{canAdd ? ' Add the first one.' : ''}</div>}
      {rules.length > 0 && (
        <ol className="space-y-2">
          {rules.map((r, i) => (
            <li key={r.id} className={`rounded-2xl border border-border bg-card p-3 ${r.isActive ? '' : 'opacity-60'}`}>
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{r.title}{!r.isActive && <span className="ml-2 text-xs font-normal text-muted-foreground">(hidden)</span>}</p>
                  {r.body && <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{r.body}</p>}
                </div>
                {canEdit && (
                  <div className="flex shrink-0 items-center gap-0.5">
                    <Switch checked={r.isActive} onCheckedChange={(v) => patch(r, { isActive: v }, v ? 'Rule shown' : 'Rule hidden')} aria-label="Shown" />
                    <Button type="button" size="icon-sm" variant="ghost" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="size-3.5" /></Button>
                    <Button type="button" size="icon-sm" variant="ghost" aria-label="Move down" disabled={i === rules.length - 1} onClick={() => move(i, 1)}><ArrowDown className="size-3.5" /></Button>
                    <Button type="button" size="icon-sm" variant="ghost" aria-label="Edit" onClick={() => setEditing(r)}><Pencil className="size-3.5" /></Button>
                    {canDelete && <Button type="button" size="icon-sm" variant="ghost" aria-label="Delete" onClick={() => setRemoving(r)}><Trash2 className="size-3.5 text-destructive" /></Button>}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      {editing && <RuleDialog campusId={campusId} rule={editing.id ? editing : null} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); q.reload() }} />}
      <Dialog open={Boolean(removing)} onOpenChange={(v) => !v && setRemoving(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete this rule?</DialogTitle>
            <DialogDescription>“{removing?.title}” is removed for good (records that named it keep their own text). To keep it but not show it, switch it off instead.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRemoving(null)}>Keep it</Button>
            <Button type="button" variant="destructive" onClick={async () => {
              const res = await deleteRuleService(campusId, removing.id)
              if (!res.success) { toast.error(res.message); return }
              toast.success('Rule deleted'); setRemoving(null); q.reload()
            }}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {printer.portal}
    </div>
  )
}

function RuleDialog({ campusId, rule, onClose, onSaved }) {
  const [title, setTitle] = useState(rule?.title ?? '')
  const [body, setBody] = useState(rule?.body ?? '')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    const data = { title: title.trim(), body: body.trim() || null }
    const res = rule ? await updateRuleService(campusId, rule.id, data) : await createRuleService(campusId, data)
    setBusy(false)
    if (!res.success) { toast.error(res.message); return }
    toast.success(rule ? 'Rule saved' : 'Rule added')
    onSaved()
  }
  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{rule ? 'Edit the rule' : 'Add a rule'}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="flex flex-col gap-1.5">
            <Label>Rule</Label>
            <Input autoFocus value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Mobile phones are not allowed in the school" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Details <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <Textarea rows={4} value={body} maxLength={5000} onChange={(e) => setBody(e.target.value)} placeholder="What it means, what happens when it is broken…" />
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="button" onClick={save} disabled={!title.trim() || busy}>{busy ? 'Saving…' : 'Save'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
