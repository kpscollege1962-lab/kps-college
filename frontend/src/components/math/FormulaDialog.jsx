import { useEffect, useRef, useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import MathText from './MathText'
import MathPalette from './MathPalette'
import { editorTex } from './mathPalette'

// MathLive (the visual formula editor) is loaded only when the editor first opens
let loading = null
const loadMathLive = () => {
  loading ??= import('mathlive').then((m) => {
    // the KaTeX fonts come with the app (katex.min.css); no sounds
    m.MathfieldElement.fontsDirectory = null
    m.MathfieldElement.soundsDirectory = null
    return m
  })
  return loading
}

// Formula editor: the teacher types the maths the way it looks (no codes): / = fraction,
// ^ = power, _ = below, sqrt = √, pi = π; the buttons above put in the rest. Insert writes it into
// the question as $…$; a formula already in the question opens here to be changed.
export default function FormulaDialog({ open, initial = '', editing = false, onInsert, onClose }) {
  const box = useRef(null)
  const mfRef = useRef(null)
  const [tex, setTex] = useState(initial)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [showCode, setShowCode] = useState(false)

  useEffect(() => {
    if (!open) return undefined
    let alive = true
    let mf = null
    loadMathLive().then(({ MathfieldElement }) => {
      if (!alive || !box.current) return
      mf = new MathfieldElement()
      mf.mathVirtualKeyboardPolicy = 'manual'
      mf.popoverPolicy = 'off'
      mf.smartFence = true
      mf.className = 'kps-mathfield'
      mf.value = initial
      mf.addEventListener('input', () => setTex(mf.value))
      box.current.appendChild(mf)
      // its own menu: only once it is on the page (the ☰ button is hidden in index.css too)
      try { mf.menuItems = [] } catch { /* older MathLive */ }
      mfRef.current = mf
      setReady(true)
      requestAnimationFrame(() => mf.focus())
    }).catch(() => { if (alive) setFailed(true) })
    return () => {
      alive = false
      mf?.remove()
      mfRef.current = null
    }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (item) => {
    const mf = mfRef.current
    if (!mf) return
    mf.executeCommand(['insert', editorTex(item), { insertionMode: 'replaceSelection', selectionMode: 'placeholder' }])
    mf.focus()
    setTex(mf.value)
  }
  const done = () => {
    const value = (mfRef.current?.value ?? tex).replace(/\\placeholder(\[[^\]]*\])?\{\}/g, '').trim()
    onInsert(value)
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? 'Change the formula' : 'Formula editor'}</DialogTitle>
          <DialogDescription>
            Type the maths the way it looks: <b>/</b> makes a fraction, <b>^</b> a power, <b>_</b> a small number below,
            <b> sqrt</b> a square root, <b>pi</b> π. Arrow keys move between the boxes. Or click a button.
          </DialogDescription>
        </DialogHeader>

        <MathPalette editor onPick={pick} />

        <div className="min-h-16 rounded-lg border-2 border-primary/40 bg-background px-3 py-2 text-2xl focus-within:border-primary">
          {!ready && !failed && <Skeleton className="h-10 w-full" />}
          {failed && <p className="text-sm text-destructive">The formula editor could not load. Check the connection and open it again.</p>}
          <div ref={box} className={ready ? '' : 'hidden'} />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">Prints as:</p>
            <button type="button" className="text-[11px] text-muted-foreground underline" onClick={() => setShowCode((v) => !v)}>
              {showCode ? 'Hide the code' : 'Show the code'}
            </button>
          </div>
          <div className="min-h-10 rounded-md bg-muted/50 px-3 py-2 text-lg">{tex.trim() ? <MathText text={`$${tex}$`} /> : <span className="text-sm text-muted-foreground">Nothing yet</span>}</div>
          {showCode && <code className="block break-all rounded bg-muted px-2 py-1 text-[11px]">{tex || '—'}</code>}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="button" onClick={done} disabled={!ready && !failed}>
            {editing ? (tex.trim() ? 'Update the formula' : 'Remove the formula') : 'Put it in the question'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
