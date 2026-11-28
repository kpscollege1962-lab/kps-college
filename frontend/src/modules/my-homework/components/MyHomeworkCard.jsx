import { useNavigate } from 'react-router'
import { BookOpenCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { myHomeworkSummaryService } from '../services/myHomework.service'

// Student's Home: what homework is waiting, with a link to My homework.
export default function MyHomeworkCard() {
  const navigate = useNavigate()
  const q = useFeeQuery('my-homework-summary', () => myHomeworkSummaryService())
  const s = q.data?.summary

  return (
    <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center gap-2">
        <BookOpenCheck className="size-5 text-primary" />
        <h2 className="font-semibold">Homework</h2>
      </div>
      {q.loading && <Skeleton className="h-12 w-full" />}
      {q.error && <p className="text-sm text-muted-foreground">{q.error}</p>}
      {s && (
        <p className="text-sm">
          {s.todo === 0 && s.overdue === 0 ? 'Nothing to hand in right now.' : (
            <>
              <b>{s.todo}</b> to do{s.dueToday > 0 && <> (<b>{s.dueToday}</b> due today)</>}
              {s.overdue > 0 && <span className="text-red-600 dark:text-red-400"> · <b>{s.overdue}</b> not handed in on time</span>}
            </>
          )}
        </p>
      )}
      <Button type="button" size="sm" onClick={() => navigate('/portal/my-homework')}>Open my homework</Button>
    </div>
  )
}
