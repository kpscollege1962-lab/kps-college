import { useMemo, useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { PenLine, Plus, Trash2, UserCog } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { questionPapersService, createQuestionPaperService, deleteQuestionPaperService } from '../services/examContent.service'
import { REVIEW_STATUS } from '../utils/contentFormat'
import { shortDate } from '../utils/examFormat'
import { Empty, Stat } from '../components/Bits'
import QuestionPaperBuilder from '../components/QuestionPaperBuilder'
import PaperMakersDialog from '../components/PaperMakersDialog'
import AnswerOnPaperDialog from '../components/AnswerOnPaperDialog'

// Examination → Paper making: every paper of the exam (teachers: the ones they teach) with its
// question paper sets. Start a set, open it in the builder (?qp=<id>; Back closes it).
export default function PaperMakingPage() {
  const { campusId, exam, canWriteContent, can } = useOutletContext()
  const office = can('manage', 'ExamContent')
  const [makers, setMakers] = useState(false)
  const [onPaper, setOnPaper] = useState(false)
  const [params, setParams] = useSearchParams()
  const q = useFeeQuery(exam ? `${campusId}|qps|${exam.id}` : null, () => questionPapersService(campusId, exam.id))
  const papers = useMemo(() => q.data?.papers ?? [], [q.data])
  const groups = useMemo(() => {
    const m = new Map()
    for (const p of papers) {
      if (!m.has(p.classGroupId)) m.set(p.classGroupId, { id: p.classGroupId, name: p.className, papers: [] })
      m.get(p.classGroupId).papers.push(p)
    }
    return [...m.values()]
  }, [papers])
  const open = Number(params.get('qp')) || null
  const setOpen = (id) => {
    const next = new URLSearchParams(params)
    if (id) next.set('qp', String(id)); else next.delete('qp')
    setParams(next)
  }
  if (!exam) return null
  if (open) return <QuestionPaperBuilder key={open} qpId={open} onBack={() => { setOpen(null); q.reload() }} />

  const start = async (p) => {
    const result = await createQuestionPaperService(campusId, exam.id, p.paperId, {})
    if (!result.success) { toast.error(result.message); return }
    setOpen(result.data.id)
  }
  const remove = async (set) => {
    const result = await deleteQuestionPaperService(campusId, set.id)
    if (!result.success) { toast.error(result.message); return }
    toast.success('Deleted')
    q.reload()
  }
  const all = papers.flatMap((p) => p.sets)
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2 sm:w-[26rem]">
        <Stat label="Papers with a set" value={`${papers.filter((p) => p.sets.length).length}/${papers.length}`} />
        <Stat label="Waiting for approval" value={all.filter((s) => s.status === 'submitted').length} tone={all.some((s) => s.status === 'submitted') ? 'warn' : null} />
        <Stat label="Approved" value={all.filter((s) => s.status === 'approved').length} tone="good" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-xs text-muted-foreground">Questions come from the Question bank. Write the course articulation first: “Pick for me” then uses its chapters.</p>
        {office && (
          <div className="ml-auto flex flex-wrap gap-2">
            {papers.length > 0 && exam.status !== 'published' && <Button type="button" size="sm" variant="outline" onClick={() => setOnPaper(true)}><PenLine className="mr-1 size-3.5" />Answer on the question paper</Button>}
            <Button type="button" size="sm" variant="outline" onClick={() => setMakers(true)}><UserCog className="mr-1 size-3.5" />Teachers who make papers</Button>
          </div>
        )}
      </div>
      {onPaper && <AnswerOnPaperDialog campusId={campusId} exam={exam} groups={groups} onClose={() => setOnPaper(false)} onSaved={() => { setOnPaper(false); q.reload() }} />}
      {makers && <PaperMakersDialog campusId={campusId} exam={exam} onClose={() => setMakers(false)} />}
      {q.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {q.data && !papers.length && <Empty>{q.data.canManage ? 'No papers in the date sheet yet.' : 'You teach none of the subjects in this exam.'}</Empty>}
      {groups.map((g) => (
        <div key={g.id} className="overflow-hidden rounded-2xl border border-border bg-card">
          <p className="border-b border-border px-4 py-2 font-semibold"><RichText text={classNameText(g.name)} ordinal /> class</p>
          <div className="divide-y divide-border">
            {g.papers.map((p) => (
              <div key={p.paperId} className="flex flex-wrap items-center gap-2 px-4 py-2">
                <p className="min-w-40 font-medium">{p.subject} <span className="text-xs font-normal text-muted-foreground">· {shortDate(p.date)} · {p.totalMarks} marks</span>
                  {p.answerOnPaper && (
                    <span className="ml-1.5 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800 dark:bg-sky-500/20 dark:text-sky-300">
                      Answered on the paper{p.copies ? ` · ${p.copies} copies` : ''}
                    </span>
                  )}
                </p>
                <div className="flex flex-wrap gap-1">
                  {p.sets.map((s) => (
                    <span key={s.id} className="inline-flex items-center gap-1">
                      <button type="button" onClick={() => setOpen(s.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2 py-1 text-sm hover:bg-muted">
                        Set {s.setLabel}
                        <span className={cn('rounded-full px-1.5 py-0 text-[10px] font-medium', REVIEW_STATUS[s.status].className)}>{REVIEW_STATUS[s.status].label}</span>
                        <span className={cn('text-xs', s.totalMarks === p.totalMarks ? 'text-muted-foreground' : 'text-amber-700 dark:text-amber-400')}>{s.questions} q · {s.totalMarks}/{p.totalMarks}</span>
                      </button>
                      {canWriteContent && s.status === 'draft' && (
                        <Button type="button" size="icon-sm" variant="ghost" title="Delete this set" onClick={() => remove(s)}><Trash2 className="size-3.5" /></Button>
                      )}
                    </span>
                  ))}
                </div>
                {canWriteContent && (
                  <Button type="button" size="xs" variant="outline" className="ml-auto" onClick={() => start(p)}>
                    <Plus className="mr-1 size-3.5" />{p.sets.length ? 'Another set' : 'Make the paper'}
                  </Button>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
