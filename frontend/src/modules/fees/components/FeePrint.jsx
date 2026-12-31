import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import ReportStudio from '@/components/print/ReportStudio'
import { ReportLookContext } from '@/components/print/reportLook'

// Printing: whatever is passed to `print(node)` is mounted outside the app, printed alone
// (everything else hidden), then removed. Challans print on A4 landscape (three copies side by
// side), lists and receipts on A4 portrait.
// A REPORT (its root has the class `report-print`) first opens the print / export window
// (components/print/ReportStudio.jsx: header, footer, paper, size; Print, PDF, Word, Excel, JPG);
// challans, receipts, cards and other printouts print straight away as before.
const esc = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ')
const css = (orientation, look) => {
  const size = look ? `${look.paper} ${orientation}` : `A4 ${orientation}`
  const margin = look ? `${look.margin}mm` : '8mm'
  const printed = look?.printedOn ? `Printed on ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}` : ''
  // repeated on every page (page margin boxes; browsers without them just leave them out)
  const boxes = look ? `
    ${printed ? `@bottom-left { content: "${esc(printed)}"; font-size: 8pt; color: #444; }` : ''}
    ${look.footerLine ? `@bottom-center { content: "${esc(look.footerLine)}"; font-size: 8pt; color: #444; }` : ''}
    ${look.pageNumbers ? '@bottom-right { content: "Page " counter(page) " of " counter(pages); font-size: 8pt; color: #444; }' : ''}` : ''
  return `
.fee-print-root { position: fixed; left: -99999px; top: 0; }
@media print {
  @page { size: ${size}; margin: ${margin}; ${boxes} }
  html, body { background: #fff !important; }
  body > *:not(.fee-print-root) { display: none !important; }
  .fee-print-root { position: static !important; display: block !important; color: #000; }
  /* pages that print their own part with window.print hide the rest by visibility: not this */
  .fee-print-root, .fee-print-root * { visibility: visible !important; }
  .fee-print-root .fee-page { break-after: page; page-break-after: always; }
  .fee-print-root .fee-page:last-child { break-after: auto; page-break-after: auto; }
}
`
}

export function usePrintJob() {
  // { node, orientation, stage: check | studio | print, look }
  const [job, setJob] = useState(null)

  // once mounted (hidden), a report opens the print / export window; anything else prints at once
  const probe = useCallback((el) => {
    if (!el) return
    setJob((j) => (j?.stage === 'check' ? { ...j, stage: el.querySelector('.report-print') ? 'studio' : 'print' } : j))
  }, [])

  useEffect(() => {
    if (job?.stage !== 'print') return undefined
    const done = () => setJob(null)
    window.addEventListener('afterprint', done, { once: true })
    // print once the pictures (letterhead, student photos …) have loaded and the fonts are ready.
    // A picture that failed is asked for once more (a long print asks for many at once); the page
    // is printed after 20 seconds at the latest. Pictures still drawing at the first look (none
    // found yet) are waited for a moment.
    let id = 0
    let stopped = false
    const started = Date.now()
    const check = async () => {
      if (stopped) return
      const late = Date.now() - started > 20000
      const imgs = [...document.querySelectorAll('.fee-print-root img')].filter((img) => img.getAttribute('src'))
      const broken = imgs.filter((img) => img.complete && img.naturalWidth === 0 && !img.dataset.retried)
      for (const img of broken) {
        img.dataset.retried = '1'
        const src = img.getAttribute('src')
        img.src = `${src}${src.includes('?') ? '&' : '?'}retry=${Date.now()}`
      }
      const waiting = broken.length > 0 || imgs.some((img) => !img.complete) || (!imgs.length && Date.now() - started < 800)
      if (waiting && !late) { id = setTimeout(check, 150); return }
      try { await Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 2000))]) } catch { /* fonts: never block printing */ }
      if (!stopped) window.print()
    }
    id = setTimeout(check, 200)
    return () => { stopped = true; clearTimeout(id); window.removeEventListener('afterprint', done) }
  }, [job])

  let portal = null
  if (job?.stage === 'studio') {
    portal = createPortal(
      <ReportStudio node={job.node} orientation={job.orientation}
        onClose={() => setJob(null)}
        onPrint={(look) => setJob((j) => ({ ...j, stage: 'print', look }))} />,
      document.body,
    )
  } else if (job) {
    const orientation = job.look && job.look.orientation !== 'auto' ? job.look.orientation : job.orientation
    const content = job.look
      ? (
        <ReportLookContext.Provider value={{ header: job.look.header, register: null }}>
          <div className="report-fit" style={{ zoom: job.look.scale / 100 }}>{job.node}</div>
        </ReportLookContext.Provider>
      )
      : job.node
    portal = createPortal(
      <div key={job.id} className="fee-print-root" ref={probe}>
        <style>{css(orientation, job.look)}</style>
        {content}
      </div>,
      document.body,
    )
  }

  return {
    print: (node, orientation = 'portrait') => setJob({ id: Date.now() + Math.random(), node, orientation, stage: 'check' }),
    printing: Boolean(job),
    portal,
  }
}
