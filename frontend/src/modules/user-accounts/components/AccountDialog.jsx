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
import AccountSignature from '@/modules/signatures/components/AccountSignature'
import {
  roleOptionsService, setUsernameService, resetPasswordService, addRoleService, removeRoleService, removeGlobalRoleService,
  saveAccountPhotoService, removeAccountPhotoService,
} from '../services/userAccounts.service'

const NOT_REMOVABLE = ['STUDENT', 'GUARDIAN', 'SUPER_ADMIN', 'SCHOOL_ADMIN']

// Users' profile → click an account. Everyone allowed to see the list sees the login details;
// Super Admin (canChange) also changes the username, sets a new password (shown once, passwords
// are stored encrypted and can never be read back) and gives / removes campus roles. School Admin
// does the same on every account except the admin accounts; only Super Admin gives / takes the
// School Admin role (the whole school, no campus).
const ALL = 'all'

// One chip per role and campus; the same role at EVERY campus is one chip ("Both campuses").
const roleChips = (roles, campuses, everyCampus) => {
  const chips = []
  const byRole = new Map()
  roles.forEach((r, i) => {
    if (!r.assignmentId || !r.campusId) {
      // School Admin (global): only Super Admin removes it (isSuper is checked where it is drawn)
      chips.push({ key: `g${i}`, label: r.label, campus: r.campusName ?? '', items: r.globalAssignmentId ? [r] : [],
        removable: r.role === 'SCHOOL_ADMIN' && Boolean(r.globalAssignmentId), global: true })
      return
    }
    if (!byRole.has(r.role)) byRole.set(r.role, [])
    byRole.get(r.role).push(r)
  })
  for (const items of byRole.values()) {
    const removable = !NOT_REMOVABLE.includes(items[0].role)
    const atAll = everyCampus && campuses.every((c) => items.some((r) => r.campusId === c.id))
    if (atAll) {
      chips.push({ key: `all-${items[0].role}`, label: items[0].label, campus: everyCampus, items, removable })
    } else {
      for (const r of items) chips.push({ key: String(r.assignmentId), label: r.label, campus: r.campusName ?? '', items: [r], removable })
    }
  }
  return chips
}

