import { cn } from '@/lib/utils'
import { Label } from '@/components/ui/label'

export function Pill({ meta, children }) {
  return <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium', meta?.className ?? 'bg-muted')}>{children ?? meta?.label}</span>
}

export function Stat({ label, value, sub, tone }) {
  return (
    <div className="rounded-xl border border-border bg-card px-3 py-2">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className={cn('text-lg font-bold tabular-nums', tone === 'red' && 'text-red-600 dark:text-red-400', tone === 'green' && 'text-emerald-700 dark:text-emerald-400', tone === 'amber' && 'text-amber-600 dark:text-amber-400')}>{value}</p>
      {sub && <p className="text-[11px] text-muted-foreground">{sub}</p>}
    </div>
  )
}

export function Field({ label, htmlFor, hint, className, children }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={htmlFor} className="text-xs text-muted-foreground">{label}</Label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  )
}

export function Empty({ children }) {
  return <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">{children}</div>
}
