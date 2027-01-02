import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Printer, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { deletePaperCopiesService, makePaperCopiesService, paperCopiesService, reprintPaperCopiesService } from '../services/examContent.service'
import { normalSerial, serialRange } from '../utils/paperSerial'
import { layoutAnswerPaper } from '../utils/layoutAnswerPaper'
import { AnswerPaperPages } from './AnswerPaperPrint'
import { Stat } from './Bits'

const BOTH_KEY = 'exams.paperBothSides'
const SPARE = 2

// The printed copies of an approved paper answered on the paper (step 74): new copies get new
// serial numbers; printing again keeps them; copies nobody has yet can be deleted.
export default function PaperCopiesDialog({ campusId, qpId, data, titleUrl, printer, onClose, onChanged }) {
  const q = useFeeQuery(`${campusId}|copies|${qpId}`, () => paperCopiesService(campusId, qpId))
  const view = q.data
  const [layout, setLayout] = useState(null)
  const [count, setCount] = useState(null) // null = the suggested number
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [both, setBoth] = useState(() => { try { return localStorage.getItem(BOTH_KEY) === '1' } catch { return false } })
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)

  useEffect(() => {
    let alive = true
    layoutAnswerPaper(data, titleUrl).then((l) => alive && setLayout(l)).catch(() => alive && toast.error('The paper could not be laid out'))
    return () => { alive = false }
  }, [data, titleUrl])

  const pages = layout?.pages.length ?? null
  const copies = view?.copies ?? []
  const used = copies.filter((c) => c.enrollmentId)
  const suggested = view ? Math.max(0, view.students + SPARE - view.madeForPaper) : 0
  const number = count === null ? suggested : Number(count)
  const printCopies = (serials) => printer.print(<AnswerPaperPages data={data} layout={layout} serials={serials} bothSides={both} />, 'portrait')
  const setSides = (v) => { setBoth(v); try { localStorage.setItem(BOTH_KEY, v ? '1' : '0') } catch { /* private mode */ } }

  const make = async () => {
    setBusy(true)
    const r = await makePaperCopiesService(campusId, qpId, { count: number, pages })
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    const fresh = r.data.copies.filter((c) => r.data.made.includes(c.id)).map((c) => c.serialNo)
    q.setData(r.data)
    setCount(null)
    onChanged?.()
    toast.success(`${fresh.length} copies: ${serialRange(fresh)}`)
    printCopies(fresh)
  }
  // print again: every copy, or from … to … (serial numbers)
  const lo = from.trim() ? normalSerial(from) : copies[0]?.serialNo
  const hi = to.trim() ? normalSerial(to) : copies[copies.length - 1]?.serialNo
  const num = (s) => Number(String(s).slice(1))
  const again = lo && hi ? copies.filter((c) => num(c.serialNo) >= num(lo) && num(c.serialNo) <= num(hi)) : []
  const reprint = async () => {
    setBusy(true)
    const r = await reprintPaperCopiesService(campusId, qpId, { copyIds: again.map((c) => c.id), pages })
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    q.setData(r.data)
    printCopies(again.map((c) => c.serialNo))
  }
  const removeUnused = async () => {
    setBusy(true)
    const r = await deletePaperCopiesService(campusId, qpId)
    setBusy(false)
    setSure(false)
    if (!r.success) { toast.error(r.message); return }
    q.setData(r.data)
    onChanged?.()
    toast.success(`${r.data.removed} unused copies deleted`)
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Copies with serial numbers</DialogTitle>
          <DialogDescription>{data.paper.subject} · Set {data.questionPaper.setLabel}. Each copy has its own serial number on every page; no student name is printed.</DialogDescription>
        </DialogHeader>
        {q.loading && <Skeleton className="h-40 w-full" />}
        {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
        {view && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="Pages in a copy" value={pages ?? '…'} />
              <Stat label="Students" value={view.students} />
              <Stat label="Copies of this set" value={copies.length} />
              <Stat label="Given to students" value={used.length} />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={both} onCheckedChange={setSides} />
              The printer prints on both sides
              <span className="text-xs text-muted-foreground">(every copy then starts on a new sheet)</span>
            </label>

            <section className="space-y-2 rounded-xl border border-border p-3">
              <p className="text-sm font-medium">New copies</p>
              <div className="flex flex-wrap items-end gap-2">
                <div className="space-y-1">
                  <Label htmlFor="copies-count">How many</Label>
                  <Input id="copies-count" className="h-9 w-24" type="number" min="1" max="300" value={count ?? String(suggested)} onChange={(e) => setCount(e.target.value)} />
                </div>
                <Button type="button" disabled={busy || !layout || view.published || !(number >= 1 && number <= 300)} onClick={make}>
                  <Printer className="mr-1.5 size-4" />Print new copies
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {view.madeForPaper
                  ? `${view.madeForPaper} copies of this paper are already made for ${view.students} students.`
                  : `${view.students} students and ${SPARE} spare copies.`}
              </p>
            </section>

            {copies.length > 0 && (
              <section className="space-y-2 rounded-xl border border-border p-3">
                <p className="text-sm font-medium">Made already: <span className="font-mono">{serialRange(copies.map((c) => c.serialNo))}</span></p>
                <div className="flex flex-wrap items-end gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="copies-from">From</Label>
                    <Input id="copies-from" className="h-9 w-28 font-mono" value={from} placeholder={copies[0].serialNo} onChange={(e) => setFrom(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="copies-to">To</Label>
                    <Input id="copies-to" className="h-9 w-28 font-mono" value={to} placeholder={copies[copies.length - 1].serialNo} onChange={(e) => setTo(e.target.value)} />
                  </div>
                  <Button type="button" variant="outline" disabled={busy || !layout || !again.length} onClick={reprint}>
                    <Printer className="mr-1.5 size-4" />Print again ({again.length})
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">Printing again keeps the same serial numbers.</p>
                {used.length < copies.length && !view.published && (sure ? (
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span>Delete {copies.length - used.length} copies nobody has yet? Throw their printed papers away: these numbers are not used again.</span>
                    <Button type="button" size="sm" variant="destructive" disabled={busy} onClick={removeUnused}>Delete them</Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setSure(false)}>Keep</Button>
                  </div>
                ) : (
                  <Button type="button" size="sm" variant="ghost" className="text-destructive" onClick={() => setSure(true)}><Trash2 className="mr-1 size-3.5" />Delete unused copies</Button>
                ))}
              </section>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
