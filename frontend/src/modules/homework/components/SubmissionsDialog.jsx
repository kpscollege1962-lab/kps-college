import { useState } from 'react'
import { toast } from 'sonner'
import { Check, ExternalLink, Undo2 } from 'lucide-react'
import { parseLocalDate } from '@/lib/dateUtils'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import RichText from './RichText'
import { useSubmissions } from '../hooks/useSubmissions'

const shortDate = (d) => parseLocalDate(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const when = (iso) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'in', label: 'Handed in' },
  { value: 'unchecked', label: 'To check' },
  { value: 'missing', label: 'Not handed in' },
]
const matches = (row, filter) => {
  if (filter === 'in') return Boolean(row.submission)
  if (filter === 'unchecked') return row.submission?.status === 'submitted'
  if (filter === 'missing') return !row.submission
  return true
}

// Teacher → a homework box → "Hand-ins": the whole class list with each student's hand-in (file,
// when, late), and a tick to mark it checked. A checked hand-in can no longer be changed by the
// student; "Undo" gives it back.
export default function SubmissionsDialog({ open, onOpenChange, campusId, homework, title }) {
  const { data, loading, error, busyId, toggleChecked } = useSubmissions(campusId, open ? homework?.id : null)
  const [filter, setFilter] = useState('all')
  const rows = (data?.students ?? []).filter((r) => matches(r, filter))
  const t = data?.totals

  const toggle = async (submission) => {
    const result = await toggleChecked(submission)
    if (!result.success) toast.error(result.message)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Homework hand-ins{title ? <> · <RichText text={title} ordinal /></> : ''}</DialogTitle>
          {data?.homework && (
            <DialogDescription className="line-clamp-3 whitespace-pre-wrap" dir="auto">
              Due {shortDate(data.homework.dueDate)}: {data.homework.description || 'see attached file'}
            </DialogDescription>
          )}
        </DialogHeader>

        {loading && <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 w-full rounded-lg" />)}</div>}
        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}

        {data && (
          <>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <span><b>{t.submitted}</b> of {t.students} handed in</span>
              <span><b>{t.checked}</b> checked</span>
              {t.late > 0 && <span className="text-amber-700 dark:text-amber-400"><b>{t.late}</b> late</span>}
            </div>
            <div className="flex flex-wrap gap-1">
              {FILTERS.map((f) => (
                <Button key={f.value} type="button" size="xs" variant={filter === f.value ? 'default' : 'outline'} onClick={() => setFilter(f.value)}>
                  {f.label}
                </Button>
              ))}
            </div>

            {rows.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Nobody here.</p>
            ) : (
              <div className="divide-y divide-border rounded-xl border border-border">
                {rows.map((r) => {
                  const s = r.submission
                  return (
                    <div key={r.enrollmentId} className="flex items-center gap-3 px-3 py-2 text-sm">
                      <span className="w-6 shrink-0 text-right font-mono text-xs text-muted-foreground">{r.classNo}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{r.student?.fullName}</p>
                        {s ? (
                          <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                            <a href={s.fileUrl} target="_blank" rel="noreferrer" className="inline-flex max-w-56 items-center gap-1 truncate text-primary hover:underline">
                              <ExternalLink className="size-3 shrink-0" />{s.fileName || 'Open file'}
                            </a>
                            <span>{when(s.submittedAt)}</span>
                            {s.late && <span className="font-medium text-amber-700 dark:text-amber-400">late</span>}
                          </p>
                        ) : (
                          <p className="text-xs text-muted-foreground">Not handed in</p>
                        )}
                      </div>
                      {s && (
                        s.status === 'done' ? (
                          <div className="flex shrink-0 items-center gap-1">
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                              <Check className="size-3" />Checked
                            </span>
                            <Button type="button" size="icon-sm" variant="ghost" title="Undo" disabled={busyId === s.id} onClick={() => toggle(s)}>
                              <Undo2 className="size-3.5" />
                            </Button>
                          </div>
                        ) : (
                          <Button type="button" size="xs" variant="outline" className="shrink-0" disabled={busyId === s.id} onClick={() => toggle(s)}>
                            <Check className="mr-1 size-3.5" />Mark checked
                          </Button>
                        )
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
