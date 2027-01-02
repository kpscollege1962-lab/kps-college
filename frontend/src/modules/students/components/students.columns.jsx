import PersonPhoto from '@/components/photo/PersonPhoto'
import { Link } from 'react-router'
import { formatDate, formatDateNumeric } from '@/lib/dateUtils'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { REGISTER_LEVEL_LABELS } from '../constants/registerLevels'

const SHORT_REGISTER = { pre_primary: 'Pre-Primary', primary: 'Primary', middle: 'Middle', secondary: 'Secondary', higher_secondary: 'Higher Sec.' }
const muted = <span className="text-muted-foreground">—</span>

// view 'current': + Class column (class of that session, section, class no; promoted since = also
// where the student is now).
// view 'register': + the register's admission no / class of admission / entry date (one register
// chosen) or every register the student is in (all registers).
const extraColumns = (view, register, showCampus) => {
  if (view === 'current') {
    const campus = showCampus ? [{
      id: 'current_campus',
      header: 'Campus',
      enableSorting: false,
      cell: ({ row }) => row.original.current?.campusName ?? muted,
    }] : []
    return [...campus, {
      id: 'current_class',
      header: 'Class',
      enableSorting: false,
      cell: ({ row }) => {
        const c = row.original.current
        if (!c) return muted
        return (
          <div className="space-y-0.5">
            <p className="text-sm"><RichText text={classLabelText(c.className, c.sectionName)} ordinal /></p>
            {c.classNo != null && <p className="text-xs text-muted-foreground">Class no {c.classNo}</p>}
            {c.now && (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                Now in <RichText text={classLabelText(c.now.className, c.now.sectionName)} ordinal />, {c.now.sessionName}{c.now.campusId !== c.campusId ? ` (${c.now.campusName})` : ''}
              </p>
            )}
            {c.status === 'passed_out' && <p className="text-xs text-amber-700 dark:text-amber-400">Passed out</p>}
          </div>
        )
      },
    }]
  }
  if (register) {
    const entry = (row) => row.registerEntries?.find((e) => e.register_level === register)
    return [
      { id: 'reg_no', header: 'Admission No', enableSorting: false, cell: ({ row }) => <span className="font-mono text-sm">{entry(row.original)?.admission_no || '—'}</span> },
      { id: 'reg_class', header: 'Class of Admission', enableSorting: false, cell: ({ row }) => entry(row.original)?.class_of_admission || muted },
      { id: 'reg_date', header: 'Entry Date', enableSorting: false, cell: ({ row }) => formatDateNumeric(entry(row.original)?.entry_date) || muted },
    ]
  }
  return [{
    id: 'registers',
    header: 'Registers',
    enableSorting: false,
    cell: ({ row }) => {
      const list = row.original.registerEntries ?? []
      if (!list.length) return muted
      return (
        <div className="space-y-0.5 text-sm">
          {list.map((e) => <p key={e.id} title={REGISTER_LEVEL_LABELS[e.register_level]}>{SHORT_REGISTER[e.register_level]}: <span className="font-mono">{e.admission_no || '—'}</span></p>)}
        </div>
      )
    },
  }]
}


// showCampus: both campuses listed together (Super Admin / School Admin): + Campus column
// ownCampusId: a campus account; a student who is at the other campus now is listed without a link
// (the profile opens only for the campus the student is at)
export function getStudentColumns({ page, limit, view = 'current', register = '', showCampus = false, ownCampusId = null }) {
  const cols = [
    {
      id: 'index',
      header: '#',
      enableSorting: false,
      size: 48,
      cell: ({ row }) => (
        <span className="text-muted-foreground tabular-nums">
          {(page - 1) * limit + row.index + 1}
        </span>
      ),
    },
    {
      id: 'gr_no',
      header: 'GR No',
      accessorKey: 'gr_no',
      cell: ({ getValue }) => (
        <span className="font-mono text-sm">{getValue()}</span>
      ),
    },
    {
      id: 'name',
      header: 'Name',
      accessorKey: 'full_name',
      cell: ({ row }) => {
        const { id, full_name, photo_url, current } = row.original // already "Mr. NAME" / "Miss NAME" from the server
        if (ownCampusId && current?.now && current.now.campusId !== ownCampusId) {
          return (
            <span className="flex items-center gap-2 font-medium" title={`Now at ${current.now.campusName}`}>
              <PersonPhoto url={photo_url} name={full_name} className="size-8 text-[10px]" rounded="rounded-full" />
              {full_name}
            </span>
          )
        }
        return (
          <Link
            to={`/portal/students/${id}`}
            className="flex items-center gap-2 font-medium hover:underline"
          >
            <PersonPhoto url={photo_url} name={full_name} className="size-8 text-[10px]" rounded="rounded-full" />
            {full_name}
          </Link>
        )
      },
    },
    {
      id: 'dob',
      header: 'DOB',
      accessorKey: 'date_of_birth',
      cell: ({ getValue }) => {
        const val = getValue()
        const numeric = formatDateNumeric(val)
        const words = formatDate(val)
        if (!numeric) return <span className="text-muted-foreground">—</span>
        return (
          <div className="space-y-0.5">
            <p className="text-sm tabular-nums">{numeric}</p>
            <p className="text-xs text-muted-foreground">{words}</p>
          </div>
        )
      },
    },
    {
      id: 'father',
      header: 'Father Name',
      accessorFn: (row) => row.father_name ?? '',
      cell: ({ row }) => {
        const { father_name } = row.original
        if (!father_name) return <span className="text-muted-foreground">—</span>
        return <span className="text-sm">{father_name}</span> // the server already adds "Mr." 
      },
    },
    {
      id: 'father_occupation',
      header: 'Father Occupation',
      accessorFn: (row) => row.father_occupation ?? '',
      cell: ({ row }) => {
        const { father_occupation } = row.original
        if (!father_occupation) return <span className="text-muted-foreground">—</span>
        return <span className="text-sm">{father_occupation}</span>
      },
    },
    {
      id: 'address',
      header: 'Address',
      accessorKey: 'address',
      cell: ({ getValue }) => {
        const val = getValue()
        return val
          ? <span className="text-sm whitespace-normal break-words max-w-[200px] block">{val}</span>
          : <span className="text-muted-foreground">—</span>
      },
    },
    {
      id: 'contact',
      header: 'Contact',
      enableSorting: false,
      accessorFn: (row) => {
        const primary = row.contacts?.find(c => c.is_primary === 1) ?? row.contacts?.[0]
        return primary?.phone ?? ''
      },
      cell: ({ row }) => {
        const primary = row.original.contacts?.find(c => c.is_primary === 1)
          ?? row.original.contacts?.[0]
          ?? null
        if (!primary) return <span className="text-muted-foreground">—</span>
        return (
          <div className="space-y-0.5">
            <p className="text-sm">{primary.phone}</p>
            <p className="text-xs text-muted-foreground">{primary.label}</p>
          </div>
        )
      },
    },
  ]
  const at = cols.findIndex((c) => c.id === 'name') + 1
  cols.splice(at, 0, ...extraColumns(view, register, showCampus))
  return cols
}
