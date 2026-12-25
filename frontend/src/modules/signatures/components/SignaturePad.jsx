import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'

// A box to sign in with the mouse, a finger or a pen. ref: { isEmpty(), clear(), canvas }
const INK = { black: '#111827', blue: '#1e2a78' }

const SignaturePad = forwardRef(function SignaturePad({ color = 'blue', onChange }, ref) {
  const canvas = useRef(null)
  const drawing = useRef(null)
  const empty = useRef(true)

  // the drawing surface: 2× the shown size for a sharp line
  useEffect(() => {
    const c = canvas.current
    const r = c.getBoundingClientRect()
    c.width = Math.round(r.width * 2)
    c.height = Math.round(r.height * 2)
  }, [])

  useImperativeHandle(ref, () => ({
    get canvas() { return canvas.current },
    isEmpty: () => empty.current,
    clear: () => {
      const c = canvas.current
      c.getContext('2d').clearRect(0, 0, c.width, c.height)
      empty.current = true
      onChange?.(false)
    },
  }), [onChange])

  const at = (e) => {
    const c = canvas.current
    const r = c.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height, p: e.pressure || 0.5 }
  }
  const down = (e) => {
    e.preventDefault()
    canvas.current.setPointerCapture(e.pointerId)
    drawing.current = { last: at(e), mid: at(e) }
  }
  const move = (e) => {
    const d = drawing.current
    if (!d) return
    const ctx = canvas.current.getContext('2d')
    const p = at(e)
    const mid = { x: (d.last.x + p.x) / 2, y: (d.last.y + p.y) / 2 }
    ctx.strokeStyle = INK[color] ?? INK.blue
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.lineWidth = e.pointerType === 'pen' ? 3 + p.p * 4 : 5
    ctx.beginPath()
    ctx.moveTo(d.mid.x, d.mid.y)
    ctx.quadraticCurveTo(d.last.x, d.last.y, mid.x, mid.y)
    ctx.stroke()
    drawing.current = { last: p, mid }
    if (empty.current) { empty.current = false; onChange?.(true) }
  }
  const up = () => { drawing.current = null }

  return (
    <canvas
      ref={canvas}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up}
      className="h-44 w-full cursor-crosshair touch-none rounded-lg border border-dashed border-border bg-white"
      aria-label="Sign here"
    />
  )
})

export default SignaturePad
