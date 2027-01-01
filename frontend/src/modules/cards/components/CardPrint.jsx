import { PX_PER_MM, isCardSize, sheetFit } from '../utils/design'
import CardSide from './CardSide'

// Printing issued cards (usePrintJob). Small cards (client, 31 Dec 2026): ONE PERSON PER ROW, the
// front on the left and the back on the right (single-sided printing, then cut and fold / paste);
// a card too wide for both side by side puts its back on the next row. The rows are spread evenly
// over the whole A4 page (equal space between rows and at the top / bottom, at least CARD_GAP mm),
// a light dashed cut line around each side.
// Designs smaller than A4 (half-page challans, admit cards, slips): as many per A4 sheet as fit,
// standing or lying (sheetFit), a dashed cut line around each.
// Certificates / letters: one per page, the page = the design's size (no margins).
const SHEET = { w: 210, h: 297 }
const CARD_GAP = 4

// rows of [{ card, side }]: front + back side by side when they fit across the page, else one row each
const cardRows = (design, cards) => {
  const sides = design.sides.map((_, i) => i)
  const together = sides.length * design.size.w + (sides.length + 1) * CARD_GAP <= SHEET.w
  return cards.flatMap((card) => (together
    ? [sides.map((side) => ({ card, side }))]
    : sides.map((side) => [{ card, side }])))
}

function CardRowsPage({ design, rows, perPage }) {
  const mm = (v) => v * PX_PER_MM
  // the last page keeps the same row places (empty rows below), so every page looks the same
  const places = [...rows, ...Array(Math.max(0, perPage - rows.length)).fill(null)]
  return (
    <div className="fee-page" style={{ width: mm(SHEET.w), height: mm(SHEET.h - 1), overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'space-evenly' }}>
      {places.map((row, r) => (row ? (
        <div key={r} style={{ display: 'flex', justifyContent: 'space-evenly' }}>
          {row.map(({ card, side }) => (
            <div key={`${card.key}-${side}`} style={{ position: 'relative' }}>
              <CardSide design={design} side={side} data={card.data} scale={PX_PER_MM} />
              {/* cut line, drawn inside the card (an outline would show on the page before) */}
              <div style={{ position: 'absolute', inset: 0, border: '0.6px dashed #b8b8b8', pointerEvents: 'none' }} />
            </div>
          ))}
        </div>
      ) : <div key={`gap${r}`} style={{ height: mm(design.size.h) }} />))}
    </div>
  )
}

// A design smaller than A4 (fee challan, admit card, half-page slips…): as many copies as fit on
// one A4 sheet (sheetFit), a dashed cut line around each; backs follow with mirrored columns.
function TilePage({ design, side, chunk, fit }) {
  const mm = (v) => v * PX_PER_MM
  const cells = [...chunk, ...Array(Math.max(0, fit.per - chunk.length)).fill(null)]
  const rows = []
  for (let i = 0; i < cells.length; i += fit.cols) {
    const row = cells.slice(i, i + fit.cols)
    rows.push(side === 0 ? row : [...row].reverse())
  }
  return (
    <div className="fee-page" style={{ width: mm(fit.W), height: mm(fit.H - 1), overflow: 'hidden', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
      {rows.map((row, r) => (
        <div key={r} style={{ display: 'flex' }}>
          {row.map((c, i) => (c ? (
            <div key={c.key} style={{ position: 'relative' }}>
              <CardSide design={design} side={side} data={c.data} scale={PX_PER_MM} />
              <div style={{ position: 'absolute', inset: 0, border: '0.6px dashed #9ca3af', pointerEvents: 'none' }} />
            </div>
          ) : <div key={`gap${i}`} style={{ width: mm(design.size.w), height: mm(design.size.h) }} />))}
        </div>
      ))}
    </div>
  )
}

// cards: [{ key, data }]
export default function CardPrint({ design, cards }) {
  const fit = isCardSize(design.size) ? null : sheetFit(design.size)
  if (fit && fit.per > 1) {
    const pages = []
    for (let i = 0; i < cards.length; i += fit.per) pages.push(cards.slice(i, i + fit.per))
    return (
      <>
        <style>{`@media print { @page { size: A4 ${fit.orientation}; margin: 0; } }`}</style>
        {pages.map((chunk, p) => design.sides.map((_, side) => <TilePage key={`${p}-${side}`} design={design} side={side} chunk={chunk} fit={fit} />))}
      </>
    )
  }
  if (isCardSize(design.size)) {
    const perPage = Math.max(1, Math.floor((SHEET.h - CARD_GAP) / (design.size.h + CARD_GAP)))
    const rows = cardRows(design, cards)
    const pages = []
    for (let i = 0; i < rows.length; i += perPage) pages.push(rows.slice(i, i + perPage))
    return (
      <>
        <style>{`@media print { @page { size: A4 portrait; margin: 0; } }`}</style>
        {pages.map((chunk, p) => <CardRowsPage key={p} design={design} rows={chunk} perPage={perPage} />)}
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