// scope = a campus id when a Campus Admin manages their own campus's accounts (server checks)
export default function AccountDialog({ account, onClose, onChanged, canChange, isSuper = false, scope = null }) {
  const u = account
  const opts = useFeeQuery(u && canChange ? `user-role-options|${scope ?? ''}` : null, () => roleOptionsService(scope))
  const globalRoles = opts.data?.globalRoles ?? []
  const roles = [...globalRoles, ...(opts.data?.roles ?? [])]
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
  const saveUsername = () => run('username', () => setUsernameService(u.id, username.trim(), scope), 'Username changed')
  const reset = async (mode) => {
    const r = await run(mode, () => resetPasswordService(u.id, mode === 'dob' ? { mode } : { mode, password }, scope), null)
    if (r) { setShown(r.data.password); setPassword('') }
  }
  const campusId = newRole.campusId || String(campuses[0]?.id ?? '')
  const everyCampus = campuses.length > 1 ? (campuses.length === 2 ? 'Both campuses' : 'All campuses') : null
  const isGlobal = globalRoles.some((r) => r.value === newRole.role)
  const isAdminAccount = u.roles.some((r) => !r.campusId && (r.role === 'SUPER_ADMIN' || r.role === 'SCHOOL_ADMIN'))
  const add = () => run('add', () => addRoleService(u.id, isGlobal ? { role: newRole.role } : campusId === ALL
    ? { role: newRole.role, allCampuses: true }
    : { role: newRole.role, campusId: Number(campusId) }, scope), 'Role given')
  // a chip can stand for the same role at every campus: take it away at each of them
  const remove = (chip) => run(`rm${chip.key}`, async () => {
    for (const r of chip.items) {
      const res = chip.global ? await removeGlobalRoleService(u.id, r.globalAssignmentId) : await removeRoleService(u.id, r.assignmentId, scope)
      if (!res.success) return res
    }
    return { success: true }
  }, 'Role removed')
  const chips = roleChips(u.roles, campuses, everyCampus)
  const copy = (text) => navigator.clipboard?.writeText(text).then(() => toast.success('Copied'))

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader className="flex-row items-center gap-3 space-y-0 text-left">
          <ProfilePhoto
            url={u.photo}
            name={u.name || u.username}
            canEdit={canChange}
            onSave={(file) => saveAccountPhotoService(u.id, file, scope)}
            onRemove={() => removeAccountPhotoService(u.id, scope)}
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
            {chips.map((chip) => (
              <span key={chip.key} className="flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs">
                {chip.label}{chip.campus ? ` · ${chip.campus}` : ''}
                {canChange && chip.removable && (!chip.global || isSuper) && (
                  <button type="button" title={chip.items.length > 1 ? `Remove this role at ${chip.campus.toLowerCase()}` : 'Remove this role'}
                    disabled={busy === `rm${chip.key}`} onClick={() => remove(chip)} className="text-muted-foreground hover:text-destructive">
                    <X className="size-3" />
                  </button>
                )}
              </span>
            ))}
            {!u.roles.length && <span className="text-xs text-muted-foreground">no role</span>}
          </div>
          {canChange && roles.length > 0 && u.person?.kind !== 'student' && (
            <div className="flex flex-wrap items-end gap-2 pt-1">
              <div className="space-y-1">
                <Label className="text-xs">Give role</Label>
                <Select value={newRole.role} onValueChange={(v) => setNewRole((x) => ({ ...x, role: v }))}>
                  <SelectTrigger className="h-8 w-40"><SelectValue>{(v) => roles.find((r) => r.value === v)?.label ?? v}</SelectValue></SelectTrigger>
                  <SelectContent>{roles.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              {!isGlobal && <div className="space-y-1">
                <Label className="text-xs">at campus</Label>
                <Select value={campusId} onValueChange={(v) => setNewRole((x) => ({ ...x, campusId: v }))}>
                  <SelectTrigger className="h-8 w-40"><SelectValue>{(v) => (v === ALL ? everyCampus : campuses.find((c) => String(c.id) === v)?.name ?? 'Campus')}</SelectValue></SelectTrigger>
                  <SelectContent>
                    {campuses.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                    {everyCampus && <SelectItem value={ALL}>{everyCampus}</SelectItem>}
                  </SelectContent>
                </Select>
              </div>}
              <Button size="sm" disabled={busy === 'add' || (!isGlobal && !campusId)} onClick={add}>Give role</Button>
            </div>
          )}
          {canChange && isGlobal && (
            <p className="rounded-lg bg-amber-50 p-2 text-[11px] text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              School Admin = the whole school (both campuses), every right except adding / changing campuses, the school and campus
              settings and the website page text. While the account is School Admin it works as School Admin: its campus roles
              (e.g. Teacher) are not used until the School Admin role is removed again.
            </p>
          )}
          {!canChange && isAdminAccount && (
            <p className="text-[11px] text-muted-foreground">An admin account: only the Super Admin can change it.</p>
          )}
          {canChange && (
            <p className="text-[11px] text-muted-foreground">
              Roles are added to the SAME account (same username and password) and work together: the sidebar shows the entries of every
              role at that campus (e.g. Teacher + Accountant = the classes and the fee office), with nothing to switch. A role given at
              {everyCampus ? ` ${everyCampus.toLowerCase()}` : ' more than one campus'} adds a campus picker to the person&apos;s sidebar. A new role shows the next time the app is opened.
            </p>
          )}
        </section>

        {/* Super Admin: this person's signature (DMCs / certificates; also to sign for them) */}
        {isSuper && u.person?.kind !== 'student' && <AccountSignature userId={u.id} />}
      </DialogContent>
    </Dialog>
  )
}
