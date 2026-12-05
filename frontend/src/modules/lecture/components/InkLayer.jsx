import { useEffect, useRef } from 'react'
import { drawAll, drawStroke, hits, pt, constrain, SIZES } from '../utils/ink'

const dpr = () => Math.min(window.devicePixelRatio || 1, 2.5)

// The writing over one page: two canvases (finished writing + the stroke being drawn / laser /
// eraser ring) sized to the page (width x height CSS px). All points are kept in page units (0..1).
//
// tool = { kind: 'pen'|'hl'|'line'|'arrow'|'rect'|'ellipse'|'text'|'eraser'|'laser'|'hand', color, size (0..2), fill }
// onAdd(stroke), onErase(indexes[]), onText({ x, y }) (page units), onPan(dx, dy)
export default function InkLayer({ width, height, strokes, tool, hidden, readOnly, onAdd, onErase, onText, onPan, canvasRef }) {
  const inkRef = useRef(null)
  const liveRef = useRef(null)
  const drag = useRef(null) // the gesture in progress
  const laser = useRef({ pts: [], raf: 0 })
  const erasing = useRef(new Set())

  // keep the latest props for the pointer handlers
  const latest = useRef({})
  useEffect(() => { latest.current = { strokes, tool, onAdd, onErase, onText, onPan } })

  const W = Math.max(1, Math.round(width))
  const H = Math.max(1, Math.round(height))

  const redrawInk = (skip = null) => {
    const c = inkRef.current
    if (!c) return
    const ctx = c.getContext('2d')
    const s = dpr()
    ctx.setTransform(s, 0, 0, s, 0, 0)
    ctx.clearRect(0, 0, W, H)
    if (!hidden) drawAll(ctx, latest.current.strokes ?? strokes ?? [], W, H, skip)
  }

  // canvas size follows the page size
  useEffect(() => {
    for (const c of [inkRef.current, liveRef.current]) {
      if (!c) continue
      c.width = Math.round(W * dpr())
      c.height = Math.round(H * dpr())
    }
    redrawInk()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [W, H])

  // redraw when the writing changes
  useEffect(() => {
    redrawInk(erasing.current.size ? erasing.current : null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strokes, hidden])

  useEffect(() => () => cancelAnimationFrame(laser.current.raf), [])

  const liveCtx = () => {
    const c = liveRef.current
    const ctx = c.getContext('2d')
    const s = dpr()
    ctx.setTransform(s, 0, 0, s, 0, 0)
    ctx.clearRect(0, 0, W, H)
    return ctx
  }

  const posOf = (e) => {
    const r = liveRef.current.getBoundingClientRect()
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]
  }

  const sizeOf = (kind, size) => {
    const group = kind === 'pen' || kind === 'hl' || kind === 'text' || kind === 'eraser' ? kind : 'shape'
    return SIZES[group][size ?? 1]
  }

  // ── laser: a fading trail, never saved ─────────────────────────────────────
  const laserLoop = () => {
    const L = laser.current
    const now = performance.now()
    L.pts = L.pts.filter((p) => now - p.t < 700)
    const ctx = liveCtx()
    if (L.pts.length) {
      ctx.save()
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      for (let i = 1; i < L.pts.length; i += 1) {
        const a = L.pts[i - 1]
        const b = L.pts[i]
        const life = 1 - (now - b.t) / 700
        ctx.strokeStyle = `rgba(239, 68, 68, ${Math.max(0, life)})`
        ctx.lineWidth = 3 + 5 * life
        ctx.beginPath(); ctx.moveTo(a.x * W, a.y * H); ctx.lineTo(b.x * W, b.y * H); ctx.stroke()
      }
      const head = L.pts[L.pts.length - 1]
      if (drag.current?.kind === 'laser') {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.95)'
        ctx.shadowColor = 'rgba(239, 68, 68, 0.9)'
        ctx.shadowBlur = 16
        ctx.beginPath(); ctx.arc(head.x * W, head.y * H, 7, 0, Math.PI * 2); ctx.fill()
      }
      ctx.restore()
      L.raf = requestAnimationFrame(laserLoop)
    } else {
      L.raf = 0
    }
  }

  const eraseAt = (p) => {
    const { strokes: list = [], tool: t } = latest.current
    const r = (sizeOf('eraser', t.size) * W) / 1000
    let changed = false
    for (let i = 0; i < list.length; i += 1) {
      if (erasing.current.has(i)) continue
      if (hits(list[i], p[0] * W, p[1] * H, r, W, H)) { erasing.current.add(i); changed = true }
    }
    if (changed) redrawInk(erasing.current)
    const ctx = liveCtx()
    ctx.save()
    ctx.strokeStyle = 'rgba(100,116,139,0.9)'
    ctx.setLineDash([4, 3])
    ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.arc(p[0] * W, p[1] * H, r, 0, Math.PI * 2); ctx.stroke()
    ctx.restore()
  }

  const onPointerDown = (e) => {
    if (readOnly || e.button > 0) return
    const { tool: t } = latest.current
    const p = posOf(e)
    e.currentTarget.setPointerCapture(e.pointerId)
    if (t.kind === 'hand') { drag.current = { kind: 'hand', x: e.clientX, y: e.clientY }; return }
    if (t.kind === 'text') {
      // keep the browser from moving the focus away from the text box that opens now
      e.preventDefault()
      e.currentTarget.releasePointerCapture?.(e.pointerId)
      latest.current.onText?.({ x: p[0], y: p[1] })
      return
    }
    if (t.kind === 'laser') {
      drag.current = { kind: 'laser' }
      laser.current.pts.push({ x: p[0], y: p[1], t: performance.now() })
      if (!laser.current.raf) laser.current.raf = requestAnimationFrame(laserLoop)
      return
    }
    if (t.kind === 'eraser') {
      erasing.current = new Set()
      drag.current = { kind: 'eraser' }
      eraseAt(p)
      return
    }
    if (t.kind === 'pen' || t.kind === 'hl') {
      drag.current = { kind: t.kind, stroke: { t: t.kind, c: t.color, w: sizeOf(t.kind, t.size), p: [pt(p[0], p[1])] } }
    } else {
      drag.current = { kind: t.kind, stroke: { t: t.kind, c: t.color, w: sizeOf(t.kind, t.size), a: pt(p[0], p[1]), b: pt(p[0], p[1]), ...(t.fill && (t.kind === 'rect' || t.kind === 'ellipse') ? { f: 1 } : {}) } }
    }
    drawStroke(liveCtx(), drag.current.stroke, W, H)
  }

  const onPointerMove = (e) => {
    const d = drag.current
    const p = posOf(e)
    if (!d) {
      // eraser ring follows the pointer even before pressing
      if (!readOnly && latest.current.tool?.kind === 'eraser' && e.pointerType === 'mouse') {
        const r = (sizeOf('eraser', latest.current.tool.size) * W) / 1000
        const ctx = liveCtx()
        ctx.save(); ctx.strokeStyle = 'rgba(100,116,139,0.7)'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.5
        ctx.beginPath(); ctx.arc(p[0] * W, p[1] * H, r, 0, Math.PI * 2); ctx.stroke(); ctx.restore()
      }
      return
    }
    if (d.kind === 'hand') {
      latest.current.onPan?.(d.x - e.clientX, d.y - e.clientY)
      d.x = e.clientX; d.y = e.clientY
      return
    }
    if (d.kind === 'laser') { laser.current.pts.push({ x: p[0], y: p[1], t: performance.now() }); return }
    if (d.kind === 'eraser') { eraseAt(p); return }
    const s = d.stroke
    if (s.p) {
      // the browser may merge several pen positions into one event (fast writing)
      const events = e.nativeEvent.getCoalescedEvents?.() ?? [e]
      for (const ev of events.length ? events : [e]) {
        const q = posOf(ev)
        const last = s.p[s.p.length - 1]
        if (Math.hypot((q[0] - last[0]) * W, (q[1] - last[1]) * H) >= 1.2) s.p.push(pt(q[0], q[1]))
      }
    } else {
      const b = e.shiftKey ? constrain(s.t, s.a, p, H / W) : p
      s.b = pt(b[0], b[1])
    }
    drawStroke(liveCtx(), s, W, H)
  }

  const finish = () => {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (d.kind === 'hand' || d.kind === 'laser') return
    if (d.kind === 'eraser') {
      liveCtx()
      const gone = [...erasing.current]
      erasing.current = new Set()
      if (gone.length) latest.current.onErase?.(gone)
      else redrawInk()
      return
    }
    const s = d.stroke
    liveCtx()
    // a click with a shape tool (no drag) adds nothing
    if (s.a && Math.hypot((s.b[0] - s.a[0]) * W, (s.b[1] - s.a[1]) * H) < 3) return
    latest.current.onAdd?.(s)
  }

  const onPointerLeave = () => {
    if (!drag.current && latest.current.tool?.kind === 'eraser') liveCtx()
  }

  const cursor = readOnly ? 'default'
    : tool.kind === 'hand' ? 'grab'
      : tool.kind === 'text' ? 'text'
        : tool.kind === 'eraser' ? 'cell'
          : tool.kind === 'laser' ? 'none' : 'crosshair'

  return (
    <>
      <canvas
        ref={(el) => { inkRef.current = el; if (canvasRef) canvasRef.current = el }}
        className="pointer-events-none absolute inset-0"
        style={{ width: W, height: H }}
      />
      <canvas
        ref={liveRef}
        className="absolute inset-0"
        style={{ width: W, height: H, cursor, touchAction: readOnly ? 'auto' : 'none' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finish}
        onPointerCancel={finish}
        onPointerLeave={onPointerLeave}
      />
    </>
  )
}
