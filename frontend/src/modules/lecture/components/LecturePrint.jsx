import RichText from '@/modules/homework/components/RichText'
import { classNameText, classLabelText } from '@/modules/homework/utils/labels'
import { shortDate } from '../utils/lectureFormat'
import { periodText } from '../utils/syllabusFormat'

const cell = 'border border-black px-1 py-0.5 align-top'

const Head = ({ titleUrl, campusName, title, caption }) => (
  <>
    {titleUrl ? <img src={titleUrl} alt="" className="mb-1 w-full object-contain" style={{ maxHeight: '22mm' }} /> : <p className="text-center text-base font-bold">{campusName}</p>}
    <p className="my-1 text-center text-sm font-bold">{title}</p>
    <p className="mb-2 text-center">{caption ? `${caption} · ` : ''}Printed {new Date().toLocaleDateString('en-GB')}</p>
  </>
)

// Course content coverage: every class + subject of the timetable, its teachers, uploads and lectures.
export function CoveragePrint({ rows, titleUrl, campusName, caption }) {
  return (
    <div className="fee-page report-print text-[11px] text-black">
      <Head titleUrl={titleUrl} campusName={campusName} title="COURSE CONTENT AND TEACHING RECORD" caption={caption} />
      <table className="w-full border-collapse">
        <thead>
          <tr>{['#', 'Class', 'Subject', 'Teacher(s)', 'Files', 'Chapters', 'Pages', 'Lectures', 'Last taught'].map((h) => <th key={h} className={`${cell} text-left`}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={`${r.classGroup.id}-${r.subject.id}`}>
              <td className={cell}>{i + 1}</td>
              <td className={cell}><RichText text={classNameText(r.classGroup.name)} ordinal /></td>
              <td className={cell}>{r.subject.name}</td>
              <td className={cell}>{r.teachers.map((t) => `${t.name} (${t.uploads})`).join(', ')}</td>
              <td className={`${cell} text-right`}>{r.materials || '—'}</td>
              <td className={`${cell} text-right`}>{r.chapters || ''}</td>
              <td className={`${cell} text-right`}>{r.pages || ''}</td>
              <td className={`${cell} text-right`}>{r.lectures.count || ''}</td>
              <td className={cell}>{r.lectures.last ? shortDate(r.lectures.last) : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// Lecture record (teaching diary) for a period.
export function LogPrint({ logs, titleUrl, campusName, caption }) {
  return (
    <div className="fee-page report-print text-[11px] text-black">
      <Head titleUrl={titleUrl} campusName={campusName} title="LECTURE RECORD" caption={caption} />
      <table className="w-full border-collapse">
        <thead>
          <tr>{['#', 'Date', 'Class', 'Subject', 'Teacher', 'Course / chapter', 'Pages', 'Topic', 'Notes'].map((h) => <th key={h} className={`${cell} text-left`}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {logs.map((l, i) => (
            <tr key={l.id}>
              <td className={cell}>{i + 1}</td>
              <td className={cell} style={{ whiteSpace: 'nowrap' }}>{shortDate(l.taughtOn)}</td>
              <td className={cell}><RichText text={classLabelText(l.classGroup?.name, l.section?.name)} ordinal /></td>
              <td className={cell}>{l.subject?.name}</td>
              <td className={cell}>{l.teacher?.name ?? ''}</td>
              <td className={cell}>{[l.material?.title, l.chapter ? `Ch. ${l.chapter.number}: ${l.chapter.title}` : null].filter(Boolean).join(' · ')}</td>
              <td className={cell}>{l.pages ?? ''}</td>
              <td className={cell}>{l.topic ?? ''}</td>
              <td className={cell}>{l.notes ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// Lecture → Syllabus: the yearly plan of one class (one table per subject).
export function SyllabusPrint({ className, rows, titleUrl, campusName, caption }) {
  return (
    <div className="fee-page report-print text-[11px] text-black">
      <Head titleUrl={titleUrl} campusName={campusName} title={<>SYLLABUS · <RichText text={classNameText(className)} ordinal /></>} caption={caption} />
      {rows.map((r) => (
        <div key={r.subject.id} className="mb-3" style={{ breakInside: 'avoid' }}>
          <p className="mb-0.5 text-[12px] font-bold uppercase">
            {r.subject.name}
            <span className="ml-2 text-[10px] font-normal normal-case">
              {r.teachers?.length ? `Teacher: ${r.teachers.map((t) => t.name).join(', ')}` : ''}
              {r.plan.status !== 'approved' ? ' · not approved yet' : ''}
            </span>
          </p>
          <table className="w-full border-collapse">
            <thead>
              <tr>{['#', 'Chapter / topic', 'Months', 'Done'].map((h) => <th key={h} className={`${cell} text-left`}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {r.plan.items.map((it, i) => (
                <tr key={it.id}>
                  <td className={cell} style={{ width: '6mm' }}>{i + 1}</td>
                  <td className={cell}>
                    <b>{it.title}</b>
                    {it.details ? <span className="block whitespace-pre-line text-[10px]">{it.details}</span> : null}
                  </td>
                  <td className={cell} style={{ width: '34mm', whiteSpace: 'nowrap' }}>{periodText(it.startDate, it.endDate)}</td>
                  <td className={cell} style={{ width: '22mm', whiteSpace: 'nowrap' }}>{it.doneOn ? shortDate(it.doneOn) : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  )
}
