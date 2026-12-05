import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Loader2, Minus, Plus, Maximize2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { usePageAspect } from '../hooks/usePdfDoc'
import { chapterOfPage, pagesText } from '../utils/lectureFormat'
import PdfPageCanvas from './PdfPageCanvas'

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2]

function ReaderPage({ doc, pageNo, width, near, fallbackAspect, setRef }) {
  const aspect = usePageAspect(near ? doc : null, pageNo, fallbackAspect)
  const height = Math.round(width * (aspect || fallbackAspect))
  return (
    <div ref={setRef} data-page={pageNo} className="relative mx-auto bg-white shadow-md ring-1 ring-black/5" style={{ width, height }}>
      {near ? <PdfPageCanvas doc={doc} pageNo={pageNo} width={width} height={height} /> : null}
      <span className="absolute bottom-1 right-2 rounded bg-black/40 px-1.5 text-[10px] text-white">{pageNo}</span>
    </div>
  )
}

// Reading a course PDF: pages one under the other (drawn only when near the screen), chapter list
// on the side, page numbers, zoom. `onPage(page)` tells the parent which page is on screen.
// `compact` (narrow places such as the whiteboard's side panel): chapters in a dropdown, no column.
export default function PdfReader({ doc, chapters = [], startPage = 1, onPage, className, compact = false }) {
  const scrollRef = useRef(null)
  const pageRefs = useRef(new Map())
  const [width, setWidth] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [near, setNear] = useState(() => new Set([startPage, startPage + 1]))
  const [current, setCurrent] = useState(startPage)
  const firstAspect = usePageAspect(doc, 1)
  const total = doc?.numPages ?? 0

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return undefined
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const pageWidth = Math.max(200, Math.round(Math.min(width - 32, 1000) * zoom))

  // draw only pages close to the screen
  useEffect(() => {
    const root = scrollRef.current
    if (!root || !total) return undefined
    const io = new IntersectionObserver((entries) => {
      setNear((old) => {
        const next = new Set(old)
        for (const e of entries) {
          const n = Number(e.target.dataset.page)
          if (e.isIntersecting) next.add(n)
          else next.delete(n)
        }
        return next
      })
    }, { root, rootMargin: '1200px 0px' })
    for (const el of pageRefs.current.values()) io.observe(el)
    return () => io.disconnect()
  }, [total, pageWidth])

  // which page is on screen
  const onScroll = () => {
    const root = scrollRef.current
    if (!root) return
    const mid = root.scrollTop + root.clientHeight / 3
    let found = 1
    for (const [n, el] of pageRefs.current) if (el.offsetTop <= mid && n > found) found = n
    if (found !== current) { setCurrent(found); onPage?.(found) }
  }

  const go = (n, smooth = true) => {
    const p = Math.min(Math.max(1, n), total)
    const el = pageRefs.current.get(p)
    if (el && scrollRef.current) scrollRef.current.scrollTo({ top: el.offsetTop - 12, behavior: smooth ? 'smooth' : 'auto' })
  }

  // open at the asked page once the pages are laid out
  const jumped = useRef(false)
  useEffect(() => {
    if (jumped.current || !total || !width || startPage <= 1) return
    jumped.current = true
    requestAnimationFrame(() => go(startPage, false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [total, width])

  const chapter = chapterOfPage(chapters, current)

  return (
    <div className={cn('flex min-h-0 overflow-hidden rounded-2xl border border-border bg-card', className)}>
      {chapters.length > 0 && !compact && (
        <aside className="hidden w-60 shrink-0 overflow-y-auto border-r border-border p-2 md:block">
          <p className="px-2 pb-1 text-xs font-semibold text-muted-foreground">Chapters</p>
          {chapters.map((c) => (
            <button
              key={c.id ?? c.number}
              type="button"
              onClick={() => go(c.startPage)}
              className={cn(
                'block w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted',
                chapter && (chapter.id ?? chapter.number) === (c.id ?? c.number) && 'bg-primary/10 font-medium text-primary',
              )}
            >
              <span className="line-clamp-2">{c.number}. {c.title}</span>
              <span className="text-[11px] text-muted-foreground">{pagesText(c.startPage, c.endPage)}</span>
            </button>
          ))}
        </aside>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-1.5 text-sm">
          <Button size="icon-sm" variant="ghost" disabled={current <= 1} onClick={() => go(current - 1)} title="Previous page"><ChevronLeft className="size-4" /></Button>
          <span className="flex items-center gap-1 tabular-nums">
            <input
              key={current}
              defaultValue={current}
              aria-label="Page"
              className="h-7 w-12 rounded border border-border bg-background text-center"
              onKeyDown={(e) => { if (e.key === 'Enter') go(Number(e.currentTarget.value) || current) }}
            />
            / {total || '…'}
          </span>
          <Button size="icon-sm" variant="ghost" disabled={current >= total} onClick={() => go(current + 1)} title="Next page"><ChevronRight className="size-4" /></Button>
          {chapter && !compact && <span className="hidden truncate text-xs text-muted-foreground sm:inline">Chapter {chapter.number}: {chapter.title}</span>}
          <span className="ml-auto flex items-center gap-1">
            <Button size="icon-sm" variant="ghost" title="Zoom out" disabled={zoom <= ZOOMS[0]} onClick={() => setZoom((z) => [...ZOOMS].reverse().find((v) => v < z) ?? z)}><Minus className="size-4" /></Button>
            <span className="w-12 text-center text-xs tabular-nums">{Math.round(zoom * 100)}%</span>
            <Button size="icon-sm" variant="ghost" title="Zoom in" disabled={zoom >= ZOOMS[ZOOMS.length - 1]} onClick={() => setZoom((z) => ZOOMS.find((v) => v > z) ?? z)}><Plus className="size-4" /></Button>
            <Button size="icon-sm" variant="ghost" title="Fit width" onClick={() => setZoom(1)}><Maximize2 className="size-4" /></Button>
          </span>
        </div>
        {chapters.length > 0 && (
          <div className={cn('border-b border-border px-3 py-1.5', !compact && 'md:hidden')}>
            <select
              className="h-8 w-full rounded-md border border-border bg-background px-2 text-sm"
              value={chapter ? String(chapter.id ?? chapter.number) : ''}
              onChange={(e) => { const c = chapters.find((x) => String(x.id ?? x.number) === e.target.value); if (c) go(c.startPage) }}
            >
              <option value="" disabled>Go to chapter…</option>
              {chapters.map((c) => <option key={c.id ?? c.number} value={String(c.id ?? c.number)}>{c.number}. {c.title}</option>)}
            </select>
          </div>
        )}
        <div ref={scrollRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-auto bg-muted/40 p-4">
          {!doc ? (
            <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-5 animate-spin" /> Opening the PDF…</div>
          ) : width > 0 && (
            <div className="space-y-4" style={{ minWidth: pageWidth }}>
              {Array.from({ length: total }, (_, i) => i + 1).map((n) => (
                <ReaderPage
                  key={n}
                  doc={doc}
                  pageNo={n}
                  width={pageWidth}
                  near={near.has(n)}
                  fallbackAspect={firstAspect}
                  setRef={(el) => { if (el) pageRefs.current.set(n, el); else pageRefs.current.delete(n) }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
