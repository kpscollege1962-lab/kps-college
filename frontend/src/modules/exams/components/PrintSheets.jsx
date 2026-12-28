import RichText from '@/modules/homework/components/RichText'
import { classLabelText, classNameText } from '@/modules/homework/utils/labels'
import { cellText, dateRange, longDate, marksText, ordinal, orderGazetteRows, shortDate, shortSubjects, timeRange } from '../utils/examFormat'
import { attendanceText, examsOfCard } from '@/modules/cards/utils/printoutData'
import { QrSvg } from '@/modules/cards/components/CardSide'
import { verifyUrl } from '@/modules/cards/utils/fields'
import { dmcCode, signatureByTitle, stampByTitle } from '@/modules/signatures/utils/signing'

// Printed exam papers, all on the campus letterhead (titleUrl). Each `.fee-page` is one printed
// page (see usePrintJob in fees/components/FeePrint.jsx).

const cellB = 'border border-black px-1.5 py-1'
const PORTRAIT = { width: '194mm' }
const LANDSCAPE = { width: '281mm' }

function Letterhead({ titleUrl, campusName }) {
  if (titleUrl) return <img src={titleUrl} alt="" className="mb-2 w-full object-contain" style={{ maxHeight: '30mm' }} />
  return <p className="mb-2 text-center text-xl font-bold uppercase">{campusName ?? ''}</p>
}

function Watermark({ url }) {
  if (!url) return null
  return <img src={url} alt="" className="pointer-events-none absolute left-1/2 top-1/2 w-2/3 -translate-x-1/2 -translate-y-1/2 opacity-[0.06]" />
}

// images: { [label]: signature picture } = digitally signed lines (step 52), drawn just above the line;
// stamps: { [label]: school stamp } = drawn at the left end of that signature, slightly over it (step 53)
const Signatures = ({ labels, images = {}, stamps = {}, lead = null }) => (
  <div className={`${Object.keys(stamps).length ? 'mt-20' : Object.keys(images).length ? 'mt-16' : 'mt-10'} flex items-end justify-between gap-6 text-xs`}>
    {lead}
    {labels.map((l) => (
      <div key={l} className="relative w-40 border-t border-black pt-1 text-center">
        {stamps[l] && <img src={stamps[l]} alt="" className="absolute bottom-[1mm] left-[-6mm] size-[22mm] -rotate-[8deg] object-contain opacity-90" />}
        {images[l] && <img src={images[l]} alt="" className="absolute bottom-full left-1/2 h-[13mm] max-w-[40mm] -translate-x-1/2 object-contain" />}
        {l}
      </div>
    ))}
  </div>
)

