import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Camera, Check, FileUp, Loader2, Trash2, TriangleAlert, Upload } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import ScanCamera from '@/components/scan/ScanCamera'
import { buildFile, detectCorners, hasLiveCamera, loadPhoto, rotateCanvas, scanPage, toBlob } from '@/lib/docScan'
import { openPdf } from '@/modules/lecture/lib/pdf'
import { uploadAnswerSheetService } from '../services/exams.service'
import { pagesProblem, withPaperPages } from '../utils/sheetPages'
import { readPaperCode } from '../utils/readPaperCode'

// A pile of answered question papers (step 74): photos, the phone camera or the PDF of a scanning
// machine, in any order. The code on each page says which copy and which page it is; the pages go
// together by serial number, and each paper goes to the student who has that number. A number
// nobody has yet: the teacher picks the student once.

let nextId = 0
const MAX_PAGES = 400
const PDF_WIDTH = 1654 // A4 at 200 dpi

const pdfPage = async (doc, n) => {
  const page = await doc.getPage(n)
  const base = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({ scale: PDF_WIDTH / Math.min(base.width, base.height) })
  const c = document.createElement('canvas')
  c.width = Math.round(viewport.width)
  c.height = Math.round(viewport.height)
  await page.render({ canvas: c, canvasContext: c.getContext('2d'), viewport }).promise
  page.cleanup()
  return c
}

// One photo / PDF page -> { blob, code }. The code is read from the picture as it came, else from
// the straightened page; the page is turned upright by it.
const readPage = async (canvas, { photo, hint = null }) => {
  let code = await readPaperCode(canvas)
  if (!photo) return { code, out: rotateCanvas(canvas, code?.turns ?? 0) }
  let out = scanPage(canvas, { quad: detectCorners(canvas, hint), filter: 'auto', turns: code?.turns ?? 0 })
  if (!code) {
    code = await readPaperCode(out)
    if (code?.turns) out = rotateCanvas(out, code.turns)
  }
  return { code, out }
}

