import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { Head, Question, SpaceRow } from '../components/AnswerPaperPrint'
import { BODY_H, FONT, MM, PAGE_W } from './answerPaperSize'
import { spaceOf, textSizeOf } from './answerSpace'
import { OBJECTIVE } from './contentFormat'
import { paperBlocks } from './paperBlocks'

// Cuts a question paper answered on the paper (step 74) into A4 pages. The browser's printer cannot
// do it: every page needs its strip (serial number + code) and the number of pages must be known
// (the upload checks it). The paper becomes small pieces, measured once at the printed width and
// packed on the pages in order.

const TICK = {
  mcq: 'Tick (✓) the correct answer.',
  true_false: 'Tick (✓) True or False.',
  fill_blank: 'Fill in the blanks.',
  matching: 'Draw a line to match the columns.',
}
const isObjective = (b) => b.questions.every((q) => OBJECTIVE.includes(q.type))

// The paper as small pieces in order: { key, node, keep (stays with the next piece), newPage }.
const piecesOf = (data, titleUrl) => {
  const { questionPaper: qp, paper } = data
  const size = textSizeOf(qp.textSize, paper.level)
  const blocks = paperBlocks(qp.sections)
  const separate = qp.layout === 'separate' && blocks.some(isObjective) && blocks.some((b) => !isObjective(b))
  const parts = separate
    ? [['Objective part', blocks.filter(isObjective)], ['Subjective part', blocks.filter((b) => !isObjective(b))]]
    : [[null, blocks]]
  const pieces = [{ key: 'head', node: <Head data={data} titleUrl={titleUrl} size={size} /> }]
  let n = 0
  parts.forEach(([label, list], pi) => {
    if (label) pieces.push({ key: `part-${pi}`, keep: true, newPage: pi > 0, node: <p className="pt-2 text-center font-bold uppercase">{label}</p> })
    for (const b of list) {
      n += 1
      pieces.push({
        key: b.key, keep: true,
        node: (
          <div className="flex items-baseline justify-between gap-3 pt-3">
            <p className="font-bold">Q.{n} {TICK[b.kind] ?? b.instruction}{b.note ? <span className="font-normal italic"> {b.note}</span> : null}</p>
            <p className="shrink-0 text-[12px] font-semibold">({b.marks} marks)</p>
          </div>
        ),
      })
      b.questions.forEach((q, qi) => {
        const space = spaceOf(q, paper)
        const isRows = ['lines', 'four', 'squares'].includes(space.kind)
        // the first rows stay with the question, the others may go over to the next page
        const first = isRows ? Math.min(space.rows, 2) : 0
        pieces.push({
          key: `${b.key}-${q.questionId}`,
          node: <Question q={q} no={qi} rows={first} kind={space.kind} size={size} boxCm={Math.min(space.rows, 24)} />,
        })
        for (let i = first; isRows && i < space.rows; i += 1) {
          pieces.push({ key: `${b.key}-${q.questionId}-${i}`, node: <div className="flex gap-2"><span className="w-[8mm] shrink-0" /><div className="min-w-0 flex-1"><SpaceRow kind={space.kind} size={size} /></div></div> })
        }
      })
    }
  })
  pieces.push({ key: 'end', node: <p className="pt-3 text-center text-[11px]">— End of paper —</p> })
  return { pieces, size }
}

const pictures = (el) => Promise.all([...el.querySelectorAll('img')].map((img) => (img.complete ? null : new Promise((r) => { img.onload = r; img.onerror = r }))))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

// Measures the pieces at the printed width and packs them: { pages: [[node, …], …], size }.
export async function layoutAnswerPaper(data, titleUrl) {
  const { pieces, size } = piecesOf(data, titleUrl)
  const host = document.createElement('div')
  host.style.cssText = `position:fixed;left:-99999px;top:0;width:${PAGE_W}mm;background:#fff;color:#000`
  document.body.appendChild(host)
  const root = createRoot(host)
  try {
    flushSync(() => root.render(
      <div className="text-black" style={{ fontSize: FONT[size], lineHeight: 1.4 }}>
        {pieces.map((p) => <div key={p.key} data-piece="" style={{ display: 'flow-root' }}>{p.node}</div>)}
      </div>,
    ))
    await Promise.race([Promise.all([pictures(host), document.fonts?.ready]), wait(8000)])
    await wait(30) // the fonts just loaded are laid out
    const heights = [...host.querySelectorAll('[data-piece]')].map((el) => el.getBoundingClientRect().height)
    const room = BODY_H * MM
    const pages = [[]]
    let used = 0
    for (let i = 0; i < pieces.length; i += 1) {
      // a heading goes over with the question after it
      let need = heights[i]
      for (let j = i; pieces[j].keep && j + 1 < pieces.length; j += 1) need += heights[j + 1]
      const page = pages[pages.length - 1]
      if (page.length && (pieces[i].newPage || used + need > room)) { pages.push([]); used = 0 }
      pages[pages.length - 1].push(pieces[i])
      used += heights[i]
    }
    return { pages, size }
  } finally {
    root.unmount()
    host.remove()
  }
}
