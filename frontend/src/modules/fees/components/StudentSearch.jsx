import { useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { classLabelText } from '@/modules/homework/utils/labels'
import RichText from '@/modules/homework/components/RichText'
import { useFeeQuery } from '../hooks/useFeeQuery'
import { searchFeeStudentsService } from '../services/feeOffice.service'
import { rupees } from '../utils/feeFormat'

// Type a name or GR no; pick a student. Shows what each one owes. allCampuses: both campuses
// (joining a brother / sister of the other campus); those rows name their campus.
export default function StudentSearch({ campusId, sessionId, onPick, selectedId, autoFocus = false, compact = false, allCampuses = false }) {
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  useEffect(() => {
    const id = setTimeout(() => setQuery(text.trim()), 250)
    return () => clearTimeout(id)
  }, [text])

  const key = query ? `${campusId}|${sessionId}|${query}|${allCampuses}` : null
  const { data, loading } = useFeeQuery(key, () => searchFeeStudentsService(campusId, { sessionId, q: query, ...(allCampuses ? { allCampuses: true } : {}) }))
  const students = data?.students ?? []
  // promoted out of this session: only named, with where they are now
  const moved = data?.moved ?? []

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Search student by name or GR no"
          className="pl-8"
          autoFocus={autoFocus}
        />
      </div>
      {query && (
        <div className={cn('overflow-y-auto rounded-xl border border-border', compact ? 'max-h-56' : 'max-h-[60vh]')}>
          {loading && <p className="px-3 py-2 text-xs text-muted-foreground">Searching…</p>}
          {!loading && students.length === 0 && moved.length === 0 && <p className="px-3 py-2 text-xs text-muted-foreground">No student found.</p>}
          {students.map((s) => (
            <button
              key={s.enrollmentId}
              type="button"
              onClick={() => { onPick(s); if (compact) { setText(''); setQuery('') } }}
              className={cn(
                'flex w-full items-center gap-3 border-b border-border px-3 py-2 text-left last:border-b-0 hover:bg-accent/40',
                selectedId === s.enrollmentId && 'bg-accent/60',
              )}
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{s.student.fullName}</p>
                <p className="truncate text-[11px] text-muted-foreground">
                  <span className="font-mono">{s.student.grNo}</span> · <RichText text={classLabelText(s.class.className, s.class.sectionName)} ordinal />
                  {s.status !== 'active' && ` · ${s.status}`}
                  {s.otherCampus && <span className="ml-1 rounded bg-sky-100 px-1 font-medium text-sky-800 dark:bg-sky-950 dark:text-sky-300">{s.campusName}</span>}
                </p>
              </div>
              <span className={cn('shrink-0 text-xs font-semibold', s.balance > 0 ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground')}>
                {s.balance > 0 ? rupees(s.balance) : 'Clear'}
              </span>
            </button>
          ))}
          {!loading && moved.map((m) => (
            <div key={`moved-${m.student.id}`} className="border-b border-border bg-muted/40 px-3 py-2 text-muted-foreground last:border-b-0">
              <p className="truncate text-sm">{m.student.fullName} <span className="font-mono text-[11px]">{m.student.grNo}</span></p>
              <p className="text-[11px]">
                Now in <RichText text={classLabelText(m.now.className, m.now.sectionName)} ordinal />, session {m.now.sessionName}{m.now.campusId !== campusId ? `, ${m.now.campusName}` : ''}: switch the session to {m.now.sessionName}.
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
