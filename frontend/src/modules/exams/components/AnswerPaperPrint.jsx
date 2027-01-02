import { Fragment } from 'react'
import RichText from '@/modules/homework/components/RichText'
import MathText from '@/components/math/MathText'
import ReportTitle from '@/components/print/ReportTitle'
import { QrSvg } from '@/modules/cards/components/CardSide'
import { classNameText } from '@/modules/homework/utils/labels'
import { OPTION_LETTERS, shuffledRight } from '../utils/contentFormat'
import { duration, longDate } from '../utils/examFormat'
import { pageCodeText } from '../utils/paperSerial'
import { FONT, FOUR, INK, LINE, PAGE_H, PAGE_W, SQUARE, STRIP_H } from '../utils/answerPaperSize'

// A question paper answered ON the paper (step 74): room to write under every question, and the
// copy's serial number + a small code on every page (the scanned pile finds its student by it).
// The pages come laid out from utils/layoutAnswerPaper.jsx, not from the browser's printer.

const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii', 'xiii', 'xiv', 'xv', 'xvi', 'xvii', 'xviii', 'xix', 'xx']

function Box() {
  return <span aria-hidden className="mr-1.5 inline-block shrink-0 border-[1.5px] border-black align-[-0.1em]" style={{ width: '0.95em', height: '0.95em' }} />
}

// One row of the room to write.
export function SpaceRow({ kind, size }) {
  if (kind === 'four') {
    const g = FOUR[size]
    return (
      <div style={{ height: `${g * 4.4}mm`, paddingTop: `${g * 0.9}mm` }}>
        {[0, 1, 2].map((i) => <div key={i} style={{ height: `${g}mm`, borderTop: `0.25mm ${i === 1 ? 'dashed' : 'solid'} ${INK}`, ...(i === 2 ? { borderBottom: `0.25mm solid ${INK}` } : {}) }} />)}
      </div>
    )
  }
  if (kind === 'squares') {
    const c = SQUARE[size]
    const n = Math.floor((PAGE_W - 14) / c)
    return (
      <svg width={`${n * c + 0.3}mm`} height={`${c}mm`} viewBox={`0 0 ${n * c + 0.3} ${c}`} style={{ display: 'block', overflow: 'visible' }}>
        <g stroke={INK} strokeWidth="0.25">
          <line x1="0" y1="0" x2={n * c} y2="0" />
          <line x1="0" y1={c} x2={n * c} y2={c} />
          {Array.from({ length: n + 1 }, (_, i) => <line key={i} x1={i * c} y1="0" x2={i * c} y2={c} />)}
        </g>
      </svg>
    )
  }
  return <div style={{ height: `${LINE[size]}mm`, borderBottom: `0.3mm solid ${INK}` }} />
}

export function Question({ q, no, rows, kind, size, boxCm }) {
  const right = q.type === 'matching' && q.options ? shuffledRight(q) : []
  // short options side by side, long ones under each other
  const longest = Math.max(0, ...(q.options ?? []).map((o) => String(o.text ?? '').length))
  const cols = size === 'xlarge' ? (longest > 12 ? 1 : 2) : longest > 24 ? (longest > 45 ? 1 : 2) : 4
  return (
    <div className="flex gap-2 pt-2">
      <span className="w-[8mm] shrink-0 text-right">({ROMAN[no] ?? no + 1})</span>
      <div className="min-w-0 flex-1">
        <div className="flex gap-2">
          <p dir="auto" className="flex-1 whitespace-pre-wrap"><MathText text={q.text} /></p>
          <span className="shrink-0 text-[11px]">({q.marks})</span>
        </div>
        {q.imageUrl && <img src={q.imageUrl} alt="" className="my-1 max-h-[60mm]" />}
        {q.type === 'mcq' && q.options && (
          <div className="grid gap-x-4 gap-y-1 pt-1" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {q.options.map((o, i) => <span key={i} dir="auto"><Box />({OPTION_LETTERS[i]}) <MathText text={o.text} /></span>)}
          </div>
        )}
        {q.type === 'true_false' && <div className="flex gap-10 pt-1"><span><Box />True</span><span><Box />False</span></div>}
        {q.type === 'matching' && q.options && (
          <div className="space-y-2 pt-1">
            {q.options.map((o, i) => (
              <div key={i} className="flex items-center">
                <span dir="auto" className="w-[38%] pr-2">{i + 1}. <MathText text={o.left} /></span>
                <span className="size-2 shrink-0 rounded-full border-[4px] border-black" />
                <span className="flex-1" />
                <span className="size-2 shrink-0 rounded-full border-[4px] border-black" />
                <span dir="auto" className="w-[38%] pl-3">({OPTION_LETTERS[i] ?? i + 1}) <MathText text={right[i]?.text} /></span>
              </div>
            ))}
          </div>
        )}
        {kind === 'box' && <div className="mt-2" style={{ height: `${boxCm * 10}mm`, border: `0.3mm solid ${INK}` }} />}
        {rows > 0 && <div className="pt-1">{Array.from({ length: rows }, (_, i) => <SpaceRow key={i} kind={kind} size={size} />)}</div>}
      </div>
    </div>
  )
}

