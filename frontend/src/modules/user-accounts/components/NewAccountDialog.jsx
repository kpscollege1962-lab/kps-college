import { useState } from 'react'
import { toast } from 'sonner'
import { Copy, RefreshCw } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { roleOptionsService, createAccountService } from '../services/userAccounts.service'

const ALL = 'all'
const NONE = 'none'

// An easy-to-read password: no 0/O, 1/l/I. The person changes it in Settings.
const makePassword = () => {
  const letters = 'abcdefghjkmnpqrstuvwxyz'
  const digits = '23456789'
  const pick = (set, n) => Array.from(crypto.getRandomValues(new Uint32Array(n)), (x) => set[x % set.length]).join('')
  return `${pick(letters, 1).toUpperCase()}${pick(letters, 4)}-${pick(digits, 4)}`
}

const EMPTY = { firstName: '', lastName: '', gender: NONE, username: '', password: '', email: '', phone: '', role: '', campusId: '' }

// Users' profile → "New account": an office login (username + password) with its role. Super Admin
// may create a School Admin (the whole school, no campus); everyone allowed here creates campus roles
// (one campus or both). The password is shown once after saving.
export default function NewAccountDialog({ open, onClose, onCreated }) {
  const opts = useFeeQuery(open ? 'user-role-options' : null, () => roleOptionsService())
  const globalRoles = opts.data?.globalRoles ?? []
  const campusRoles = opts.data?.roles ?? []
  const campuses = opts.data?.campuses ?? []
  const everyCampus = campuses.length > 1 ? (campuses.length === 2 ? 'Both campuses' : 'All campuses') : null
  const [f, setF] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(null) // { username, password } shown once
  const set = (patch) => setF((x) => ({ ...x, ...patch }))

  const role = f.role || globalRoles[0]?.value || campusRoles[0]?.value || ''
  const isGlobal = globalRoles.some((r) => r.value === role)
  const campusId = f.campusId || String(campuses[0]?.id ?? '')
  const roleLabel = [...globalRoles, ...campusRoles].find((r) => r.value === role)?.label ?? role
  const ready = f.firstName.trim() && f.username.trim().length >= 3 && f.password.length >= 8 && role && (isGlobal || campusId)

  const close = () => { setF(EMPTY); setDone(null); onClose() }
  const save = async () => {
    setBusy(true)
    const r = await createAccountService({
      firstName: f.firstName.trim(), lastName: f.lastName.trim(), gender: f.gender === NONE ? '' : f.gender,
      username: f.username.trim(), password: f.password, email: f.email.trim(), phone: f.phone.trim(), role,
      ...(isGlobal ? {} : campusId === ALL ? { allCampuses: true } : { campusId: Number(campusId) }),
    })
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success('Account created')
    setDone({ username: r.data.username, password: r.data.password, role: roleLabel })
    onCreated?.()
  }
  const copy = (text) => navigator.clipboard?.writeText(text).then(() => toast.success('Copied'))

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New account</DialogTitle>
          <DialogDescription>A login for an office person: username, password and role. Staff and students get theirs from their records.</DialogDescription>
        </DialogHeader>

        {done ? (
          <div className="space-y-2 rounded-xl bg-emerald-50 p-3 text-sm dark:bg-emerald-950/40">
            <p>The <b>{done.role}</b> account is ready. Sign-in details:</p>
            <div className="grid grid-cols-[6rem_1fr_auto] items-center gap-x-2 gap-y-1">
              <span className="text-muted-foreground">Username</span>
              <span className="rounded bg-background px-2 py-0.5 font-mono">{done.username}</span>
              <Button size="icon-sm" variant="ghost" onClick={() => copy(done.username)}><Copy className="size-3.5" /></Button>
              <span className="text-muted-foreground">Password</span>
              <span className="rounded bg-background px-2 py-0.5 font-mono">{done.password}</span>
              <Button size="icon-sm" variant="ghost" onClick={() => copy(done.password)}><Copy className="size-3.5" /></Button>
            </div>
            <p className="text-xs text-muted-foreground">Give them to the person now: the password is not shown again. They can change it in Settings.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="na-first" className="text-xs">First name *</Label>
              <Input id="na-first" className="h-8" maxLength={80} value={f.firstName} onChange={(e) => set({ firstName: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="na-last" className="text-xs">Last name</Label>
              <Input id="na-last" className="h-8" maxLength={80} value={f.lastName} onChange={(e) => set({ lastName: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Gender (gives Mr. / Miss)</Label>
              <Select value={f.gender} onValueChange={(v) => v && set({ gender: v })}>
                <SelectTrigger className="h-8 w-full"><SelectValue>{(v) => ({ none: 'Not given', male: 'Male', female: 'Female' }[v])}</SelectValue></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Not given</SelectItem>
                  <SelectItem value="male">Male</SelectItem>
                  <SelectItem value="female">Female</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="na-phone" className="text-xs">Phone</Label>
              <Input id="na-phone" className="h-8" maxLength={20} value={f.phone} onChange={(e) => set({ phone: e.target.value })} />
            </div>
            <div className="col-span-2 space-y-1">
              <Label htmlFor="na-email" className="text-xs">Email</Label>
              <Input id="na-email" className="h-8" type="email" maxLength={150} value={f.email} onChange={(e) => set({ email: e.target.value })} />
            </div>

            <div className="space-y-1">
              <Label htmlFor="na-user" className="text-xs">Username * (no spaces)</Label>
              <Input id="na-user" className="h-8 font-mono" maxLength={50} autoComplete="off" value={f.username}
                onChange={(e) => set({ username: e.target.value.replace(/\s/g, '') })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="na-pw" className="text-xs">Password * (at least 8)</Label>
              <div className="flex gap-1">
                <Input id="na-pw" className="h-8 font-mono" type="text" autoComplete="off" maxLength={100} value={f.password}
                  onChange={(e) => set({ password: e.target.value })} />
                <Button type="button" size="icon-sm" variant="outline" title="Make a password" onClick={() => set({ password: makePassword() })}>
                  <RefreshCw className="size-3.5" />
                </Button>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Role *</Label>
              <Select value={role} onValueChange={(v) => v && set({ role: v })}>
                <SelectTrigger className="h-8 w-full"><SelectValue>{() => roleLabel || 'Role'}</SelectValue></SelectTrigger>
                <SelectContent>
                  {globalRoles.map((r) => <SelectItem key={r.value} value={r.value}>{r.label} (whole school)</SelectItem>)}
                  {campusRoles.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {!isGlobal && (
              <div className="space-y-1">
                <Label className="text-xs">at campus</Label>
                <Select value={campusId} onValueChange={(v) => v && set({ campusId: v })}>
                  <SelectTrigger className="h-8 w-full"><SelectValue>{(v) => (v === ALL ? everyCampus : campuses.find((c) => String(c.id) === v)?.name ?? 'Campus')}</SelectValue></SelectTrigger>
                  <SelectContent>
                    {campuses.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                    {everyCampus && <SelectItem value={ALL}>{everyCampus}</SelectItem>}
                  </SelectContent>
                </Select>
              </div>
            )}
            {isGlobal && (
              <p className="col-span-2 rounded-lg bg-muted/60 p-2 text-xs text-muted-foreground">
                School Admin works on both campuses with every right except adding / changing campuses, the school and campus
                settings and the website page text (those stay with the Super Admin).
              </p>
            )}
          </div>
        )}

        <DialogFooter>
          {done ? <Button onClick={close}>Done</Button> : (
            <>
              <Button variant="outline" onClick={close}>Cancel</Button>
              <Button disabled={!ready || busy} onClick={save}>{busy ? 'Creating…' : 'Create account'}</Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
