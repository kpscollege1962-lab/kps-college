import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { OPTION_LETTERS, sectionTotal } from '../utils/contentFormat'
import { duration, longDate, shortDate } from '../utils/examFormat'

// Printed course articulation, question paper and answer key (campus letterhead). `.fee-page` =
// one printed page (usePrintJob).

const PORTRAIT = { width: '194mm' }
const cellB = 'border border-black px-1.5 py-1 align-top'

function Letterhead({ titleUrl }) {
  return titleUrl ? <img src={titleUrl} alt="" className="mb-2 w-full object-contain" style={{ maxHeight: '28mm' }} /> : null
}

// ── Course articulation: one page per class ─────────────────────────────────
export function SyllabusPrint({ exam, classes, titleUrl }) {
  return (
    <>
      {classes.map((g) => (
        <div key={g.id} className="fee-page bg-white text-black" style={PORTRAIT}>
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
function PaperHeader({ data, titleUrl, answerKey }) {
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
      {!answerKey && (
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

export function QuestionPaperPrint({ data, titleUrl, answerKey = false }) {
  const sections = data.questionPaper.sections
  // running question numbers across sections
  const firstNo = sections.reduce((acc, s, i) => [...acc, i === 0 ? 1 : acc[i - 1] + sections[i - 1].questions.length], [])
  return (
    <div className="fee-page bg-white text-[13px] text-black" style={PORTRAIT}>
      <PaperHeader data={data} titleUrl={titleUrl} answerKey={answerKey} />
      {sections.map((s, si) => (
        <div key={s.key} className="mt-3">
          <div className="flex items-baseline justify-between border-b border-black">
            <p className="font-bold">{s.title}</p>
            <p className="text-[12px] font-semibold">({sectionTotal(s)} marks)</p>
          </div>
          {(s.instructions || s.attempt) && (
            <p className="mb-1 text-[12px] italic">
              {s.attempt && s.attempt < s.questions.length ? `Attempt any ${s.attempt} of the ${s.questions.length} questions. ` : ''}{s.instructions}
            </p>
          )}
          <ol className="space-y-1.5">
            {s.questions.map((q, qi) => {
              const n = firstNo[si] + qi
              return (
                <li key={`${s.key}-${q.questionId}`} className="flex gap-2" style={{ breakInside: 'avoid' }}>
                  <span className="w-6 shrink-0 text-right font-semibold">{n}.</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex gap-2">
                      <p dir="auto" className="flex-1 whitespace-pre-wrap"><RichText text={q.text} /></p>
                      <span className="shrink-0 text-[11px]">({q.marks})</span>
                    </div>
                    {q.imageUrl && <img src={q.imageUrl} alt="" className="my-1 max-h-[45mm]" />}
                    {q.type === 'mcq' && q.options && (
                      <div className="grid grid-cols-4 gap-x-3">
                        {q.options.map((o, i) => (
                          <span key={i} dir="auto" className={answerKey && q.correctOption === i ? 'font-bold underline' : ''}>
                            ({OPTION_LETTERS[i]}) <RichText text={o.text} />
                          </span>
                        ))}
                      </div>
                    )}
                    {q.type === 'true_false' && (
                      <p>{answerKey ? <b>{q.correctOption === 0 ? 'True' : 'False'}</b> : 'True / False'}</p>
                    )}
                    {answerKey && q.answer && q.type !== 'mcq' && q.type !== 'true_false' && (
                      <p dir="auto" className="whitespace-pre-wrap text-[12px]"><b>Answer: </b><RichText text={q.answer} /></p>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
        </div>
      ))}
      <p className="mt-6 text-center text-[11px]">— End of paper —</p>
    </div>
  )
}
