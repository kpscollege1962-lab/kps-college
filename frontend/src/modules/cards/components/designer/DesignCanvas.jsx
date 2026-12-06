import { useState } from 'react'
import CardSide from '../CardSide'
import { round1, updateElement } from '../../utils/design'

// The card in the designer: click to choose, drag to move (snaps to the card's edges / middle and
// to the other elements; hold Alt to move freely), 8 handles to resize (Shift or a QR code keeps the
// shape). The whole drag is one undo step. Double-click a text to type in it.
const SNAP_PX = 5
const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
const CURSOR = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize' }

const lines = (els, W, H, axis) => {
  const out = axis === 'x' ? [0, W / 2, W] : [0, H / 2, H]
  for (const o of els) {
    if (axis === 'x') out.push(o.x, o.x + o.w / 2, o.x + o.w)
    else out.push(o.y, o.y + o.h / 2, o.y + o.h)
  }
  return out
}
// nearest line to any of `points` within the snap distance → { d (shift), at (the line) }
const nearest = (cands, points, tol) => {
  let best = null
  for (const p of points) {
    for (const c of cands) {
      const d = c - p
      if (Math.abs(d) <= tol && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, at: c }
    }
  }
  return best
}

export default function DesignCanvas({ design, side, data, scale, selectedId, onSelect, onEditText, live, checkpoint, readOnly }) {
  const [guides, setGuides] = useState([])
  const { w: W, h: H } = design.size
  const elements = design.sides[side]?.elements ?? []
  const selected = elements.find((e) => e.id === selectedId && !e.hidden) ?? null

  const drag = (e, onMove) => {
    e.preventDefault()
    const before = design
    const sx = e.clientX
    const sy = e.clientY
    const move = (ev) => onMove((ev.clientX - sx) / scale, (ev.clientY - sy) / scale, ev)
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      setGuides([])
      checkpoint(before)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const startMove = (e) => {
    if (e.button !== 0) return
    const node = e.target.closest('[data-el-id]')
    const el = node && elements.find((x) => x.id === node.dataset.elId)
    if (!el) { onSelect(null); return }
    onSelect(el.id)
    if (readOnly || el.locked) return
    const others = elements.filter((x) => x.id !== el.id && !x.hidden)
    const xs = lines(others, W, H, 'x')
    const ys = lines(others, W, H, 'y')
    drag(e, (dx, dy, ev) => {
      let x = el.x + dx
      let y = el.y + dy
      const g = []
      if (!ev.altKey) {
        const tol = SNAP_PX / scale
        const bx = nearest(xs, [x, x + el.w / 2, x + el.w], tol)
        const by = nearest(ys, [y, y + el.h / 2, y + el.h], tol)
        if (bx) { x += bx.d; g.push({ v: true, at: bx.at }) }
        if (by) { y += by.d; g.push({ v: false, at: by.at }) }
      }
      setGuides(g)
      live((d) => updateElement(d, side, el.id, { x: round1(x), y: round1(y) }))
    })
  }

  const startResize = (dir) => (e) => {
    e.stopPropagation()
    if (e.button !== 0 || !selected) return
    const o = selected
    const isLine = o.type === 'shape' && o.shape === 'line'
    const others = elements.filter((x) => x.id !== o.id && !x.hidden)
    const xs = lines(others, W, H, 'x')
    const ys = lines(others, W, H, 'y')
    drag(e, (dx, dy, ev) => {
      let { x, y, w, h } = o
      const tol = SNAP_PX / scale
      const g = []
      if (dir.includes('e')) {
        w = o.w + dx
        const b = !ev.altKey && nearest(xs, [x + w], tol)
        if (b) { w += b.d; g.push({ v: true, at: b.at }) }
      }
      if (dir.includes('w')) {
        x = o.x + dx
        const b = !ev.altKey && nearest(xs, [x], tol)
        if (b) { x += b.d; g.push({ v: true, at: b.at }) }
        w = o.x + o.w - x
      }
      if (dir.includes('s')) {
        h = o.h + dy
        const b = !ev.altKey && nearest(ys, [y + h], tol)
        if (b) { h += b.d; g.push({ v: false, at: b.at }) }
      }
      if (dir.includes('n')) {
        y = o.y + dy
        const b = !ev.altKey && nearest(ys, [y], tol)
        if (b) { y += b.d; g.push({ v: false, at: b.at }) }
        h = o.y + o.h - y
      }
      const minW = 1
      const minH = isLine ? 0.1 : 1
      if (w < minW) { if (dir.includes('w')) x = o.x + o.w - minW; w = minW }
      if (h < minH) { if (dir.includes('n')) y = o.y + o.h - minH; h = minH }
      const corner = dir.length === 2
      if ((o.type === 'qr' || (ev.shiftKey && corner)) && o.h > 0) {
        const ratio = o.w / o.h
        h = w / ratio
        if (dir.includes('n')) y = o.y + o.h - h
        g.length = 0
      }
      setGuides(g)
      live((d) => updateElement(d, side, o.id, { x: round1(x), y: round1(y), w: round1(w), h: Math.max(minH, Math.round(h * 100) / 100) }))
    })
  }

  const isLine = selected?.type === 'shape' && selected.shape === 'line'
  const handles = readOnly || !selected || selected.locked ? [] : isLine ? ['e', 'w'] : selected.type === 'qr' ? ['nw', 'ne', 'se', 'sw'] : HANDLES
  const pos = (dir) => ({
    left: dir.includes('w') ? 0 : dir.includes('e') ? '100%' : '50%',
    top: dir.includes('n') ? 0 : dir.includes('s') ? '100%' : '50%',
  })

  return (
    <div
      className="relative select-none"
      style={{ width: W * scale, height: H * scale, touchAction: 'none' }}
      onPointerDown={startMove}
      onDoubleClick={(e) => {
        const node = e.target.closest('[data-el-id]')
        const el = node && elements.find((x) => x.id === node.dataset.elId)
        if (el?.type === 'text' && !readOnly) onEditText(el.id)
      }}
    >
      <CardSide
        design={design}
        side={side}
        data={data}
        scale={scale}
        placeholders
        style={{ boxShadow: '0 1px 3px rgba(15,23,42,.2), 0 10px 30px rgba(15,23,42,.14)', borderRadius: Math.max(W, H) < 100 ? 3 * scale : 0, cursor: readOnly ? 'default' : 'move' }}
      />
      {guides.map((g, i) => (
        <div
          key={i}
          className="pointer-events-none absolute bg-pink-500"
          style={g.v ? { left: g.at * scale - 0.5, top: -8, width: 1, height: H * scale + 16 } : { top: g.at * scale - 0.5, left: -8, height: 1, width: W * scale + 16 }}
        />
      ))}
      {selected && (
        <div
          className="pointer-events-none absolute outline outline-[1.5px] outline-sky-500"
          style={{
            left: selected.x * scale,
            top: selected.y * scale,
            width: selected.w * scale,
            height: Math.max(selected.h * scale, 1),
            transform: selected.rotate ? `rotate(${selected.rotate}deg)` : undefined,
            outlineStyle: selected.locked ? 'dashed' : 'solid',
          }}
        >
          {handles.map((dir) => (
            <span
              key={dir}
              onPointerDown={startResize(dir)}
              className="pointer-events-auto absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-[2px] border border-sky-600 bg-white shadow-sm"
              style={{ ...pos(dir), cursor: CURSOR[dir] }}
            />
          ))}
        </div>
      )}
    </div>
  )
}
