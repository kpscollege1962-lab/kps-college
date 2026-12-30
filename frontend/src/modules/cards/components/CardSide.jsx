import { useLayoutEffect, useMemo, useRef } from 'react'
import QRCode from 'qrcode'
import { UserRound } from 'lucide-react'
import { assetUrl } from '@/lib/assetUrl'
import { PT_TO_MM, fontCss } from '../utils/design'
import ScriptText from '@/components/text/ScriptText'
import { fillText, verifyUrl } from '../utils/fields'
import { applyCase, caseOfText } from '../utils/textCase'

// One side of a card / certificate, drawn from its design. `scale` = pixels per millimetre
// (PX_PER_MM for printing at real size). Every element carries data-el-id so the designer can
// tell which one was clicked. Used by the designer, previews, printing and downloads alike.

// picture links: {letterhead} / {title_english|urdu|combined} / {watermark} / {photo} come from the card's details
// {sign_form_master} / {sign_principal} / {sign_exam_controller} / {sign_accountant} / {sign_received_by} / {stamp}
// = the saved signature (Digital signing), empty in Manual
const resolveSrc = (src, data) => {
  const m = /^\{(letterhead|title_english|title_urdu|title_combined|watermark|photo|sign_form_master|sign_principal|sign_exam_controller|sign_accountant|sign_received_by|stamp)\}$/.exec(src ?? '')
  return assetUrl(m ? data?.[m[1]] || '' : src) || ''
}

// QR code as an SVG drawn at once (no waiting: printing never misses it)
export function QrSvg({ text, color, fill }) {
  const path = useMemo(() => {
    const qr = QRCode.create(text || 'KPS', { errorCorrectionLevel: 'M' })
    const n = qr.modules.size
    let d = ''
    for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) if (qr.modules.get(x, y)) d += `M${x} ${y}h1v1h-1z`
    return { n, d }
  }, [text])
  return (
    <svg viewBox={`-1 -1 ${path.n + 2} ${path.n + 2}`} width="100%" height="100%" shapeRendering="crispEdges" style={{ display: 'block' }}>
      <rect x="-1" y="-1" width={path.n + 2} height={path.n + 2} fill={fill || '#ffffff'} />
      <path d={path.d} fill={color || '#000000'} />
    </svg>
  )
}

// text that shrinks until it fits its box (long names) when `fit` is on
function TextBox({ el, data, scale }) {
  const t = el.text
  const ref = useRef(null)
  const content = applyCase(fillText(t.content, data), caseOfText(t))
  const fullPx = t.size * PT_TO_MM * scale
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    const inner = node.firstChild
    inner.style.fontSize = `${fullPx}px`
    if (!t.fit) return
    let size = fullPx
    for (let i = 0; i < 40 && size > 2 && (inner.scrollHeight > node.clientHeight + 0.5 || inner.scrollWidth > node.clientWidth + 0.5); i += 1) {
      size *= 0.94
      inner.style.fontSize = `${size}px`
    }
  })
  const justify = { left: 'flex-start', center: 'center', right: 'flex-end', justify: 'stretch' }[t.align] ?? 'flex-start'
  const items = { top: 'flex-start', middle: 'center', bottom: 'flex-end' }[t.valign] ?? 'flex-start'
  return (
    <div ref={ref} style={{ display: 'flex', width: '100%', height: '100%', alignItems: items, justifyContent: justify, overflow: 'hidden', padding: el.fill ? `0 ${scale * 0.8}px` : 0, boxSizing: 'border-box' }}>
      <span
        dir="auto"
        style={{
          display: 'block',
          width: t.align === 'justify' ? '100%' : undefined,
          maxWidth: '100%',
          fontFamily: fontCss(t.font),
          fontSize: `${fullPx}px`,
          fontWeight: t.weight,
          fontStyle: t.italic ? 'italic' : 'normal',
          textDecoration: t.underline ? 'underline' : 'none',
          color: t.color,
          textAlign: t.align,
          letterSpacing: `${(t.spacing ?? 0) / 100}em`,
          lineHeight: t.lineHeight,
          whiteSpace: 'pre-wrap',
          overflowWrap: 'break-word',
        }}
      >
        {/* a Latin font: Urdu / Pashto / Arabic words inside it still get their own font */}
        {['urdu', 'pashto', 'arabic'].includes(t.font) ? content : <ScriptText text={content} />}
      </span>
    </div>
  )
}

