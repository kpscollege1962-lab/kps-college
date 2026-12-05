import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

// Printing for the fee screens: whatever is passed to `print(node)` is mounted outside the app,
// printed alone (everything else hidden), then removed. Challans print on A4 landscape (three
// copies side by side), lists and receipts on A4 portrait.
const css = (orientation) => `
.fee-print-root { position: fixed; left: -99999px; top: 0; }
@media print {
  @page { size: A4 ${orientation}; margin: 8mm; }
  html, body { background: #fff !important; }
  body > *:not(.fee-print-root) { display: none !important; }
  .fee-print-root { position: static !important; display: block !important; color: #000; }
  .fee-print-root .fee-page { break-after: page; page-break-after: always; }
  .fee-print-root .fee-page:last-child { break-after: auto; page-break-after: auto; }
}
`

export function usePrintJob() {
  const [job, setJob] = useState(null) // { node, orientation }

  useEffect(() => {
    if (!job) return undefined
    const done = () => setJob(null)
    window.addEventListener('afterprint', done, { once: true })
    // print once the pictures (letterhead, student photos …) have loaded: at most 6 seconds
    let id = 0
    const started = Date.now()
    const check = () => {
      const imgs = [...document.querySelectorAll('.fee-print-root img')]
      if (imgs.every((img) => img.complete) || Date.now() - started > 6000) window.print()
      else id = setTimeout(check, 120)
    }
    id = setTimeout(check, 150)
    return () => { clearTimeout(id); window.removeEventListener('afterprint', done) }
  }, [job])

  const portal = job ? createPortal(
    <div className="fee-print-root">
      <style>{css(job.orientation)}</style>
      {job.node}
    </div>,
    document.body,
  ) : null

  return {
    print: (node, orientation = 'portrait') => setJob({ node, orientation }),
    printing: Boolean(job),
    portal,
  }
}
