import { cn } from '@/lib/utils'
import { STATUS } from '../utils/examFormat'

export function StatusPill({ status, className }) {
  const meta = STATUS[status]
  return <span className={cn('inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium', meta?.className, className)}>{meta?.label ?? status}</span>
}

export function Empty({ children, className }) {
  return <div className={cn('rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground', className)}>{children}</div>
}

export function Stat({ label, value, tone }) {
  return (
    <div className={cn(
      'rounded-xl border px-3 py-2',
      tone === 'good' && 'border-emerald-300 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/30',
      tone === 'bad' && 'border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/30',
      tone === 'warn' && 'border-amber-300 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30',
      !tone && 'border-border bg-card',
    )}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-bold">{value ?? '—'}</p>
    </div>
  )
}

export function FieldLabel({ children }) {
  return <p className="text-xs font-medium text-muted-foreground">{children}</p>
}
