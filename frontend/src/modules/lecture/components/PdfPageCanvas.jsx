import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'

// Draws page `pageNo` (1-based) of an open PDF.js document at `width` CSS px (sharp on high-DPI
// screens). Any earlier render still running is cancelled.
export default function PdfPageCanvas({ doc, pageNo, width, height, canvasRef, className }) {
  const ref = useRef(null)
  const [state, setState] = useState({ key: null, error: null })
  const key = `${pageNo}|${Math.round(width)}`

  useEffect(() => {
    if (!doc || !ref.current || width < 2) return undefined
    let task = null
    let alive = true
    doc.getPage(pageNo).then((page) => {
      if (!alive) return
      const base = page.getViewport({ scale: 1 })
      const ratio = Math.min(window.devicePixelRatio || 1, 2.5)
      const viewport = page.getViewport({ scale: (width * ratio) / base.width })
      // draw off-screen first so the old page stays until the new one is ready
      const off = document.createElement('canvas')
      off.width = Math.round(viewport.width)
      off.height = Math.round(viewport.height)
      task = page.render({ canvasContext: off.getContext('2d'), viewport, background: 'white' })
      return task.promise.then(() => {
        if (!alive || !ref.current) return
        const c = ref.current
        c.width = off.width
        c.height = off.height
        c.getContext('2d').drawImage(off, 0, 0)
        setState({ key, error: null })
      })
    }).catch((err) => {
      if (!alive || err?.name === 'RenderingCancelledException') return
      setState({ key, error: 'This page could not be shown' })
    })
    return () => { alive = false; task?.cancel?.() }
  }, [doc, pageNo, width, key])

  const ready = state.key === key
  return (
    <div className={className} style={{ width, height, position: 'absolute', inset: 0 }}>
      <canvas
        ref={(el) => { ref.current = el; if (canvasRef) canvasRef.current = el }}
        style={{ width, height, display: 'block', background: 'white' }}
      />
      {!ready && !state.error && (
        <div className="absolute inset-0 flex items-center justify-center bg-white/40">
          <Loader2 className="size-6 animate-spin text-slate-500" />
        </div>
      )}
      {state.key === key && state.error && (
        <div className="absolute inset-0 flex items-center justify-center bg-white text-sm text-red-600">{state.error}</div>
      )}
    </div>
  )
}