// the usual instruction speaks of an answer sheet, which this paper does not have
const instructionsOf = (text) => String(text ?? '').replace('Write your roll number on the answer sheet.', 'Write your answers on this paper.')

export function Head({ data, titleUrl, size }) {
  const { exam, paper, questionPaper } = data
  return (
    <div>
      {titleUrl && <ReportTitle titleUrl={titleUrl} maxHeight="26mm" />}
      <h1 className="text-center text-base font-bold uppercase">{exam.name}</h1>
      <div className="mt-1 grid grid-cols-3 gap-x-4 border-y border-black py-1 text-[12px]">
        <span>Class: <b><RichText text={classNameText(paper.className)} ordinal /></b></span>
        <span>Subject: <b>{paper.subject}</b></span>
        <span>Total marks: <b>{paper.totalMarks}</b></span>
        <span>Date: <b>{paper.date ? longDate(paper.date) : '—'}</b></span>
        <span>Time allowed: <b>{duration(paper.durationMinutes) || '—'}</b></span>
        <span>Set: <b>{questionPaper.setLabel}</b></span>
      </div>
      <div className="flex items-end gap-4 pt-4 text-[13px]">
        <span className="flex flex-1 items-end gap-1">Name:<span className="flex-1 border-b border-black" /></span>
        <span className="flex w-[42mm] items-end gap-1">Roll No.:<span className="flex-1 border-b border-black" /></span>
        <span className="flex w-[36mm] items-end gap-1">Section:<span className="flex-1 border-b border-black" /></span>
        <span className="flex h-[9mm] w-[34mm] items-center justify-end gap-1 border-[1.5px] border-black px-1.5 text-[11px]">Marks <span className="text-[13px] font-semibold">/ {paper.totalMarks}</span></span>
      </div>
      {questionPaper.instructions && <p dir="auto" className="whitespace-pre-line pt-2 italic" style={{ fontSize: size === 'normal' ? 12 : 14 }}><RichText text={instructionsOf(questionPaper.instructions)} /></p>}
    </div>
  )
}

// One copy per serial number (null = a check copy without number). `bothSides`: an empty page is
// added to a copy with an odd number of pages, so the next copy starts on a new sheet of paper.
export function AnswerPaperPages({ data, layout, serials, bothSides = false }) {
  const { paper } = data
  const count = layout.pages.length
  // (the pages are brothers, not wrapped per copy: each `.fee-page` but the last ends its sheet)
  return serials.map((serial, c) => (
    <Fragment key={serial ?? c}>
      {layout.pages.map((pieces, i) => (
        <div key={i} className="fee-page overflow-hidden bg-white text-black" style={{ width: `${PAGE_W}mm`, height: `${PAGE_H}mm`, fontSize: FONT[layout.size], lineHeight: 1.4 }}>
          <div className="flex items-start justify-between" style={{ height: `${STRIP_H}mm` }}>
            <div className="pt-[2mm] text-[11px] leading-tight">
              <p className="font-mono text-[20px] font-bold leading-none">{serial ? `Serial No. ${serial}` : 'Check copy (no serial number)'}</p>
              <p className="pt-1.5"><RichText text={classNameText(paper.className)} ordinal /> · {paper.subject} · Page <b>{i + 1} of {count}</b></p>
            </div>
            {serial && <div style={{ width: '18mm', height: '18mm' }}><QrSvg text={pageCodeText(serial, i + 1, count)} /></div>}
          </div>
          {pieces.map((p) => <div key={p.key} style={{ display: 'flow-root' }}>{p.node}</div>)}
        </div>
      ))}
      {bothSides && count % 2 === 1 && c < serials.length - 1 && <div className="fee-page" style={{ width: `${PAGE_W}mm`, height: `${PAGE_H}mm` }} />}
    </Fragment>
  ))
}
