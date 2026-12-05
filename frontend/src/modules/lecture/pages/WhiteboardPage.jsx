import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import {
  ArrowLeft, ArrowUpRight, BookOpen, ChevronLeft, ChevronRight, Circle, Download, Eraser, Eye, EyeOff, FilePlus2,
  Hand, Highlighter, Maximize, Minimize, Minus, MousePointer2, NotebookPen, PenLine, Plus, Redo2, Slash,
  Square, Trash2, Type, Undo2, Loader2, CheckCircle2, AlertTriangle, PaintBucket,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useFeeCampus } from '@/modules/fees/hooks/useFeeCampus'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import InkLayer from '../components/InkLayer'
import PdfPageCanvas from '../components/PdfPageCanvas'
import LectureLogDialog from '../components/LectureLogDialog'
import SideContentPanel from '../components/SideContentPanel'
import { usePdfDoc, usePageAspect } from '../hooks/usePdfDoc'
import { boardService, savePageService, updateBoardService, deletePageService, optionsService, openBoardService } from '../services/lecture.service'
import { BACKGROUNDS, BLANK_ASPECT, COLORS, drawBackground, textFont } from '../utils/ink'
import { chapterOfPage, pagesText, withCampus } from '../utils/lectureFormat'

const TOOLS = [
  { kind: 'pen', label: 'Pen', key: 'P', icon: PenLine },
  { kind: 'hl', label: 'Highlighter (marker)', key: 'H', icon: Highlighter },
  { kind: 'line', label: 'Line (Shift = straight)', key: 'L', icon: Slash },
  { kind: 'arrow', label: 'Arrow', key: 'A', icon: ArrowUpRight },
  { kind: 'rect', label: 'Rectangle (Shift = square)', key: 'R', icon: Square },
  { kind: 'ellipse', label: 'Circle / ellipse (Shift = circle)', key: 'O', icon: Circle },
  { kind: 'text', label: 'Text', key: 'T', icon: Type },
  { kind: 'eraser', label: 'Eraser (removes whole strokes)', key: 'E', icon: Eraser },
  { kind: 'laser', label: 'Laser pointer (not saved)', key: 'K', icon: MousePointer2 },
  { kind: 'hand', label: 'Move the page (when zoomed in)', key: 'M', icon: Hand },
]
const SIZE_LABELS = ['Thin', 'Medium', 'Thick']
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3]
const SAVE_DELAY = 2500

// Course content beside the board: which side and how wide (share of the window), per browser.
const LAYOUT_KEY = 'lecture.sidePanel'
const readLayout = () => {
  try {
    const v = JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? 'null')
    if (v && (v.side === 'left' || v.side === 'right') && v.frac > 0.15 && v.frac < 0.8) return v
  } catch { /* ignore */ }
  return { side: 'right', frac: 0.42 }
}

const IconBtn = ({ label, active, className, children, ...props }) => (
  <button
    type="button"
    {...props}
    title={label}
    aria-label={label}
    className={cn(
      'flex size-8 shrink-0 items-center justify-center rounded-lg text-slate-200 transition hover:bg-white/10 disabled:opacity-35 disabled:hover:bg-transparent',
      active && 'bg-white/20 text-white ring-1 ring-white/40',
      className,
    )}
  >
    {children}
  </button>
)

