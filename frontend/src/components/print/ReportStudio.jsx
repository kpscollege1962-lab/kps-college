import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ChevronDown, FileDown, FileImage, FileSpreadsheet, FileText, Maximize2, Minus, Plus, Printer, RotateCcw, Save, X } from 'lucide-react'
import api from '@/lib/api'
import { handleApiCall } from '@/lib/apiUtils'
import { useRoleContext } from '@/modules/auth/hooks/useRoleContext'
import { Button, buttonVariants } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { exportExcel, exportJpg, exportPdf, exportWord, reportFileName } from '@/lib/reportExport'
import { DEFAULT_LOOK, FOOTER_CHOICES, HEADER_CHOICES, PAPERS, PAPER_MM, ReportLookContext } from './reportLook'

// The report print / export window (27 Dec 2026, client): every report printed with usePrintJob
// opens here first. The report is shown on its paper; the person chooses the header (English /
// Urdu / both titles, campus name, none), the footer (campus footer, own text, printed-on date,
// page numbers), paper, standing / lying, margins and SIZE (smaller / bigger, fit to the page),
// then prints or downloads it as PDF, Word, Excel or JPG. Choices are remembered per report in
// this browser; the Super Admin / School Admin may save them as the report's default for everyone.

const keyOfPage = () => window.location.pathname.replace(/\/\d+(?=\/|$)/g, '/:id').replace(/^\/+/, '') || 'portal'
let serverLooks = null // GET /report-looks once per app load
const loadServerLooks = async () => {
  if (serverLooks) return serverLooks
  const r = await handleApiCall(() => api.get('/report-looks'), 'Could not load')
  serverLooks = r.success ? r.data ?? {} : {}
  return serverLooks
}
const localKey = (key) => `report.look.${key}`
const readLocal = (key) => {
  try { return JSON.parse(localStorage.getItem(localKey(key)) || 'null') } catch { return null }
}

const ico = 'mr-2 size-3.5'
const DOWNLOADS = [
  ['pdf', 'PDF', <FileDown key="i" className={ico} />],
  ['word', 'Word', <FileText key="i" className={ico} />],
  ['excel', 'Excel', <FileSpreadsheet key="i" className={ico} />],
  ['jpg', 'JPG picture', <FileImage key="i" className={ico} />],
]

// no 'None' margin any more (29 Dec 2026): a report on the paper edge looked off-centre and
// printers cannot print there; an older saved 0 opens as Normal
const withMargin = (l) => (Number(l.margin) >= 5 ? l : { ...l, margin: DEFAULT_LOOK.margin })

const lookOrientation = (look, fallback) => (look.orientation === 'auto' ? fallback : look.orientation)

