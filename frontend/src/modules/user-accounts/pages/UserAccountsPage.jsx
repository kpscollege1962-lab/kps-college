import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { useAbility } from '@casl/react'
import { Plus, Search } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { useCampusList } from '@/modules/assignments/hooks/useCampusList'
import { useRoleContext } from '@/modules/auth/hooks/useRoleContext'
import AccountDialog from '../components/AccountDialog'
import NewAccountDialog from '../components/NewAccountDialog'
import { listAccountsService, listCampusAccountsService, setAccountActiveService } from '../services/userAccounts.service'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'

const when = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Never')

// Profile → Users' profile: every login account (staff, students, admins): who it belongs to, its
// roles and campuses, active or switched off, last sign-in. Super Admin can switch an account off
// (it can no longer sign in) or on again. URL: q, role, campus, status.
// manage User (Super Admin, School Admin): new accounts, username / password / roles / photo; the
// admin accounts (Super Admin / School Admin) only by the Super Admin.
export default function UserAccountsPage() {
  const ability = useAbility(AbilityContext)
  const canChange = ability.can('manage', 'User')
  const [params, setParams] = useSearchParams()
  // a campus account (Campus Admin) sees its own campus's accounts only
  const { baseRole, roleNames } = useRoleContext()
  const isSuper = roleNames.includes('SUPER_ADMIN')
  const isAdminAccount = (u) => u.roles.some((r) => r.role === 'SUPER_ADMIN' || r.role === 'SCHOOL_ADMIN')
  // a Campus Admin: their campus's accounts, but never a Campus Admin account (the server also
  // refuses accounts that work at another campus)
  const mayEdit = (u) => canChange && (isSuper || !isAdminAccount(u)) && (!ownCampus || !u.roles.some((r) => r.role === 'CAMPUS_ADMIN'))
  const [creating, setCreating] = useState(false)
  const ownCampus = baseRole?.layer === 'campus' ? baseRole.campusId : null
  const { campuses, fetchCampuses } = useCampusList()
  useEffect(() => { if (!ownCampus) fetchCampuses() }, [fetchCampuses, ownCampus])
  const f = { search: params.get('q') || '', role: params.get('role') || '', campusId: params.get('campus') || '', status: params.get('status') || '' }
  const query = Object.fromEntries(Object.entries(f).filter(([, v]) => v))
  const q = useFeeQuery(`users|${ownCampus ?? ''}|${JSON.stringify(query)}`,
    () => (ownCampus ? listCampusAccountsService(ownCampus, query) : listAccountsService(query)))
  const [text, setText] = useState(f.search)
  const [busy, setBusy] = useState(null)
  const [openId, setOpenId] = useState(null)
  const set = (patch) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k) }
    setParams(next, { replace: true })
  }
  const toggle = async (u) => {
    setBusy(u.id)
    const r = await setAccountActiveService(u.id, !u.isActive, ownCampus)
    setBusy(null)
    if (!r.success) { toast.error(r.message); return }
    toast.success(u.isActive ? `${u.name} can no longer sign in` : `${u.name} can sign in again`)
    q.reload()
  }
  const data = q.data
  // The role list comes with the accounts. Keep the last one while a new list loads: with no
  // options, Base UI clears the picked role (onValueChange(null)) and the filter undid itself.
  const [roles, setRoles] = useState([])
  if (data?.roles && data.roles !== roles) setRoles(data.roles)
  const sort = useTableSort(data?.accounts, {
    name: (u) => u.name || u.username, person: (u) => (u.person ? `${u.person.kind} ${u.person.name}` : null),
    roles: (u) => u.roles.map((r) => r.label).join(', '), last: (u) => u.lastLoginAt, status: (u) => (u.isActive ? 0 : 1),
  })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Users&apos; profile</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">Every login account: who it belongs to, its roles, and when it last signed in.</p>
        </div>
        {canChange && <Button size="sm" onClick={() => setCreating(true)}><Plus className="size-4" /> New account</Button>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); set({ q: text.trim() }) }}>
          <Input className="h-8 w-60" value={text} onChange={(e) => setText(e.target.value)} placeholder="Name, username, email or phone" />
          <Button type="submit" size="icon-sm" variant="ghost"><Search className="size-3.5" /></Button>
        </form>
        <Select value={f.role || 'all'} onValueChange={(v) => { if (v != null) set({ role: v === 'all' ? '' : v }) }}>
          <SelectTrigger className="h-8 w-40"><SelectValue>{(v) => (v === 'all' ? 'Every role' : roles.find((r) => r.value === v)?.label ?? v)}</SelectValue></SelectTrigger>
          <SelectContent><SelectItem value="all">Every role</SelectItem>{roles.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}</SelectContent>
        </Select>
        {!ownCampus && <Select value={f.campusId || 'all'} onValueChange={(v) => { if (v != null) set({ campus: v === 'all' ? '' : v }) }}>
          <SelectTrigger className="h-8 w-40"><SelectValue>{(v) => (v === 'all' ? 'Both campuses' : campuses.find((c) => String(c.id) === v)?.name ?? 'Campus')}</SelectValue></SelectTrigger>
          <SelectContent><SelectItem value="all">Both campuses</SelectItem>{campuses.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}</SelectContent>
        </Select>}
        <Select value={f.status || 'all'} onValueChange={(v) => { if (v != null) set({ status: v === 'all' ? '' : v }) }}>
          <SelectTrigger className="h-8 w-36"><SelectValue>{(v) => ({ all: 'Active and off', active: 'Active', inactive: 'Switched off' }[v])}</SelectValue></SelectTrigger>
          <SelectContent><SelectItem value="all">Active and off</SelectItem><SelectItem value="active">Active</SelectItem><SelectItem value="inactive">Switched off</SelectItem></SelectContent>
        </Select>
        {data && <p className="ml-auto text-sm text-muted-foreground">{data.totals.all} account(s) · {data.totals.active} active · {data.totals.inactive} off</p>}
      </div>
      {q.loading && <Skeleton className="h-64 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {data && !data.accounts.length && <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">No account matches.</div>}
      {data && data.accounts.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                {[['', ''], ['name', 'Account'], ['person', 'Belongs to'], ['roles', 'Roles'], ['last', 'Last sign-in'], ['status', 'Status'], ['', '']].map(([k, h], i) => <SortHead key={i} sort={sort} k={k} className="px-3 py-2 font-medium">{h}</SortHead>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sort.rows.map((u) => (
                <tr key={u.id} onClick={() => setOpenId(u.id)} className={cn('cursor-pointer hover:bg-accent/30', !u.isActive && 'text-muted-foreground')}>
                  <td className="px-3 py-2">
                    {u.photo ? <img src={u.photo} alt="" className="size-8 rounded-full object-cover" />
                      : <span className="flex size-8 items-center justify-center rounded-full bg-muted text-xs font-semibold">{u.name.replace(/^(Mr\.|Miss)\s+/, '').slice(0, 1)}</span>}
                  </td>
                  <td className="px-3 py-2">
                    <p className="font-medium">{u.name || u.username}</p>
                    <p className="text-xs text-muted-foreground">{[u.username, u.email, u.phone].filter(Boolean).join(' · ')}</p>
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {u.person?.kind === 'staff' && <>Staff · {u.person.name}</>}
                    {u.person?.kind === 'student' && <>Student · {u.person.name} · GR {u.person.grNo}{u.person.className ? <> · <RichText text={classLabelText(u.person.className, u.person.sectionName)} ordinal /></> : null}</>}
                    {!u.person && <span className="text-muted-foreground">Office account</span>}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {u.roles.map((r, i) => <span key={i} className="rounded-md bg-muted px-1.5 py-0.5 text-[11px]">{r.label}{r.campusName ? ` · ${r.campusName}` : ''}</span>)}
                      {!u.roles.length && <span className="text-xs text-muted-foreground">no role</span>}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs">{when(u.lastLoginAt)}</td>
                  <td className="px-3 py-2">
                    <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium', u.isActive ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-muted text-muted-foreground')}>
                      {u.isActive ? 'Active' : 'Switched off'}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right">
                    {mayEdit(u) && (
                      <Button type="button" size="xs" variant={u.isActive ? 'ghost' : 'outline'} disabled={busy === u.id} onClick={(e) => { e.stopPropagation(); toggle(u) }}>
                        {u.isActive ? 'Switch off' : 'Switch on'}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <AccountDialog
        account={data?.accounts.find((a) => a.id === openId) ?? null}
        canChange={Boolean(openId) && mayEdit(data?.accounts.find((a) => a.id === openId) ?? { roles: [] })}
        isSuper={isSuper}
        scope={ownCampus}
        onClose={() => setOpenId(null)}
        onChanged={() => q.reload()}
      />
      <NewAccountDialog open={creating} scope={ownCampus} onClose={() => setCreating(false)} onCreated={() => q.reload()} />
    </div>
  )
}
