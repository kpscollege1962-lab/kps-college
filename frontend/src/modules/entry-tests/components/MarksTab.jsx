import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Printer } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { entryMarksService, saveEntryMarksService } from '../services/entryTests.service'
import { RESULT } from '../utils/entryFormat'
import { MarksSheetPrint } from './EntryPrint'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'

const toDraft = (rows) => Object.fromEntries(rows.map((r) => [r.id, {
  absent: r.absent, marks: Object.fromEntries(r.subjects.map((s) => [s.paperId, s.marks === null ? '' : String(s.marks)])),
}]))

// Marks of one class (?class=): a mark per subject or "Absent". Print a blank marks sheet for the
// examiner. Locked once the result is declared.
export default function MarksTab({ campusId, test, reload, can, printer, branding }) {
  const [params, setParams] = useSearchParams()
  const classes = test.classes.filter((c) => c.papers.length && c.applicants)
  const classId = classes.some((c) => c.id === Number(params.get('class'))) ? Number(params.get('class')) : classes[0]?.id ?? null
  const q = useFeeQuery(classId ? `${campusId}|et-marks|${test.id}|${classId}` : null, () => entryMarksService(campusId, test.id, classId))
  const data = q.data
  const [draft, setDraft] = useState(null)
  const [draftFor, setDraftFor] = useState(null)
  if (data && draftFor !== data) { setDraftFor(data); setDraft(toDraft(data.rows)) }
  const [saving, setSaving] = useState(false)
  const editable = Boolean(data?.editable) && can('update', 'EntryTest')
  const dirty = data && draft && JSON.stringify(draft) !== JSON.stringify(toDraft(data.rows))
  const bad = useMemo(() => {
    if (!data || !draft) return 0
    let n = 0
    for (const r of data.rows) for (const p of data.papers) {
      const v = draft[r.id]?.marks[p.id]
      if (v !== '' && v !== undefined && !(Number(v) >= 0 && Number(v) <= p.totalMarks)) n += 1
    }
    return n
  }, [data, draft])
  // sort by roll / name / saved result (not by the marks being typed: rows must not jump)
  const sort = useTableSort(data?.rows, { roll: (r) => r.rollNo ?? r.formNo, name: (r) => r.fullName, result: (r) => r.percent ?? r.result })

  if (!classes.length) return <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">Set the subjects and register applicants first.</div>
  const pick = (id) => { const next = new URLSearchParams(params); next.set('class', String(id)); setParams(next, { replace: true }) }
  const set = (id, patch) => setDraft((d) => ({ ...d, [id]: { ...d[id], ...patch } }))
  const save = async () => {
    setSaving(true)
    const result = await saveEntryMarksService(campusId, test.id, {
      classGroupId: classId,
      rows: data.rows.filter((r) => r.decision !== 'admitted').map((r) => ({
        applicantId: r.id, absent: draft[r.id].absent,
        marks: Object.fromEntries(Object.entries(draft[r.id].marks).map(([k, v]) => [k, v === '' ? null : Number(v)])),
      })),
    })
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success('Marks saved')
    q.setData(result.data)
    reload()
  }
  const cls = classes.find((c) => c.id === classId)

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1">
        {classes.map((c) => (
          <Button key={c.id} type="button" size="sm" variant={c.id === classId ? 'default' : 'outline'} onClick={() => pick(c.id)}>
            <RichText text={classNameText(c.name)} ordinal /> ({c.applicants})
          </Button>
        ))}
        <Button type="button" size="sm" variant="ghost" className="ml-auto" disabled={!data}
          onClick={() => printer.print(<MarksSheetPrint test={test} className={cls?.name} papers={data.papers} rows={data.rows} titleUrl={branding.titleUrl} />, 'portrait')}>
          <Printer className="mr-1 size-3.5" />Blank marks sheet
        </Button>
      </div>
      {data && !data.editable && <Alert><AlertDescription>The result is declared: marks are locked. Set the test back to “marks entry” to change them.</AlertDescription></Alert>}
      {q.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {data && draft && (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <SortHead sort={sort} k="roll" className="px-3 py-2 font-medium">Roll</SortHead>
                <SortHead sort={sort} k="name" className="px-3 py-2 font-medium">Applicant</SortHead>
                <th className="px-3 py-2 font-medium">Absent</th>
                {data.papers.map((p) => <th key={p.id} className="px-3 py-2 font-medium">{p.subject} <span className="font-normal">/{p.totalMarks} (pass {p.passMarks})</span></th>)}
                <SortHead sort={sort} k="result" className="px-3 py-2 font-medium">Result (saved)</SortHead>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sort.rows.map((r) => {
                const d = draft[r.id]
                const locked = !editable || r.decision === 'admitted'
                return (
                  <tr key={r.id} className={cn(d.absent && 'bg-muted/50')}>
                    <td className="px-3 py-1.5 font-mono text-xs">{r.rollNo ?? r.formNo}</td>
                    <td className="px-3 py-1.5"><p className="font-medium">{r.fullName}</p><p className="text-xs text-muted-foreground">{r.fatherName}</p></td>
                    <td className="px-3 py-1.5"><Switch checked={d.absent} disabled={locked} onCheckedChange={(v) => set(r.id, { absent: v })} /></td>
                    {data.papers.map((p) => {
                      const v = d.marks[p.id] ?? ''
                      const invalid = v !== '' && !(Number(v) >= 0 && Number(v) <= p.totalMarks)
                      return (
                        <td key={p.id} className="px-3 py-1.5">
                          <Input type="number" min="0" max={p.totalMarks} step="any" disabled={locked || d.absent}
                            className={cn('h-8 w-20', invalid && 'border-destructive', !invalid && v !== '' && Number(v) < p.passMarks && 'text-red-600 dark:text-red-400')}
                            value={v} onChange={(e) => set(r.id, { marks: { ...d.marks, [p.id]: e.target.value } })} />
                        </td>
                      )
                    })}
                    <td className={cn('px-3 py-1.5 text-xs font-medium', RESULT[r.result].className)}>
                      {RESULT[r.result].label}{r.percent !== null && r.result !== 'pending' ? ` · ${r.percent}%` : ''}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {editable && (
        <div className="flex items-center gap-2">
          {bad > 0 && <p className="text-xs text-destructive">{bad} mark(s) out of range.</p>}
          <Button type="button" size="sm" className="ml-auto" disabled={saving || !dirty || bad > 0} onClick={save}>{saving ? 'Saving…' : 'Save marks'}</Button>
        </div>
      )}
    </div>
  )
}
