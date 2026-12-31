import { useState } from 'react'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '../hooks/useFeeQuery'
import { listOpeningBalancesService, saveOpeningBalancesService } from '../services/feeOffice.service'
import { rupees } from '../utils/feeFormat'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'
import ApplyWhen from './ApplyWhen'
import { appliedText } from '../utils/applyWhen'

// Fee setup → Opening balance: choose a class, type each student's old unpaid fee (baqaya).
// It is added to the student's next challan as "Previous dues" (arrears) with the monthly fee.
// readOnly: someone who may not change fee amounts (Accountant) only sees the old dues
export default function OpeningBalanceDialog({ open, onOpenChange, campusId, sessionId, classes = [], readOnly = false }) {
  const [classId, setClassId] = useState('')
  const [stamp, setStamp] = useState(0)
  const q = useFeeQuery(open && classId ? `${campusId}|${sessionId}|opening|${classId}|${stamp}` : null,
    () => listOpeningBalancesService(campusId, { sessionId, classGroupId: classId }))
  const data = q.data
  const [form, setForm] = useState(null) // { [enrollmentId]: amount string }
  const [formFor, setFormFor] = useState(null)
  const [apply, setApply] = useState('next')
  if (data && formFor !== data) {
    setFormFor(data)
    setForm(Object.fromEntries(data.students.map((s) => [s.enrollmentId, s.amount ? String(s.amount) : ''])))
  }
  const [saving, setSaving] = useState(false)

  const students = data?.students ?? []
  const sort = useTableSort(students, {
    no: (s) => s.classNo, name: (s) => s.student.fullName, gr: (s) => s.student.grNo, sec: (s) => s.sectionName,
  })
  const shown = form && formFor === data
  const changed = shown ? students.filter((s) => !s.addedTo && (Number(form[s.enrollmentId]) || 0) !== s.amount) : []
  const total = shown ? students.reduce((sum, s) => sum + (s.addedTo ? s.amount : Number(form[s.enrollmentId]) || 0), 0) : 0

  const save = async () => {
    setSaving(true)
    const result = await saveOpeningBalancesService(campusId, {
      sessionId, classGroupId: Number(classId), apply,
      rows: changed.map((s) => ({ enrollmentId: s.enrollmentId, amount: Number(form[s.enrollmentId]) || 0 })),
    })
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success([result.message || 'Opening balances saved', apply === 'now' ? appliedText(result.data?.now) : ''].filter(Boolean).join(' · '), { duration: 8000 })
    setStamp((n) => n + 1)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Opening balance</DialogTitle>
          <DialogDescription>
            Old unpaid fee of each student (from before this software). It is added to the student&apos;s next challan as
            &ldquo;Previous dues&rdquo; together with the monthly fee.
            {readOnly && ' Only the Campus Admin can enter or change them.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1.5">
          <Label>Class</Label>
          <Select value={classId} onValueChange={(v) => setClassId(v)}>
            <SelectTrigger className="w-full sm:w-64">
              <SelectValue>{(v) => (v ? <RichText text={classNameText(classes.find((c) => String(c.id) === v)?.name)} ordinal /> : 'Choose a class')}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {classes.map((c) => (
                <SelectItem key={c.id} value={String(c.id)}><RichText text={classNameText(c.name)} ordinal /></SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {classId && (q.loading || !shown) && !q.error && <Skeleton className="h-48 w-full rounded-xl" />}
        {q.error && <p className="text-sm text-destructive">{q.error}</p>}

        {shown && (
          students.length === 0
            ? <p className="py-6 text-center text-sm text-muted-foreground">No students in this class.</p>
            : (
              <div className="max-h-[55vh] overflow-y-auto rounded-xl border border-border">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-card">
                    <tr className="border-b border-border text-left text-xs text-muted-foreground">
                      <SortHead sort={sort} k="no" className="px-3 py-2 font-medium">No</SortHead>
                      <SortHead sort={sort} k="name" className="px-3 py-2 font-medium">Student</SortHead>
                      <SortHead sort={sort} k="gr" className="px-3 py-2 font-medium">GR No</SortHead>
                      <SortHead sort={sort} k="sec" className="px-3 py-2 font-medium">Section</SortHead>
                      <th className="px-3 py-2 font-medium w-40">Unpaid amount (Rs)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {sort.rows.map((s) => (
                      <tr key={s.enrollmentId}>
                        <td className="px-3 py-1.5 font-mono text-xs">{s.classNo}</td>
                        <td className="px-3 py-1.5">
                          <div className="font-medium">{s.student.fullName}</div>
                          {s.student.fatherName && <div className="text-xs text-muted-foreground">{s.student.fatherName}</div>}
                        </td>
                        <td className="px-3 py-1.5 font-mono text-xs">{s.student.grNo ?? '—'}</td>
                        <td className="px-3 py-1.5">{s.sectionName ?? '—'}</td>
                        <td className="px-3 py-1.5">
                          {s.addedTo ? (
                            <div>
                              <div className="font-medium">{rupees(s.amount)}</div>
                              <div className="text-xs text-muted-foreground">On challan {s.addedTo.challanNo} ({s.addedTo.period})</div>
                            </div>
                          ) : readOnly ? (
                            <span className="font-medium">{form[s.enrollmentId] ? rupees(Number(form[s.enrollmentId])) : '—'}</span>
                          ) : (
                            <Input
                              type="number" min="0" step="any" className="h-8"
                              value={form[s.enrollmentId] ?? ''}
                              placeholder="0"
                              disabled={saving}
                              onChange={(e) => setForm((f) => ({ ...f, [s.enrollmentId]: e.target.value }))}
                            />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
        )}

        {!readOnly && <ApplyWhen value={apply} onChange={setApply} disabled={saving} what="the old dues" />}
        <DialogFooter className="items-center sm:justify-between">
          <span className="text-sm text-muted-foreground">{shown && students.length ? `Total: ${rupees(total)}` : ''}</span>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
            {!readOnly && <Button disabled={!shown || saving || !changed.length} onClick={save}>{saving ? 'Saving…' : 'Save'}</Button>}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
