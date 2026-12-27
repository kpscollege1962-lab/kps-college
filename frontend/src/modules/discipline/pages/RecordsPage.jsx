import { useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router'
import { useAbility } from '@casl/react'
import { Plus, Printer, Search } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { usePrintJob } from '@/modules/fees/components/FeePrint'
import { useSheetBranding } from '@/modules/homework/hooks/useSheetBranding'
import ReportTitle from '@/components/print/ReportTitle'
import { CATEGORIES, fmtDay } from '../utils/discipline'
import RecordsList from '../components/RecordsList'
import RecordDialog from '../components/RecordDialog'
import { recordsService, deleteRecordService } from '../services/discipline.service'

const ALL = 'all'

// The campus's disciplinary records, students or staff (staff only for whoever may see staff
// records: not the PRO). URL: kind, q, from, to, category.
export default function RecordsPage() {
  const { campusId, campusName } = useOutletContext()
  const ability = useAbility(AbilityContext)
  const canStaff = ability.can('read', 'Staff')
  const canAdd = ability.can('create', 'DisciplineRecord')
  const canDelete = ability.can('delete', 'DisciplineRecord')
  const [params, setParams] = useSearchParams()
  const kind = canStaff && params.get('kind') === 'staff' ? 'staff' : 'student'
  const search = params.get('q') || ''
  const from = params.get('from') || ''
  const to = params.get('to') || ''
  const category = CATEGORIES[params.get('category')] ? params.get('category') : ''
  const [text, setText] = useState(search)
  const [adding, setAdding] = useState(false)
  const set = (patch) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k) }
    setParams(next, { replace: true })
  }
  const query = { kind, ...(search ? { q: search } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}), ...(category ? { category } : {}) }
  const q = useFeeQuery(`${campusId}|discipline-records|${JSON.stringify(query)}`, () => recordsService(campusId, query))
  const rows = q.data ?? []
  const printer = usePrintJob()
  const branding = useSheetBranding(campusId)

  const print = () => printer.print(
    <div className="fee-page report-print text-black">
      <ReportTitle titleUrl={branding.titleUrl} campusName={campusName} />
      <h2 className="mb-2 text-base font-bold">Disciplinary records · {kind === 'staff' ? 'Staff' : 'Students'}{from || to ? ` · ${from ? fmtDay(from) : '…'} to ${to ? fmtDay(to) : '…'}` : ''}{category ? ` · ${CATEGORIES[category]}` : ''}</h2>
      <table className="w-full border-collapse text-[11px]">
        <thead><tr>{['Date', kind === 'staff' ? 'Staff member' : 'Student', kind === 'staff' ? 'CNIC' : 'Class', 'Kind', 'What happened', 'Action taken'].map((h) => <th key={h} className="border border-black px-1 text-left">{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="border border-black px-1 whitespace-nowrap">{fmtDay(r.incidentDate)}</td>
              <td className="border border-black px-1">{r.person?.fullName}{r.kind === 'student' ? ` (GR ${r.person?.grNo})` : ''}</td>
              <td className="border border-black px-1">{r.kind === 'student' ? <RichText text={classLabelText(r.person?.className, r.person?.sectionName)} ordinal /> : r.person?.cnic}</td>
              <td className="border border-black px-1">{r.categoryLabel}</td>
              <td className="border border-black px-1">{r.title}{r.details ? ` – ${r.details}` : ''}</td>
              <td className="border border-black px-1">{r.actionTaken}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>,
    'landscape',
  )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {canStaff && (
          <div className="flex gap-1">
            {[['student', 'Students'], ['staff', 'Staff']].map(([v, l]) => (
              <Button key={v} type="button" size="xs" variant={kind === v ? 'default' : 'outline'} onClick={() => set({ kind: v === 'student' ? null : v })}>{l}</Button>
            ))}
          </div>
        )}
        <Select value={category || ALL} onValueChange={(v) => v && set({ category: v === ALL ? null : v })}>
          <SelectTrigger className="h-8 w-48"><SelectValue>{(v) => (v === ALL ? 'Every kind' : CATEGORIES[v])}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Every kind</SelectItem>
            {Object.entries(CATEGORIES).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
          </SelectContent>
        </Select>
        <label className="flex items-center gap-1 text-xs text-muted-foreground">From<Input type="date" className="h-8 w-36" value={from} max={to || undefined} onChange={(e) => set({ from: e.target.value })} /></label>
        <label className="flex items-center gap-1 text-xs text-muted-foreground">To<Input type="date" className="h-8 w-36" value={to} min={from || undefined} onChange={(e) => set({ to: e.target.value })} /></label>
        <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); set({ q: text.trim() }) }}>
          <Input className="h-8 w-52" value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === 'staff' ? 'Name or text' : 'Name, GR No. or text'} />
          <Button type="submit" size="icon-sm" variant="ghost" aria-label="Search"><Search className="size-3.5" /></Button>
        </form>
        <div className="ml-auto flex gap-2">
          <Button type="button" size="sm" variant="outline" disabled={!rows.length || printer.printing} onClick={print}><Printer className="mr-1 size-4" />Print</Button>
          {canAdd && <Button type="button" size="sm" onClick={() => setAdding(true)}><Plus className="mr-1 size-4" />Add a record</Button>}
        </div>
      </div>
      {q.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {q.data && (
        <>
          <p className="text-xs text-muted-foreground">{rows.length} record(s)</p>
          <RecordsList records={rows} showPerson empty="No disciplinary records here."
            onDelete={canDelete ? async (r) => { const res = await deleteRecordService(campusId, r.id); if (res.success) q.reload(); return res } : null} />
        </>
      )}
      {adding && (
        <RecordDialog open campusId={campusId} kind={kind} allowStaff={canStaff}
          onClose={() => setAdding(false)} onSaved={() => { setAdding(false); q.reload() }} />
      )}
      {printer.portal}
    </div>
  )
}
