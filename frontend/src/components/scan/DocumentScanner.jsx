import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  ArrowDownWideNarrow, Camera, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Crop, ImagePlus, Loader2, RotateCcw, RotateCw, Trash2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  FILTERS, FULL_PAGE, buildFile, detectCorners, fileSize, hasLiveCamera, loadPhoto, scanPage, toBlob,
} from '@/lib/docScan'
import EdgeEditor from './EdgeEditor'
import ScanCamera from './ScanCamera'

let nextId = 0

// A small copy of a canvas as a picture link (for the screen only).
const previewUrl = async (canvas, max = 1400) => {
  const k = Math.min(1, max / Math.max(canvas.width, canvas.height))
  let c = canvas
  if (k < 1) {
    c = document.createElement('canvas')
    c.width = Math.round(canvas.width * k)
    c.height = Math.round(canvas.height * k)
    c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height)
  }
  return URL.createObjectURL(await toBlob(c, 'image/jpeg', 0.8))
}

// Scan pages like a scanner app: each photo's paper edges are found (drag the corners to fix
// them), the page is straightened and cleaned (Auto colour / Grey / Black & white / Original),
// pages can be turned, added (camera or gallery), moved and removed. "Use" gives ONE compressed
// file: a PDF, or a JPG for a single page when `allowPicture`.
// `startCamera` opens on the document camera (live, when the browser allows it): one tap per page,
// each shot scanned at once, Done = this review to edit the pages before using them.
// Pages stay in the order they were taken / chosen (photos are scanned one after another).
// Mount it with `key` per new scan; keep it mounted (open = false) to edit the pages again.
// `needPages` { count, text, problem(n) }: the file must have exactly `count` pages (e.g. an answer
// copy: answer sheet + continuation sheets); "Use" stays off and the footer says what is missing.
export default function DocumentScanner({ open, initialFiles = [], startCamera = false, name = 'scan', allowPicture = true, maxBytes, maxPages = 20, needPages = null, onClose, onDone }) {
  const MAX_PAGES = Math.max(maxPages, needPages?.count ?? 0)
  const [pages, setPages] = useState([])
  const [currentId, setCurrentId] = useState(null)
  const [editing, setEditing] = useState(false)
  const [asPdf, setAsPdf] = useState(true)
  const [building, setBuilding] = useState(false)
  const [built, setBuilt] = useState(null) // { done, total } while the file is made
  const [adding, setAdding] = useState(0)
  const live = hasLiveCamera()
  const [shooting, setShooting] = useState(startCamera && live)
  const camera = useRef(null)
  const gallery = useRef(null)
  const photos = useRef(new Map()) // page id -> photo canvas (the last few only)
  const urls = useRef(new Set())
  const started = useRef(false)
  const queue = useRef(Promise.resolve()) // photos are scanned one at a time, in order
  const taken = useRef(0) // pages added or waiting (the limit counts both)

  const track = (url) => { urls.current.add(url); return url }
  const drop = (url) => { if (url) { URL.revokeObjectURL(url); urls.current.delete(url) } }
  useEffect(() => () => { for (const u of urls.current) URL.revokeObjectURL(u) }, [])

  const photoOf = async (page) => {
    const cache = photos.current
    if (cache.has(page.id)) return cache.get(page.id)
    const c = await loadPhoto(page.file)
    cache.set(page.id, c)
    while (cache.size > 2) cache.delete(cache.keys().next().value)
    return c
  }

  const process = async (page) => {
    const photo = await photoOf(page)
    await new Promise((r) => setTimeout(r, 0))
    const out = scanPage(photo, page)
    const blob = await toBlob(out, 'image/jpeg', 0.9)
    return { blob, url: track(URL.createObjectURL(blob)), thumb: track(await previewUrl(out, 200)), w: out.width, h: out.height }
  }

  // `hints`: the outline the live camera saw for each photo (used when the photo itself is unclear)
  const addFiles = (list, hints = []) => {
    const files = [...list].filter((f) => f.type.startsWith('image/'))
    if (!files.length) { toast.error('Choose photos (JPG, PNG…)'); return }
    const room = Math.max(0, MAX_PAGES - taken.current)
    if (files.length > room) toast.error(`At most ${MAX_PAGES} pages: ${files.length - room} photo(s) left out`)
    const use = files.slice(0, room)
    taken.current += use.length
    setAdding((n) => n + use.length)
    use.forEach((file, i) => {
      queue.current = queue.current.then(async () => {
        try {
          const photo = await loadPhoto(file)
          const id = ++nextId
          photos.current.set(id, photo)
          while (photos.current.size > 2) photos.current.delete(photos.current.keys().next().value)
          await new Promise((r) => setTimeout(r, 0))
          const page = { id, file, quad: detectCorners(photo, hints[i] ?? null), filter: 'auto', turns: 0, photoUrl: track(await previewUrl(photo)) }
          const res = await process(page)
          setPages((ps) => [...ps, { ...page, out: res }])
          setCurrentId(id)
        } catch {
          taken.current -= 1
          toast.error(`${file.name}: this picture cannot be opened`)
        } finally {
          setAdding((n) => n - 1)
        }
      })
    })
  }

  useEffect(() => {
    if (started.current || !initialFiles.length) return
    started.current = true
    addFiles(initialFiles)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const current = Math.max(0, pages.findIndex((p) => p.id === currentId))
  const page = pages[current] ?? null

  const change = async (patch) => {
    if (!page) return
    const next = { ...page, ...patch }
    setPages((ps) => ps.map((p) => (p.id === page.id ? { ...next, busy: true } : p)))
    try {
      const res = await process(next)
      setPages((ps) => ps.map((p) => {
        if (p.id !== page.id) return p
        drop(p.out?.url); drop(p.out?.thumb)
        return { ...p, out: res, busy: false }
      }))
    } catch {
      toast.error('Could not scan this page')
      setPages((ps) => ps.map((p) => (p.id === page.id ? { ...p, busy: false } : p)))
    }
  }

  const remove = () => {
    if (!page) return
    drop(page.out?.url); drop(page.out?.thumb); drop(page.photoUrl)
    photos.current.delete(page.id)
    taken.current -= 1
    const rest = pages.filter((p) => p.id !== page.id)
    setPages(rest)
    setCurrentId(rest[Math.min(current, rest.length - 1)]?.id ?? null)
  }
  // move the open page to position `to` (0 = first)
  const moveTo = (to) => {
    if (to < 0 || to >= pages.length || to === current) return
    const copy = [...pages]
    const [p] = copy.splice(current, 1)
    copy.splice(to, 0, p)
    setPages(copy)
  }
  const move = (by) => moveTo(current + by)
  // gallery photos in the order they were taken (the picker may give them in another order)
  const byTime = () => setPages((ps) => [...ps].sort((a, b) => (a.file.lastModified || 0) - (b.file.lastModified || 0)))

  const finish = async () => {
    if (!pages.length || pages.some((p) => p.busy)) return
    if (needPages && needPages.problem(pages.length)) { toast.error(needPages.problem(pages.length)); return }
    setBuilding(true)
    setBuilt({ done: 0, total: pages.length })
    try {
      const file = await buildFile(pages.map((p) => p.out.blob), {
        asPdf: asPdf || !allowPicture || pages.length > 1,
        name,
        onProgress: (done, total) => setBuilt({ done, total }),
        ...(maxBytes ? { maxBytes } : {}),
      })
      if (maxBytes && file.size > maxBytes) { toast.error(`Still too big (${fileSize(file.size)}): remove a page`); return }
      onDone(file, pages.length)
    } catch {
      toast.error('Could not make the file. Try again.')
    } finally {
      setBuilding(false)
      setBuilt(null)
    }
  }

  const pick = (ref) => ref.current?.click()
  const takePhoto = () => (live ? setShooting(true) : pick(camera))
  const onPicked = (e) => {
    const list = e.target.files
    if (list?.length) addFiles(list)
    e.target.value = ''
  }
  const busy = building || adding > 0 || pages.some((p) => p.busy)
  const single = pages.length === 1 && allowPicture

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !building) onClose() }}>
      <DialogContent showCloseButton={!shooting}
        className={cn('flex h-[100dvh] max-h-[100dvh] w-full max-w-full flex-col gap-3 p-3 sm:h-[92vh] sm:max-w-4xl sm:p-4', shooting && 'gap-0 overflow-hidden p-0 sm:p-0')}>
        {shooting && (
          <ScanCamera count={pages.length + adding} lastUrl={pages.at(-1)?.out.thumb} scanning={adding > 0}
            full={pages.length + adding >= MAX_PAGES}
            onShot={(f, quad) => addFiles([f], [quad])}
            onGallery={() => { setShooting(false); pick(gallery) }}
            onDone={() => setShooting(false)}
            onCancel={() => (pages.length || adding ? setShooting(false) : onClose())} />
        )}
        <DialogHeader className={cn(shooting && 'sr-only')}>
          <DialogTitle>Scan pages</DialogTitle>
          <DialogDescription>
            {editing ? 'Drag the four corners to the edges of the paper.' : 'Each photo is straightened and cleaned like a scanner. Check every page, then use them.'}
          </DialogDescription>
        </DialogHeader>

        <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPicked} />
        <input ref={gallery} type="file" accept="image/*" multiple className="hidden" onChange={onPicked} />

        {/* the page */}
        <div className={cn('relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-xl bg-muted/60', shooting && 'hidden')}>
          {!page && (
            <div className="flex flex-col items-center gap-3 p-6 text-center text-sm text-muted-foreground">
              {adding ? <><Loader2 className="size-6 animate-spin" />Scanning…</> : (
                <>
                  <p>No pages yet.</p>
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button type="button" onClick={takePhoto}><Camera className="mr-1.5 size-4" />Take photo</Button>
                    <Button type="button" variant="outline" onClick={() => pick(gallery)}><ImagePlus className="mr-1.5 size-4" />Choose photos</Button>
                  </div>
                </>
              )}
            </div>
          )}
          {page && editing && (
            <EdgeEditor key={page.id} src={page.photoUrl} quad={page.quad}
              onCancel={() => setEditing(false)}
              onApply={(quad) => { setEditing(false); change({ quad }) }}
              onAuto={async () => detectCorners(await photoOf(page))}
              fullPage={FULL_PAGE} />
          )}
          {page && !editing && (
            <>
              <img src={page.out.url} alt={`Page ${current + 1}`} className="max-h-full max-w-full object-contain shadow-md" />
              {page.busy && <div className="absolute inset-0 flex items-center justify-center bg-background/40"><Loader2 className="size-6 animate-spin" /></div>}
              <span className="absolute left-2 top-2 rounded-full bg-background/80 px-2 py-0.5 text-xs">Page {current + 1} of {pages.length}</span>
            </>
          )}
        </div>

        {/* page tools */}
        {page && !editing && !shooting && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {FILTERS.map((f) => (
                <button key={f.value} type="button" disabled={page.busy} aria-pressed={page.filter === f.value}
                  onClick={() => change({ filter: f.value })}
                  className={cn('rounded-full border px-3 py-1 text-sm', page.filter === f.value ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:bg-muted')}>
                  {f.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <Button type="button" size="sm" variant="outline" disabled={page.busy} onClick={() => setEditing(true)}><Crop className="mr-1 size-3.5" />Edges</Button>
              <Button type="button" size="sm" variant="outline" disabled={page.busy} onClick={() => change({ turns: page.turns - 1 })} aria-label="Turn left"><RotateCcw className="size-3.5" /></Button>
              <Button type="button" size="sm" variant="outline" disabled={page.busy} onClick={() => change({ turns: page.turns + 1 })} aria-label="Turn right"><RotateCw className="size-3.5" /></Button>
              <span className="ml-1 text-xs text-muted-foreground">Move:</span>
              <Button type="button" size="sm" variant="ghost" disabled={current === 0} onClick={() => moveTo(0)} aria-label="Make it the first page"><ChevronsLeft className="size-4" /></Button>
              <Button type="button" size="sm" variant="ghost" disabled={current === 0} onClick={() => move(-1)} aria-label="Move page earlier"><ChevronLeft className="size-4" /></Button>
              <Button type="button" size="sm" variant="ghost" disabled={current >= pages.length - 1} onClick={() => move(1)} aria-label="Move page later"><ChevronRight className="size-4" /></Button>
              <Button type="button" size="sm" variant="ghost" disabled={current >= pages.length - 1} onClick={() => moveTo(pages.length - 1)} aria-label="Make it the last page"><ChevronsRight className="size-4" /></Button>
              {pages.length > 1 && (
                <Button type="button" size="sm" variant="ghost" onClick={byTime} title="Put the pages in the order the photos were taken"><ArrowDownWideNarrow className="mr-1 size-3.5" />By time taken</Button>
              )}
              <Button type="button" size="sm" variant="ghost" className="text-destructive" onClick={remove}><Trash2 className="mr-1 size-3.5" />Remove page</Button>
            </div>
          </div>
        )}

        {/* all pages */}
        {!editing && !shooting && pages.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {pages.map((p, i) => (
              <button key={p.id} type="button" onClick={() => setCurrentId(p.id)} aria-label={`Page ${i + 1}`}
                className={cn('relative h-16 w-12 shrink-0 overflow-hidden rounded-md border-2 bg-background', i === current ? 'border-primary' : 'border-transparent')}>
                <img src={p.out.thumb} alt="" loading="lazy" className="size-full object-cover" />
                <span className="absolute bottom-0 right-0 rounded-tl bg-background/85 px-1 text-[10px]">{i + 1}</span>
              </button>
            ))}
            {adding > 0 && <div className="flex h-16 w-12 shrink-0 items-center justify-center rounded-md border border-dashed"><Loader2 className="size-4 animate-spin" /></div>}
            <Button type="button" size="sm" variant="outline" className="shrink-0" disabled={pages.length >= MAX_PAGES} onClick={takePhoto}><Camera className="mr-1 size-3.5" />Add page</Button>
            <Button type="button" size="sm" variant="ghost" className="shrink-0" disabled={pages.length >= MAX_PAGES} onClick={() => pick(gallery)}><ImagePlus className="mr-1 size-3.5" />From gallery</Button>
          </div>
        )}

        {!editing && !shooting && (
          <DialogFooter className="flex-row flex-wrap items-center gap-2 sm:justify-between">
            {single ? (
              <div className="flex items-center gap-1 text-sm">
                <span className="text-muted-foreground">Save as</span>
                {[[true, 'PDF'], [false, 'Picture (JPG)']].map(([v, label]) => (
                  <button key={label} type="button" aria-pressed={asPdf === v} onClick={() => setAsPdf(v)}
                    className={cn('rounded-full border px-2.5 py-0.5', asPdf === v ? 'border-primary bg-primary/10 text-primary' : 'border-border')}>{label}</button>
                ))}
              </div>
            ) : <span className="text-sm text-muted-foreground">{pages.length ? `${pages.length} pages in this order · one PDF` : ''}{MAX_PAGES > 20 && pages.length && !needPages ? ` (up to ${MAX_PAGES})` : ''}</span>}
            {needPages && (
              <span className={cn('w-full text-xs', needPages.problem(pages.length) ? 'font-medium text-destructive' : 'text-emerald-700 dark:text-emerald-400')}>
                {needPages.problem(pages.length) ?? `All ${needPages.count} pages are here (${needPages.text})`}
              </span>
            )}
            <div className="ml-auto flex gap-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={building}>Cancel</Button>
              <Button type="button" onClick={finish} disabled={busy || !pages.length || Boolean(needPages?.problem(pages.length))}>
                {building ? <><Loader2 className="mr-1.5 size-4 animate-spin" />{built && built.total > 1 ? `Making the PDF… ${built.done} / ${built.total}` : 'Making the file…'}</> : `Use ${pages.length || ''} page${pages.length === 1 ? '' : 's'}`}
              </Button>
            </div>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}
