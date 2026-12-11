import { cn } from '@/lib/utils'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { QUESTION_SOURCES } from '../utils/contentFormat'

// Filter: any / SLO-based / Exercise / not said (questions written before it was asked).
export function SourceFilter({ value, onChange, className }) {
  const label = (v) => (v === 'all' ? 'SLO and exercise' : v === 'none' ? 'Not said' : QUESTION_SOURCES.find((x) => x.value === v)?.label ?? v)
  return (
    <Select value={value} onValueChange={(v) => v && onChange(v)}>
      <SelectTrigger className={cn('h-8 w-40', className)}><SelectValue>{label}</SelectValue></SelectTrigger>
      <SelectContent>
        <SelectItem value="all">SLO and exercise</SelectItem>
        {QUESTION_SOURCES.map((x) => <SelectItem key={x.value} value={x.value}>{x.label} only</SelectItem>)}
        <SelectItem value="none">Not said</SelectItem>
      </SelectContent>
    </Select>
  )
}

// "SLO · SLO 3.2" / "Exercise · Ex 4.1 Q 5" chip on a question
export function SourceBadge({ q }) {
  const s = QUESTION_SOURCES.find((x) => x.value === q.source)
  if (!s) return null
  return (
    <span className={cn('rounded px-1.5 py-px font-medium', q.source === 'slo'
      ? 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200'
      : 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200')}>
      {s.short}{q.sourceRef ? ` · ${q.sourceRef}` : ''}
    </span>
  )
}
