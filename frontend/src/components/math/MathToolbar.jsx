import { useState } from 'react'
import { ChevronDown, ChevronUp, PencilRuler, Sigma } from 'lucide-react'
import { cn } from '@/lib/utils'
import MathText from './MathText'
import MathPalette from './MathPalette'
import FormulaDialog from './FormulaDialog'
import { hasMath } from '@/lib/mathText'

const OPEN_KEY = 'math.toolbarOpen'

// Maths for typed questions (paper making, question bank). `maths` = useMathFields():
// - the buttons write into the box clicked last: a structure as a formula between $ … $ with the
//   part to type selected (a selected text goes inside it), a symbol as its character;
// - Formula editor: a visual editor (MathLive) for longer formulas; with the cursor inside a
//   formula it opens that formula to change it.
export default function MathToolbar({ maths, className }) {
  const [open, setOpen] = useState(() => localStorage.getItem(OPEN_KEY) !== '0')
  const [editor, setEditor] = useState(null) // { range, initial } while open
  const toggle = () => setOpen((v) => { localStorage.setItem(OPEN_KEY, v ? '0' : '1'); return !v })
  const keep = (e) => e.preventDefault()
  const openEditor = () => {
    const range = maths.around()
    setEditor({ range, initial: range?.tex ?? '' })
  }
  return (
    <div className={cn('rounded-lg border border-dashed border-border p-1.5', className)}>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onMouseDown={keep} onClick={toggle} className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
          <Sigma className="size-3.5" />Maths
          {open ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
        </button>
        <button type="button" onMouseDown={keep} onClick={openEditor}
          className="inline-flex h-7 items-center gap-1 rounded-md bg-primary/10 px-2 text-xs font-medium text-primary hover:bg-primary/15">
          <PencilRuler className="size-3.5" />Formula editor
        </button>
        {open && <span className="text-[11px] text-muted-foreground">Click in a box, then a button. Cursor inside a formula + Formula editor = change it.</span>}
      </div>
      {open && <MathPalette className="mt-1.5" onPick={(item) => maths.insert(item)} />}
      {editor && (
        <FormulaDialog open editing={Boolean(editor.range)} initial={editor.initial}
          onClose={() => setEditor(null)}
          onInsert={(tex) => { maths.putFormula(tex, editor.range); setEditor(null) }} />
      )}
    </div>
  )
}

// How the typed text prints (only when it has a formula)
export function MathPreview({ text, className }) {
  if (!hasMath(text)) return null
  return (
    <div dir="auto" className={cn('rounded-md bg-muted/50 px-2 py-1 text-sm', className)}>
      <span className="mr-1.5 text-[11px] text-muted-foreground">Prints as:</span><MathText text={text} />
    </div>
  )
}
