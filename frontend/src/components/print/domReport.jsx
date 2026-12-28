import ReportTitle from './ReportTitle'

// Pages that print a part of the screen itself (window.print + `attendance-report-print-target`)
// open the report print / export window too: a copy of that part as it is on screen now (sorting,
// filters), with what shows only on paper (`hidden print:block`) shown and what is screen-only
// (`print:hidden`, buttons) left out. The campus title is drawn again as a real ReportTitle, so
// the window's header choice works.
export function domReportNode(el, { titleUrl, branding, campusName } = {}) {
  const clone = el.cloneNode(true)
  clone.classList.remove('attendance-report-print-target')
  for (const n of clone.querySelectorAll('[data-report-title]')) n.remove()
  for (const n of clone.querySelectorAll('.print\\:hidden, button, input[type="checkbox"]')) {
    if (n.tagName === 'BUTTON' && n.closest('th')) { n.replaceWith(...n.childNodes); continue } // sort headings: keep the text
    n.remove()
  }
  for (const n of clone.querySelectorAll('.hidden')) {
    if ([...n.classList].some((c) => c.startsWith('print:'))) n.classList.remove('hidden')
  }
  // screen-only boxes around the tables
  for (const n of [clone, ...clone.querySelectorAll('.overflow-x-auto, .rounded-2xl')]) {
    n.classList.remove('overflow-x-auto', 'rounded-2xl', 'border', 'bg-card', 'shadow-sm')
  }
  return (
    <div className="fee-page report-print text-black">
      <ReportTitle titleUrl={titleUrl} branding={branding} campusName={campusName} />
      <div dangerouslySetInnerHTML={{ __html: clone.innerHTML }} />
    </div>
  )
}
