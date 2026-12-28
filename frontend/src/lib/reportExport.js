// Report exports (27 Dec 2026, client: "availability of exports of reports to pdf, ms word, ms
// excel and jpg"). Everything is made in the browser from the report as it looks in the print
// window (`el` = the report's own element there):
//   PDF  - the report drawn as pictures on pages of the chosen paper (pages end between rows)
//   JPG  - the whole report as one picture
//   Word - the report's HTML with its look written into it (opens in MS Word, editable)
//   Excel- every table of the report, one under the other on one sheet (numbers stay numbers)
import { PAPER_MM } from '@/components/print/reportLook'

const saveBlob = (blob, name) => {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

const pageMm = (look, orientation) => {
  const [w, h] = PAPER_MM[look.paper] ?? PAPER_MM.A4
  return orientation === 'landscape' ? [h, w] : [w, h]
}

// the report as a canvas (pictures included); pixelRatio lowered for very long reports
const toCanvas = async (el) => {
  const { toCanvas: draw } = await import('html-to-image')
  const area = el.scrollWidth * el.scrollHeight
  const ratio = area > 12e6 ? 1 : area > 5e6 ? 1.5 : 2
  const opts = { pixelRatio: ratio, backgroundColor: '#ffffff', cacheBust: false, skipFonts: false }
  try {
    return { canvas: await draw(el, opts), ratio }
  } catch {
    return { canvas: await draw(el, { ...opts, skipFonts: true }), ratio }
  }
}

// y positions (css px from the top of el) where a page may end: under rows, paragraphs, blocks;
// and where it MUST end (a .fee-page ends)
const breakPoints = (el) => {
  const top = el.getBoundingClientRect().top
  const soft = new Set([0])
  const hard = []
  for (const n of el.querySelectorAll('tr, p, h1, h2, h3, li, img, .fee-page > *, table')) {
    const r = n.getBoundingClientRect()
    soft.add(Math.round(r.bottom - top))
  }
  for (const n of el.querySelectorAll('.fee-page')) hard.push(Math.round(n.getBoundingClientRect().bottom - top))
  return { soft: [...soft].sort((a, b) => a - b), hard: hard.sort((a, b) => a - b) }
}

// page slices [y0, y1] in css px: each as long as fits, ending at a soft break when one is near
const slices = (el, pageCssHeight) => {
  const total = el.scrollHeight
  const { soft, hard } = breakPoints(el)
  const out = []
  let y = 0
  while (y < total - 1) {
    let end = Math.min(y + pageCssHeight, total)
    const forced = hard.find((h) => h > y + 4 && h < end)
    if (forced) end = forced
    else if (end < total) {
      const best = soft.filter((s) => s > y + pageCssHeight * 0.5 && s <= end).pop()
      if (best) end = best
    }
    out.push([y, end])
    y = end
  }
  return out.length ? out : [[0, total]]
}

const footerLines = (look, page, pages) => {
  const left = look.printedOn ? `Printed on ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}` : ''
  const right = look.pageNumbers ? `Page ${page} of ${pages}` : ''
  return { left, center: look.footerLine || '', right }
}

export async function exportPdf(el, { look, orientation, name }) {
  const { jsPDF } = await import('jspdf')
  const [pw, ph] = pageMm(look, orientation)
  const m = look.margin
  const footerSpace = look.footerLine || look.printedOn || look.pageNumbers ? 6 : 0
  const contentW = pw - 2 * m
  const contentH = ph - 2 * m - footerSpace
  const cssW = el.scrollWidth
  const mmPerCss = contentW / cssW
  const parts = slices(el, contentH / mmPerCss)
  const { canvas, ratio } = await toCanvas(el)
  const pdf = new jsPDF({ orientation, unit: 'mm', format: [pw, ph].sort((a, b) => a - b) })
  parts.forEach(([y0, y1], i) => {
    if (i) pdf.addPage([pw, ph].sort((a, b) => a - b), orientation)
    const piece = document.createElement('canvas')
    piece.width = canvas.width
    piece.height = Math.max(1, Math.round((y1 - y0) * ratio))
    piece.getContext('2d').drawImage(canvas, 0, Math.round(y0 * ratio), canvas.width, piece.height, 0, 0, canvas.width, piece.height)
    pdf.addImage(piece.toDataURL('image/jpeg', 0.92), 'JPEG', m, m, contentW, (y1 - y0) * mmPerCss)
    const f = footerLines(look, i + 1, parts.length)
    pdf.setFontSize(8)
    pdf.setTextColor(60)
    const y = ph - m - 1
    if (f.left) pdf.text(f.left, m, y)
    if (f.center) pdf.text(f.center.slice(0, 140), pw / 2, y, { align: 'center' })
    if (f.right) pdf.text(f.right, pw - m, y, { align: 'right' })
  })
  pdf.save(`${name}.pdf`)
}

export async function exportJpg(el, { name }) {
  const { canvas } = await toCanvas(el)
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.92))
  saveBlob(blob, `${name}.jpg`)
}

