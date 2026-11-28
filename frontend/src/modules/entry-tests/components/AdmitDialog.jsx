import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { DatePicker } from '@/components/ui/date-picker'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { toLocalDateString } from '@/lib/dateUtils'
import { admitService, nextGrNoService } from '../services/entryTests.service'

// Admit an applicant: creates the student (GR number, admission date, father's phone as the
// contact) and the enrollment in the class applied for (choose the section).
export default function AdmitDialog({ target, campusId, test, onClose, onDone }) {
  const [form, setForm] = useState(null)
  const [formFor, setFormFor] = useState(null)
  const [saving, setSaving] = useState(false)
  const [suggested, setSuggested] = useState({ id: null, grNo: null })
  const targetId = target?.id ?? null
  useEffect(() => {
    if (!targetId) return undefined
    let alive = true
    nextGrNoService(campusId).then((r) => { if (alive) setSuggested({ id: targetId, grNo: r.data?.grNo ?? '' }) })
    return () => { alive = false }
  }, [campusId, targetId])
  if (target && formFor !== target.id) {
    setFormFor(target.id)
    setForm({ grNo: null, sectionId: '', admissionDate: toLocalDateString(), admissionNo: '' }) // grNo null = the suggestion
  }
  if (!target && formFor !== null) setFormFor(null)
  if (!target || !form) return null
  const cls = test.classes.find((c) => c.id === target.classGroupId)
  const sections = cls?.sections ?? []
  const set = (p) => setForm((f) => ({ ...f, ...p }))
  const loadingGr = suggested.id !== target.id
  const grNo = form.grNo ?? (loadingGr ? '' : suggested.grNo ?? '')
  const invalid = !grNo.trim() || (sections.length > 0 && !form.sectionId)

  const submit = async (e) => {
    e.preventDefault()
    if (invalid) return
    setSaving(true)
    const result = await admitService(campusId, test.id, target.id, {
      grNo: grNo.trim(), sectionId: form.sectionId ? Number(form.sectionId) : null,
      admissionDate: form.admissionDate || null, admissionNo: form.admissionNo.trim() || null,
    })
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success(`Admitted: GR No. ${result.data.applicant.admittedGrNo}. The student can now sign in with GR No. + date of birth.`)
    onClose()
    onDone?.()
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Admit {target.fullName}</DialogTitle>
            <DialogDescription>
              Into <RichText text={classNameText(cls?.name)} ordinal /> ({test.sessionName}). A student record and enrollment are created from the form.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ad-gr">GR No.</Label>
              <Input id="ad-gr" value={grNo} maxLength={30} autoFocus placeholder={loadingGr ? 'Finding the next…' : ''} onChange={(e) => set({ grNo: e.target.value })} />
              <p className="text-[11px] text-muted-foreground">Suggested: the next after the latest student.</p>
            </div>
            <div className="space-y-1.5">
              <Label>Section</Label>
              {sections.length ? (
                <Select value={form.sectionId} onValueChange={(v) => set({ sectionId: v })}>
                  <SelectTrigger className="w-full"><SelectValue>{(v) => sections.find((s) => String(s.id) === v)?.name ?? 'Choose'}</SelectValue></SelectTrigger>
                  <SelectContent>{sections.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}</SelectContent>
                </Select>
              ) : <p className="pt-2 text-sm text-muted-foreground">This class has no sections.</p>}
            </div>
            <div className="space-y-1.5">
              <Label>Admission date</Label>
              <DatePicker value={form.admissionDate} onChange={(v) => set({ admissionDate: v ?? '' })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ad-no">Admission No. (optional)</Label>
              <Input id="ad-no" value={form.admissionNo} maxLength={30} onChange={(e) => set({ admissionNo: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" disabled={saving || invalid}>{saving ? 'Admitting…' : 'Admit'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
