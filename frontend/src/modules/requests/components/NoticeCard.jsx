import { BellRing } from 'lucide-react'
import { cn } from '@/lib/utils'
import { fmtDay } from '../utils/requestFormat'

// One notice as people read it (Notices page, Home).
export default function NoticeCard({ notice: n, compact = false }) {
  return (
    <article className={cn('rounded-2xl border bg-card p-4', n.important ? 'border-amber-300 dark:border-amber-700' : 'border-border')}>
      <div className="flex items-start gap-2">
        {n.important && <BellRing className="mt-0.5 size-4 shrink-0 text-amber-600" />}
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold leading-snug">{n.title}</h3>
          <p className="text-[11px] text-muted-foreground">
            {fmtDay(n.startsOn)}{n.className ? ` · for class ${n.className}` : ''}{n.campusName && n.campusName !== 'All campuses' ? ` · ${n.campusName}` : ''}
            {n.important ? ' · Important' : ''}
          </p>
        </div>
      </div>
      {n.body && <p className={cn('mt-2 whitespace-pre-line text-sm', compact && 'line-clamp-3')} dir="auto">{n.body}</p>}
    </article>
  )
}
