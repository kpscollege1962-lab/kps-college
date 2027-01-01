import { useState } from 'react'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import PersonPhoto from '@/components/photo/PersonPhoto'
import { classLabelText, classNameText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { peopleService } from '../services/cards.service'
import { useSessionContext } from '@/shells/portal/hooks/useSessionContext'

// Choose one student / staff member (to see a design with real details). onPick({ type, id, name })
export default function PersonPicker({ open, onOpenChange, campusId, audience, onPick }) {
  const [type, setType] = useState(audience === 'staff' ? 'staff' : 'student')
  const [classId, setClassId] = useState('all')
  const [q, setQ] = useState('')
  const kind = audience === 'any' ? type : audience
  const { activeSession } = useSessionContext() // the sidebar session: whose students are listed
  const key = open ? `pick:${campusId}:${kind}:${classId}:${activeSession?.id ?? ''}` : null
  const list = useFeeQuery(key, () => peopleService(campusId, { type: kind, sessionId: activeSession?.id, classGroupId: kind === 'student' && classId !== 'all' ? classId : undefined }))
  const classes = list.data?.classes ?? []
  const needle = q.trim().toLowerCase()
  const rows = (list.data?.rows ?? []).filter((r) => !needle || [r.name, r.fatherName, r.code].some((v) => String(v ?? '').toLowerCase().includes(needle)))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>See it with a real person</DialogTitle>
          <DialogDescription>Only to look: nothing is issued.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          {audience === 'any' && (
            <Select value={type} onValueChange={setType}>
              <SelectTrigger className="h-8 w-28"><SelectValue>{(v) => (v === 'staff' ? 'Staff' : 'Students')}</SelectValue></SelectTrigger>
              <SelectContent><SelectItem value="student">Students</SelectItem><SelectItem value="staff">Staff</SelectItem></SelectContent>
            </Select>
          )}
          {kind === 'student' && (
            <Select value={classId} onValueChange={setClassId}>
              <SelectTrigger className="h-8 w-36"><SelectValue>{(v) => (v === 'all' ? 'All classes' : classNameText(classes.find((c) => String(c.id) === v)?.name))}</SelectValue></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All classes</SelectItem>
                {classes.map((c) => <SelectItem key={c.id} value={String(c.id)}>{classNameText(c.name)}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <div className="relative min-w-40 flex-1">
            <Search className="absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input className="h-8 pl-7" placeholder="Name, father, GR No" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
          </div>
        </div>
        <div className="max-h-[50vh] overflow-y-auto rounded-lg border">
          {list.loading ? (
            <div className="space-y-1 p-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-9" />)}</div>
          ) : list.error ? (
            <p className="p-3 text-sm text-destructive">{list.error}</p>
          ) : !rows.length ? (
            <p className="p-3 text-sm text-muted-foreground">Nobody found.</p>
          ) : rows.slice(0, 150).map((r) => (
            <button key={r.id} type="button" onClick={() => onPick({ type: kind, id: r.id, name: r.name })}
              className="flex w-full items-center gap-2 border-b px-2 py-1.5 text-left last:border-b-0 hover:bg-muted">
              <PersonPhoto url={r.photoUrl} name={r.name} className="size-8" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{r.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {[r.className && classLabelText(r.className, r.sectionName), r.code && (kind === 'student' ? `GR ${r.code}` : r.code), r.fatherName].filter(Boolean).join(' · ')}
                </span>
              </span>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