export default function ReportStudio({ node, orientation: own = 'portrait', onPrint, onClose }) {
  const key = useMemo(keyOfPage, [])
  const { activeRole } = useRoleContext()
  const isGlobal = activeRole?.layer === 'global'
  const [look, setLook] = useState(() => withMargin({ ...DEFAULT_LOOK, ...(readLocal(key) ?? {}) }))
  const [serverDefault, setServerDefault] = useState(null)
  const [branding, setBranding] = useState(null)
  const [busy, setBusy] = useState(null)
  const paperRef = useRef(null)
  const contentRef = useRef(null)
  const set = (patch) => setLook((l) => {
    const next = { ...l, ...patch }
    try { localStorage.setItem(localKey(key), JSON.stringify(next)) } catch { /* private window */ }
    return next
  })

  // the report's default for everyone (when this browser has no own choice yet)
  useEffect(() => {
    let alive = true
    loadServerLooks().then((all) => {
      if (!alive) return
      const d = all[key] ?? null
      setServerDefault(d)
      if (d && !readLocal(key)) setLook(withMargin({ ...DEFAULT_LOOK, ...d }))
    })
    return () => { alive = false }
  }, [key])

  // Escape closes
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  const register = useCallback((b) => setBranding((old) => old ?? b), [])
  const orientation = lookOrientation(look, own)
  const [pw, ph] = (() => { const [w, h] = PAPER_MM[look.paper] ?? PAPER_MM.A4; return orientation === 'landscape' ? [h, w] : [w, h] })()
  const footerLine = look.footer === 'campus' ? branding?.footerText || '' : look.footer === 'custom' ? look.footerText : ''
  const full = { ...look, footerLine }
  const context = useMemo(() => ({ header: look.header, register }), [look.header, register])

  // Fit = the biggest size at which the report still fits the page width; when the whole report
  // can go on ONE page at 60% or more, the biggest size that does that. Measured on the report
  // itself (tables re-flow when the size changes), then the size is set.
  const fitWidth = () => {
    const el = contentRef.current
    const paper = paperRef.current
    if (!el || !paper) return
    const pxPerMm = paper.getBoundingClientRect().width / pw
    const pageH = (ph - 2 * look.margin) * pxPerMm
    const fits = (s, onePage) => {
      el.style.zoom = String(s / 100)
      if (el.scrollWidth > el.clientWidth + 1) return false
      return !onePage || el.getBoundingClientRect().height <= pageH + 1
    }
    const best = (onePage) => {
      let lo = 30
      let hi = 200
      if (!fits(lo, onePage)) return null
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2)
        if (fits(mid, onePage)) lo = mid
        else hi = mid - 1
      }
      return lo
    }
    const onePage = best(true)
    const scale = onePage && onePage >= 60 ? onePage : best(false) ?? 30
    el.style.zoom = String(look.scale / 100)
    set({ scale })
  }

  const run = async (kind) => {
    const el = contentRef.current
    if (!el) return
    setBusy(kind)
    try {
      const args = { look: full, orientation, name: reportFileName(el) }
      if (kind === 'pdf') await exportPdf(el, args)
      if (kind === 'word') await exportWord(el, args)
      if (kind === 'excel') await exportExcel(el, args)
      if (kind === 'jpg') await exportJpg(el, args)
    } catch (err) {
      toast.error(`Could not make the file: ${err?.message ?? 'try again'}`)
    } finally {
      setBusy(null)
    }
  }

  const saveDefault = async () => {
    const r = await handleApiCall(() => api.put(`/report-looks/${key}`, { settings: look }), 'Could not save')
    if (!r.success) { toast.error(r.message); return }
    serverLooks = { ...(serverLooks ?? {}), [key]: r.data }
    setServerDefault(r.data)
    toast.success('Saved: this report opens with these choices for everyone')
  }
  const reset = () => {
    try { localStorage.removeItem(localKey(key)) } catch { /* ignore */ }
    setLook(withMargin({ ...DEFAULT_LOOK, ...(serverDefault ?? {}) }))
  }

  const pageContentMm = ph - 2 * look.margin
  const printedOn = look.printedOn ? `Printed on ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}` : ''

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-muted/95 text-foreground backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Print or download the report">
      {/* options */}
      <div className="flex flex-wrap items-end gap-x-3 gap-y-2 border-b border-border bg-background px-3 py-2 text-xs">
        <Opt label="Header">
          <Pick value={look.header} options={HEADER_CHOICES} onChange={(v) => set({ header: v })} width="w-60"
            disabled={(v) => ['english', 'urdu', 'combined'].includes(v) && branding && !branding.titles?.[v]} />
        </Opt>
        <Opt label="Footer">
          <Pick value={look.footer} options={FOOTER_CHOICES} onChange={(v) => set({ footer: v })} width="w-48"
            disabled={(v) => v === 'campus' && branding && !branding.footerText} />
        </Opt>
        {look.footer === 'custom' && (
          <Opt label="Footer text"><Input className="h-8 w-56" value={look.footerText} maxLength={300} onChange={(e) => set({ footerText: e.target.value })} /></Opt>
        )}
        <label className="flex items-center gap-1 pb-2"><input type="checkbox" checked={look.printedOn} onChange={(e) => set({ printedOn: e.target.checked })} />Printed-on date</label>
        <label className="flex items-center gap-1 pb-2"><input type="checkbox" checked={look.pageNumbers} onChange={(e) => set({ pageNumbers: e.target.checked })} />Page numbers</label>
        <Opt label="Paper"><Pick value={look.paper} options={PAPERS} onChange={(v) => set({ paper: v })} width="w-24" /></Opt>
        <Opt label="Page">
          <Pick value={look.orientation} onChange={(v) => set({ orientation: v })} width="w-36"
            options={[['auto', `As the report (${own === 'landscape' ? 'lying' : 'standing'})`], ['portrait', 'Standing'], ['landscape', 'Lying']]} />
        </Opt>
        <Opt label="Margins"><Pick value={String(look.margin)} onChange={(v) => set({ margin: Number(v) })} width="w-24" options={[['5', 'Narrow'], ['8', 'Normal'], ['12', 'Wide'], ['18', 'Extra wide']]} /></Opt>
        <Opt label={`Size ${look.scale}%`}>
          <div className="flex items-center gap-1">
            <Button type="button" size="icon-sm" variant="outline" aria-label="Smaller" onClick={() => set({ scale: Math.max(30, look.scale - 5) })}><Minus className="size-3.5" /></Button>
            <input type="range" min={30} max={200} step={1} value={look.scale} onChange={(e) => set({ scale: Number(e.target.value) })} className="w-28" aria-label="Size" />
            <Button type="button" size="icon-sm" variant="outline" aria-label="Bigger" onClick={() => set({ scale: Math.min(200, look.scale + 5) })}><Plus className="size-3.5" /></Button>
            <Button type="button" size="sm" variant="outline" onClick={fitWidth} title="The biggest size that fits the page (one page when it can)"><Maximize2 className="mr-1 size-3.5" />Fit</Button>
          </div>
        </Opt>
        <div className="ml-auto flex flex-wrap items-center gap-1.5 pb-0.5">
          <Button type="button" size="sm" variant="ghost" onClick={reset} title="Back to the report's default"><RotateCcw className="mr-1 size-3.5" />Reset</Button>
          {isGlobal && <Button type="button" size="sm" variant="ghost" onClick={saveDefault} title="Every account opens this report with these choices"><Save className="mr-1 size-3.5" />Save as default</Button>}
          <DropdownMenu>
            <DropdownMenuTrigger className={buttonVariants({ size: 'sm', variant: 'outline' })} disabled={Boolean(busy)}>
              <FileDown className="mr-1 size-3.5" />{busy ? 'Making…' : 'Download'}<ChevronDown className="ml-1 size-3.5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              {DOWNLOADS.map(([kind, label, icon]) => (
                <DropdownMenuItem key={kind} onClick={() => run(kind)}>{icon}{label}</DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button type="button" size="sm" disabled={Boolean(busy)} onClick={() => onPrint(full)}><Printer className="mr-1 size-3.5" />Print</Button>
          <Button type="button" size="icon-sm" variant="ghost" aria-label="Close" onClick={onClose} disabled={Boolean(busy)}><X className="size-4" /></Button>
        </div>
      </div>

      {/* the report on its paper; dashed lines = where a page ends (about) */}
      <div className="flex-1 overflow-auto p-6">
        <div ref={paperRef} className="mx-auto bg-white text-black shadow-lg"
          style={{
            width: `${pw}mm`, minHeight: `${ph}mm`, padding: `${look.margin}mm`, boxSizing: 'border-box',
            // page-end lines inside the margins only; the white paper (second layer) covers the
            // margins too (background-clip used to clip the white away: no white sides were seen)
            backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent calc(${pageContentMm}mm - 1px), #93c5fd calc(${pageContentMm}mm - 1px), #93c5fd ${pageContentMm}mm), linear-gradient(#fff, #fff)`,
            backgroundOrigin: 'content-box, border-box', backgroundClip: 'content-box, border-box',
          }}>
          <ReportLookContext.Provider value={context}>
            <div ref={contentRef} className="report-studio-content report-fit bg-white" style={{ zoom: look.scale / 100 }}>
              {node}
              {(footerLine || printedOn) && (
                <div className="report-studio-footer mt-3 flex justify-between gap-3 border-t border-gray-300 pt-1 text-[10px] text-gray-600">
                  <span>{printedOn}</span><span className="text-center">{footerLine}</span><span />
                </div>
              )}
            </div>
          </ReportLookContext.Provider>
        </div>
        <p className="mt-2 text-center text-[11px] text-muted-foreground">Blue lines show about where each page ends. The size, header and footer apply to printing and to every download.</p>
      </div>
    </div>
  )
}

function Opt({ label, children }) {
  return <label className="flex flex-col gap-0.5"><span className="text-[10px] font-medium text-muted-foreground">{label}</span>{children}</label>
}

function Pick({ value, options, onChange, width, disabled }) {
  return (
    <Select value={value} onValueChange={(v) => v && onChange(v)}>
      <SelectTrigger className={`h-8 ${width}`}><SelectValue>{(v) => options.find((o) => o[0] === v)?.[1]}</SelectValue></SelectTrigger>
      <SelectContent>
        {options.map(([v, l]) => <SelectItem key={v} value={v} disabled={disabled?.(v)}>{l}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}
