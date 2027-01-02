import { cn } from '@/lib/utils'

// Written or oral paper (step 42). Oral = no answer sheets and no seat in the sitting plan that
// day (guessPaperMode in ../utils/paperMode.js picks the start value).

export function PaperModeToggle({ value, onChange, disabled }) {
  return (
    <div className="inline-flex overflow-hidden rounded-md border border-border text-[11px]" role="radiogroup" aria-label="Written or oral">
      {[['written', 'Written'], ['oral', 'Oral']].map(([v, l]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} disabled={disabled} onClick={() => onChange(v)}
          className={cn('px-2 py-1 font-medium', value === v ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted')}>
          {l}
        </button>
      ))}
    </div>
  )
}

export function OralTag({ className }) {
  return <span className={cn('rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-violet-800 dark:bg-violet-500/20 dark:text-violet-300', className)}>Oral</span>
}

// answered on the question paper itself, each copy with its own serial number (step 74)
export function OnPaperTag({ className }) {
  return <span className={cn('rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800 dark:bg-sky-500/20 dark:text-sky-300', className)} title="The answers are written on the question paper (no answer sheet)">On the paper</span>
}
