import { useMemo, useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { awardListProgressService } from '../services/exams.service'
import { shortDate } from '../utils/examFormat'
import { Empty, Stat } from '../components/Bits'
import AwardListEditor from '../components/AwardListEditor'

const LIST_STATUS = {
  none: { label: 'Not started', className: 'bg-muted text-muted-foreground' },
  draft: { label: 'In progress', className: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  submitted: { label: 'Submitted', className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' },
}

// Examination → Award lists: every paper × section with its progress (office), or the teacher's
// own. Opening one shows the marks sheet inline (?list=<paperId>-<sectionId>; Back closes it).
export default function AwardListsPage() {
  const { campusId, exam } = useOutletContext()
  const [params, setParams] = useSearchParams()
  const [pendingOnly, setPendingOnly] = useState(false)
  const progress = useFeeQuery(exam ? `${campusId}|lists|${exam.id}` : null, () => awardListProgressService(campusId, exam.id))
  const rows = useMemo(() => progress.data?.rows ?? [], [progress.data])
  const groups = useMemo(() => {
    const m = new Map()
    for (const r of rows) {
      if (pendingOnly && r.status === 'submitted') continue
      const k = `${r.classGroupId}-${r.sectionId}`
      if (!m.has(k)) m.set(k, { key: k, label: classLabelText(r.className, r.sectionName), rows: [] })
      m.get(k).rows.push(r)
    }
    return [...m.values()]
  }, [rows, pendingOnly])

  const open = params.get('list')
  const [paperId, sectionId] = (open ?? '').split('-').map(Number)
  const setOpen = (value) => {
    const next = new URLSearchParams(params)
    if (value) next.set('list', value); else next.delete('list')
    setParams(next)
  }

  if (!exam) return null
  if (open && paperId && sectionId) {
    return <AwardListEditor key={open} paperId={paperId} sectionId={sectionId} onBack={() => { setOpen(null); progress.reload() }} />
  }

  const t = progress.data?.totals
  return (
    <div className="space-y-3">
      {exam.status === 'draft' && (
        <Alert><AlertDescription>The date sheet is still a draft: teachers can enter marks once it is published. After that each paper's marks open by themselves when the paper is over.</AlertDescription></Alert>
      )}
      {exam.status === 'scheduled' && (
        <Alert><AlertDescription>Marks open by themselves on each paper's date, once the paper is over (see “After the paper” on a list).</AlertDescription></Alert>
      )}
      {t && (
        <div className="grid grid-cols-3 gap-2 sm:max-w-lg">
          <Stat label="Award lists" value={t.lists} />
          <Stat label="Submitted" value={t.submitted} tone={t.lists && t.submitted === t.lists ? 'good' : null} />
          <Stat label="Pending" value={t.pending} tone={t.pending ? 'warn' : null} />
        </div>
      )}
      <label className="flex items-center gap-2 text-sm">
        <Switch checked={pendingOnly} onCheckedChange={setPendingOnly} /> Only pending lists
      </label>

      {progress.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {progress.error && <Alert variant="destructive"><AlertDescription>{progress.error}</AlertDescription></Alert>}
      {progress.data && !rows.length && <Empty>No award lists for you in this exam.</Empty>}
      {progress.data && rows.length > 0 && !groups.length && <Empty>Every award list is submitted.</Empty>}

      <div className="grid gap-3 lg:grid-cols-2">
        {groups.map((g) => (
          <div key={g.key} className="overflow-hidden rounded-2xl border border-border bg-card">
            <p className="border-b border-border px-4 py-2 font-semibold"><RichText text={g.label} ordinal /></p>
            <div className="divide-y divide-border">
              {g.rows.map((r) => {
                const meta = LIST_STATUS[r.status]
                return (
                  <button key={`${r.paperId}-${r.sectionId}`} type="button" onClick={() => setOpen(`${r.paperId}-${r.sectionId}`)}
                    className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm hover:bg-muted/50">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{r.subject} <span className="text-xs font-normal text-muted-foreground">· {shortDate(r.date)} · /{r.totalMarks}</span></p>
                      <p className="truncate text-xs text-muted-foreground"><RichText text={r.teachers.join(', ') || 'No teacher in the timetable'} /></p>
                    </div>
                    <span className="text-xs text-muted-foreground">{r.entered}/{r.students}</span>
                    {r.marksOpen === false
                      ? <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground" title="Marks can be entered once the paper is over">After the paper</span>
                      : <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium', meta.className)}>{meta.label}</span>}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      {groups.length > 0 && <Button type="button" size="sm" variant="ghost" onClick={progress.reload}>Refresh</Button>}
    </div>
  )
}
