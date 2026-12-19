import { useRef, useState } from 'react'
import { Maximize, ScanLine } from 'lucide-react'
import { Button } from '@/components/ui/button'

const ZOOM = 3
const LOUPE = 104 // px

// The photo with the paper's four corners (normalised 0..1, TL TR BR BL) to drag. While a corner
// is held, a loupe shows that spot enlarged so the corner can be put exactly on the paper's edge.
export default function EdgeEditor({ src, quad: initial, fullPage, onAuto, onApply, onCancel }) {
  const box = useRef(null)
  const [quad, setQuad] = useState(initial)
  const [drag, setDrag] = useState(null) // corner index
  const [size, setSize] = useState({ w: 0, h: 0 })

  const pointAt = (e) => {
    const r = box.current.getBoundingClientRect()
    return {
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
    }
  }
  const down = (i) => (e) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    const r = box.current.getBoundingClientRect()
    setSize({ w: r.width, h: r.height })
    setDrag(i)
  }
  const moveTo = (e) => {
    if (drag === null) return
    const p = pointAt(e)
    setQuad((q) => q.map((c, i) => (i === drag ? p : c)))
  }
  const up = () => setDrag(null)

  const points = quad.map((p) => `${p.x},${p.y}`).join(' ')
  const held = drag !== null ? quad[drag] : null

  return (
    <div className="flex size-full flex-col items-center justify-center gap-2 p-2">
      <div ref={box} className="relative touch-none select-none" onPointerMove={moveTo} onPointerUp={up} onPointerCancel={up}>
        <img src={src} alt="The photo" draggable={false}
          className="block max-h-[calc(100dvh-15rem)] max-w-full sm:max-h-[64vh]" />
        <svg viewBox="0 0 1 1" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full">
          <defs>
            <mask id="scan-outside">
              <rect x="0" y="0" width="1" height="1" fill="white" />
              <polygon points={points} fill="black" />
            </mask>
          </defs>
          <rect x="0" y="0" width="1" height="1" fill="rgb(0 0 0 / 0.45)" mask="url(#scan-outside)" />
          <polygon points={points} fill="none" stroke="#0ea5e9" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
        {quad.map((p, i) => (
          <button key={i} type="button" aria-label={['Top left', 'Top right', 'Bottom right', 'Bottom left'][i] + ' corner'}
            onPointerDown={down(i)}
            className="absolute size-8 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full border-2 border-white bg-sky-500/70 shadow-md active:cursor-grabbing"
            style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }} />
        ))}
        {held && size.w > 0 && (
          <div aria-hidden className="pointer-events-none absolute overflow-hidden rounded-full border-2 border-white shadow-lg"
            style={{
              width: LOUPE, height: LOUPE,
              left: held.x < 0.5 ? `calc(100% - ${LOUPE + 8}px)` : 8,
              top: 8,
              backgroundImage: `url(${src})`,
              backgroundRepeat: 'no-repeat',
              backgroundSize: `${size.w * ZOOM}px ${size.h * ZOOM}px`,
              backgroundPosition: `${LOUPE / 2 - held.x * size.w * ZOOM}px ${LOUPE / 2 - held.y * size.h * ZOOM}px`,
            }}>
            <span className="absolute left-1/2 top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-sky-500" />
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <Button type="button" size="sm" variant="outline" onClick={async () => setQuad(await onAuto())}><ScanLine className="mr-1 size-3.5" />Find edges</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setQuad(fullPage)}><Maximize className="mr-1 size-3.5" />Whole photo</Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="button" size="sm" onClick={() => onApply(quad)}>Done</Button>
      </div>
    </div>
  )
}
