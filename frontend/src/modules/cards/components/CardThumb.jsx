import { SAMPLE } from '../utils/fields'
import CardSide from './CardSide'

// A small picture of a design (front, and back when it has one) for lists. `box` = the longest
// side in pixels; both sides of a card are drawn at the same scale.
export default function CardThumb({ design, data = SAMPLE, box = 180, sides = 'front', className }) {
  const { w, h } = design.size
  const scale = box / Math.max(w, h)
  const list = sides === 'both' ? design.sides.map((_, i) => i) : [0]
  return (
    <div className={className} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', justifyContent: 'center', pointerEvents: 'none' }}>
      {list.map((i) => (
        <div key={i} style={{ boxShadow: '0 1px 3px rgba(15,23,42,.18), 0 6px 16px rgba(15,23,42,.10)', borderRadius: Math.max(w, h) < 100 ? 3 * scale : 0, overflow: 'hidden' }}>
          <CardSide design={design} side={i} data={data} scale={scale} />
        </div>
      ))}
    </div>
  )
}