// ── Date sheet ───────────────────────────────────────────────────────────────
// Several classes: one row per (date, time), a column per class. One class: a simple list.
export function DateSheetPrint({ exam, classes, titleUrl }) {
  const one = classes.length === 1
  const slots = new Map()
  for (const c of classes) {
    for (const p of c.papers) {
      const key = `${p.date ?? '9999'}|${p.startTime ?? ''}`
      if (!slots.has(key)) slots.set(key, { date: p.date, startTime: p.startTime, durationMinutes: p.durationMinutes, byClass: new Map() })
      slots.get(key).byClass.set(c.id, p)
    }
  }
  const rows = [...slots.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, v]) => v)
  return (
    <div className="fee-page bg-white text-black" style={one ? PORTRAIT : LANDSCAPE}>
      <Letterhead titleUrl={titleUrl} />
      <h1 className="text-center text-lg font-bold uppercase">Date Sheet · {exam.name}</h1>
      <p className="mb-3 text-center text-sm">
        {one ? <><RichText text={classNameText(classes[0].name)} ordinal /> class · </> : null}{dateRange(exam.startDate, exam.endDate)}
      </p>
      {one ? (
        <table className="w-full border-collapse text-sm">
          <thead><tr>{['Date', 'Day', 'Subject', 'Time', 'Total marks'].map((h) => <th key={h} className={`${cellB} text-left`}>{h}</th>)}</tr></thead>
          <tbody>
            {classes[0].papers.map((p) => (
              <tr key={p.id}>
                <td className={cellB}>
                  {p.date ? new Date(`${p.date}T00:00`).toLocaleDateString('en-GB') : '—'}
                  {p.postponedFrom && <span className="block text-[10px] italic">Postponed (was {new Date(`${p.postponedFrom}T00:00`).toLocaleDateString('en-GB')})</span>}
                </td>
                <td className={cellB}>{p.date ? new Date(`${p.date}T00:00`).toLocaleDateString('en-GB', { weekday: 'long' }) : ''}</td>
                <td className={`${cellB} font-semibold`}>{p.subject}{p.mode === 'oral' ? ' (Oral)' : ''}</td>
                <td className={cellB}>{timeRange(p.startTime, p.durationMinutes)}</td>
                <td className={cellB}>{p.totalMarks}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr>
              <th className={`${cellB} text-left`}>Date / Day</th>
              <th className={`${cellB} text-left`}>Time</th>
              {classes.map((c) => <th key={c.id} className={cellB}><RichText text={classNameText(c.name)} ordinal /></th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.date}-${r.startTime}`}>
                <td className={`${cellB} whitespace-nowrap font-semibold`}>{shortDate(r.date)}</td>
                <td className={`${cellB} whitespace-nowrap`}>{timeRange(r.startTime, r.durationMinutes)}</td>
                {classes.map((c) => {
                  const p = r.byClass.get(c.id)
                  return (
                    <td key={c.id} className={`${cellB} text-center`}>
                      {p?.subject ?? ''}
                      {p?.postponedFrom && <span className="block text-[9px] italic">postponed (was {new Date(`${p.postponedFrom}T00:00`).toLocaleDateString('en-GB')})</span>}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {exam.datesheetRules && (
        <div className="mt-3 text-xs">
          <p className="font-bold uppercase">Rules &amp; regulations</p>
          <ol className="list-decimal pl-5">{exam.datesheetRules.split('\n').filter((l) => l.trim()).map((l, i) => <li key={i} dir="auto">{l}</li>)}</ol>
        </div>
      )}
      <Signatures labels={['Controller of Examinations', 'Principal']} />
    </div>
  )
}

// ── Admit cards: two per A4 page, a dashed cut line between them ─────────────
export function AdmitCardsPrint({ exam, candidates, papersByClass, titleUrl }) {
  const pages = []
  for (let i = 0; i < candidates.length; i += 2) pages.push(candidates.slice(i, i + 2))
  return (
    <>
      {pages.map((pair, i) => (
        <div key={i} className="fee-page flex flex-col bg-white text-black" style={PORTRAIT}>
          {pair.map((c, j) => (
            <div key={c.enrollmentId}>
              {j > 0 && (
                <div className="flex h-[6mm] items-center gap-2 text-[9px] text-gray-500" aria-hidden>
                  <span className="flex-1 border-t border-dashed border-gray-400" />✂<span className="flex-1 border-t border-dashed border-gray-400" />
                </div>
              )}
              <AdmitCard exam={exam} c={c} papers={papersByClass.get(c.classGroupId) ?? []} titleUrl={titleUrl} />
            </div>
          ))}
        </div>
      ))}
    </>
  )
}

const INK = '#24275f' // KPS deep indigo (letterhead colour)

// one "label: value" of the card's details
function Detail({ label, children, wide, strong }) {
  return (
    <div className={`flex items-baseline gap-2 ${wide ? 'col-span-2' : ''}`}>
      <span className="w-[21mm] shrink-0 text-[10px] uppercase tracking-wide text-gray-600">{label}</span>
      <span className={`min-w-0 flex-1 border-b border-dotted border-gray-400 pb-px leading-tight ${strong ? 'font-bold' : 'font-medium'}`}>{children}</span>
    </div>
  )
}

function PaperTable({ papers }) {
  return (
    <table className="w-full border-collapse text-[10.5px]">
      <thead>
        <tr style={{ background: '#eceefa' }}>
          {['Date', 'Subject', 'Time'].map((h) => <th key={h} className={`${cellB} py-0.5 text-left font-semibold`}>{h}</th>)}
        </tr>
      </thead>
      <tbody>
        {papers.map((p) => (
          <tr key={p.id}>
            <td className={`${cellB} whitespace-nowrap py-0.5`}>{shortDate(p.date)}</td>
            <td className={`${cellB} py-0.5 font-medium`}>{p.subject}{p.mode === 'oral' ? ' (Oral)' : ''}</td>
            <td className={`${cellB} whitespace-nowrap py-0.5`}>{timeRange(p.startTime, p.durationMinutes)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// the exam's "Rules & regulations" (written once on the date sheet) as lines; own numbers dropped
const examRuleLines = (exam) => String(exam?.datesheetRules ?? '').split('\n')
  .map((l) => l.trim().replace(/^\d{1,2}\s*[.)-]\s*/, '')).filter(Boolean)

function AdmitRules({ rules, columns }) {
  return (
    <div className="rounded-[1mm] px-2 py-1" style={{ border: `0.6px solid ${INK}` }}>
      <p className="text-[10px] font-bold uppercase tracking-wide" style={{ color: INK }}>Rules &amp; regulations</p>
      <ol className={`list-decimal pl-4 text-[9.5px] leading-snug ${columns ? 'columns-2 gap-6' : ''}`}>
        {rules.map((l, i) => <li key={i} dir="auto" className="break-inside-avoid">{l}</li>)}
      </ol>
    </div>
  )
}

function AdmitCard({ exam, c, papers, titleUrl }) {
  // many papers: two tables side by side so none is cut off (the rules then go underneath)
  const split = papers.length > 7
  const half = Math.ceil(papers.length / 2)
  const rules = examRuleLines(exam)
  const dob = c.student.dateOfBirth ? new Date(`${c.student.dateOfBirth}T00:00`).toLocaleDateString('en-GB') : '—'
  return (
    <div className="rounded-[3mm] p-[1.2mm]" style={{ height: '136mm', border: `2.5px solid ${INK}` }}>
      <div className="flex h-full flex-col overflow-hidden rounded-[2mm] px-[4mm] py-[3mm]" style={{ border: `0.6px solid ${INK}` }}>
        {titleUrl ? <img src={titleUrl} alt="" className="mb-1 w-full object-contain" style={{ maxHeight: '18mm' }} /> : null}
        <div className="flex justify-center">
          <p className="rounded-full px-5 py-0.5 text-center text-[12px] font-bold uppercase tracking-[0.12em] text-white" style={{ background: INK }}>
            Admit Card · {exam.name}
          </p>
        </div>

        <div className="mt-2.5 flex gap-4 text-[12px]">
          <div className="grid flex-1 grid-cols-2 content-start gap-x-5 gap-y-2">
            <Detail label="Roll No." strong><span className="text-[15px]">{c.rollNo ?? '—'}</span></Detail>
            <Detail label="Class"><RichText text={classLabelText(c.className, c.sectionName)} ordinal /></Detail>
            <Detail label="Name" strong>{c.student.fullName}</Detail>
            <Detail label="GR No.">{c.student.grNo}</Detail>
            <Detail label="Father's name">{c.student.fatherName ?? ''}</Detail>
            <Detail label="Date of birth">{dob}</Detail>
            <Detail label="Address" wide>{c.student.address ?? '—'}</Detail>
            {c.seat?.label && <Detail label="Seat" wide strong>{c.seat.label}</Detail>}
          </div>
          <div className="flex h-[45mm] w-[35mm] shrink-0 items-center justify-center overflow-hidden rounded-[1mm] bg-white text-[10px] text-gray-500" style={{ border: `1px solid ${INK}` }}>
            {c.student.photoUrl ? <img src={c.student.photoUrl} alt="" className="h-full w-full object-cover" /> : 'Photo'}
          </div>
        </div>

        {split ? (
          <>
            <div className="mt-2.5 grid grid-cols-2 items-start gap-3">
              <PaperTable papers={papers.slice(0, half)} /><PaperTable papers={papers.slice(half)} />
            </div>
            {rules.length > 0 && <div className="mt-1.5"><AdmitRules rules={rules} columns={rules.length > 2} /></div>}
          </>
        ) : (
          <div className={`mt-2.5 ${rules.length ? 'grid grid-cols-[1fr_74mm] items-start gap-3' : ''}`}>
            <PaperTable papers={papers} />
            {rules.length > 0 && <AdmitRules rules={rules} />}
          </div>
        )}
        {/* the short admit card instructions on one line: the bigger photo and the rules take the room */}
        {exam.instructions && <p className="mt-1.5 text-[9.5px] italic leading-tight">{exam.instructions.split('\n').map((l) => l.trim()).filter(Boolean).join(' · ')}</p>}

        <div className="mt-auto flex justify-between pt-3 text-[10px]">
          <span className="w-36 border-t border-black pt-0.5 text-center">Controller of Examinations</span>
          <span className="w-36 border-t border-black pt-0.5 text-center">Principal</span>
        </div>
      </div>
    </div>
  )
}

// ── Award list (one paper, one section) ──────────────────────────────────────
export function AwardListPrint({ list, titleUrl }) {
  return (
    <div className="fee-page report-print bg-white text-black" style={PORTRAIT}>
      <Letterhead titleUrl={titleUrl} />
      <h1 className="text-center text-lg font-bold uppercase">Award List · {list.exam.name}</h1>
      <div className="my-2 grid grid-cols-2 gap-x-6 text-sm">
        <span>Class: <b><RichText text={classLabelText(list.paper.className, list.section.name)} ordinal /></b></span>
        <span>Subject: <b>{list.paper.subject}</b></span>
        <span>Total marks: <b>{list.paper.totalMarks}</b>{list.paper.split ? ` (Obj / Oral ${list.paper.objMarks} + Subj. ${list.paper.subjMarks})` : ''} · Pass marks: <b>{list.paper.passMarks}</b></span>
        <span>Paper date: <b>{list.paper.date ? longDate(list.paper.date) : '—'}</b></span>
        <span>Teacher: <b><RichText text={list.teachers.join(', ') || '—'} /></b></span>
        <span>Status: <b>{list.status === 'submitted' ? 'Submitted' : 'Draft'}</b></span>
      </div>
      <table className="w-full border-collapse text-sm">
        <thead><tr>{['S.No.', 'Roll No.', ...(list.paper.mode === 'oral' ? [] : ['Sheet no.']), 'Name', "Father's name", ...(list.paper.split ? ['Obj / Oral', 'Subj.', 'Total'] : ['Marks']), "Student's signature", 'Remarks'].map((h) => <th key={h} className={`${cellB} text-left`}>{h}</th>)}</tr></thead>
        <tbody>
          {list.students.map((s, i) => (
            <tr key={s.enrollmentId}>
              <td className={cellB}>{s.serialNo ?? i + 1}</td>
              <td className={cellB}>{s.rollNo ?? ''}</td>
              {list.paper.mode !== 'oral' && (
                <td className={cellB}>
                  {s.answerSheetNo ?? ''}
                  {s.extraSheetNos?.length > 0 && <span className="block text-[10px]">+ {s.extraSheetNos.map((n) => ((s.singleSheetNos ?? []).includes(n) ? `${n} (S)` : n)).join(', ')}</span>}
                </td>
              )}
              <td className={cellB}>{s.student.fullName}</td>
              <td className={cellB}>{s.student.fatherName ?? ''}</td>
              {list.paper.split && (
                <>
                  <td className={`${cellB} text-center`}>{s.attendance === 'present' && s.objMarks != null ? marksText(s.objMarks) : ''}</td>
                  <td className={`${cellB} text-center`}>{s.attendance === 'present' && s.subjMarks != null ? marksText(s.subjMarks) : ''}</td>
                </>
              )}
              <td className={`${cellB} text-center font-semibold`}>{s.attendance === 'present' ? marksText(s.marks) || '' : s.attendance === 'absent' ? 'Absent' : s.attendance === 'exempt' ? 'Exempt' : ''}</td>
              <td className={`${cellB} min-w-28`} />
              <td className={cellB}>{s.remarks ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Signatures labels={['Subject teacher', 'Controller of Examinations', 'Principal']} />
    </div>
  )
}

// ── Result sheet (gazette) of a class / section ──────────────────────────────
// The class result sheet (client, 28 Dec 2026): small print, short subject names (key under the
// table), the rows in the order shown on screen (`rows`, sorted there), no class position, the
// class total in the Total heading (each student: marks obtained), columns as wide as they need
// (name / father name take the space, marks stay narrow).
export function ResultSheetPrint({ exam, data, rows = data.rows, titleUrl, title }) {
  const short = shortSubjects(data.papers)
  const classTotal = data.papers.reduce((a, p) => a + (Number(p.totalMarks) || 0), 0)
  const c = 'border border-black px-1 py-0.5'
  const narrow = `${c} w-[1%] whitespace-nowrap text-center`
  return (
    <div className="fee-page report-print result-sheet-print bg-white text-black" style={LANDSCAPE}>
      <Letterhead titleUrl={titleUrl} />
      <h1 className="text-center text-lg font-bold uppercase">Result Sheet · {exam.name}</h1>
      <p className="rs-head mb-1.5 text-center text-sm"><RichText text={title} ordinal /></p>
      <table className="w-full table-auto border-collapse text-[8px] leading-tight">
        <thead>
          <tr>
            <th className={narrow}>#</th>
            <th className={narrow}>Roll</th>
            <th className={`${c} text-left`}>Name</th>
            <th className={`${c} text-left`}>Father&apos;s name</th>
            {data.papers.map((p) => <th key={p.id} className={narrow} title={p.subject}>{short[p.id]}<br /><span className="font-normal">{p.totalMarks}</span></th>)}
            <th className={narrow}>Total<br /><span className="font-normal">{marksText(classTotal)}</span></th>
            {['%', 'Grade', 'Sec. pos.', 'Result'].map((h) => <th key={h} className={narrow}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.enrollmentId}>
              <td className={narrow}>{i + 1}</td>
              <td className={narrow}>{r.rollNo ?? r.classNo ?? ''}</td>
              <td className={`${c} whitespace-nowrap`}>{r.student.fullName}</td>
              <td className={`${c} whitespace-nowrap`}>{r.student.fatherName ?? ''}</td>
              {r.subjects.map((x) => (
                <td key={x.paperId} className={`${narrow} ${x.passed === false ? 'font-bold underline' : ''}`}>{cellText(x)}</td>
              ))}
              <td className={`${narrow} font-semibold`}>{marksText(r.obtained)}{r.max !== classTotal ? <span className="font-normal">/{r.max}</span> : null}</td>
              <td className={narrow}>{r.result === 'pending' ? '' : r.percent}</td>
              <td className={narrow}>{r.grade ?? ''}</td>
              <td className={narrow}>{r.sectionPosition ? ordinal(r.sectionPosition) : ''}</td>
              <td className={`${narrow} font-semibold`}>{r.result === 'pass' ? 'Pass' : r.result === 'fail' ? 'Fail' : 'Pending'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1.5 text-[8px]">
        {data.papers.map((p) => `${short[p.id]} = ${p.subject}`).join(' · ')}
      </p>
      <p className="mt-0.5 text-[8px]">
        Students: {data.summary.students} · Passed: {data.summary.passed} · Failed: {data.summary.failed}
        {data.summary.pending ? ` · Pending: ${data.summary.pending}` : ''} · Pass %: {data.summary.passPercent ?? '—'}
        {' · '}{exam.passPolicy === 'aggregate' ? `Pass = total ${exam.passPercent}% or more (aggregate marks policy)` : 'Pass = every paper passed (single paper policy)'}
        {' · '}Underlined marks = failed paper · Abs = absent · Ex = exempt (total out of fewer marks)
      </p>
      <Signatures labels={['Form master', 'Controller of Examinations', 'Principal']} />
    </div>
  )
}

// ── DMC (Detailed Marks Certificate), one student per page ───────────────────
// signing (steps 52–54): what a student's DMC prints (or a function of the row: each section has its
// own form master); signed lines get the picture, an issued DMC its QR check
export function DmcPrint({ exam, rows, classInfo, titleUrl, watermarkUrl, sizesOf, sheetOf, signing = null }) {
  const signingOf = (r) => (typeof signing === 'function' ? signing(r) : signing)
  const WORD = { pass: 'PASSED', fail: 'FAILED', pending: 'PENDING' }
  const p2 = (n) => (n === null || n === undefined ? '' : Number(n).toFixed(2))
  const blank = (n) => (n ? marksText(n) : '')
  const day = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '—')
  const th = `${cellB} text-center text-[11px] font-semibold`
  const td = `${cellB} text-center`
  return (
    <>
      {rows.map((r) => {
        const sizes = sizesOf?.(r)
        const sheet = sheetOf?.(r) ?? null
        const card = examsOfCard(exam, r, sizes, sheet)
        const o = card.overall
        // Objective / Oral columns only when some paper has an objective / oral part
        const parts = r.subjects.some((x) => x.objTotal > 0)
        const part = (s, v, total) => {
          if (!total) return ''
          if (s.attendance === 'absent') return 'Abs'
          if (s.attendance === 'exempt') return '—'
          return v == null ? '' : marksText(v)
        }
        return (
        <div key={r.enrollmentId} className="fee-page relative bg-white text-black" style={PORTRAIT}>
          <Watermark url={watermarkUrl} />
          <Letterhead titleUrl={titleUrl} />
          <h1 className="text-center text-lg font-bold uppercase">Detailed Marks Certificate</h1>
          <p className="mb-2 text-center text-sm font-semibold">{exam.name}</p>
          <div className="mb-2 flex gap-3">
            <table className="w-full flex-1 border-collapse self-start text-[12px]">
              <tbody>
                <tr><td className={`${cellB} font-semibold`}>Class</td><td className={cellB}><RichText text={classLabelText(classInfo.name, r.sectionName)} ordinal /></td>
                  <td className={`${cellB} font-semibold`}>Name</td><td className={`${cellB} font-semibold`}>{r.student.fullName}</td></tr>
                <tr><td className={`${cellB} font-semibold`}>GR No.</td><td className={cellB}>{r.student.grNo}</td>
                  <td className={`${cellB} font-semibold`}>Son / daughter of</td><td className={cellB}>{r.student.fatherName ?? ''}</td></tr>
                <tr><td className={`${cellB} font-semibold`}>Roll No.</td><td className={cellB}>{r.rollNo ?? '—'}</td>
                  <td className={`${cellB} font-semibold`}>City / village</td><td className={cellB}>{r.student.address ?? ''}</td></tr>
                <tr><td className={`${cellB} font-semibold`}>Result / %</td><td className={`${cellB} font-semibold`}>{o.result === 'pending' ? 'PENDING' : `${WORD[o.result]}/${p2(o.percent)}%`}</td>
                  <td className={`${cellB} font-semibold`}>Obtained / Total</td><td className={cellB}>{marksText(o.obtained)} / {o.total}</td></tr>
              </tbody>
            </table>
            {r.student.photoUrl && <img src={r.student.photoUrl} alt="" className="h-[45mm] w-[35mm] shrink-0 border border-black bg-white object-cover" />}
          </div>

          <p className="mb-1 text-[12px] font-semibold">Detail of subject(s): {exam.name}</p>
          <table className="w-full border-collapse text-[12px]">
            <thead>
              {parts ? (
                <>
                  <tr><th rowSpan={2} className={th}>Sr.</th><th rowSpan={2} className={`${cellB} text-left text-[11px] font-semibold`}>Subject</th>
                    <th colSpan={2} className={th}>Total marks</th><th colSpan={2} className={th}>Obtained marks</th><th rowSpan={2} className={th}>Result %</th></tr>
                  <tr><th className={th}>Obj / Oral</th><th className={th}>Subj.</th><th className={th}>Obj / Oral</th><th className={th}>Subj.</th></tr>
                </>
              ) : (
                <tr>{['Sr.', 'Subject', 'Total marks', 'Obtained marks', 'Result %'].map((h, i) => <th key={h} className={i === 1 ? `${cellB} text-left text-[11px] font-semibold` : th}>{h}</th>)}</tr>
              )}
            </thead>
            <tbody>
              {r.subjects.map((s, i) => (
                <tr key={s.paperId}>
                  <td className={td}>{i + 1}</td>
                  <td className={cellB}>{s.subject}</td>
                  {parts ? (
                    <>
                      <td className={td}>{s.attendance === 'exempt' ? '—' : blank(s.objTotal)}</td>
                      <td className={td}>{s.attendance === 'exempt' ? '—' : blank(s.subjTotal)}</td>
                      <td className={td}>{part(s, s.objMarks, s.objTotal)}</td>
                      <td className={td}>{part(s, s.subjMarks, s.subjTotal)}</td>
                    </>
                  ) : (
                    <>
                      <td className={td}>{s.attendance === 'exempt' ? '—' : s.totalMarks}</td>
                      <td className={td}>{s.attendance === 'absent' ? 'Absent' : s.attendance === 'exempt' ? 'Exempt' : marksText(s.marks) || ''}</td>
                    </>
                  )}
                  <td className={td}>{s.attendance === 'absent' ? '0.00%' : s.attendance === 'exempt' ? '—' : s.percent == null ? '' : `${p2(s.percent)}%`}</td>
                </tr>
              ))}
              <tr className="bg-gray-200 font-bold">
                <td colSpan={2} className={td}>TOTAL</td>
                {parts ? (
                  <>
                    <td className={td}>{blank(r.objMax)}</td><td className={td}>{blank(r.subjMax)}</td>
                    <td className={td}>{r.objMax ? marksText(r.objObtained) : ''}</td><td className={td}>{r.subjMax ? marksText(r.subjObtained) : ''}</td>
                  </>
                ) : (
                  <><td className={td}>{r.max}</td><td className={td}>{marksText(r.obtained)}</td></>
                )}
                <td className={td}>{r.result === 'pending' ? '' : `${p2(r.percent)}%`}</td>
              </tr>
            </tbody>
          </table>

          <table className="mt-2 w-full border-collapse text-[11px]">
            <thead>
              <tr>{['Examination(s)', 'Total marks', 'Obtained marks', 'Percentage', 'Grade', 'Result', 'Class position', 'Section position', 'Class strength', 'Attendance']
                .map((h, i) => <th key={h} className={i === 0 ? `${cellB} text-left font-semibold` : `${cellB} text-center font-semibold`}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {card.exams.map((x) => (
                <tr key={x.examId}>
                  <td className={cellB}>{x.name}</td>
                  <td className={td}>{x.total ?? ''}</td>
                  <td className={td}>{marksText(x.obtained)}</td>
                  <td className={td}>{x.result === 'pending' ? '' : p2(x.percent)}</td>
                  <td className={td}>{x.grade ?? ''}</td>
                  <td className={td}>{WORD[x.result] ?? ''}</td>
                  <td className={td}>{x.classPosition ?? ''}</td>
                  <td className={td}>{x.sectionPosition ?? ''}</td>
                  <td className={td}>{x.classStrength ?? ''}</td>
                  <td className={td}>{attendanceText(x.attendance)}</td>
                </tr>
              ))}
              <tr className="bg-gray-200 font-bold">
                <td className={cellB}>Overall Result</td>
                <td className={td}>{o.total}</td>
                <td className={td}>{marksText(o.obtained)}</td>
                <td className={td}>{o.result === 'pending' ? '' : `${p2(o.percent)}%`}</td>
                <td className={td}>{o.grade ?? ''}</td>
                <td className={td}>{WORD[o.result] ?? ''}</td>
                <td className={td}>{o.classPosition ?? ''}</td>
                <td className={td}>{o.sectionPosition ?? ''}</td>
                <td className={td}>{o.classStrength ?? ''}</td>
                <td className={td}>{attendanceText(o.attendance)}</td>
              </tr>
            </tbody>
          </table>

          <div className="mt-3 grid grid-cols-[1fr_1fr] gap-3 text-[12px]">
            <div>
              <table className="w-full border-collapse">
                <tbody>
                  <tr><td className={`${cellB} font-semibold`}>Result declared on</td><td className={cellB}>{day(sheet?.declaredOn)}</td></tr>
                  <tr><td className={`${cellB} font-semibold`}>Date of issue</td><td className={cellB}>{day(new Date().toISOString())}</td></tr>
                </tbody>
              </table>
              {(sheet?.policy?.note ?? exam.overallPolicy?.note) && <p className="mt-1 text-[10px] italic">{sheet?.policy?.note ?? exam.overallPolicy?.note}</p>}
            </div>
            <div className="min-h-[16mm] border border-black p-2"><span className="font-semibold">Remarks: </span>{r.remarks ?? ''}</div>
          </div>
          <p className="mt-2 text-[10px]">Grades: {exam.gradeScale.map((g) => `${g.grade} ${g.min}%+`).join(' · ')}</p>
          <p className="text-[10px] text-gray-600">This result card is issued provisionally; errors, misprinting and omissions will be considered on application.</p>
          <Signatures labels={['Form master', 'Controller of Examinations', 'Principal']} images={signatureByTitle(signingOf(r))} stamps={stampByTitle(signingOf(r))}
            lead={dmcCode(signingOf(r), r.enrollmentId) && (
              <div className="flex w-[30mm] shrink-0 flex-col items-center text-center text-[8px] leading-tight text-gray-600">
                <div className="size-[18mm]"><QrSvg text={verifyUrl(dmcCode(signingOf(r), r.enrollmentId))} /></div>
                <span>Digitally signed · scan to check</span>
                <span className="font-mono font-semibold text-black">{dmcCode(signingOf(r), r.enrollmentId)}</span>
              </div>
            )} />
          <p className="mt-4 text-center text-[10px] text-gray-500">Parent&apos;s signature: ____________________</p>
        </div>
        )
      })}
    </>
  )
}

// ── Answer sheet cover pages: one per student (two per A4 page) ─────────────
// Stapled on the answer sheet: who wrote it, and a box for the examiner's marks.
export function AnswerSheetCoversPrint({ list, titleUrl }) {
  const pages = []
  for (let i = 0; i < list.students.length; i += 2) pages.push(list.students.slice(i, i + 2))
  return (
    <>
      {pages.map((pair, i) => (
        <div key={i} className="fee-page flex flex-col gap-[6mm] bg-white text-black" style={PORTRAIT}>
          {pair.map((s) => (
            <div key={s.enrollmentId} className="flex flex-col border-2 border-black p-[5mm]" style={{ height: '136mm' }}>
              {titleUrl ? <img src={titleUrl} alt="" className="mb-1 w-full object-contain" style={{ maxHeight: '20mm' }} /> : null}
              <p className="text-center text-base font-bold uppercase">Answer sheet · {list.exam.name}</p>
              <div className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                <span>Roll No.</span><b className="text-lg">{s.rollNo ?? '—'}</b>
                <span>Answer sheet no.</span><b>{s.answerSheetNo ?? '__________'}</b>
                <span>Name</span><b>{s.student.fullName}</b>
                <span>Father&apos;s name</span><span>{s.student.fatherName ?? ''}</span>
                <span>Class</span><span><RichText text={classLabelText(list.paper.className, list.section.name)} ordinal /></span>
                <span>Subject</span><b>{list.paper.subject}</b>
                <span>Date</span><span>{list.paper.date ? longDate(list.paper.date) : '—'}</span>
              </div>
              <table className="mt-4 w-2/3 border-collapse self-center text-sm">
                <thead><tr>{['Total marks', 'Pass marks', 'Marks obtained'].map((h) => <th key={h} className={`${cellB} text-center`}>{h}</th>)}</tr></thead>
                <tbody><tr><td className={`${cellB} h-12 text-center text-lg font-bold`}>{list.paper.totalMarks}</td><td className={`${cellB} text-center`}>{list.paper.passMarks}</td><td className={cellB} /></tr></tbody>
              </table>
              <p className="mt-3 text-xs">Write your answers on the sheets attached. Do not write your name inside.</p>
              <div className="mt-auto flex justify-between text-xs">
                <span className="w-40 border-t border-black pt-1 text-center">Invigilator</span>
                <span className="w-40 border-t border-black pt-1 text-center">Examiner</span>
              </div>
            </div>
          ))}
        </div>
      ))}
    </>
  )
}

// ── Result gazette: a summary page, then each class's merit list ────────────
export function GazettePrint({ data, titleUrl, serialBy = 'position' }) {
  const { exam, totals, classes } = data
  const res = (r) => (r.result === 'pass' ? 'Pass' : r.result === 'fail' ? 'Fail' : 'Pending')
  return (
    <>
      <div className="fee-page report-print bg-white text-black" style={LANDSCAPE}>
        <Letterhead titleUrl={titleUrl} />
        <h1 className="text-center text-xl font-bold uppercase">Result Gazette · {exam.name}</h1>
        <p className="mb-3 text-center text-sm">
          {totals.classes} classes · {totals.students} students · passed {totals.passed} · failed {totals.failed}
          {totals.pending ? ` · pending ${totals.pending}` : ''} · pass {totals.passPercent ?? '—'}%
        </p>
        <table className="w-full border-collapse text-xs">
          <thead><tr>{['Class', 'Students', 'Passed', 'Failed', 'Pass %', 'Average %', '1st', '2nd', '3rd'].map((h) => <th key={h} className={`${cellB} text-left`}>{h}</th>)}</tr></thead>
          <tbody>
            {classes.map((k) => (
              <tr key={k.classInfo.id}>
                <td className={`${cellB} font-semibold`}><RichText text={classNameText(k.classInfo.name)} ordinal /></td>
                <td className={cellB}>{k.summary.students}</td>
                <td className={cellB}>{k.summary.passed}</td>
                <td className={cellB}>{k.summary.failed}</td>
                <td className={cellB}>{k.summary.passPercent ?? '—'}</td>
                <td className={cellB}>{k.summary.average ?? '—'}</td>
                {[1, 2, 3].map((pos) => {
                  const t = k.summary.top.filter((x) => x.position === pos)
                  return <td key={pos} className={cellB}>{t.map((x) => `${x.name} (${x.percent}%)`).join(', ')}</td>
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-10 flex justify-between text-xs">
          <span className="w-40 border-t border-black pt-1 text-center">Controller of Examinations</span>
          <span className="w-40 border-t border-black pt-1 text-center">Principal</span>
        </div>
      </div>
      {classes.map((k) => (
        <div key={k.classInfo.id} className="fee-page report-print bg-white text-black" style={LANDSCAPE}>
          <h2 className="text-center text-base font-bold uppercase">{exam.name} · <RichText text={classNameText(k.classInfo.name)} ordinal /> class</h2>
          <p className="mb-2 text-center text-xs">
            Students {k.summary.students} · passed {k.summary.passed} · failed {k.summary.failed} · pass {k.summary.passPercent ?? '—'}% · average {k.summary.average ?? '—'}%
          </p>
          <table className="w-full border-collapse text-[11px]">
            <thead>
              <tr>
                {['S.No.', 'Pos.', 'Roll', ...(serialBy === 'grno' ? ['GR No.'] : []), 'Name', "Father's name", 'Sec.'].map((h) => <th key={h} className={`${cellB} text-left`}>{h}</th>)}
                {k.papers.map((p) => <th key={p.id} className={cellB}>{p.subject}<br /><span className="font-normal">({p.totalMarks})</span></th>)}
                {['Total', '%', 'Grade', 'Result'].map((h) => <th key={h} className={cellB}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {orderGazetteRows(k.rows, serialBy).map((r, i) => (
                <tr key={r.enrollmentId}>
                  <td className={`${cellB} text-center`}>{i + 1}</td>
                  <td className={`${cellB} text-center font-semibold`}>{r.classPosition ? ordinal(r.classPosition) : ''}</td>
                  <td className={cellB}>{r.rollNo ?? ''}</td>
                  {serialBy === 'grno' && <td className={cellB}>{r.student.grNo ?? ''}</td>}
                  <td className={cellB}>{r.student.fullName}</td>
                  <td className={cellB}>{r.student.fatherName ?? ''}</td>
                  <td className={cellB}>{r.sectionName ?? ''}</td>
                  {r.subjects.map((x) => <td key={x.paperId} className={`${cellB} text-center ${x.passed === false ? 'font-bold underline' : ''}`}>{cellText(x)}</td>)}
                  <td className={`${cellB} text-center`}>{marksText(r.obtained)}/{r.max}</td>
                  <td className={`${cellB} text-center`}>{r.result === 'pending' ? '' : r.percent}</td>
                  <td className={`${cellB} text-center`}>{r.grade ?? ''}</td>
                  <td className={`${cellB} text-center font-semibold`}>{res(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </>
  )
}