// a list from the printout (papers, subject marks, fee months …): a header row when any column has a
// heading, one row per item, an optional total row. Too many rows for the box: the text and the
// rows shrink together until it fits (down to 40 %); with room to spare, "auto" rows grow to fill it.
function TableBox({ el, data, scale }) {
  const t = el.table
  const ref = useRef(null)
  // Details: one row per chosen field ("Percentage | 87.43%"); other sources: the printout's list
  const rows = t.source === 'details'
    ? (t.rows ?? []).map((r) => ({ label: r.label, value: data?.[r.key] ?? '' }))
    : data?._rows?.[t.source] ?? []
  const total = t.total && t.source !== 'details' ? (data?._totals?.[t.source] ?? {}) : null
  // "Leave out empty columns": a column with nothing in any row (or the total row) is not drawn
  const cols = (t.columns ?? []).filter((c) => !t.hideEmpty || c.key === 'blank' || t.source === 'details'
    || [...rows, ...(total ? [total] : [])].some((r) => String(r?.[c.key] ?? '') !== ''))
  const fullPx = t.size * PT_TO_MM * scale
  const rowPx = (t.rowHeight ?? 0) * scale
  const widthSum = cols.reduce((n, c) => n + (c.width || 1), 0) || 1
  const line = t.borderWidth > 0 && t.border ? `${Math.max(t.borderWidth * scale, 0.6)}px solid ${t.border}` : 'none'
  const head = cols.some((c) => c.label)
  const totalSpan = cols[0]?.key === 'sr' && cols.length > 1 ? 2 : 1
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    const table = node.firstChild
    const trs = [...table.querySelectorAll('tbody tr')]
    const apply = (k) => {
      table.style.fontSize = `${fullPx * k}px`
      for (const tr of table.querySelectorAll('tr')) tr.style.height = ''
      for (const tr of trs) tr.style.height = rowPx ? `${rowPx * k}px` : ''
    }
    // collapsed borders draw half the outer line outside the table: count it
    const room = node.clientHeight - (t.borderWidth > 0 ? Math.max(t.borderWidth * scale, 0.6) : 0)
    let k = 1
    apply(k)
    for (let i = 0; i < 20 && k > 0.4 && table.offsetHeight > room; i += 1) {
      k *= 0.94
      apply(k)
    }
    // "auto" rows and room to spare: the rows grow to fill the box (at most 2.6 lines tall each)
    const all = [...table.querySelectorAll('tr')]
    const free = room - table.offsetHeight
    if (!rowPx && free > 1 && all.length) {
      const grow = free / all.length
      const most = fullPx * k * 2.6
      for (const tr of all) tr.style.height = `${Math.min(tr.offsetHeight + grow, Math.max(most, tr.offsetHeight))}px`
      // a row draws a little taller than the height it is given (collapsed borders): take the overshoot back
      for (let i = 0; i < 4 && table.offsetHeight > room; i += 1) {
        const less = (table.offsetHeight - room) / all.length + 0.2
        for (const tr of all) tr.style.height = `${Math.max(parseFloat(tr.style.height) - less, 0)}px`
      }
    }
  })
  // letter case: the column's own, else the table's rows setting
  const caseOf = (c) => (c.case && c.case !== 'table' ? c.case : t.bodyCase)
  const cell = (c) => ({ border: line, padding: '0.12em 0.35em', textAlign: c.align, overflow: 'hidden', overflowWrap: 'break-word', verticalAlign: 'middle' })
  return (
    <div ref={ref} style={{ width: '100%', height: '100%', overflow: 'hidden' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', fontFamily: fontCss(t.font), fontSize: `${fullPx}px`, color: t.color, lineHeight: 1.15 }}>
        <colgroup>{cols.map((c, i) => <col key={i} style={{ width: `${((c.width || 1) / widthSum) * 100}%` }} />)}</colgroup>
        {head && (
          <thead>
            <tr style={{ background: t.headFill || undefined }}>
              {cols.map((c, i) => <th key={i} style={{ ...cell(c), color: t.headColor, fontWeight: t.headBold === false ? 400 : 700 }}>{applyCase(c.label, t.headCase)}</th>)}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} style={{ background: t.stripe && i % 2 === 1 ? t.stripe : undefined }}>
              {cols.map((c, j) => <td key={j} style={{ ...cell(c), fontWeight: c.bold || t.bodyBold ? 700 : undefined }}>{c.key === 'blank' ? '' : applyCase(r[c.key], caseOf(c))}</td>)}
            </tr>
          ))}
          {total && (
            <tr style={{ fontWeight: t.totalBold === false ? 400 : 700, background: t.headFill || undefined }}>
              {/* a narrow Sr. column first: the label takes Sr. + the next column ("TOTAL") */}
              <td colSpan={totalSpan} style={{ ...cell(cols[0]), color: t.headColor, textAlign: totalSpan > 1 ? 'center' : cols[0]?.align }}>{applyCase(t.totalLabel || 'Total', caseOf(cols[0] ?? {}))}</td>
              {cols.slice(totalSpan).map((c, j) => (
                <td key={j} style={{ ...cell(c), color: t.headColor }}>{c.key === 'blank' ? '' : applyCase(total[c.key], caseOf(c))}</td>
              ))}
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

function Element({ el, data, scale, placeholders }) {
  const box = {
    position: 'absolute',
    left: el.x * scale,
    top: el.y * scale,
    width: el.w * scale,
    height: Math.max(el.h * scale, 1),
    transform: el.rotate ? `rotate(${el.rotate}deg)` : undefined,
    opacity: el.opacity ?? 1,
    boxSizing: 'border-box',
  }
  const border = el.strokeWidth > 0 && el.stroke ? `${el.strokeWidth * scale}px solid ${el.stroke}` : undefined
  const radius = el.type === 'shape' && el.shape === 'ellipse' ? '50%' : `${(el.radius ?? 0) * scale}px`

  if (el.type === 'shape') {
    return <div data-el-id={el.id} style={{ ...box, background: el.fill || 'transparent', border: el.shape === 'line' ? undefined : border, borderRadius: el.shape === 'line' ? 0 : radius }} />
  }
  if (el.type === 'text') {
    return (
      <div data-el-id={el.id} style={{ ...box, background: el.fill || undefined, border, borderRadius: radius }}>
        <TextBox el={el} data={data} scale={scale} />
      </div>
    )
  }
  if (el.type === 'image' || el.type === 'photo') {
    const url = el.type === 'photo' ? assetUrl(data?.photo || '') : resolveSrc(el.src, data)
    return (
      <div data-el-id={el.id} style={{ ...box, background: el.fill || undefined, border, borderRadius: radius, overflow: 'hidden' }}>
        {url ? (
          <img src={url} alt="" crossOrigin="anonymous" draggable={false} style={{ width: '100%', height: '100%', objectFit: el.fit || 'contain', display: 'block' }} />
        ) : (el.type === 'photo' || placeholders) ? (
          <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#eef2f7', color: '#94a3b8', fontSize: Math.max(8, 2.6 * scale) }}>
            <UserRound style={{ width: '45%', height: '45%' }} strokeWidth={1.4} />
            {el.type === 'photo' ? 'Photo' : el.src === '{stamp}' ? 'Stamp' : /^\{sign_/.test(el.src ?? '') ? 'Signature' : 'Picture'}
          </div>
        ) : null}
      </div>
    )
  }
  if (el.type === 'table') {
    return (
      <div data-el-id={el.id} style={{ ...box, background: el.fill || undefined, border, borderRadius: radius, overflow: 'hidden' }}>
        <TableBox el={el} data={data} scale={scale} />
      </div>
    )
  }
  if (el.type === 'qr') {
    // code null = not signed yet: no QR code (a sample QR only in the designer / previews)
    if (data?.code === null && !placeholders) return null
    return (
      <div data-el-id={el.id} style={{ ...box, border, borderRadius: radius, overflow: 'hidden' }}>
        <QrSvg text={verifyUrl(data?.code || 'SAMPLE')} color={el.color} fill={el.fill} />
      </div>
    )
  }
  return null
}

// placeholders: show "Picture" boxes for pictures not chosen yet (designer only)
export default function CardSide({ design, side = 0, data, scale, placeholders = false, className, style, rootRef, ...rest }) {
  const s = design.sides[side] ?? design.sides[0]
  const bg = s.background ?? {}
  const bgUrl = resolveSrc(bg.image, data)
  // the background picture: the whole card (cover / contain) or placed freely (size = % of the card's
  // width, X / Y = where its middle sits, % of the card); behind everything, or in front (a
  // see-through watermark over tables whose rows are coloured)
  const free = bg.imageFit === 'free'
  const front = bg.imageLayer === 'front'
  const bgImg = bgUrl ? (
    <img src={bgUrl} alt="" crossOrigin="anonymous" draggable={false} style={{
      position: 'absolute', pointerEvents: 'none', opacity: bg.imageOpacity ?? 1, zIndex: front ? 2 : undefined,
      ...(free
        ? { left: `${bg.imageX ?? 50}%`, top: `${bg.imageY ?? 50}%`, width: `${bg.imageSize ?? 60}%`, height: 'auto', transform: 'translate(-50%, -50%)' }
        : { inset: 0, width: '100%', height: '100%', objectFit: bg.imageFit || 'cover' }),
    }} />
  ) : null
  return (
    <div
      ref={rootRef}
      className={className}
      style={{
        position: 'relative',
        width: design.size.w * scale,
        height: design.size.h * scale,
        overflow: 'hidden',
        background: bg.color || '#ffffff',
        color: '#000',
        flexShrink: 0,
        ...style,
      }}
      {...rest}
    >
      {!front && bgImg}
      {s.elements.filter((e) => !e.hidden).map((el) => <Element key={el.id} el={el} data={data} scale={scale} placeholders={placeholders} />)}
      {front && bgImg}
    </div>
  )
}
