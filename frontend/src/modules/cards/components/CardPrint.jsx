import { PX_PER_MM, isCardSize } from '../utils/design'
import CardSide from './CardSide'

// Printing issued cards (usePrintJob). Small cards: as many as fit on A4 standing, a light dashed
// cut line around each; with a back side, every page of fronts is followed by a page of backs in
// mirrored columns, so printing on both sides (flip on the long edge) puts each back behind its front.
// Half-A4 designs (admit cards, fee cards, roll slips: up to 210 × 148.5 mm): two per A4 standing
// page, a dashed cut line between them.
// Certificates / letters: one per page, the page = the design's size (no margins).
const SHEET = { w: 210, h: 297, margin: 5, gap: 3 }

const grid = (size) => {
  const uw = SHEET.w - 2 * SHEET.margin
  const uh = SHEET.h - 2 * SHEET.margin
  const cols = Math.max(1, Math.floor((uw + SHEET.gap) / (size.w + SHEET.gap)))
  const rows = Math.max(1, Math.floor((uh + SHEET.gap) / (size.h + SHEET.gap)))
  return { cols, rows, per: cols * rows }
}

function CardGridPage({ design, side, chunk, cols }) {
  const mm = (v) => v * PX_PER_MM
  const rows = []
  for (let i = 0; i < chunk.length; i += cols) {
    // every row is a full row (empty places kept), so fronts and backs line up; backs are mirrored
    const row = [...chunk.slice(i, i + cols), ...Array(Math.max(0, cols - chunk.slice(i, i + cols).length)).fill(null)]
    rows.push(side === 0 ? row : [...row].reverse())
  }
  return (
    <div className="fee-page" style={{ width: mm(SHEET.w - 2 * SHEET.margin), display: 'flex', flexDirection: 'column', gap: mm(SHEET.gap), alignItems: 'center' }}>
      {rows.map((row, r) => (
        <div key={r} style={{ display: 'flex', gap: mm(SHEET.gap) }}>
          {row.map((c, i) => (c ? (
            <div key={c.key} style={{ position: 'relative' }}>
              <CardSide design={design} side={side} data={c.data} scale={PX_PER_MM} />
              {/* cut line, drawn inside the card (an outline would show on the page before) */}
              <div style={{ position: 'absolute', inset: 0, border: '0.6px dashed #b8b8b8', pointerEvents: 'none' }} />
            </div>
          ) : <div key={`gap${i}`} style={{ width: mm(design.size.w), height: mm(design.size.h) }} />))}
        </div>
      ))}
    </div>
  )
}

const isHalfA4 = (size) => size.w <= 210.5 && size.h <= 148.6

function HalfPage({ design, side, pair }) {
  const mm = (v) => v * PX_PER_MM
  return (
    <div className="fee-page" style={{ width: mm(210), height: mm(296), display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {pair.map((c, i) => (
        <div key={c.key} style={{ height: mm(148), display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', borderTop: i ? '0.6px dashed #9ca3af' : undefined }}>
          <CardSide design={design} side={side} data={c.data} scale={PX_PER_MM} />
        </div>
      ))}
    </div>
  )
}

// cards: [{ key, data }]
export default function CardPrint({ design, cards }) {
  if (!isCardSize(design.size) && isHalfA4(design.size)) {
    const pages = []
    for (let i = 0; i < cards.length; i += 2) pages.push(cards.slice(i, i + 2))
    return (
      <>
        <style>{'@media print { @page { size: A4 portrait; margin: 0; } }'}</style>
        {pages.map((pair, p) => design.sides.map((_, side) => <HalfPage key={`${p}-${side}`} design={design} side={side} pair={pair} />))}
      </>
    )
  }
  if (isCardSize(design.size)) {
    const { cols, per } = grid(design.size)
    const pages = []
    for (let i = 0; i < cards.length; i += per) pages.push(cards.slice(i, i + per))
    return (
      <>
        <style>{`@media print { @page { size: A4 portrait; margin: ${SHEET.margin}mm; } }`}</style>
        {pages.map((chunk, p) => design.sides.map((_, side) => (
          <CardGridPage key={`${p}-${side}`} design={design} side={side} chunk={chunk} cols={cols} />
        )))}
      </>
    )
  }
  const { w, h } = design.size
  return (
    <>
      <style>{`@media print { @page { size: ${w}mm ${h}mm; margin: 0; } }`}</style>
      {cards.flatMap((c) => design.sides.map((_, side) => (
        <div key={`${c.key}-${side}`} className="fee-page" style={{ width: w * PX_PER_MM, height: h * PX_PER_MM, overflow: 'hidden' }}>
          <CardSide design={design} side={side} data={c.data} scale={PX_PER_MM} />
        </div>
      )))}
    </>
  )
}
