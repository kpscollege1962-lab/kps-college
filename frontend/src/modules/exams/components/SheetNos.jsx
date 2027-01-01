import { useState } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { isSingleNo, prefixKind } from '../utils/sheetPages'

// Extra (continuation) sheet numbers: chips + a box (Enter, comma or leaving the box adds one).
// Each chip has a D / S switch (step 57): Double = 4 pages (new sheets), Single = 2 pages.
// `singles` = the numbers that are single, `onSinglesChange(list)`. A number starting with S is
// always single and one starting with D always double (client, 31 Dec 2026): no switch for those.
export default function SheetNos({ value, onChange, singles = [], onSinglesChange, disabled, max = 20 }) {
  const [text, setText] = useState('')
  const add = () => {
    const parts = text.split(/[,\s]+/).map((x) => x.trim()).filter(Boolean)
    setText('')
    if (!parts.length) return
    const next = [...value]
    for (const n of parts) if (!next.some((x) => x.toLowerCase() === n.toLowerCase()) && next.length < max) next.push(n.slice(0, 30))
    onChange(next)
  }
  const remove = (list) => {
    onChange(list)
    if (onSinglesChange && singles.some((n) => !list.includes(n))) onSinglesChange(singles.filter((n) => list.includes(n)))
  }
  const flip = (n) => onSinglesChange?.(singles.includes(n) ? singles.filter((x) => x !== n) : [...singles, n])
  return (
    <div className="flex min-w-36 flex-wrap items-center gap-1">
      {value.map((n) => {
        const single = isSingleNo(n, singles)
        const fixed = prefixKind(n)
        return (
          <span key={n} className="inline-flex items-center gap-0.5 rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">
            {n}
            {fixed ? (
              <span title={single ? 'Starts with S: single sheet (2 pages)' : 'Starts with D: double sheet (4 pages)'}
                className={cn('rounded px-1 font-sans text-[10px] font-semibold', single ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground')}>
                {single ? '2p' : '4p'}
              </span>
            ) : onSinglesChange && !disabled ? (
              <button type="button" onClick={() => flip(n)}
                title={single ? 'Single sheet (2 pages): click for Double' : 'Double sheet (4 pages): click for Single'}
                className={cn('rounded px-1 font-sans text-[10px] font-semibold', single ? 'bg-amber-200 text-amber-900 dark:bg-amber-900 dark:text-amber-100' : 'bg-background text-muted-foreground')}>
                {single ? 'S' : 'D'}
              </button>
            ) : single && <span className="font-sans text-[10px] font-semibold text-amber-700 dark:text-amber-400" title="Single sheet (2 pages)">S</span>}
            {!disabled && <button type="button" title="Remove" onClick={() => remove(value.filter((x) => x !== n))}><X className="size-3" /></button>}
          </span>
        )
      })}
      {!disabled && value.length < max && (
        <Input className="h-7 w-20 font-mono text-xs" placeholder={value.length ? '+ no.' : 'Sheet no.'} value={text} aria-label="Continuation sheet number"
          onChange={(e) => setText(e.target.value)} onBlur={add}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add() }
            else if (e.key === 'Backspace' && !text && value.length) remove(value.slice(0, -1))
          }} />
      )}
    </div>
  )
}
