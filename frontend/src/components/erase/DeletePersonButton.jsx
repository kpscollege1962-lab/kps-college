import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Trash2 } from 'lucide-react'
import api from '@/lib/api'
import { handleApiCall } from '@/lib/apiUtils'
import ROLES from '@/constants/roles'
import { useRoleContext } from '@/modules/auth/hooks/useRoleContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'

const checkService = (kind, id) => handleApiCall(() => api.get(`/erase/${kind}/${id}`), 'Could not check')
const deleteService = (kind, id) => handleApiCall(() => api.delete(`/erase/${kind}/${id}`, { data: { confirm: 'DELETE' } }), 'Could not delete')

// Super Admin only: delete a student / staff member COMPLETELY (every record, files, the login).
// Shows what goes first; refused when the person has money in the cash book. kind = students | staff.
export default function DeletePersonButton({ kind, id, name, backTo }) {
  const { activeRole } = useRoleContext()
  const [open, setOpen] = useState(false)
  if (activeRole?.roleName !== ROLES.SUPER_ADMIN) return null
  return (
    <>
      <Button type="button" size="sm" variant="outline" className="ml-auto border-destructive/50 text-destructive hover:bg-destructive/10" onClick={() => setOpen(true)}>
        <Trash2 className="mr-1 size-4" />Delete completely
      </Button>
      {open && <DeleteDialog kind={kind} id={id} name={name} backTo={backTo} onClose={() => setOpen(false)} />}
    </>
  )
}

function DeleteDialog({ kind, id, name, backTo, onClose }) {
  const navigate = useNavigate()
  const q = useFeeQuery(`erase|${kind}|${id}`, () => checkService(kind, id))
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const d = q.data
  const total = (d?.rows ?? []).reduce((s, r) => s + r.count, 0)
  const go = async () => {
    setBusy(true)
    const r = await deleteService(kind, id)
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success(`${name} deleted completely (${(r.data?.rows ?? []).reduce((s, x) => s + x.count, 0)} records${r.data?.files ? `, ${r.data.files} file(s)` : ''})`)
    onClose()
    navigate(backTo, { replace: true })
  }
  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Delete {name} completely?</DialogTitle>
          <DialogDescription>Everything about this {kind === 'students' ? 'student' : 'staff member'} is deleted for ever: it cannot be undone or restored.</DialogDescription>
        </DialogHeader>
        {q.loading && <Skeleton className="h-32 w-full" />}
        {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
        {d && !d.canDelete && (
          <Alert variant="destructive">
            <AlertDescription>
              <p className="font-semibold">This person cannot be deleted: there is money in the cash book.</p>
              <ul className="mt-1 list-disc pl-5">{d.blocked.map((b) => <li key={b}>{b}</li>)}</ul>
              <p className="mt-1">Money is never deleted, so the cash book and Profit &amp; loss stay right. Mark the student as left / the staff member as inactive instead.</p>
            </AlertDescription>
          </Alert>
        )}
        {d?.canDelete && (
          <div className="space-y-3 text-sm">
            <div className="rounded-lg border border-border">
              <p className="border-b border-border px-3 py-1.5 font-medium">What will be deleted ({total.toLocaleString()} records)</p>
              <ul className="max-h-56 overflow-y-auto px-3 py-1.5">
                {d.rows.map((r) => <li key={r.table} className="flex justify-between py-0.5"><span>{r.label}</span><b>{r.count.toLocaleString()}</b></li>)}
              </ul>
            </div>
            {d.account?.kept && <p className="text-xs text-muted-foreground">The login account is kept: {d.account.why}.</p>}
            <label className="block space-y-1">
              <span className="text-xs">Type <b>DELETE</b> to confirm</span>
              <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus />
            </label>
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          {d?.canDelete && (
            <Button type="button" variant="destructive" disabled={busy || typed.trim().toUpperCase() !== 'DELETE'} onClick={go}>
              {busy ? 'Deleting…' : 'Delete for ever'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
