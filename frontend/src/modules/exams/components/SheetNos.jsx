import { useState } from 'react'
import { X } from 'lucide-react'
import { Input } from '@/components/ui/input'

// Extra (continuation) sheet numbers: chips + a box (Enter, comma or leaving the box adds one).
export default function SheetNos({ value, onChange, disabled, max = 20 }) {
  const [text, setText] = useState('')
  const add = () => {
    const parts = text.split(/[,\s]+/).map((x) => x.trim()).filter(Boolean)
    setText('')
    if (!parts.length) return
    const next = [...value]
    for (const n of parts) if (!next.some((x) => x.toLowerCase() === n.toLowerCase()) && next.length < max) next.push(n.slice(0, 30))
    onChange(next)
  }
  return (
    <div className="flex min-w-36 flex-wrap items-center gap-1">
      {value.map((n) => (
        <span key={n} className="inline-flex items-center gap-0.5 rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">
          {n}
          {!disabled && <button type="button" title="Remove" onClick={() => onChange(value.filter((x) => x !== n))}><X className="size-3" /></button>}
        </span>
      ))}
      {!disabled && value.length < max && (
        <Input className="h-7 w-20 font-mono text-xs" placeholder={value.length ? '+ no.' : 'Sheet no.'} value={text} aria-label="Continuation sheet number"
          onChange={(e) => setText(e.target.value)} onBlur={add}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add() }
            else if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1))
          }} />
      )}
    </div>
  )
}

