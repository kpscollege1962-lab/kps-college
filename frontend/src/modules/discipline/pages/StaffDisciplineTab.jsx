import { useState } from 'react'
import { useOutletContext } from 'react-router'
import { useAbility } from '@casl/react'
import { Plus } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { useCampusScope } from '@/shells/portal/hooks/useCampusScope'
import RecordsList from '../components/RecordsList'
import RecordDialog from '../components/RecordDialog'
import { recordsService, deleteRecordService } from '../services/discipline.service'

// Staff's profile → Discipline: the staff member's disciplinary records at this campus.
export default function StaffDisciplineTab() {
  const { staff } = useOutletContext()
  const { campusId } = useCampusScope()
  const ability = useAbility(AbilityContext)
  const q = useFeeQuery(campusId ? `discipline-staff|${campusId}|${staff.id}` : null, () => recordsService(campusId, { kind: 'staff', staffId: staff.id }))
  const [adding, setAdding] = useState(false)
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <p className="text-sm text-muted-foreground">{q.data ? `${q.data.length} disciplinary record(s)` : ' '}</p>
        {ability.can('create', 'DisciplineRecord') && (
          <Button type="button" size="sm" className="ml-auto" onClick={() => setAdding(true)}><Plus className="mr-1 size-4" />Add a record</Button>
        )}
      </div>
      {q.loading && <Skeleton className="h-32 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {q.data && (
        <RecordsList records={q.data}
          onDelete={ability.can('delete', 'DisciplineRecord') ? async (r) => { const res = await deleteRecordService(campusId, r.id); if (res.success) q.reload(); return res } : null} />
      )}
      {adding && (
        <RecordDialog open campusId={campusId} kind="staff" person={{ kind: 'staff', id: staff.id, fullName: staff.full_name }}
          onClose={() => setAdding(false)} onSaved={() => { setAdding(false); q.reload() }} />
      )}
    </div>
  )
}
