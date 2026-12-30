import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { clock, fmtDate, ordinal } from '../utils/entryFormat'
import ReportTitle from '@/components/print/ReportTitle'

// Printed entry test papers on the campus letterhead: roll number slips (2 per page), the blank
// marks sheet of a class, and the merit list. `.fee-page` = one printed page (usePrintJob).

const PORTRAIT = { width: '194mm' }
const LANDSCAPE = { width: '281mm' }
const c = 'border border-black px-1.5 py-1'

function Letterhead({ titleUrl, max = '28mm' }) {
  return titleUrl ? <ReportTitle titleUrl={titleUrl} maxHeight={max} /> : null
}

export function RollSlipsPrint({ test, applicants, papersByClass, titleUrl }) {
  const pages = []
  for (let i = 0; i < applicants.length; i += 2) pages.push(applicants.slice(i, i + 2))
  return (
    <>
      {pages.map((pair, i) => (
        <div key={i} className="fee-page flex flex-col gap-[6mm] bg-white text-black" style={PORTRAIT}>
          {pair.map((a) => (
            <div key={a.id} className="border-2 border-black p-[4mm]" style={{ height: '132mm', overflow: 'hidden' }}>
              <Letterhead titleUrl={titleUrl} max="18mm" />
              <p className="text-center text-sm font-bold uppercase">Roll number slip · {test.name}</p>
              <div className="mt-2 flex gap-3 text-[12px]">
                <div className="grid flex-1 grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
                  <span>Roll No.</span><b className="text-base">{a.rollNo ?? '—'}</b>
                  <span>Form No.</span><span>{a.formNo}</span>
                  <span>Name</span><b>{a.fullName}</b>
                  <span>Father&apos;s name</span><span>{a.fatherName ?? ''}</span>
                  <span>Class applied for</span><span><RichText text={classNameText(a.className)} ordinal /></span>
                  <span>Test date</span><span>{fmtDate(test.testDate)}{test.startTime ? ` at ${clock(test.startTime)}` : ''}</span>
                  {test.venue && <><span>Venue</span><span>{test.venue}</span></>}
                </div>
                {a.photoUrl
                  ? <img src={a.photoUrl} alt="" className="h-[45mm] w-[35mm] shrink-0 border border-black object-cover" />
                  : <div className="flex h-[45mm] w-[35mm] shrink-0 items-center justify-center border border-black text-[10px] text-gray-500">Photo</div>}
              </div>
              {(papersByClass.get(a.classGroupId) ?? []).length > 0 && (
                <p className="mt-2 text-[11px]">Subjects: {(papersByClass.get(a.classGroupId) ?? []).map((p) => `${p.subject} (${p.totalMarks})`).join(', ')}</p>
              )}
              {test.instructions && <p className="mt-1 whitespace-pre-line text-[10px] leading-tight">{test.instructions}</p>}
              <div className="mt-4 flex justify-between text-[10px]">
                <span className="w-32 border-t border-black pt-0.5 text-center">Admissions office</span>
                <span className="w-32 border-t border-black pt-0.5 text-center">Principal</span>
              </div>
            </div>
          ))}
        </div>
      ))}
    </>
  )
}

export function MarksSheetPrint({ test, className, papers, rows, titleUrl }) {
  return (
    <div className="fee-page report-print bg-white text-black" style={PORTRAIT}>
      <Letterhead titleUrl={titleUrl} />
      <h1 className="text-center text-lg font-bold uppercase">Marks sheet · {test.name}</h1>
      <p className="mb-2 text-center text-sm">Class applied for: <b><RichText text={classNameText(className)} ordinal /></b> · {fmtDate(test.testDate)}</p>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr>
            {['Roll', 'Name', "Father's name"].map((h) => <th key={h} className={`${c} text-left`}>{h}</th>)}
            {papers.map((p) => <th key={p.id} className={c}>{p.subject} ({p.totalMarks})</th>)}
            <th className={c}>Total</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className={c}>{r.rollNo ?? ''}</td>
              <td className={c}>{r.fullName}</td>
              <td className={c}>{r.fatherName ?? ''}</td>
              {papers.map((p) => <td key={p.id} className={`${c} w-20`} />)}
              <td className={`${c} w-16`} />
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-10 flex justify-between text-xs">
        <span className="w-40 border-t border-black pt-1 text-center">Examiner</span>
        <span className="w-40 border-t border-black pt-1 text-center">Controller of Examinations</span>
      </div>
    </div>
  )
}

export function MeritListPrint({ test, classes, titleUrl }) {
  return (
    <>
      {classes.map((k) => (
        <div key={k.classInfo.id} className="fee-page report-print bg-white text-black" style={LANDSCAPE}>
          <Letterhead titleUrl={titleUrl} />
          <h1 className="text-center text-lg font-bold uppercase">Merit list · {test.name}</h1>
          <p className="mb-2 text-center text-sm">
            Class applied for: <b><RichText text={classNameText(k.classInfo.name)} ordinal /></b> · applicants {k.summary.applicants} · appeared {k.summary.appeared} · passed {k.summary.passed}
          </p>
          <table className="w-full border-collapse text-[11px]">
            <thead>
              <tr>
                {['Merit', 'Roll', 'Form', 'Name', "Father's name"].map((h) => <th key={h} className={`${c} text-left`}>{h}</th>)}
                {k.papers.map((p) => <th key={p.id} className={c}>{p.subject} ({p.totalMarks})</th>)}
                {['Total', '%', 'Result', 'Decision'].map((h) => <th key={h} className={c}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {k.rows.map((r) => (
                <tr key={r.id}>
                  <td className={`${c} text-center font-semibold`}>{r.position ? ordinal(r.position) : ''}</td>
                  <td className={c}>{r.rollNo ?? ''}</td>
                  <td className={c}>{r.formNo}</td>
                  <td className={c}>{r.fullName}</td>
                  <td className={c}>{r.fatherName ?? ''}</td>
                  {r.subjects.map((s) => <td key={s.paperId} className={`${c} text-center ${s.passed === false ? 'font-bold underline' : ''}`}>{r.result === 'absent' ? '' : s.marks ?? ''}</td>)}
                  <td className={`${c} text-center`}>{r.result === 'absent' ? '' : `${r.obtained}/${r.max}`}</td>
                  <td className={`${c} text-center`}>{r.percent ?? ''}</td>
                  <td className={`${c} text-center font-semibold`}>{{ pass: 'Pass', fail: 'Fail', absent: 'Absent', pending: '…' }[r.result]}</td>
                  <td className={`${c} text-center`}>{{ admitted: 'Admitted', waiting: 'Waiting', rejected: 'Not admitted', pending: '' }[r.decision]}</td>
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
