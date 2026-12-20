import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Banknote, Pencil, Plus, Printer, Search, Trash2, Undo2, Wand2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { applicantsService, deleteApplicantService, receiveFeeService, undoFeeService, entryRollNumbersService } from '../services/entryTests.service'
import { DECISION, rupees } from '../utils/entryFormat'
import ApplicantDialog from './ApplicantDialog'
import { RollSlipsPrint } from './EntryPrint'
import CardPrint from '@/modules/cards/components/CardPrint'
import { usePrintDesign } from '@/modules/cards/hooks/usePrintDesign'
import { rollSlipData } from '@/modules/cards/utils/printoutData'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'

// Applicants: register (admission form), edit, take the test fee (goes into the cash book), give
// roll numbers, print roll number slips. Search by name, father, form / roll no. or phone.
export default function ApplicantsTab({ campusId, test, reload, can, printer, branding }) {
  const [classId, setClassId] = useState('all')
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState(null)
  const params = { ...(classId !== 'all' ? { classGroupId: classId } : {}), ...(q ? { q } : {}) }
  const list = useFeeQuery(`${campusId}|applicants|${test.id}|${JSON.stringify(params)}`, () => applicantsService(campusId, test.id, params))
  const rows = useMemo(() => list.data?.applicants ?? [], [list.data])
  const sort = useTableSort(rows, {
    form: (a) => a.formNo, roll: (a) => a.rollNo, name: (a) => a.fullName, cls: (a) => a.className, phone: (a) => a.phone,
    school: (a) => [a.previousSchool, a.previousClass].filter(Boolean).join(' · '), fee: (a) => (a.feePaid ? 1 : 0), decision: (a) => a.decision,
  })
  const papersByClass = useMemo(() => new Map(test.classes.map((c) => [c.id, c.papers])), [test])
  // the roll slip design chosen in Cards & certificates → Printouts (null = built-in)
  const slipTpl = usePrintDesign(campusId, 'roll_slip')
  const printSlips = () => printer.print(slipTpl.design
    ? <CardPrint design={slipTpl.design} cards={rows.map((a) => ({ key: a.id, data: rollSlipData(slipTpl.common, test, a, papersByClass.get(a.classGroupId) ?? []) }))} />
    : <RollSlipsPrint test={test} applicants={rows} papersByClass={papersByClass} titleUrl={branding.titleUrl} />, 'portrait')
  const canRegister = can('create', 'EntryTestApplicant') && test.status === 'open'
  const canEdit = can('update', 'EntryTestApplicant')
  const canFee = can('collectFee', 'EntryTestApplicant') && test.feeAmount > 0
  const canUndoFee = can('voidFee', 'EntryTestApplicant')
  const canRoll = can('update', 'EntryTest')
  const refresh = () => { list.reload(); reload() }

  const act = async (fn, msg) => {
    const r = await fn()
    if (!r.success) { toast.error(r.message); return }
    toast.success(typeof msg === 'function' ? msg(r) : msg)
    refresh()
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={String(classId)} onValueChange={(v) => setClassId(v === 'all' ? 'all' : Number(v))}>
          <SelectTrigger className="h-8 w-40"><SelectValue>{(v) => (v === 'all' ? 'All classes' : <RichText text={classNameText(test.classes.find((c) => String(c.id) === v)?.name)} ordinal />)}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All classes</SelectItem>
            {test.classes.map((c) => <SelectItem key={c.id} value={String(c.id)}><RichText text={classNameText(c.name)} ordinal /> ({c.applicants})</SelectItem>)}
          </SelectContent>
        </Select>
        <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); setQ(search.trim()) }}>
          <Input className="h-8 w-56" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, father, form / roll no., phone" />
          <Button type="submit" size="icon-sm" variant="ghost"><Search className="size-3.5" /></Button>
        </form>
        <div className="ml-auto flex flex-wrap gap-1">
          {canRoll && (
            <Button type="button" size="sm" variant="outline" onClick={() => act(() => entryRollNumbersService(campusId, test.id, {}), (r) => `${r.data.made} roll number(s) given`)}>
              <Wand2 className="mr-1 size-3.5" />Give roll numbers
            </Button>
          )}
          <Button type="button" size="sm" variant="outline" disabled={!rows.length}
            onClick={printSlips}>
            <Printer className="mr-1 size-3.5" />Roll slips ({rows.length})
          </Button>
          {canRegister && <Button type="button" size="sm" onClick={() => setEditing({})}><Plus className="mr-1 size-3.5" />Register applicant</Button>}
        </div>
      </div>
      {test.status !== 'open' && <p className="text-xs text-muted-foreground">Registration is closed for this test.</p>}

      {list.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {list.error && <Alert variant="destructive"><AlertDescription>{list.error}</AlertDescription></Alert>}
      {list.data && !rows.length && <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">No applicants{q ? ' match' : ' yet'}.</div>}
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                {[['form', 'Form'], ['roll', 'Roll'], ['', ''], ['name', 'Applicant'], ['cls', 'Class'], ['phone', 'Phone'], ['school', 'Previous school'], ['fee', 'Fee'], ['decision', 'Decision'], ['', '']].map(([k, h], i) => <SortHead key={i} sort={sort} k={k} className="px-3 py-2 font-medium">{h}</SortHead>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sort.rows.map((a) => (
                <tr key={a.id}>
                  <td className="px-3 py-1.5 font-mono text-xs">{a.formNo}</td>
                  <td className="px-3 py-1.5 font-mono text-xs">{a.rollNo ?? '—'}</td>
                  <td className="px-1 py-1.5">{a.photoUrl ? <img src={a.photoUrl} alt="" className="size-8 rounded object-cover" /> : <span className="block size-8 rounded bg-muted" />}</td>
                  <td className="px-3 py-1.5">
                    <p className="font-medium">{a.fullName}</p>
                    <p className="text-xs text-muted-foreground">{a.fatherName}</p>
                  </td>
                  <td className="px-3 py-1.5"><RichText text={classNameText(a.className)} ordinal /></td>
                  <td className="px-3 py-1.5 text-xs">{a.phone ? <a href={`tel:${a.phone}`} className="text-primary hover:underline">{a.phone}</a> : '—'}</td>
                  <td className="px-3 py-1.5 text-xs">{[a.previousSchool, a.previousClass].filter(Boolean).join(' · ') || '—'}</td>
                  <td className="px-3 py-1.5 text-xs">
                    {test.feeAmount > 0 ? (a.feePaid ? (
                      <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                        Paid
                        {canUndoFee && (
                          <button type="button" title="Take the fee back" onClick={() => act(() => undoFeeService(campusId, test.id, a.id, { reason: 'Taken back at the desk' }), 'Fee taken back')}>
                            <Undo2 className="size-3" />
                          </button>
                        )}
                      </span>
                    ) : canFee ? (
                      <Button type="button" size="xs" variant="outline" onClick={() => act(() => receiveFeeService(campusId, test.id, a.id, {}), `${rupees(test.feeAmount)} received (cash book)`)}>
                        <Banknote className="mr-1 size-3.5" />Receive {rupees(test.feeAmount)}
                      </Button>
                    ) : <span className="text-muted-foreground">Not paid</span>) : '—'}
                  </td>
                  <td className={cn('px-3 py-1.5 text-xs', DECISION[a.decision].className)}>
                    {DECISION[a.decision].label}{a.admittedGrNo ? ` · GR ${a.admittedGrNo}` : ''}
                  </td>
                  <td className="px-3 py-1.5">
                    {canEdit && a.decision !== 'admitted' && (
                      <div className="flex gap-0.5">
                        <Button type="button" size="icon-sm" variant="ghost" title="Edit" onClick={() => setEditing(a)}><Pencil className="size-3.5" /></Button>
                        <Button type="button" size="icon-sm" variant="ghost" title="Delete" onClick={() => act(() => deleteApplicantService(campusId, test.id, a.id), 'Applicant removed')}><Trash2 className="size-3.5" /></Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ApplicantDialog target={editing} campusId={campusId} test={test} onClose={() => setEditing(null)} onSaved={refresh} />
    </div>
  )
}
