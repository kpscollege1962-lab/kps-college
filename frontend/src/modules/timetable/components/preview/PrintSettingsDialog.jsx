import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { savePrintSettingsService } from '../../services/timetable.service'

const PRINT_REPORTS = [
  { key: 'class', label: 'Class-wise' },
  { key: 'staff', label: 'Teacher-wise' },
  { key: 'subject', label: 'Subject-wise' },
  { key: 'rota', label: 'Rota sheet' },
]
const TITLE_OPTIONS = [
  { value: 'combined', label: 'Combined title' },
  { value: 'english', label: 'English title' },
  { value: 'urdu', label: 'Urdu title' },
  { value: 'none', label: 'No header' },
]
const NONE = '__none__'

// Timetable prints of a campus: "In force from" date (bottom left of every print), and per print
// the header picture and who signs it (the FIRST line of the campus footer; the rest stays).
// The list of designations can be changed. Saved for the campus: every office user prints the same.
export default function PrintSettingsDialog({ open, onOpenChange, campusId, branding }) {
  const tp = branding.timetablePrint
  const [draft, setDraft] = useState(null)
  const [newSigner, setNewSigner] = useState('')
  const [saving, setSaving] = useState(false)

  // Start a fresh draft each time the dialog opens (render-time adjustment, no effect).
  const [openedFor, setOpenedFor] = useState(false)
  if (open !== openedFor) {
    setOpenedFor(open)
    if (open && tp) {
      setDraft({
        effectiveFrom: tp.effectiveFrom ?? '',
        signers: [...(tp.signers ?? [])],
        reports: Object.fromEntries(PRINT_REPORTS.map(({ key }) => [key, { ...(tp.reports?.[key] ?? { title: 'combined', signer: null }) }])),
      })
      setNewSigner('')
    }
  }

  if (!draft) return null
  const setReport = (key, patch) => setDraft((d) => ({ ...d, reports: { ...d.reports, [key]: { ...d.reports[key], ...patch } } }))
  const addSigner = () => {
    const v = newSigner.replace(/\s+/g, ' ').trim()
    if (!v) return
    if (!draft.signers.some((s) => s.toLowerCase() === v.toLowerCase())) setDraft((d) => ({ ...d, signers: [...d.signers, v] }))
    setNewSigner('')
  }
  const removeSigner = (name) => setDraft((d) => ({ ...d, signers: d.signers.filter((s) => s !== name) }))
  const titleMissing = (v) => v !== 'none' && !branding.titles?.[v]

  const save = async () => {
    setSaving(true)
    const result = await savePrintSettingsService(campusId, {
      effectiveFrom: draft.effectiveFrom || null,
      signers: draft.signers,
      reports: draft.reports,
    })
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    branding.replace(result.data.branding)
    toast.success('Print settings saved')
    onOpenChange(false)
  }

  // A signer chosen before but taken off the list still shows (so nothing changes silently).
  const signerOptions = (current) => (current && !draft.signers.includes(current) ? [...draft.signers, current] : draft.signers)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Print settings</DialogTitle>
          <DialogDescription>
            For this campus&apos;s timetable prints. &ldquo;Signed by&rdquo; replaces the first line of the footer
            ({branding.footerText ? `now “${String(branding.footerText).split('\n')[0]}”` : 'no footer text yet'}).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="tt-effective">In force from</Label>
              <Input
                id="tt-effective" type="date" className="h-8 w-44"
                value={draft.effectiveFrom}
                onChange={(e) => setDraft((d) => ({ ...d, effectiveFrom: e.target.value }))}
              />
            </div>
            <p className="pb-1.5 text-xs text-muted-foreground">Printed at the bottom left of every timetable print. Empty = not printed.</p>
          </div>

          <div className="overflow-hidden rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Print</th>
                  <th className="px-3 py-2 text-left font-medium">Header</th>
                  <th className="px-3 py-2 text-left font-medium">Signed by</th>
                </tr>
              </thead>
              <tbody>
                {PRINT_REPORTS.map(({ key, label }) => {
                  const r = draft.reports[key]
                  return (
                    <tr key={key} className="border-t">
                      <td className="px-3 py-2 font-medium">{label}</td>
                      <td className="px-3 py-2">
                        <Select value={r.title} onValueChange={(v) => setReport(key, { title: v })}>
                          <SelectTrigger className="h-8 w-40 text-sm">
                            <SelectValue>{(v) => TITLE_OPTIONS.find((o) => o.value === v)?.label ?? 'Header'}</SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {TITLE_OPTIONS.map((o) => (
                              <SelectItem key={o.value} value={o.value}>
                                {o.label}{titleMissing(o.value) ? ' (not uploaded)' : ''}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="px-3 py-2">
                        <Select value={r.signer ?? NONE} onValueChange={(v) => setReport(key, { signer: v === NONE ? null : v })}>
                          <SelectTrigger className="h-8 w-52 text-sm">
                            <SelectValue>{(v) => (v === NONE || !v ? 'Footer as typed' : v)}</SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={NONE}>Footer as typed</SelectItem>
                            {signerOptions(r.signer).map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="space-y-2">
            <Label>Designations to choose from</Label>
            <div className="flex flex-wrap gap-1.5">
              {draft.signers.map((s) => (
                <span key={s} className="inline-flex items-center gap-1 rounded-full border bg-muted/40 py-0.5 pl-2.5 pr-1 text-xs">
                  {s}
                  <button type="button" onClick={() => removeSigner(s)} className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`Remove ${s}`}>
                    <X className="size-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <Input
                value={newSigner} maxLength={60} placeholder="Add a designation, e.g. Vice Principal"
                className="h-8"
                onChange={(e) => setNewSigner(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSigner() } }}
              />
              <Button type="button" variant="outline" size="sm" onClick={addSigner} disabled={!newSigner.trim()}>
                <Plus className="size-3.5" /> Add
              </Button>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
