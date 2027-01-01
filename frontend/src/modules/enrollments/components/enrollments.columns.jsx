import { ArrowLeftRight, LogOut, MoreHorizontal, RotateCcw, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Can } from '@/casl/AbilityProvider'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

const STATUS_CONFIG = {
  active:      { label: 'Active',      className: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 border-0' },
  transferred: { label: 'Transferred', className: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 border-0' },
  withdrawn:   { label: 'Left school',   className: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 border-0' },
  passed_out:  { label: 'Passed out',  className: 'bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400 border-0' },
  // moved on to the next session by Promotion: the record of this session (marks, DMCs, fees stay)
  completed:   { label: 'Session completed', className: 'bg-muted text-muted-foreground border-0' },
}

export function getEnrollmentColumns({ page, limit, onAction }) {
  return [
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
      id: 'class_no',
      header: 'Class No',
      accessorKey: 'class_no',
      size: 80,
      cell: ({ getValue }) => (
        <span className="font-mono text-xs bg-muted text-muted-foreground px-1.5 py-0.5 rounded">
          {getValue()}
        </span>
      ),
    },
    {
      id: 'student',
      header: 'Student',
      accessorFn: (row) => row.student?.full_name ?? '',
      cell: ({ row }) => {
        const student = row.original.student
        return student
          ? <p className="font-medium">{student.full_name}</p>
          : <p className="text-muted-foreground italic">—</p>
      },
    },
    {
      id: 'gr_no',
      header: 'GR No',
      accessorFn: (row) => row.student?.gr_no ?? '',
      cell: ({ getValue }) => (
        <span className="font-mono text-sm">{getValue() || '—'}</span>
      ),
    },
    {
      id: 'campus',
      header: 'Campus',
      accessorFn: (row) => row.campus?.name ?? '',
      cell: ({ getValue }) => (
        <span className="text-sm">{getValue() || '—'}</span>
      ),
    },
    {
      id: 'class',
      header: 'Class',
      accessorFn: (row) => row.classGroup?.name ?? '',
      cell: ({ getValue }) => (
        <span className="text-sm">{getValue() || '—'}</span>
      ),
    },
    {
      id: 'section',
      header: 'Section',
      accessorFn: (row) => row.section?.name ?? '',
      cell: ({ getValue }) => (
        <span className="text-sm">{getValue() || '—'}</span>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      accessorKey: 'status',
      cell: ({ row, getValue }) => {
        const status = getValue()
        const config = STATUS_CONFIG[status]
        const e = row.original
        if (!config) return <span className="text-muted-foreground text-sm">—</span>
        return (
          <div title={e.status_reason || undefined}>
            <Badge variant="outline" className={config.className}>{config.label}</Badge>
            {status !== 'active' && e.left_on && <p className="mt-0.5 text-[11px] text-muted-foreground">since {e.left_on}</p>}
            {e.certificate && (
              <Badge variant="outline" className="mt-0.5 border-0 bg-violet-100 text-[10px] text-violet-700 dark:bg-violet-900/30 dark:text-violet-300"
                title={`${e.certificate.code} · ${e.certificate.issuedOn}`}>
                {e.certificate.kind === 'slc' ? 'Took SLC' : 'Character certificate'}
              </Badge>
            )}
          </div>
        )
      },
    },
    {
      id: 'actions',
      header: '',
      enableSorting: false,
      size: 56,
      cell: ({ row }) => {
        const e = row.original
        return (
          <Can I="update" a="Enrollment">
            <DropdownMenu>
              <DropdownMenuTrigger className={buttonVariants({ size: 'icon-sm', variant: 'ghost' })} aria-label="Enrollment actions">
                <MoreHorizontal className="size-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                {e.status === 'active' ? (
                  <>
                    <DropdownMenuItem onClick={() => onAction('class', e)}><ArrowLeftRight className="mr-2 size-3.5" />Change class / section</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onAction('withdrawn', e)}><LogOut className="mr-2 size-3.5" />Left school</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onAction('transferred', e)}><LogOut className="mr-2 size-3.5" />Transferred</DropdownMenuItem>
                  </>
                ) : e.status !== 'completed' ? (
                  <DropdownMenuItem onClick={() => onAction('active', e)}><RotateCcw className="mr-2 size-3.5" />Set back to Active</DropdownMenuItem>
                ) : null}
                <Can I="delete" a="Enrollment">
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={() => onAction('delete', e)}><Trash2 className="mr-2 size-3.5" />Delete (wrong entry)</DropdownMenuItem>
                </Can>
              </DropdownMenuContent>
            </DropdownMenu>
          </Can>
        )
      },
    },
  ]
}
