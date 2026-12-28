import { Fragment, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ChevronDown, ChevronRight, Printer, Search, ShieldAlert, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import ROLES from '@/constants/roles'
import { roleLabel } from '@/shells/portal/utils/roleLabels'
import { useCampusScope } from '@/shells/portal/hooks/useCampusScope'
import CampusFilter from '@/shells/portal/components/CampusFilter'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { usePrintJob } from '@/modules/fees/components/FeePrint'
import { useSheetBranding } from '@/modules/homework/hooks/useSheetBranding'
import ReportTitle from '@/components/print/ReportTitle'
import { activityService, activityOneService } from '../services/activity.service'
import { KINDS, OPS, actionLabel, dayIso, fieldLabel, fmtWhen, moduleLabel, showValue, tableLabel } from '../utils/activityText'

const ALL = 'all'
const PAGE = 100
const ROLE_FILTER = [
  ROLES.SUPER_ADMIN, ROLES.SCHOOL_ADMIN, ROLES.CAMPUS_ADMIN, ROLES.PRINCIPAL, ROLES.EXAM_CONTROLLER, ROLES.ACCOUNTANT,
  ROLES.PRO, ROLES.LIBRARIAN, ROLES.CHIEF_PROCTOR, ROLES.TEACHER, ROLES.STUDENT, ROLES.GUARDIAN,
].filter(Boolean)

// Activity log (Super Admin, School Admin): every change made in the software (add / edit /
// delete / payment / approval ...) and every sign-in, with who (name, account, roles), campus, when
// and what changed (old → new). URL: from, to, kind, role, module, q, user, failed, campus.
export default function ActivityLogPage() {
  const scope = useCampusScope({ allowAll: true, defaultAll: true })
  const [params, setParams] = useSearchParams()
  const [{ today, weekAgo }] = useState(() => {
    const now = new Date()
    const back = new Date(now)
    back.setDate(now.getDate() - 6)
    return { today: dayIso(now), weekAgo: dayIso(back) }
  })
  const from = params.get('from') ?? weekAgo
  const to = params.get('to') ?? today
  const kind = params.get('kind') || ''
  const role = params.get('role') || ''
  const module = params.get('module') || ''
  const search = params.get('q') || ''
  const userId = params.get('user') || ''
  const failed = params.get('failed') === '1'
  const [text, setText] = useState(search)
  const [pages, setPages] = useState(1)
  const [open, setOpen] = useState(null)
  const set = (patch) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) { if (v === null || v === undefined || v === '') next.delete(k); else next.set(k, v) }
    setParams(next, { replace: true })
    setPages(1)
    setOpen(null)
  }
  const query = {
    from, to, limit: PAGE * pages,
    ...(kind ? { kind } : {}), ...(role ? { role: roleLabel(role) } : {}), ...(module ? { module } : {}), ...(search ? { q: search } : {}),
    ...(userId ? { userId } : {}), ...(failed ? { failed: true } : {}), ...(scope.campusId ? { campusId: scope.campusId } : {}),
  }
  const q = useFeeQuery(`activity|${JSON.stringify(query)}`, () => activityService(query))
  const data = q.data
  const rows = data?.rows ?? []
  const sum = data?.summary
  const printer = usePrintJob()
  const branding = useSheetBranding(scope.campusId ?? scope.campuses?.[0]?.id)
  const person = userId ? sum?.byUser?.find((u) => String(u.userId) === userId) ?? rows.find((r) => String(r.userId) === userId) : null

  const print = () => printer.print(
    <div className="fee-page report-print text-black">
      <ReportTitle titleUrl={branding.titleUrl} branding={branding} campusName={scope.campusId ? scope.campusName(scope.campusId) : 'Both campuses'} />
      <h2 className="mb-1 text-base font-bold">Activity log · {from} to {to}</h2>
      <p className="mb-2">{[kind && KINDS.find((k) => k[0] === kind)?.[1], role && roleLabel(role), module && moduleLabel(module), person && (person.name ?? person.userName), failed && 'Refused only', search && `"${search}"`].filter(Boolean).join(' · ')}</p>
      <table className="w-full border-collapse">
        <thead><tr>{['When', 'Who', 'Roles', 'Campus', 'What', 'Result', 'Changes'].map((h) => <th key={h} className="border border-black px-1 text-left">{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="border border-black px-1 whitespace-nowrap">{fmtWhen(r.at)}</td>
              <td className="border border-black px-1">{r.userName ?? r.username ?? '—'}{r.username && r.userName ? ` (${r.username})` : ''}</td>
              <td className="border border-black px-1">{r.roles ?? ''}</td>
              <td className="border border-black px-1">{r.campusName ?? ''}</td>
              <td className="border border-black px-1">{actionLabel(r)}</td>
              <td className="border border-black px-1">{r.ok ? 'Done' : `Refused: ${r.message ?? r.status}`}</td>
              <td className="border border-black px-1 text-right">{r.changeCount || ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>,
    'landscape',
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight"><ShieldAlert className="size-6" />Activity log</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">Everything added, changed or deleted in the software and every sign-in: who did it, with which role, when, and what changed.</p>
        </div>
        <CampusFilter scope={scope} reset />
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border p-2">
        <label className="flex items-center gap-1 text-xs text-muted-foreground">From<Input type="date" className="h-8 w-36" value={from} max={to || undefined} onChange={(e) => set({ from: e.target.value || weekAgo })} /></label>
        <label className="flex items-center gap-1 text-xs text-muted-foreground">To<Input type="date" className="h-8 w-36" value={to} min={from || undefined} max={today} onChange={(e) => set({ to: e.target.value || today })} /></label>
        <Select value={kind || ALL} onValueChange={(v) => v && set({ kind: v === ALL ? null : v })}>
          <SelectTrigger className="h-8 w-36"><SelectValue>{(v) => KINDS.find((k) => k[0] === (v === ALL ? '' : v))?.[1]}</SelectValue></SelectTrigger>
          <SelectContent>{KINDS.map(([v, l]) => <SelectItem key={v || ALL} value={v || ALL}>{l}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={role || ALL} onValueChange={(v) => v && set({ role: v === ALL ? null : v })}>
          <SelectTrigger className="h-8 w-40"><SelectValue>{(v) => (v === ALL ? 'Every role' : roleLabel(v))}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Every role</SelectItem>
            {ROLE_FILTER.map((r) => <SelectItem key={r} value={r}>{roleLabel(r)}</SelectItem>)}
          </SelectContent>
        </Select>
        <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); set({ q: text.trim() }) }}>
          <Input className="h-8 w-52" value={text} onChange={(e) => setText(e.target.value)} placeholder="Name, account or address" />
          <Button type="submit" size="icon-sm" variant="ghost" aria-label="Search"><Search className="size-3.5" /></Button>
        </form>
        <label className="flex items-center gap-1.5 text-xs">
          <input type="checkbox" checked={failed} onChange={(e) => set({ failed: e.target.checked ? '1' : null })} />Refused only
        </label>
        <Button type="button" size="sm" variant="outline" className="ml-auto" disabled={!rows.length || printer.printing} onClick={print}><Printer className="mr-1 size-4" />Print</Button>
      </div>

      {(module || person) && (
        <div className="flex flex-wrap gap-2 text-xs">
          {module && <Chip onClear={() => set({ module: null })}>Module: {moduleLabel(module)}</Chip>}
          {person && <Chip onClear={() => set({ user: null })}>Person: {person.name ?? person.userName ?? person.username}</Chip>}
        </div>
      )}

      {q.loading && <Skeleton className="h-64 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {data && !data.ready && (
        <Alert><AlertDescription>The activity log starts once the database step 63 is run (npm run db:migrate:apply).</AlertDescription></Alert>
      )}

      {data?.ready && sum && (
        <div className="grid gap-3 lg:grid-cols-[1fr_1fr_2fr]">
          <div className="grid grid-cols-3 gap-2 lg:col-span-1 lg:grid-cols-1">
            <Tile label="Activities" value={sum.total} />
            <Tile label="Sign-ins" value={sum.signIns} onClick={() => set({ kind: 'signin' })} />
            <Tile label="Refused" value={sum.failed} warn={sum.failed > 0} onClick={() => set({ failed: '1' })} />
          </div>
          <div className="rounded-xl border border-border p-3">
            <p className="mb-2 text-xs font-semibold text-muted-foreground">By module</p>
            <div className="flex flex-wrap gap-1">
              {sum.byModule.map((m) => (
                <button key={m.module ?? '-'} type="button" onClick={() => set({ module: m.module })}
                  className={`rounded-md border px-2 py-0.5 text-xs hover:bg-accent/40 ${module === m.module ? 'border-primary text-primary' : 'border-border'}`}>
                  {moduleLabel(m.module)} <b>{m.count}</b>
                </button>
              ))}
              {!sum.byModule.length && <p className="text-xs text-muted-foreground">Nothing yet.</p>}
            </div>
          </div>
          <div className="rounded-xl border border-border p-3">
            <p className="mb-2 text-xs font-semibold text-muted-foreground">Most active people</p>
            <div className="grid gap-1 sm:grid-cols-2">
              {sum.byUser.map((u) => (
                <button key={u.userId} type="button" onClick={() => set({ user: String(u.userId) })}
                  className={`flex items-center justify-between gap-2 rounded-md border px-2 py-1 text-left text-xs hover:bg-accent/40 ${userId === String(u.userId) ? 'border-primary' : 'border-border'}`}>
                  <span className="min-w-0"><span className="block truncate font-medium">{u.name ?? u.username}</span><span className="block truncate text-[10px] text-muted-foreground">{u.roles}</span></span>
                  <b>{u.count}</b>
                </button>
              ))}
              {!sum.byUser.length && <p className="text-xs text-muted-foreground">Nobody yet.</p>}
            </div>
          </div>
        </div>
      )}

      {data?.ready && (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
              <tr><th className="w-6" /><th className="px-2 py-2">When</th><th className="px-2 py-2">Who</th><th className="px-2 py-2">Campus</th><th className="px-2 py-2">What</th><th className="px-2 py-2">Result</th><th className="px-2 py-2 text-right">Changes</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <Fragment key={r.id}>
                  <tr className="cursor-pointer border-t border-border hover:bg-accent/20" onClick={() => setOpen(open === r.id ? null : r.id)}>
                    <td className="pl-2">{open === r.id ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}</td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-xs">{fmtWhen(r.at)}</td>
                    <td className="px-2 py-1.5">
                      <span className="font-medium">{r.userName ?? r.username ?? '—'}</span>
                      {r.username && r.userName && <span className="ml-1 text-xs text-muted-foreground">({r.username})</span>}
                      {r.roles && <span className="block text-[11px] text-muted-foreground">{r.roles}</span>}
                    </td>
                    <td className="px-2 py-1.5 text-xs">{r.campusName ?? ''}</td>
                    <td className="px-2 py-1.5">{actionLabel(r)}<span className="block text-[11px] text-muted-foreground">{r.method} {r.path}</span></td>
                    <td className="px-2 py-1.5 text-xs">
                      {r.ok ? <span className="text-emerald-700 dark:text-emerald-400">Done</span> : <span className="text-destructive">Refused{r.message ? `: ${r.message}` : ''}</span>}
                    </td>
                    <td className="px-2 py-1.5 text-right text-xs">{r.changeCount || ''}</td>
                  </tr>
                  {open === r.id && (
                    <tr className="border-t border-border bg-muted/20"><td colSpan={7} className="p-3"><Changes id={r.id} row={r} /></td></tr>
                  )}
                </Fragment>
              ))}
              {!rows.length && <tr><td colSpan={7} className="py-10 text-center text-sm text-muted-foreground">Nothing in this period.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {data?.ready && rows.length < data.total && (
        <div className="text-center">
          <Button type="button" variant="outline" size="sm" onClick={() => setPages((p) => p + 1)}>Show more ({rows.length} of {data.total})</Button>
        </div>
      )}
      {printer.portal}
    </div>
  )
}

function Chip({ children, onClear }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-primary px-2 py-0.5 text-primary">
      {children}<button type="button" aria-label="Clear" onClick={onClear}><X className="size-3" /></button>
    </span>
  )
}

