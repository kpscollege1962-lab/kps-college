import RichText from '@/modules/homework/components/RichText'
import MathText from '@/components/math/MathText'
import { classNameText } from '@/modules/homework/utils/labels'
import { OPTION_LETTERS, sectionTotal, shuffledRight } from '../utils/contentFormat'
import { duration, longDate, shortDate } from '../utils/examFormat'
import ReportTitle from '@/components/print/ReportTitle'

// Printed course articulation, question paper and answer key (campus letterhead). `.fee-page` =
// one printed page (usePrintJob).

const PORTRAIT = { width: '194mm' }
const cellB = 'border border-black px-1.5 py-1 align-top'

function Letterhead({ titleUrl }) {
  return titleUrl ? <ReportTitle titleUrl={titleUrl} maxHeight="28mm" /> : null
}

// ── Course articulation: one page per class ─────────────────────────────────
export function SyllabusPrint({ exam, classes, titleUrl }) {
  return (
    <>
      {classes.map((g) => (
        <div key={g.id} className="fee-page report-print bg-white text-black" style={PORTRAIT}>
          <Letterhead titleUrl={titleUrl} />
          <h1 className="text-center text-lg font-bold uppercase">Syllabus · {exam.name}</h1>
          <p className="mb-3 text-center text-sm font-semibold"><RichText text={classNameText(g.name)} ordinal /> class</p>
          <table className="w-full border-collapse text-sm">
            <thead><tr>{['Subject', 'Paper date', 'Syllabus'].map((h) => <th key={h} className={`${cellB} text-left`}>{h}</th>)}</tr></thead>
            <tbody>
              {g.papers.map((p) => (
                <tr key={p.paperId}>
                  <td className={`${cellB} w-32 font-semibold`}>{p.subject}</td>
                  <td className={`${cellB} w-28 whitespace-nowrap`}>{shortDate(p.date)}</td>
                  <td className={cellB}>
                    {p.syllabus ? (
                      <>
                        {p.syllabus.chapters.map((c) => <div key={c.id}>Ch. {c.number}: {c.title}</div>)}
                        {p.syllabus.details && <div dir="auto" className="mt-0.5 whitespace-pre-wrap text-xs"><RichText text={p.syllabus.details} /></div>}
                        {p.syllabus.status !== 'approved' && <div className="text-[10px] italic">(not approved yet)</div>}
                      </>
                    ) : <span className="text-xs italic">to be announced</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-10 flex justify-between text-xs">
            <span className="w-40 border-t border-black pt-1 text-center">Controller of Examinations</span>
            <span className="w-40 border-t border-black pt-1 text-center">Principal</span>
          </div>
        </div>
      ))}
    </>
  )
}

// ── Question paper (and its answer key) ──────────────────────────────────────
function PaperHeader({ data, titleUrl, answerKey, nameLines = false, part = null }) {
  const { exam, paper, questionPaper } = data
  return (
    <>
      <Letterhead titleUrl={titleUrl} />
      <h1 className="text-center text-base font-bold uppercase">{exam.name}{answerKey ? ' · Answer key' : ''}</h1>
      <div className="my-2 grid grid-cols-3 gap-x-4 border-y border-black py-1 text-[12px]">
        <span>Class: <b><RichText text={classNameText(paper.className)} ordinal /></b></span>
        <span>Subject: <b>{paper.subject}</b></span>
        <span>Total marks: <b>{paper.totalMarks}</b></span>
        <span>Date: <b>{paper.date ? longDate(paper.date) : '—'}</b></span>
        <span>Time allowed: <b>{duration(paper.durationMinutes) || '—'}</b></span>
        <span>Set: <b>{questionPaper.setLabel}</b></span>
      </div>
      {part && <p className="mb-1 text-center text-[12px] font-bold uppercase">{part}</p>}
      {!answerKey && nameLines && (
        <div className="mb-2 flex gap-6 text-[12px]">
          <span>Name: ______________________________</span>
          <span>Roll No.: ____________</span>
          <span>Section: ________</span>
        </div>
      )}
      {!answerKey && questionPaper.instructions && <p dir="auto" className="mb-2 whitespace-pre-line text-[12px] italic"><RichText text={questionPaper.instructions} /></p>}
    </>
  )
}

// The heading printed for each kind of question (instead of "Section A / B / C").
const TYPE_INSTRUCTION = {
  mcq: 'Choose the correct answer.',
  true_false: 'Write True or False.',
  fill_blank: 'Fill in the blanks.',
  matching: 'Match the columns.',
  short: 'Answer the following short questions.',
  long: 'Answer the following questions in detail.',
}
// Old default section texts are covered by the headings above, so they are not printed twice.
const DEFAULT_TEXTS = ['Answer the following questions briefly.', 'Answer the following questions in detail.', 'Encircle the correct answer.', 'Encircle the correct option.']
const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii', 'xiii', 'xiv', 'xv', 'xvi', 'xvii', 'xviii', 'xix', 'xx']

// The paper as questions Q.1, Q.2 …: each section is split by question kind (in the order they
// appear), and each part is headed by its instruction ("Fill in the blanks.", "Answer the
// following short questions." …) with its marks; the questions under it are (i), (ii) ….
const paperBlocks = (sections) => {
  const blocks = []
  for (const s of sections) {
    const kinds = []
    for (const q of s.questions) if (!kinds.includes(q.type)) kinds.push(q.type)
    for (const kind of kinds) {
      const questions = s.questions.filter((q) => q.type === kind)
      const own = s.instructions && !DEFAULT_TEXTS.includes(s.instructions.trim()) ? s.instructions.trim() : ''
      const attempt = kinds.length === 1 && s.attempt && s.attempt < questions.length ? s.attempt : null
      blocks.push({
        key: `${s.key}-${kind}`,
        instruction: TYPE_INSTRUCTION[kind] ?? s.title,
        note: [attempt ? `Attempt any ${attempt} of the ${questions.length}.` : '', own].filter(Boolean).join(' '),
        marks: kinds.length === 1 ? sectionTotal(s) : Math.round(questions.reduce((a, q) => a + (Number(q.marks) || 0), 0) * 100) / 100,
        questions,
      })
    }
  }
  return blocks
}

function PaperBlock({ b, no, answerKey }) {
  return (
        <div key={b.key} className="mt-3" style={{ breakInside: 'avoid-page' }}>
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-bold">Q.{no} {b.instruction}{b.note ? <span className="font-normal italic"> {b.note}</span> : null}</p>
            <p className="shrink-0 text-[12px] font-semibold">({b.marks} marks)</p>
          </div>
          <ol className="mt-1 space-y-1.5">
            {b.questions.map((q, qi) => (
              <li key={`${b.key}-${q.questionId}`} className="flex gap-2" style={{ breakInside: 'avoid' }}>
                <span className="w-8 shrink-0 text-right">({ROMAN[qi] ?? qi + 1})</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex gap-2">
                      <p dir="auto" className="flex-1 whitespace-pre-wrap"><MathText text={q.text} /></p>
                      <span className="shrink-0 text-[11px]">({q.marks})</span>
                    </div>
                    {q.imageUrl && <img src={q.imageUrl} alt="" className="my-1 max-h-[45mm]" />}
                    {q.type === 'mcq' && q.options && (
                      <div className="grid grid-cols-4 gap-x-3">
                        {q.options.map((o, i) => (
                          <span key={i} dir="auto" className={answerKey && q.correctOption === i ? 'rounded-full border-2 border-black px-1 font-bold' : ''}>
                            ({OPTION_LETTERS[i]}) <MathText text={o.text} />
                          </span>
                        ))}
                      </div>
                    )}
                    {q.type === 'true_false' && (
                      <p>
                        <span className={answerKey && q.correctOption === 0 ? 'rounded-full border-2 border-black px-1.5 font-bold' : ''}>True</span>
                        {' / '}
                        <span className={answerKey && q.correctOption === 1 ? 'rounded-full border-2 border-black px-1.5 font-bold' : ''}>False</span>
                      </p>
                    )}
                    {q.type === 'matching' && q.options && (
                      <div className="mt-1 grid grid-cols-2 gap-x-6">
                        <div><p className="font-semibold">Column A</p>{q.options.map((o, i) => <p key={i} dir="auto">{i + 1}. <MathText text={o.left} /></p>)}</div>
                        <div><p className="font-semibold">Column B</p>{shuffledRight(q).map((o, i) => <p key={i} dir="auto">({OPTION_LETTERS[i] ?? i + 1}) <MathText text={o.text} /></p>)}</div>
                        {answerKey && <p className="col-span-2 font-bold">Answer: {q.options.map((_, i) => `${i + 1}–${OPTION_LETTERS[shuffledRight(q).findIndex((x) => x.from === i)]}`).join(', ')}</p>}
                      </div>
                    )}
                    {answerKey && q.answer && !['mcq', 'true_false', 'matching'].includes(q.type) && (
                      <p dir="auto" className="whitespace-pre-wrap text-[12px]"><b>Answer: </b><MathText text={q.answer} /></p>
                    )}
                  </div>
              </li>
            ))}
          </ol>
        </div>
  )
}

export function QuestionPaperPrint({ data, titleUrl, answerKey = false }) {
  const blocks = paperBlocks(data.questionPaper.sections)
  // "separate": the objective part (MCQ, T/F, blanks, matching) on its own page(s) and the
  // subjective part on new page(s), each with Name / Roll No. lines (they are collected apart).
  // "together": one paper, no name lines needed.
  const separate = data.questionPaper.layout === 'separate' && !answerKey
  const isObjective = (b) => b.questions.every((q) => ['mcq', 'true_false', 'fill_blank', 'matching'].includes(q.type))
  const parts = separate
    ? [{ key: 'obj', label: 'Objective part', blocks: blocks.filter(isObjective) }, { key: 'subj', label: 'Subjective part', blocks: blocks.filter((b) => !isObjective(b)) }].filter((p) => p.blocks.length)
    : [{ key: 'all', label: null, blocks }]
  let n = 0
  return (
    <>
      {parts.map((p) => (
        <div key={p.key} className="fee-page bg-white text-[13px] text-black" style={PORTRAIT}>
          <PaperHeader data={data} titleUrl={titleUrl} answerKey={answerKey} nameLines={separate} part={separate ? p.label : null} />
          {p.blocks.map((b) => {
            n += 1
            return <PaperBlock key={b.key} b={b} no={n} answerKey={answerKey} />
          })}
          <p className="mt-6 text-center text-[11px]">— End of {separate ? p.label.toLowerCase() : 'paper'} —</p>
        </div>
      ))}
    </>
  )
}
