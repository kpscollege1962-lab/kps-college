import { cn } from '@/lib/utils'
import { Label } from '@/components/ui/label'

export function Pill({ meta, children }) {
  return <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium', meta?.className ?? 'bg-muted')}>{children ?? meta?.label}</span>
}

// A figure tile. Tiles in one row are always the same height with their text at the top (with or
// without a sub line). onClick turns it into a button (same look, hover edge).
export function Stat({ label, value, sub, tone, onClick, title }) {
  const body = (
    <>
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className={cn('text-lg font-bold tabular-nums', tone === 'red' && 'text-red-600 dark:text-red-400', tone === 'green' && 'text-emerald-700 dark:text-emerald-400', tone === 'amber' && 'text-amber-600 dark:text-amber-400')}>{value}</p>
      {sub && <p className="text-[11px] text-muted-foreground">{sub}</p>}
    </>
  )
  const box = 'flex h-full w-full flex-col justify-start rounded-xl border border-border bg-card px-3 py-2 text-left'
  if (onClick) {
    return (
      <button type="button" onClick={onClick} title={title} className={cn(box, 'transition hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring')}>
        {body}
      </button>
    )
  }
  return <div className={box} title={title}>{body}</div>
}

export function Field({ label, htmlFor, hint, className, children }) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label htmlFor={htmlFor} className="text-xs text-muted-foreground">{label}</Label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  )
}

export function Empty({ children }) {
  return <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">{children}</div>
}