function Tile({ label, value, warn, onClick }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick} className="rounded-xl border border-border p-3 text-left hover:bg-accent/20">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`text-2xl font-bold ${warn ? 'text-destructive' : ''}`}>{Number(value ?? 0).toLocaleString()}</p>
    </Tag>
  )
}

// one activity's database changes: per record, the fields old → new
function Changes({ id, row }) {
  const q = useFeeQuery(`activity-one|${id}`, () => activityOneService(id))
  if (q.loading) return <Skeleton className="h-16 w-full" />
  if (q.error) return <p className="text-xs text-destructive">{q.error}</p>
  const changes = q.data?.changes ?? []
  return (
    <div className="space-y-2 text-xs">
      <p className="text-muted-foreground">
        {fmtWhen(row.at)} · {row.ip ? `from ${row.ip}` : ''} {row.durationMs != null ? `· ${row.durationMs} ms` : ''}
        {row.userAgent ? <span className="block truncate">{row.userAgent}</span> : null}
      </p>
      {!changes.length && <p className="text-muted-foreground">{row.ok ? 'Nothing was changed in the records.' : 'Refused: nothing was changed.'}</p>}
      {changes.map((c, i) => {
        const fields = Object.entries(c.fields ?? {})
        return (
          <div key={i} className="rounded-lg border border-border bg-background p-2">
            <p className="font-semibold">{OPS[c.op] ?? c.op} · {tableLabel(c.table)}{c.id != null ? ` #${c.id}` : ''}{c.where ? <span className="ml-1 font-normal text-muted-foreground">where {c.where}</span> : null}</p>
            {fields.length > 0 && (
              <table className="mt-1 w-full">
                <tbody>
                  {fields.map(([f, [before, after]]) => (
                    <tr key={f} className="border-t border-border/60 align-top">
                      <td className="w-48 py-0.5 pr-2 text-muted-foreground">{fieldLabel(f)}</td>
                      {c.op === 'update' || c.op === 'bulk-update'
                        ? <td className="py-0.5 break-all">{c.op === 'update' && <><span className="text-destructive line-through decoration-1">{showValue(before)}</span> → </>}<span className="text-emerald-700 dark:text-emerald-400">{showValue(after)}</span></td>
                        : <td className="py-0.5 break-all">{showValue(c.op.includes('delete') ? before : after)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )
      })}
      {row.changeCount > changes.length && <p className="text-muted-foreground">… and {row.changeCount - changes.length} more changes (the first {changes.length} are kept).</p>}
    </div>
  )
}