// ── Word: HTML with the look written into each element (Word ignores the app's style sheet) ──
const KEEP = ['font-weight', 'font-style', 'font-size', 'font-family', 'text-align', 'color', 'background-color', 'text-decoration-line',
  'border-top', 'border-right', 'border-bottom', 'border-left', 'padding', 'vertical-align', 'white-space', 'direction']

const inlineStyles = (src, dst) => {
  const cs = getComputedStyle(src)
  const style = KEEP.map((p) => {
    const v = cs.getPropertyValue(p)
    if (!v || v === 'normal' || v === 'none' || v === 'rgba(0, 0, 0, 0)' || v === '0px' || /^0px none/.test(v)) return null
    return `${p}:${v}`
  }).filter(Boolean)
  if (cs.display === 'none') style.push('display:none')
  dst.setAttribute('style', style.join(';'))
  dst.removeAttribute('class')
  const a = src.children
  const b = dst.children
  for (let i = 0; i < a.length && i < b.length; i += 1) inlineStyles(a[i], b[i])
}

const dataUrlOf = async (src) => {
  try {
    const r = await fetch(src, { mode: 'cors' })
    const blob = await r.blob()
    return await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob) })
  } catch {
    return null
  }
}

export async function exportWord(el, { look, orientation, name }) {
  const clone = el.cloneNode(true)
  inlineStyles(el, clone)
  const imgs = [...clone.querySelectorAll('img')]
  const real = [...el.querySelectorAll('img')]
  await Promise.all(imgs.map(async (img, i) => {
    const data = await dataUrlOf(real[i]?.currentSrc || img.src)
    if (data) img.src = data
    const r = real[i]?.getBoundingClientRect()
    if (r?.width) { img.width = Math.round(r.width); img.height = Math.round(r.height) }
  }))
  for (const t of clone.querySelectorAll('table')) { t.setAttribute('border', '1'); t.setAttribute('cellspacing', '0'); t.setAttribute('cellpadding', '3') }
  const [pw, ph] = pageMm(look, orientation)
  const f = footerLines(look, 1, 1)
  const foot = [f.left, f.center].filter(Boolean).join(' · ')
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>${name}</title>
<style>
@page Section1 { size: ${pw}mm ${ph}mm; margin: ${look.margin}mm; mso-page-orientation: ${orientation}; }
div.Section1 { page: Section1; }
body { font-family: Calibri, Arial, sans-serif; font-size: 10pt; }
table { border-collapse: collapse; }
td, th { border: 1px solid #000; padding: 2px 4px; }
</style></head>
<body><div class="Section1">${clone.innerHTML}${foot ? `<p style="font-size:8pt;color:#444;margin-top:8pt">${foot}</p>` : ''}</div></body></html>`
  saveBlob(new Blob(['\ufeff', html], { type: 'application/msword' }), `${name}.doc`)
}

// ── Excel: every table, one under the other; headings above them ──
const NUMBER = /^-?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?%?$/
const cellValue = (text) => {
  const t = text.replace(/\s+/g, ' ').trim()
  const rs = /^(-?)Rs\.?\s*(-?[\d,]+(\.\d+)?)$/i.exec(t)
  if (rs) return { v: Number(`${rs[1]}${rs[2].replace(/,/g, '')}`), fmt: '"Rs" #,##0' }
  // numbers stay numbers; codes with a leading zero (phones, 0001) stay text
  if (NUMBER.test(t) && !/^-?0\d/.test(t)) {
    if (t.endsWith('%')) return { v: Number(t.slice(0, -1).replace(/,/g, '')) / 100, fmt: '0.00%' }
    return { v: Number(t.replace(/,/g, '')), fmt: t.includes(',') ? '#,##0' : undefined }
  }
  return { v: t }
}

export async function exportExcel(el, { name }) {
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Report', { views: [{ showGridLines: true }] })
  const widths = []
  let row = 1
  const note = (w, i) => { widths[i] = Math.min(60, Math.max(widths[i] ?? 8, w)) }
  const tables = [...el.querySelectorAll('table')].filter((t) => !t.parentElement?.closest('table'))
  // headings / lines above the first table (report name, filters)
  const firstTop = tables[0] ? tables[0].getBoundingClientRect().top : Infinity
  for (const h of el.querySelectorAll('h1, h2, h3, p')) {
    if (h.getBoundingClientRect().top >= firstTop || h.closest('table')) continue
    const text = h.textContent.replace(/\s+/g, ' ').trim()
    if (!text) continue
    ws.getCell(row, 1).value = text
    ws.getCell(row, 1).font = { bold: /^H/.test(h.tagName), size: h.tagName === 'H1' ? 14 : h.tagName === 'H2' ? 12 : 10 }
    row += 1
  }
  if (row > 1) row += 1
  for (const table of tables) {
    const taken = new Set() // cells covered by an earlier rowspan / colspan
    for (const tr of table.querySelectorAll('tr')) {
      if (tr.closest('table') !== table) continue
      let col = 1
      for (const cell of tr.children) {
        while (taken.has(`${row}:${col}`)) col += 1
        const span = Number(cell.getAttribute('colspan')) || 1
        const rspan = Number(cell.getAttribute('rowspan')) || 1
        const { v, fmt } = cellValue(cell.textContent)
        const c = ws.getCell(row, col)
        c.value = v === '' ? null : v
        if (fmt) c.numFmt = fmt
        const head = cell.tagName === 'TH' || tr.parentElement?.tagName === 'THEAD'
        c.font = { bold: head || getComputedStyle(cell).fontWeight >= 600 }
        if (head) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE5E7EB' } }
        c.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } }
        c.alignment = { vertical: 'top', wrapText: true, horizontal: getComputedStyle(cell).textAlign === 'right' ? 'right' : getComputedStyle(cell).textAlign === 'center' ? 'center' : undefined }
        if (span > 1 || rspan > 1) {
          ws.mergeCells(row, col, row + rspan - 1, col + span - 1)
          for (let r = row; r < row + rspan; r += 1) for (let k = col; k < col + span; k += 1) taken.add(`${r}:${k}`)
        } else note(String(v ?? '').length + 2, col - 1)
        col += span
      }
      row += 1
    }
    row += 1
  }
  if (!tables.length) {
    for (const line of el.innerText.split('\n').map((s) => s.trim()).filter(Boolean)) {
      ws.getCell(row, 1).value = line
      row += 1
    }
  }
  widths.forEach((w, i) => { ws.getColumn(i + 1).width = w })
  const buf = await wb.xlsx.writeBuffer()
  saveBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${name}.xlsx`)
}

// a file name from the report's own heading
export const reportFileName = (el) => {
  const h = el.querySelector('h2, h1')
  const base = (h?.textContent || document.title || 'Report').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
  const d = new Date()
  return `${base} ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
