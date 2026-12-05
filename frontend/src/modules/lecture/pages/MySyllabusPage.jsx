import { cn } from '@/lib/utils'
import { Skeleton } from '@/components/ui/skeleton'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { ProgressBar } from '../components/SyllabusEditor'
import { mySyllabusService } from '../services/lecture.service'
import { shortDate } from '../utils/lectureFormat'
import { STATE, periodText } from '../utils/syllabusFormat'

// Student → Syllabus: the approved yearly plan of every subject of their class, with what is
// done, what is taught this month and what comes next.
export default function MySyllabusPage() {
  const q = useFeeQuery('my-syllabus', () => mySyllabusService())
  const plans = q.data?.plans ?? []
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Syllabus</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {q.data?.classGroup ? <><RichText text={classNameText(q.data.classGroup.name)} ordinal />: </> : null}
          what each subject covers this year, month by month
        </p>
      </div>
      {q.loading ? <Skeleton className="h-64 w-full rounded-2xl" />
        : q.error ? <p className="text-sm text-destructive">{q.error}</p>
          : !plans.length ? (
            <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
              The syllabus of your class is not out yet.
            </div>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {plans.map((p) => (
                <section key={p.id} className="space-y-2 rounded-2xl border border-border bg-card p-3">
                  <h2 className="font-semibold">{p.subject.name}</h2>
                  <ProgressBar summary={p.summary} compact />
                  <ol className="space-y-1.5">
                    {p.items.map((it, i) => (
                      <li key={it.id} className="flex items-start gap-2 text-sm">
                        <span className="w-5 shrink-0 text-right text-xs text-muted-foreground">{i + 1}.</span>
                        <span className="min-w-0 flex-1">
                          <span className={cn('font-medium', it.state === 'done' && 'text-muted-foreground line-through decoration-emerald-500/60')}>{it.title}</span>
                          {it.details && <span className="block whitespace-pre-line text-xs text-muted-foreground">{it.details}</span>}
                        </span>
                        <span className="shrink-0 text-right text-xs">
                          <span className="block text-muted-foreground">{periodText(it.startDate, it.endDate)}</span>
                          {(it.state === 'done' || it.state === 'current') && (
                            <span className={cn('mt-0.5 inline-block rounded-full px-1.5 py-0.5 font-medium', STATE[it.state].cls)}>
                              {it.state === 'done' ? `Done ${shortDate(it.doneOn)}` : 'This month'}
                            </span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ol>
                </section>
              ))}
            </div>
          )}
    </div>
  )
}
