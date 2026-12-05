import RichText from '@/modules/homework/components/RichText'
import { classNameText, classLabelText } from '@/modules/homework/utils/labels'
import { shortDate } from '../utils/lectureFormat'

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
    <div className="fee-page text-[11px] text-black">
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
    <div className="fee-page text-[11px] text-black">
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
