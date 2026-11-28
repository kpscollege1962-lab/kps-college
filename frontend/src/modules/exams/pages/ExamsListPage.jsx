import { useNavigate, useOutletContext } from 'react-router'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { StatusPill, Empty } from '../components/Bits'
import { dateRange, kindLabel } from '../utils/examFormat'

// Examination → Exams: every exam of the session; click one to work on it.
export default function ExamsListPage() {
  const { exams, examId, pickExam, canManage, newExam, query } = useOutletContext()
  const navigate = useNavigate()

  if (!exams.length) {
    return (
      <Empty>
        <p className="font-medium text-foreground">No exams in this session yet.</p>
        {canManage
          ? <Button type="button" size="sm" className="mt-3" onClick={newExam}>Create the first exam</Button>
          : <p className="mt-1">The exam office has not created any exams yet.</p>}
      </Empty>
    )
  }
  const open = (id) => {
    pickExam(id)
    navigate(`/portal/exams/date-sheet${query({ exam: id })}`)
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {exams.map((e) => (
        <button
          key={e.id}
          type="button"
          onClick={() => open(e.id)}
          className={cn('space-y-2 rounded-2xl border bg-card p-4 text-left transition-colors hover:border-primary/50',
            e.id === examId ? 'border-primary' : 'border-border')}
        >
          <div className="flex items-start justify-between gap-2">
            <p className="font-semibold">{e.name}</p>
            <StatusPill status={e.status} />
          </div>
          <p className="text-xs text-muted-foreground">{kindLabel(e.kind)} · {dateRange(e.startDate, e.endDate)}</p>
          <p className="text-sm">{e.classes} class(es) · {e.papers} paper(s)</p>
        </button>
      ))}
    </div>
  )
}
