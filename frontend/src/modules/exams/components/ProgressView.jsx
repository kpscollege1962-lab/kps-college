import { TrendingDown, TrendingUp, Minus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ordinal } from '../utils/examFormat'

const tone = (p) => (p === null || p === undefined ? 'text-muted-foreground' : p >= 80 ? 'text-emerald-700 dark:text-emerald-400' : p < 40 ? 'text-red-600 dark:text-red-400' : '')

export function Trend({ trend }) {
  if (!trend) return <span className="text-xs text-muted-foreground">—</span>
  const Icon = trend.direction === 'up' ? TrendingUp : trend.direction === 'down' ? TrendingDown : Minus
  return (
    <span className={cn('inline-flex items-center gap-0.5 text-xs font-medium',
      trend.direction === 'up' && 'text-emerald-700 dark:text-emerald-400', trend.direction === 'down' && 'text-red-600 dark:text-red-400')}>
      <Icon className="size-3.5" />{trend.change > 0 ? '+' : ''}{trend.change}%
    </span>
  )
}

export const Pct = ({ value, className }) => <span className={cn(tone(value), className)}>{value === null || value === undefined ? '—' : `${value}%`}</span>

// One student's progress over the session's exams: a row per exam, then each subject across the
// exams (used by Progress reports and the student's own My exams → Progress).
export default function ProgressView({ data, printing = false }) {
  if (!data) return null
  const c = printing ? 'border border-black px-1.5 py-1' : 'px-3 py-2'
  const box = printing ? 'mb-3' : 'overflow-x-auto rounded-2xl border border-border bg-card'
  if (!data.exams.length) return <p className="text-sm text-muted-foreground">No exam results yet this session.</p>
  return (
    <div className="space-y-3">
      <div className={cn('flex flex-wrap gap-x-6 gap-y-1 text-sm', printing && 'text-xs')}>
        <span>Average: <b><Pct value={data.average} /></b></span>
        <span className="inline-flex items-center gap-1">Last change: <Trend trend={data.trend} /></span>
        {data.best && <span>Best subject: <b>{data.best}</b></span>}
        {data.weakest && data.weakest !== data.best && <span>Needs work: <b>{data.weakest}</b></span>}
      </div>
      <div className={box}>
        <table className={printing ? 'w-full border-collapse text-xs' : 'w-full text-sm'}>
          <thead>
            <tr className={printing ? '' : 'border-b border-border text-left text-xs text-muted-foreground'}>
              {['Exam', 'Marks', '%', 'Grade', 'Result', 'Position (class)', 'Position (section)'].map((h) => <th key={h} className={`${c} text-left font-medium`}>{h}</th>)}
            </tr>
          </thead>
          <tbody className={printing ? '' : 'divide-y divide-border'}>
            {data.exams.map((e) => (
              <tr key={e.id}>
                <td className={c}><span className="font-medium">{e.name}</span>{e.status !== 'published' && <span className="ml-1 text-xs text-amber-700">(not published)</span>}</td>
                <td className={c}>{e.obtained}/{e.max}</td>
                <td className={c}><Pct value={e.percent} /></td>
                <td className={`${c} font-semibold`}>{e.grade ?? '—'}</td>
                <td className={c}>{e.result === 'pass' ? 'Pass' : e.result === 'fail' ? `Fail${e.failedSubjects ? ` (${e.failedSubjects})` : ''}` : 'Pending'}</td>
                <td className={c}>{e.classPosition ? `${ordinal(e.classPosition)} of ${e.classSize}` : '—'}</td>
                <td className={c}>{e.sectionPosition ? `${ordinal(e.sectionPosition)} of ${e.sectionSize}` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={box}>
        <table className={printing ? 'w-full border-collapse text-xs' : 'w-full text-sm'}>
          <thead>
            <tr className={printing ? '' : 'border-b border-border text-left text-xs text-muted-foreground'}>
              <th className={`${c} text-left font-medium`}>Subject</th>
              {data.exams.map((e) => <th key={e.id} className={`${c} text-left font-medium`}>{e.name}</th>)}
              <th className={`${c} text-left font-medium`}>Average</th>
              <th className={`${c} text-left font-medium`}>Change</th>
            </tr>
          </thead>
          <tbody className={printing ? '' : 'divide-y divide-border'}>
            {data.subjects.map((s) => (
              <tr key={s.subjectId}>
                <td className={`${c} font-medium`}>{s.subject}</td>
                {data.exams.map((e) => {
                  const x = s.byExam[e.id]
                  return (
                    <td key={e.id} className={c}>
                      {!x ? '' : x.attendance === 'absent' ? 'Absent' : x.attendance === 'exempt' ? 'Exempt'
                        : x.marks === null ? '—' : <>{x.marks}/{x.totalMarks} <Pct value={x.percent} className="text-xs" />{x.passed === false && <span className="ml-1 text-xs text-red-600">F</span>}</>}
                    </td>
                  )
                })}
                <td className={c}><Pct value={s.average} /></td>
                <td className={c}><Trend trend={s.trend} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