// Lecture → whiteboard. A course PDF (one page at a time, written on) or a blank board with its
// own pages. Writing is saved by itself a few seconds after the teacher stops writing.
export default function WhiteboardPage() {
  const { boardId } = useParams()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { campusId, canPick } = useFeeCampus()
  const q = useFeeQuery(campusId && boardId ? `${campusId}|board|${boardId}` : null, () => boardService(campusId, boardId))
  const board = q.data?.board ?? null
  const material = board?.material ?? null
  const pdf = usePdfDoc(material?.fileUrl ?? null)
  const opts = useFeeQuery(campusId ? `${campusId}|lecture-options` : null, () => optionsService(campusId))

  // writing per page: { [pageNo]: strokes[] }
  const [pages, setPages] = useState({})
  const [pagesFor, setPagesFor] = useState(null)
  if (board && pagesFor !== board.id) {
    setPagesFor(board.id)
    setPages(board.pages ?? {})
  }
  const [background, setBackground] = useState('plain')
  const [bgFor, setBgFor] = useState(null)
  if (board && bgFor !== board.id) { setBgFor(board.id); setBackground(board.background ?? 'plain') }
  const [blankCount, setBlankCount] = useState(1)
  const [countFor, setCountFor] = useState(null)
  if (board && countFor !== board.id) { setCountFor(board.id); setBlankCount(Math.max(1, board.pageCount || 1)) }

  const chapters = material?.chapters ?? []
  const pageCount = material ? (pdf.numPages || material.pageCount || 1) : blankCount
  const wanted = Number(params.get('page')) || (() => {
    const ch = chapters.find((c) => String(c.id) === params.get('chapter'))
    return ch?.startPage ?? 1
  })()
  const page = Math.min(Math.max(1, wanted), Math.max(1, pageCount))
  const strokes = pages[page] ?? pages[String(page)] ?? []
  const chapter = chapterOfPage(chapters, page)

  const [tool, setTool] = useState({ kind: 'pen', color: COLORS[1], size: 1, fill: false })
  const [hidden, setHidden] = useState(false)
  const [zoom, setZoom] = useState('page') // 'page' | 'width' | number (x fit page)
  const [full, setFull] = useState(false)
  const [textDraft, setTextDraft] = useState(null) // { x, y, value }
  const [logOpen, setLogOpen] = useState(false)
  const [history, setHistory] = useState({}) // page -> { past: [], future: [] }
  const [historyFor, setHistoryFor] = useState(null)
  if (board && historyFor !== board.id) { setHistoryFor(board.id); setHistory({}) }
  const [saveState, setSaveState] = useState('saved') // saved | pending | saving | error

  // ── course content beside the board (URL: side = 'list' | material id, sidePage) ──
  const sideParam = params.get('side')
  const sideOpen = sideParam !== null
  const sideMaterialId = /^\d+$/.test(sideParam ?? '') ? Number(sideParam) : null
  const sideStartPage = Number(params.get('sidePage')) || 1
  const [sideInfo, setSideInfo] = useState(null) // { material, page } shown in the panel
  const [layout, setLayout] = useState(readLayout)
  useEffect(() => { try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout)) } catch { /* ignore */ } }, [layout])
  const rowRef = useRef(null)

  const scrollRef = useRef(null)
  const inkCanvas = useRef(null)
  const pdfCanvas = useRef(null)
  const dirty = useRef(new Set())
  const pagesRef = useRef(pages)
  const timer = useRef(0)
  const saving = useRef(false)
  useEffect(() => { pagesRef.current = pages }, [pages])

  // ── stage size ─────────────────────────────────────────────────────────────
  const [box, setBox] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return undefined
    const ro = new ResizeObserver(([entry]) => {
      const r = entry.contentRect
      setBox({ w: Math.floor(r.width), h: Math.floor(r.height) })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [board?.id])
  const pdfAspect = usePageAspect(pdf.doc, page)
  const aspect = material ? pdfAspect : BLANK_ASPECT
  const pad = 24
  const cw = Math.max(100, box.w - pad * 2)
  const ch = Math.max(100, box.h - pad * 2)
  const fitPage = Math.min(cw, ch / aspect)
  const W = Math.round(zoom === 'width' ? cw : zoom === 'page' ? fitPage : fitPage * zoom)
  const H = Math.round(W * aspect)
  const zoomPct = Math.round((W / fitPage) * 100)

  // ── saving ─────────────────────────────────────────────────────────────────
  const flush = useCallback(async () => {
    clearTimeout(timer.current)
    if (saving.current || !campusId || !boardId) return
    saving.current = true
    let failed = false
    while (dirty.current.size) {
      const [p] = dirty.current
      dirty.current.delete(p)
      setSaveState('saving')
      const r = await savePageService(campusId, boardId, p, pagesRef.current[p] ?? [])
      if (!r.success) {
        dirty.current.add(p)
        failed = true
        toast.error(r.message || 'The writing could not be saved')
        break
      }
    }
    saving.current = false
    setSaveState(failed ? 'error' : dirty.current.size ? 'pending' : 'saved')
  }, [campusId, boardId])

  const markDirty = (p) => {
    dirty.current.add(p)
    setSaveState('pending')
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, SAVE_DELAY)
  }

  // save when leaving the page / closing the tab
  useEffect(() => {
    const pending = dirty.current // the same Set for the whole life of the page
    const warn = (e) => {
      if (!pending.size) return
      flush()
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => { window.removeEventListener('beforeunload', warn); if (pending.size) flush() }
  }, [flush])

  // ── changing the writing (with undo / redo) ────────────────────────────────
  const h = history[page] ?? { past: [], future: [] }
  const setHist = (next) => setHistory((all) => ({ ...all, [page]: next }))
  const change = (next) => {
    setHist({ past: [...h.past, strokes].slice(-100), future: [] })
    setPages((all) => ({ ...all, [page]: next }))
    markDirty(page)
  }
  const undo = () => {
    if (!h.past.length) return
    setHist({ past: h.past.slice(0, -1), future: [...h.future, strokes] })
    setPages((all) => ({ ...all, [page]: h.past[h.past.length - 1] }))
    markDirty(page)
  }
  const redo = () => {
    if (!h.future.length) return
    setHist({ past: [...h.past, strokes], future: h.future.slice(0, -1) })
    setPages((all) => ({ ...all, [page]: h.future[h.future.length - 1] }))
    markDirty(page)
  }
  const canUndo = h.past.length > 0
  const canRedo = h.future.length > 0

  const addStroke = (s) => change([...strokes, s])
  const eraseStrokes = (idx) => { const gone = new Set(idx); change(strokes.filter((_, i) => !gone.has(i))) }
  const clearPage = () => {
    if (!strokes.length) return
    change([])
    toast('Page cleared (Undo brings it back)')
  }

  const commitText = () => {
    const d = textDraft
    setTextDraft(null)
    if (!d || !d.value.trim()) return
    addStroke({ t: 'text', c: tool.color, s: [18, 28, 44][tool.size], x: d.x, y: d.y, v: d.value.replace(/\s+$/, '') })
  }

  // ── pages ──────────────────────────────────────────────────────────────────
  const goTo = (p) => {
    const n = Math.min(Math.max(1, p), pageCount)
    if (n === page) return
    commitText()
    if (dirty.current.size) flush()
    const next = new URLSearchParams(params)
    next.set('page', String(n))
    next.delete('chapter')
    setParams(next, { replace: true })
  }
  const addBlankPage = async () => {
    const n = blankCount + 1
    const r = await updateBoardService(campusId, boardId, { pageCount: n })
    if (!r.success) { toast.error(r.message); return }
    setBlankCount(n)
    const next = new URLSearchParams(params)
    next.set('page', String(n))
    setParams(next, { replace: true })
  }
  const removeBlankPage = async () => {
    if (blankCount <= 1) return
    await flush()
    const r = await deletePageService(campusId, boardId, page)
    if (!r.success) { toast.error(r.message); return }
    setPages((all) => {
      const out = {}
      for (const [k, v] of Object.entries(all)) {
        const n = Number(k)
        if (n < page) out[n] = v
        else if (n > page) out[n - 1] = v
      }
      return out
    })
    setHistory({})
    setBlankCount((c) => c - 1)
    if (page > blankCount - 1) goTo(blankCount - 1)
    toast.success('Page removed')
  }
  const changeBackground = async (v) => {
    setBackground(v)
    if (v === 'dark' && tool.color === COLORS[0]) setTool((t) => ({ ...t, color: COLORS[7] }))
    if (v !== 'dark' && tool.color === COLORS[7]) setTool((t) => ({ ...t, color: COLORS[0] }))
    const r = await updateBoardService(campusId, boardId, { background: v })
    if (!r.success) toast.error(r.message)
  }

  // blank page background
  const bgRef = useRef(null)
  useEffect(() => {
    if (material || !bgRef.current || W < 2) return
    const c = bgRef.current
    const ratio = Math.min(window.devicePixelRatio || 1, 2.5)
    c.width = Math.round(W * ratio)
    c.height = Math.round(H * ratio)
    const ctx = c.getContext('2d')
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    drawBackground(ctx, background, W, H)
  }, [material, background, W, H, page])

  // ── full screen ────────────────────────────────────────────────────────────
  useEffect(() => {
    const on = () => setFull(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', on)
    return () => document.removeEventListener('fullscreenchange', on)
  }, [])
  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen?.()
    else document.documentElement.requestFullscreen?.().catch(() => toast.error('Full screen is not allowed by this browser'))
  }

  // ── download the page as a picture ─────────────────────────────────────────
  const download = () => {
    const ink = inkCanvas.current
    if (!ink) return
    const out = document.createElement('canvas')
    out.width = ink.width
    out.height = ink.height
    const ctx = out.getContext('2d')
    if (material && pdfCanvas.current) ctx.drawImage(pdfCanvas.current, 0, 0, out.width, out.height)
    else if (bgRef.current) ctx.drawImage(bgRef.current, 0, 0, out.width, out.height)
    ctx.drawImage(ink, 0, 0)
    out.toBlob((blob) => {
      if (!blob) return
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `${(board?.title || 'whiteboard').replace(/[^\w\s-]/g, '').trim() || 'whiteboard'} - page ${page}.png`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    }, 'image/png')
  }

  // ── course content panel ───────────────────────────────────────────────────
  const setSide = (value, sidePage = null) => {
    const next = new URLSearchParams(params)
    if (value === null) { next.delete('side'); next.delete('sidePage') } else next.set('side', String(value))
    if (sidePage && sidePage > 1) next.set('sidePage', String(sidePage)); else next.delete('sidePage')
    setParams(next, { replace: true })
    if (value === null || value === 'list') setSideInfo(null)
  }
  const toggleSide = () => setSide(sideOpen ? null : 'list')
  const onSidePage = (info) => {
    setSideInfo(info)
    const next = new URLSearchParams(params)
    if (info.page > 1) next.set('sidePage', String(info.page)); else next.delete('sidePage')
    setParams(next, { replace: true })
  }
  // open the book's page on the file's own board (writing on the book itself)
  const writeOnPage = async (materialId, pageNo) => {
    commitText()
    await flush()
    const r = await openBoardService(campusId, { materialId })
    if (!r.success) { toast.error(r.message); return }
    navigate(withCampus(`/portal/lecture/board/${r.data.id}`, campusId, canPick, { page: pageNo }))
  }
  const startDrag = (e) => {
    e.preventDefault()
    const row = rowRef.current
    if (!row) return
    const move = (ev) => {
      const r = row.getBoundingClientRect()
      setLayout((l) => {
        const x = l.side === 'right' ? r.right - ev.clientX : ev.clientX - r.left
        return { ...l, frac: Math.min(0.7, Math.max(0.2, x / r.width)) }
      })
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      document.body.style.cursor = ''
    }
    document.body.style.cursor = 'col-resize'
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  // ── keyboard ───────────────────────────────────────────────────────────────
  const keys = useRef({})
  useEffect(() => { keys.current = { undo, redo, goTo, page, toggleFull, toggleSide } })
  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return
      if (e.target?.closest?.('[data-side-panel]')) return // keys inside the course content panel belong to it
      const k = keys.current
      const ctrl = e.ctrlKey || e.metaKey
      if (ctrl && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) k.redo(); else k.undo(); return }
      if (ctrl && e.key.toLowerCase() === 'y') { e.preventDefault(); k.redo(); return }
      if (ctrl) return
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); k.goTo(k.page + 1); return }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); k.goTo(k.page - 1); return }
      if (e.key === 'f' || e.key === 'F') { k.toggleFull(); return }
      if (e.key === 'b' || e.key === 'B') { k.toggleSide(); return }
      if (e.key === '+' || e.key === '=') { setZoom((z) => nextZoom(z, 1)); return }
      if (e.key === '-') { setZoom((z) => nextZoom(z, -1)); return }
      if (e.key === '0') { setZoom('page'); return }
      const t = TOOLS.find((x) => x.key === e.key.toUpperCase())
      if (t) setTool((cur) => ({ ...cur, kind: t.kind }))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const exit = async () => {
    commitText()
    await flush()
    if (document.fullscreenElement) document.exitFullscreen?.()
    if (window.history.length > 1) navigate(-1)
    else navigate('/portal/lecture')
  }

  const pan = (dx, dy) => { const el = scrollRef.current; if (el) { el.scrollLeft += dx; el.scrollTop += dy } }

  // ── render ─────────────────────────────────────────────────────────────────
  if (!campusId || q.loading) return <div className="p-6"><Skeleton className="h-[70vh] w-full rounded-2xl" /></div>
  if (q.error || !board) {
    return (
      <div className="space-y-3 p-6">
        <p className="text-sm text-destructive">{q.error ?? 'Whiteboard not found'}</p>
        <Button variant="outline" onClick={() => navigate('/portal/lecture')}><ArrowLeft className="size-4" /> Back to Lecture</Button>
      </div>
    )
  }

  const shapeTool = ['rect', 'ellipse'].includes(tool.kind)
  const sizeGroup = tool.kind === 'hl' ? 'hl' : tool.kind === 'text' ? 'text' : tool.kind === 'eraser' ? 'eraser' : 'pen'
  const dark = !material && background === 'dark'
  // the book beside a blank board counts as the lecture's course file
  const sideMat = !material && sideMaterialId && sideInfo?.material?.id === sideMaterialId ? sideInfo.material : null
  const sideChapter = sideMat ? chapterOfPage(sideMat.chapters ?? [], sideInfo.page) : null
  const initial = sideMat ? {
    classGroupId: sideMat.classGroup.id, subjectId: sideMat.subject.id, materialId: sideMat.id,
    chapterId: sideChapter?.id, pages: sideChapter ? `${sideChapter.startPage}-${sideChapter.endPage}` : String(sideInfo.page),
    topic: '',
  } : {
    classGroupId: board.classGroup?.id, subjectId: board.subject?.id, materialId: material?.id,
    chapterId: chapter?.id, pages: chapter ? `${chapter.startPage}-${chapter.endPage}` : material ? String(page) : '',
    topic: !material ? board.title : '',
  }
  const left = layout.side === 'left'

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-800 text-slate-100 select-none">
      {/* top bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-slate-900 px-2 py-1.5">
        <Button size="sm" variant="ghost" className="text-slate-100 hover:bg-white/10 hover:text-white" onClick={exit}>
          <ArrowLeft className="size-4" /> Exit
        </Button>
        <div className="min-w-0 max-w-[26rem]">
          <p className="truncate text-sm font-semibold">{board.title}</p>
          <p className="truncate text-[11px] text-slate-400">
            {[board.classGroup?.name, board.subject?.name].filter(Boolean).join(' · ') || (material ? 'Course file' : 'Blank whiteboard')}
          </p>
        </div>

        {chapters.length > 0 && (
          <Select value={chapter ? String(chapter.id) : ''} onValueChange={(v) => { const c = chapters.find((x) => String(x.id) === v); if (c) goTo(c.startPage) }}>
            <SelectTrigger className="h-8 w-56 border-white/20 bg-white/5 text-slate-100">
              <SelectValue>{(v) => { const c = chapters.find((x) => String(x.id) === v); return c ? `${c.number}. ${c.title}` : 'Go to chapter' }}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {chapters.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.number}. {c.title} ({pagesText(c.startPage, c.endPage)})</SelectItem>)}
            </SelectContent>
          </Select>
        )}

        <div className="flex items-center gap-1">
          <IconBtn label="Previous page (←)" disabled={page <= 1} onClick={() => goTo(page - 1)}><ChevronLeft className="size-5" /></IconBtn>
          <span className="flex items-center gap-1 text-sm tabular-nums">
            <input
              key={page}
              defaultValue={page}
              aria-label="Page"
              className="h-7 w-12 rounded border border-white/20 bg-white/5 text-center text-sm"
              onKeyDown={(e) => { if (e.key === 'Enter') goTo(Number(e.currentTarget.value) || page) }}
              onBlur={(e) => { const n = Number(e.currentTarget.value); if (n && n !== page) goTo(n) }}
            />
            / {pageCount}
          </span>
          <IconBtn label="Next page (→)" disabled={page >= pageCount} onClick={() => goTo(page + 1)}><ChevronRight className="size-5" /></IconBtn>
          {!material && (
            <>
              <IconBtn label="Add a page" onClick={addBlankPage}><FilePlus2 className="size-4" /></IconBtn>
              <IconBtn label="Remove this page" disabled={blankCount <= 1} onClick={removeBlankPage}><Trash2 className="size-4" /></IconBtn>
            </>
          )}
        </div>

        <div className="flex items-center gap-1">
          <IconBtn label="Zoom out (−)" onClick={() => setZoom((z) => nextZoom(z, -1, W / fitPage))}><Minus className="size-4" /></IconBtn>
          <button type="button" className="h-7 rounded px-1.5 text-xs tabular-nums hover:bg-white/10" title="Fit the page (0)" onClick={() => setZoom(zoom === 'page' ? 'width' : 'page')}>
            {zoom === 'page' ? 'Fit page' : zoom === 'width' ? 'Fit width' : `${zoomPct}%`}
          </button>
          <IconBtn label="Zoom in (+)" onClick={() => setZoom((z) => nextZoom(z, 1, W / fitPage))}><Plus className="size-4" /></IconBtn>
        </div>

        <div className="ml-auto flex items-center gap-1">
          <SaveBadge state={saveState} onRetry={flush} />
          <button
            type="button"
            onClick={toggleSide}
            title={sideOpen ? 'Hide the course content (B)' : 'Show course content beside the board (B)'}
            className={cn('flex h-8 items-center gap-1.5 rounded-lg px-2 text-sm text-slate-200 transition hover:bg-white/10', sideOpen && 'bg-white/20 text-white ring-1 ring-white/40')}
          >
            <BookOpen className="size-4" /> <span className="hidden md:inline">Course content</span>
          </button>
          <IconBtn label={hidden ? 'Show the writing' : 'Hide the writing'} active={hidden} onClick={() => setHidden((x) => !x)}>
            {hidden ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </IconBtn>
          <IconBtn label="Download this page as a picture" onClick={download}><Download className="size-4" /></IconBtn>
          <IconBtn label={full ? 'Leave full screen (F)' : 'Full screen (F)'} onClick={toggleFull}>
            {full ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
          </IconBtn>
          {opts.data?.canTeach && (
            <Button size="sm" className="ml-1" onClick={() => setLogOpen(true)}>
              <NotebookPen className="size-4" /> Record lecture
            </Button>
          )}
        </div>
      </div>

      <div ref={rowRef} className="flex min-h-0 flex-1">
        {/* tools */}
        <div style={{ order: left ? 3 : 1 }} className="flex w-12 shrink-0 flex-col items-center gap-0.5 overflow-y-auto border-r border-white/10 bg-slate-900 py-1.5">
          {TOOLS.map((t) => (
            <IconBtn key={t.kind} label={`${t.label} (${t.key})`} active={tool.kind === t.kind} onClick={() => setTool((cur) => ({ ...cur, kind: t.kind }))}>
              <t.icon className="size-4" />
            </IconBtn>
          ))}
          <div className="my-0.5 h-px w-7 bg-white/15" />
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Colour ${c}`}
              onClick={() => setTool((cur) => ({ ...cur, color: c, kind: ['eraser', 'laser', 'hand'].includes(cur.kind) ? 'pen' : cur.kind }))}
              className={cn('size-5 shrink-0 rounded-full border border-white/30', tool.color === c && 'ring-2 ring-white ring-offset-2 ring-offset-slate-900')}
              style={{ background: c }}
            />
          ))}
          <div className="my-0.5 h-px w-7 bg-white/15" />
          {SIZE_LABELS.map((label, i) => (
            <IconBtn key={label} label={`${label} ${sizeGroup === 'eraser' ? 'eraser' : sizeGroup === 'text' ? 'text' : 'line'}`} active={tool.size === i} onClick={() => setTool((cur) => ({ ...cur, size: i }))}>
              <span className="rounded-full bg-current" style={{ width: 4 + i * 5, height: 4 + i * 5 }} />
            </IconBtn>
          ))}
          {shapeTool && (
            <IconBtn label={tool.fill ? 'Shapes filled (click for outline)' : 'Shapes outline (click to fill)'} active={tool.fill} onClick={() => setTool((cur) => ({ ...cur, fill: !cur.fill }))}>
              <PaintBucket className="size-4" />
            </IconBtn>
          )}
          <div className="my-0.5 h-px w-7 bg-white/15" />
          <IconBtn label="Undo (Ctrl+Z)" disabled={!canUndo} onClick={undo}><Undo2 className="size-4" /></IconBtn>
          <IconBtn label="Redo (Ctrl+Y)" disabled={!canRedo} onClick={redo}><Redo2 className="size-4" /></IconBtn>
          <IconBtn label="Clear this page" disabled={!strokes.length} onClick={clearPage} className="hover:text-red-300"><Trash2 className="size-4" /></IconBtn>
        </div>

        {/* page */}
        <div ref={scrollRef} style={{ order: left ? 4 : 2 }} className="relative min-w-0 flex-1 overflow-auto">
          {pdf.error && <p className="p-6 text-sm text-red-300">{pdf.error}</p>}
          {material && pdf.loading && (
            <div className="flex h-full items-center justify-center gap-2 text-sm text-slate-300"><Loader2 className="size-5 animate-spin" /> Opening the PDF…</div>
          )}
          {(!material || pdf.doc) && box.w > 0 && (
            <div className="flex min-h-full min-w-full items-center justify-center" style={{ padding: pad, width: Math.max(box.w, W + pad * 2) }}>
              <div className={cn('relative shrink-0 shadow-2xl', dark ? 'shadow-black/60' : 'shadow-black/40')} style={{ width: W, height: H }}>
                {material
                  ? <PdfPageCanvas doc={pdf.doc} pageNo={page} width={W} height={H} canvasRef={pdfCanvas} />
                  : <canvas ref={bgRef} className="absolute inset-0" style={{ width: W, height: H }} />}
                <InkLayer
                  width={W}
                  height={H}
                  strokes={strokes}
                  tool={tool}
                  hidden={hidden}
                  canvasRef={inkCanvas}
                  onAdd={addStroke}
                  onErase={eraseStrokes}
                  onText={(p) => { commitText(); setTextDraft({ ...p, value: '' }) }}
                  onPan={pan}
                />
                {textDraft && (
                  <textarea
                    ref={(el) => { if (el && document.activeElement !== el) setTimeout(() => el.focus(), 0) }}
                    value={textDraft.value}
                    placeholder="Type… (Enter = done, Shift+Enter = new line)"
                    onChange={(e) => setTextDraft((d) => ({ ...d, value: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') { e.preventDefault(); setTextDraft(null) }
                      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commitText() }
                    }}
                    onBlur={commitText}
                    className="absolute z-10 resize rounded border-2 border-dashed border-sky-400 bg-white/80 p-0.5 outline-none"
                    style={{
                      left: textDraft.x * W,
                      top: textDraft.y * H,
                      minWidth: 160,
                      font: textFont([18, 28, 44][tool.size], W),
                      color: tool.color === '#ffffff' ? '#111827' : tool.color,
                      lineHeight: 1.25,
                    }}
                  />
                )}
              </div>
            </div>
          )}
        </div>

        {/* course content beside the board */}
        {sideOpen && (
          <>
            <div
              role="separator"
              aria-orientation="vertical"
              title="Drag to make the course content wider or narrower"
              onPointerDown={startDrag}
              style={{ order: left ? 2 : 3 }}
              className="w-1.5 shrink-0 cursor-col-resize bg-white/10 transition hover:bg-sky-400/60"
            />
            <div style={{ order: left ? 1 : 4, width: `${layout.frac * 100}%` }} className="min-w-[260px] shrink-0 overflow-hidden">
              <SideContentPanel
                campusId={campusId}
                options={opts.data}
                defaultClassGroupId={board.classGroup?.id ?? material?.classGroup?.id}
                defaultSubjectId={board.subject?.id ?? material?.subject?.id}
                materialId={sideMaterialId}
                startPage={sideStartPage}
                onChoose={(id, p) => setSide(id ?? 'list', p)}
                onPage={onSidePage}
                onWriteOnPage={writeOnPage}
                onClose={() => setSide(null)}
                side={layout.side}
                onSwapSide={() => setLayout((l) => ({ ...l, side: l.side === 'right' ? 'left' : 'right' }))}
              />
            </div>
          </>
        )}
      </div>

      {/* bottom: background (blank boards) + chapter info */}
      <div className="flex flex-wrap items-center gap-3 border-t border-white/10 bg-slate-900 px-3 py-1 text-xs text-slate-400">
        {!material && (
          <span className="flex items-center gap-2">
            Background
            <Select value={background} onValueChange={changeBackground}>
              <SelectTrigger className="h-7 w-36 border-white/20 bg-white/5 text-xs text-slate-100"><SelectValue>{(v) => BACKGROUNDS.find((b) => b.value === v)?.label}</SelectValue></SelectTrigger>
              <SelectContent>{BACKGROUNDS.map((b) => <SelectItem key={b.value} value={b.value}>{b.label}</SelectItem>)}</SelectContent>
            </Select>
          </span>
        )}
        {chapter && <span>Chapter {chapter.number}: {chapter.title} ({pagesText(chapter.startPage, chapter.endPage)})</span>}
        <span className="ml-auto hidden sm:inline">Keys: P pen · H marker · E eraser · K laser · T text · ← → pages · B course content · F full screen · Ctrl+Z undo</span>
      </div>

      {logOpen && (
        <LectureLogDialog
          open={logOpen}
          onOpenChange={setLogOpen}
          campusId={campusId}
          options={opts.data}
          initial={initial}
        />
      )}
    </div>
  )
}

function nextZoom(z, dir, current = null) {
  const now = typeof z === 'number' ? z : current ?? 1
  if (dir > 0) return ZOOMS.find((v) => v > now + 0.01) ?? ZOOMS[ZOOMS.length - 1]
  return [...ZOOMS].reverse().find((v) => v < now - 0.01) ?? ZOOMS[0]
}

function SaveBadge({ state, onRetry }) {
  if (state === 'error') {
    return (
      <button type="button" onClick={onRetry} className="flex items-center gap-1 rounded px-2 py-1 text-xs text-amber-300 hover:bg-white/10">
        <AlertTriangle className="size-3.5" /> Not saved, retry
      </button>
    )
  }
  if (state === 'saving' || state === 'pending') {
    return <span className="flex items-center gap-1 px-2 text-xs text-slate-400"><Loader2 className="size-3.5 animate-spin" /> Saving…</span>
  }
  return <span className="flex items-center gap-1 px-2 text-xs text-slate-400"><CheckCircle2 className="size-3.5 text-emerald-400" /> Saved</span>
}
