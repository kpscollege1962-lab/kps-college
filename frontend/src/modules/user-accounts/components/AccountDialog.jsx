import { useState } from 'react'
import { toast } from 'sonner'
import { Copy, X } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import ProfilePhoto from '@/components/photo/ProfilePhoto'
import {
  roleOptionsService, setUsernameService, resetPasswordService, addRoleService, removeRoleService,
  saveAccountPhotoService, removeAccountPhotoService,
} from '../services/userAccounts.service'

const NOT_REMOVABLE = ['STUDENT', 'GUARDIAN', 'SUPER_ADMIN', 'SCHOOL_ADMIN']

// Users' profile → click an account. Everyone allowed to see the list sees the login details;
// Super Admin (canChange) also changes the username, sets a new password (shown once, passwords
// are stored encrypted and can never be read back) and gives / removes campus roles.
export default function AccountDialog({ account, onClose, onChanged, canChange }) {
  const u = account
  const opts = useFeeQuery(u && canChange ? 'user-role-options' : null, () => roleOptionsService())
  const roles = opts.data?.roles ?? []
  const campuses = opts.data?.campuses ?? []
  const [username, setUsername] = useState(u?.username ?? '')
  const [usernameFor, setUsernameFor] = useState(u)
  if (usernameFor !== u) { setUsernameFor(u); setUsername(u?.username ?? ''); }
  const [password, setPassword] = useState('')
  const [shown, setShown] = useState(null) // the new password, shown once
  const [shownFor, setShownFor] = useState(u?.id)
  if (shownFor !== u?.id) { setShownFor(u?.id); setShown(null); setPassword('') }
  const [newRole, setNewRole] = useState({ role: 'TEACHER', campusId: '' })
  const [busy, setBusy] = useState(null)

  if (!u) return null
  const run = async (key, fn, ok) => {
    setBusy(key)
    const r = await fn()
    setBusy(null)
    if (!r.success) { toast.error(r.message); return null }
    if (ok) toast.success(ok)
    onChanged?.()
    return r
  }
  const saveUsername = () => run('username', () => setUsernameService(u.id, username.trim()), 'Username changed')
  const reset = async (mode) => {
    const r = await run(mode, () => resetPasswordService(u.id, mode === 'dob' ? { mode } : { mode, password }), null)
    if (r) { setShown(r.data.password); setPassword('') }
  }
  const campusId = newRole.campusId || String(campuses[0]?.id ?? '')
  const add = () => run('add', () => addRoleService(u.id, { role: newRole.role, campusId: Number(campusId) }), 'Role given')
  const remove = (r) => run(`rm${r.assignmentId}`, () => removeRoleService(u.id, r.assignmentId), 'Role removed')
  const copy = (text) => navigator.clipboard?.writeText(text).then(() => toast.success('Copied'))

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader className="flex-row items-center gap-3 space-y-0 text-left">
          <ProfilePhoto
            url={u.photo}
            name={u.name || u.username}
            canEdit={canChange}
            onSave={(file) => saveAccountPhotoService(u.id, file)}
            onRemove={() => removeAccountPhotoService(u.id)}
            onChanged={onChanged}
            className="h-14 w-11"
          />
          <div className="min-w-0 space-y-1">
            <DialogTitle>{u.name || u.username}</DialogTitle>
            <DialogDescription>
              {u.person?.kind === 'staff' && 'Staff account'}
              {u.person?.kind === 'student' && `Student account · GR ${u.person.grNo}`}
              {!u.person && 'Office account'}
              {' · '}{u.isActive ? 'active' : 'switched off'}
              {canChange && <span className="block text-xs">Click the photo to add or change it.</span>}
            </DialogDescription>
          </div>
        </DialogHeader>

        {/* Login */}
        <section className="space-y-2 rounded-xl border border-border p-3">
          <p className="text-sm font-semibold">Sign-in details</p>
          <div className="grid grid-cols-[6rem_1fr] gap-y-1 text-sm">
            <span className="text-muted-foreground">Username</span>
            <span className="font-mono">{u.username}</span>
            {u.email && <><span className="text-muted-foreground">Email</span><span>{u.email}</span></>}
            <span className="text-muted-foreground">Password</span>
            <span className="text-muted-foreground">Kept encrypted: it cannot be shown, only replaced{canChange ? ' below' : ' by Super Admin'}.</span>
          </div>
          {canChange && (
            <div className="flex items-end gap-2 pt-1">
              <div className="flex-1 space-y-1">
                <Label htmlFor="un" className="text-xs">Change username</Label>
                <Input id="un" className="h-8" value={username} maxLength={50} onChange={(e) => setUsername(e.target.value)} />
              </div>
              <Button size="sm" variant="outline" disabled={busy === 'username' || username.trim() === u.username || username.trim().length < 3} onClick={saveUsername}>Save</Button>
            </div>
          )}
        </section>

        {/* Password reset */}
        {canChange && (
          <section className="space-y-2 rounded-xl border border-border p-3">
            <p className="text-sm font-semibold">Reset password</p>
            {shown ? (
              <div className="space-y-1 rounded-lg bg-emerald-50 p-2 text-sm dark:bg-emerald-950/40">
                <p>New password for <b className="font-mono">{u.username}</b>:</p>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-background px-2 py-0.5 font-mono text-base">{shown}</span>
                  <Button size="icon-sm" variant="ghost" onClick={() => copy(shown)}><Copy className="size-3.5" /></Button>
                </div>
                <p className="text-xs text-muted-foreground">Give it to the person now: it is not shown again. They can change it in Settings.</p>
              </div>
            ) : (
              <>
                <div className="flex items-end gap-2">
                  <div className="flex-1 space-y-1">
                    <Label htmlFor="pw" className="text-xs">New password (at least 8 characters)</Label>
                    <Input id="pw" className="h-8" type="text" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />
                  </div>
                  <Button size="sm" disabled={busy === 'set' || password.length < 8} onClick={() => reset('set')}>Set password</Button>
                </div>
                {u.person?.hasDob && (
                  <Button size="sm" variant="outline" disabled={busy === 'dob'} onClick={() => reset('dob')}>
                    Reset to date of birth (DDMMYYYY, the first sign-in password)
                  </Button>
                )}
              </>
            )}
          </section>
        )}

        {/* Roles */}
        <section className="space-y-2 rounded-xl border border-border p-3">
          <p className="text-sm font-semibold">Roles</p>
          <div className="flex flex-wrap gap-1.5">
            {u.roles.map((r, i) => (
              <span key={r.assignmentId ?? `g${i}`} className="flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs">
                {r.label}{r.campusName ? ` · ${r.campusName}` : ''}
                {canChange && r.assignmentId && !NOT_REMOVABLE.includes(r.role) && (
                  <button type="button" title="Remove this role" disabled={busy === `rm${r.assignmentId}`} onClick={() => remove(r)} className="text-muted-foreground hover:text-destructive">
                    <X className="size-3" />
                  </button>
                )}
              </span>
            ))}
            {!u.roles.length && <span className="text-xs text-muted-foreground">no role</span>}
          </div>
          {canChange && roles.length > 0 && (
            <div className="flex flex-wrap items-end gap-2 pt-1">
              <div className="space-y-1">
                <Label className="text-xs">Give role</Label>
                <Select value={newRole.role} onValueChange={(v) => setNewRole((x) => ({ ...x, role: v }))}>
                  <SelectTrigger className="h-8 w-40"><SelectValue>{(v) => roles.find((r) => r.value === v)?.label ?? v}</SelectValue></SelectTrigger>
                  <SelectContent>{roles.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">at campus</Label>
                <Select value={campusId} onValueChange={(v) => setNewRole((x) => ({ ...x, campusId: v }))}>
                  <SelectTrigger className="h-8 w-40"><SelectValue>{(v) => campuses.find((c) => String(c.id) === v)?.name ?? 'Campus'}</SelectValue></SelectTrigger>
                  <SelectContent>{campuses.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <Button size="sm" disabled={busy === 'add' || !campusId} onClick={add}>Give role</Button>
            </div>
          )}
          {canChange && (
            <p className="text-[11px] text-muted-foreground">
              Each role is a workspace of the SAME account (same username and password). With more than one role the person picks one on
              &ldquo;Select your workspace&rdquo; after signing in (e.g. &ldquo;Campus Admin · Male Campus&rdquo; opens the campus admin
              screens), and can change it any time from the role box at the top of the sidebar (Switch workspace). A new role shows the next time the app is opened.
            </p>
          )}
        </section>
      </DialogContent>
    </Dialog>
  )
}