export default function PaperPileDialog({ campusId, examId, paperId, list, isOff, startFiles = [], onUploaded, onClose }) {
  const [pages, setPages] = useState([]) // { id, url, blob, serialNo | null, page | null }
  const [work, setWork] = useState({ done: 0, total: 0 })
  const [students, setStudents] = useState({}) // serialNo -> enrollmentId picked here
  const [state, setState] = useState({}) // serialNo -> { busy } | { done } | { error }
  const [sending, setSending] = useState(false)
  const [shooting, setShooting] = useState(false)
  const [asking, setAsking] = useState(false)
  const input = useRef(null)
  const queue = useRef(Promise.resolve())
  const urls = useRef(new Set())
  const alive = useRef(true)
  const started = useRef(false)
  useEffect(() => {
    alive.current = true
    const made = urls.current
    return () => { alive.current = false; for (const u of made) URL.revokeObjectURL(u) }
  }, [])

  const copies = list.copies ?? []
  const copyOf = (serial) => copies.find((c) => c.serialNo === serial) ?? null
  const studentOf = (id) => list.students.find((s) => s.enrollmentId === id) ?? null
  const reading = work.done < work.total

  const addPage = ({ out, code }, blob) => {
    const url = URL.createObjectURL(blob)
    urls.current.add(url)
    setPages((p) => [...p, { id: ++nextId, url, blob, w: out.width, h: out.height, serialNo: code?.serialNo ?? null, page: code?.page ?? null }])
  }
  const one = async (canvas, options) => {
    const r = await readPage(canvas, options)
    addPage(r, await toBlob(r.out, 'image/jpeg', 0.85))
  }
  // one page after another, so a big pile never fills the memory
  const add = (files, hints = []) => {
    files.forEach((file, i) => {
      const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
      if (!pdf && !file.type.startsWith('image/')) { toast.error(`${file.name}: choose photos or a PDF`); return }
      setWork((w) => ({ ...w, total: w.total + 1 }))
      queue.current = queue.current.then(async () => {
        if (!alive.current) return
        try {
          if (pdf) {
            const doc = await openPdf(file)
            const n = Math.min(doc.numPages, MAX_PAGES)
            setWork((w) => ({ ...w, total: w.total + n - 1 }))
            for (let p = 1; p <= n && alive.current; p += 1) {
              await one(await pdfPage(doc, p), { photo: false })
              if (p < n) setWork((w) => ({ ...w, done: w.done + 1 }))
            }
            doc.destroy?.()
          } else {
            await one(await loadPhoto(file), { photo: true, hint: hints[i] ?? null })
          }
        } catch {
          toast.error(`${file.name}: this file could not be read`)
        } finally {
          setWork((w) => ({ ...w, done: w.done + 1 }))
        }
      })
    })
  }
  useEffect(() => {
    if (started.current || !startFiles.length) return
    started.current = true
    add(startFiles)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // the papers found, in serial order
  const groups = [...new Set(pages.map((p) => p.serialNo).filter(Boolean))].sort().map((serialNo) => {
    const own = pages.filter((p) => p.serialNo === serialNo)
    const coded = new Map() // the newest picture of a page counts
    for (const p of own) if (p.page) coded.set(p.page, p)
    const use = [...[...coded].sort((a, b) => a[0] - b[0]).map(([, p]) => p), ...own.filter((p) => !p.page)]
    const copy = copyOf(serialNo)
    const ownerId = copy?.enrollmentId ?? null
    const student = studentOf(ownerId ?? students[serialNo])
    const need = copy ? withPaperPages(student?.sheetPages, copy.pages) : null
    const missing = copy ? Array.from({ length: copy.pages }, (_, i) => i + 1).filter((n) => !coded.has(n)) : []
    let problem = null
    if (!copy) problem = 'Not a paper of this subject and class'
    else if (ownerId && !student) problem = `Given to ${copy.student ?? 'a student'} of another section: upload it there`
    else if (student && isOff(student)) problem = `${student.student.fullName} is absent or exempt`
    else if (list.pagesChecked !== false && missing.length) problem = `Page ${missing.join(', ')} missing`
    else if (student && list.pagesChecked !== false) problem = pagesProblem(need, use.length)
    return { serialNo, copy, ownerId, student, use, double: own.length - use.length, problem, done: Boolean(state[serialNo]?.done) }
  })
  const unread = pages.filter((p) => !p.serialNo)
  const taken = new Set(groups.map((g) => g.student?.enrollmentId).filter(Boolean))
  const free = list.students.filter((s) => !s.answerSheetNo && !s.answerSheet && !isOff(s))
  const ready = groups.filter((g) => g.student && !g.problem && !g.done)

  const patch = (id, next) => setPages((ps) => ps.map((p) => (p.id === id ? { ...p, ...next } : p)))
  const drop = (ids) => setPages((ps) => ps.filter((p) => !ids.includes(p.id)))

  const send = async () => {
    setSending(true)
    let ok = 0
    for (const g of ready) {
      if (!alive.current) return
      setState((s) => ({ ...s, [g.serialNo]: { busy: true } }))
      let result
      try {
        const file = await buildFile(g.use.map((p) => p.blob), { name: g.serialNo, asPdf: true })
        const fd = new FormData()
        fd.append('serialNo', g.serialNo)
        fd.append('file', file)
        result = await uploadAnswerSheetService(campusId, examId, paperId, g.student.enrollmentId, fd)
      } catch { result = { success: false, message: 'The file could not be made' } }
      if (result.success) { ok += 1; onUploaded(g.student.enrollmentId, result.data) }
      if (!alive.current) return
      setState((s) => ({ ...s, [g.serialNo]: result.success ? { done: true } : { error: result.message } }))
    }
    setSending(false)
    if (ok) toast.success(`${ok} paper${ok === 1 ? '' : 's'} attached`)
    if (ok < ready.length) toast.error(`${ready.length - ok} could not be attached: see the list`)
  }

  const choose = () => input.current?.click()
  // the scanned pages are only in this window: closing it asks when some are not attached yet
  const waiting = groups.filter((g) => !g.done).length + (unread.length ? 1 : 0) > 0 || reading
  const tryClose = () => { if (sending) return; if (waiting) setAsking(true); else onClose() }
  const busy = reading || sending
  return (
    <Dialog open disablePointerDismissal onOpenChange={(o) => { if (!o) tryClose() }}>
      <DialogContent showCloseButton={!shooting}
        className={cn('flex h-[100dvh] max-h-[100dvh] w-full max-w-full flex-col gap-3 p-3 sm:h-[92vh] sm:max-w-4xl sm:p-4', shooting && 'gap-0 overflow-hidden p-0 sm:p-0')}>
        <input ref={input} type="file" multiple accept="image/*,application/pdf" className="hidden"
          onChange={(e) => { const files = [...e.target.files]; e.target.value = ''; if (files.length) add(files) }} />
        {shooting && (
          <ScanCamera count={work.total} lastUrl={pages.at(-1)?.url} scanning={reading} full={work.total >= MAX_PAGES}
            onShot={(f, quad) => add([f], [quad])}
            onGallery={() => { setShooting(false); choose() }}
            onDone={() => setShooting(false)} onCancel={() => setShooting(false)} />
        )}
        <DialogHeader className={cn(shooting && 'sr-only')}>
          <DialogTitle>Scan the pile · {list.paper.subject}</DialogTitle>
          <DialogDescription>Scan all the papers together, in any order. Every page is put with its paper by the code printed on it.</DialogDescription>
        </DialogHeader>
        {!shooting && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {hasLiveCamera() && <Button type="button" variant="outline" disabled={sending} onClick={() => setShooting(true)}><Camera className="mr-1.5 size-4" />Camera</Button>}
              <Button type="button" variant="outline" disabled={sending} onClick={choose}><FileUp className="mr-1.5 size-4" />Photos or PDF</Button>
              {reading && <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Reading page {work.done + 1} of {work.total}…</span>}
              {!reading && pages.length > 0 && <span className="text-sm text-muted-foreground">{pages.length} pages · {groups.length} papers{unread.length ? ` · ${unread.length} without a code` : ''}</span>}
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
              {!pages.length && !reading && <p className="rounded-xl border border-dashed border-border py-16 text-center text-sm text-muted-foreground">No pages yet. Take photos of the papers, or choose the PDF from the scanning machine.</p>}
              {groups.length > 0 && (
                <ul className="divide-y divide-border rounded-xl border border-border">
                  {groups.map((g) => {
                    const st = state[g.serialNo] ?? {}
                    return (
                      <li key={g.serialNo} className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2', g.done && 'bg-emerald-50/60 dark:bg-emerald-950/20')}>
                        <div className="w-24 shrink-0">
                          <p className="font-mono font-semibold">{g.serialNo}</p>
                          <p className="text-xs text-muted-foreground">{g.use.length} page{g.use.length === 1 ? '' : 's'}</p>
                        </div>
                        <Thumbs pages={g.use} />
                        <div className="min-w-44 flex-1 text-sm">
                          {g.ownerId || g.done
                            ? g.student && <p className="font-medium">{g.student.rollNo ? `${g.student.rollNo} · ` : ''}{g.student.student.fullName}</p>
                            : g.copy && (
                              <Select value={students[g.serialNo] ? String(students[g.serialNo]) : ''} disabled={sending}
                                onValueChange={(v) => setStudents((s) => ({ ...s, [g.serialNo]: Number(v) }))}>
                                <SelectTrigger className="h-8 w-full max-w-72"><SelectValue placeholder="Whose paper is this?">{(v) => (v ? studentOf(Number(v))?.student.fullName : 'Whose paper is this?')}</SelectValue></SelectTrigger>
                                <SelectContent>
                                  {free.filter((s) => !taken.has(s.enrollmentId) || students[g.serialNo] === s.enrollmentId).map((s) => (
                                    <SelectItem key={s.enrollmentId} value={String(s.enrollmentId)}>{s.rollNo ? `${s.rollNo} · ` : ''}{s.student.fullName}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            )}
                          {!g.ownerId && !g.done && g.copy && g.use[0]?.page === 1 && <NameStrip page={g.use[0]} />}
                          {g.problem && !g.done && <p className="mt-0.5 flex items-start gap-1 text-xs text-amber-700 dark:text-amber-400"><TriangleAlert className="mt-0.5 size-3 shrink-0" />{g.problem}</p>}
                          {st.error && <p className="mt-0.5 text-xs text-destructive">{st.error}</p>}
                          {!g.done && g.student?.answerSheet && !g.problem && <p className="mt-0.5 text-xs text-muted-foreground">Replaces the paper attached before</p>}
                          {g.double > 0 && !g.done && <p className="mt-0.5 text-xs text-muted-foreground">{g.double} page(s) scanned twice: the last one is used</p>}
                        </div>
                        {st.busy ? <Loader2 className="size-4 animate-spin" />
                          : g.done ? <span className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700 dark:text-emerald-400"><Check className="size-4" />Attached</span>
                            : <Button type="button" size="icon-sm" variant="ghost" title="Leave this paper out" disabled={sending} onClick={() => drop(pages.filter((p) => p.serialNo === g.serialNo).map((p) => p.id))}><Trash2 className="size-3.5" /></Button>}
                      </li>
                    )
                  })}
                </ul>
              )}
              {unread.length > 0 && (
                <section className="space-y-2 rounded-xl border border-amber-300 p-3 dark:border-amber-900">
                  <p className="text-sm font-medium">Pages without a readable code</p>
                  <p className="text-xs text-muted-foreground">A continuation sheet, or a page whose code is covered or blurred: say which paper it belongs to, take the photo again, or remove an empty page.</p>
                  <div className="flex flex-wrap gap-3">
                    {unread.map((p) => (
                      <div key={p.id} className="w-36 space-y-1.5">
                        <a href={p.url} target="_blank" rel="noreferrer"><img src={p.url} alt="Page without a code" className="h-44 w-full rounded-md border border-border bg-white object-contain" /></a>
                        <Select value="" onValueChange={(v) => patch(p.id, { serialNo: v })}>
                          <SelectTrigger className="h-8 w-full text-xs"><SelectValue>{() => 'Belongs to…'}</SelectValue></SelectTrigger>
                          <SelectContent>{copies.map((c) => <SelectItem key={c.serialNo} value={c.serialNo}>{c.serialNo}{c.student ? ` · ${c.student}` : ''}</SelectItem>)}</SelectContent>
                        </Select>
                        <Button type="button" size="xs" variant="ghost" className="w-full" onClick={() => drop([p.id])}><Trash2 className="mr-1 size-3" />Remove</Button>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>

            <DialogFooter className="items-center">
              {asking && waiting ? (
                <>
                  <span className="mr-auto text-sm font-medium text-amber-700 dark:text-amber-400">Some papers are not attached yet. Their scans are lost when you close.</span>
                  <Button type="button" variant="outline" onClick={onClose}>Close anyway</Button>
                  <Button type="button" onClick={() => setAsking(false)}>Go back</Button>
                </>
              ) : (
                <>
                  <span className="mr-auto text-sm text-muted-foreground">{ready.length ? `${ready.length} paper${ready.length === 1 ? ' is' : 's are'} ready` : ''}</span>
                  <Button type="button" variant="outline" disabled={sending} onClick={tryClose}>Close</Button>
                  <Button type="button" disabled={busy || !ready.length} onClick={send}>
                    {sending ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <Upload className="mr-1.5 size-4" />}{sending ? 'Attaching…' : `Attach ${ready.length || ''} paper${ready.length === 1 ? '' : 's'}`}
                  </Button>
                </>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

// The part of page 1 where the child's name is written, big enough to read
function NameStrip({ page }) {
  const tall = page.h / page.w
  return (
    <a href={page.url} target="_blank" rel="noreferrer" title="Open the page" className="mt-1.5 block w-full max-w-md overflow-hidden rounded border border-border bg-white" style={{ aspectRatio: 1 / (tall * 0.17) }}>
      <img src={page.url} alt="Name on the paper" style={{ marginTop: `${-tall * 19}%` }} className="w-full max-w-none" />
    </a>
  )
}

function Thumbs({ pages }) {
  return (
    <div className="flex gap-1">
      {pages.slice(0, 6).map((p, i) => (
        <a key={p.id} href={p.url} target="_blank" rel="noreferrer" title={p.page ? `Page ${p.page}` : 'Continuation sheet'} className="relative block h-14 w-10 overflow-hidden rounded border border-border bg-white">
          <img src={p.url} alt={`Page ${p.page ?? i + 1}`} loading="lazy" className="size-full object-cover object-top" />
        </a>
      ))}
      {pages.length > 6 && <span className="self-center text-xs text-muted-foreground">+{pages.length - 6}</span>}
    </div>
  )
}
