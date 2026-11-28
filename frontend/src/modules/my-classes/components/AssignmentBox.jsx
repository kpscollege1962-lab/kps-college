import { Inbox, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { parseLocalDate } from '@/lib/dateUtils'
import RichText from '@/modules/homework/components/RichText'
import WorkPair from './WorkPair'

const fmt = (d) =>
  parseLocalDate(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export default function AssignmentBox({ box, onEdit, onDelete, onHandIns }) {
  const homework = box.records.homework ?? []
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-2.5">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">
            {box.subjectName} (<RichText text={box.classLabel} ordinal />)
          </p>
          <p className="text-xs text-muted-foreground">
            Assigned {fmt(box.assignedDate)} · Due {fmt(box.dueDate)}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <Button size="icon-sm" variant="ghost" onClick={() => onEdit(box)} title="Edit">
            <Pencil className="size-3.5" />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            className="text-destructive hover:bg-destructive/10"
            onClick={() => onDelete(box)}
            title="Delete"
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      </div>

      <WorkPair classwork={box.records.classwork} homework={box.records.homework} />

      {/* Students hand in homework online (a photo / PDF of their work): open the class list. */}
      {onHandIns && homework.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-border bg-muted/30 px-4 py-1.5">
          {homework.map((record, i) => {
            const counts = record.handIns ?? { submitted: 0, checked: 0 }
            return (
              <Button key={record.id} type="button" size="xs" variant="ghost" onClick={() => onHandIns(record, box)}>
                <Inbox className="mr-1 size-3.5" />
                Hand-ins{homework.length > 1 ? ` (homework ${i + 1})` : ''}: {counts.submitted}
                {counts.submitted > 0 && <span className="text-muted-foreground">&nbsp;· {counts.checked} checked</span>}
              </Button>
            )
          })}
        </div>
      )}
    </div>
  )
}