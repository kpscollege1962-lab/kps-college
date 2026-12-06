import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { toPng } from 'html-to-image'
import { safeFileName } from '@/modules/homework/utils/exportJpg'
import { PX_PER_MM } from '../utils/design'
import CardSide from './CardSide'

// Downloads of one card / certificate (My cards, Issued): the card is drawn at its real size
// outside the screen, then saved as a PNG picture (both sides next to each other) or a PDF
// (a page per side, the page = the card's size). Pictures that cannot be read are left blank.
const BLANK = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
const isBroken = (el) => el?.tagName === 'IMG' && el.complete && el.naturalWidth === 0

const picturesReady = (node, ms = 6000) => {
  const pending = [...node.querySelectorAll('img')].filter((img) => !img.complete)
  if (!pending.length) return Promise.resolve()
  const loaded = Promise.all(pending.map((img) => new Promise((done) => {
    img.addEventListener('load', done, { once: true })
    img.addEventListener('error', done, { once: true })
  })))
  return Promise.race([loaded, new Promise((done) => setTimeout(done, ms))])
}

// ~300 dots per inch for small cards, ~200 for A4 (keeps the file a sensible size)
const ratioFor = (design) => (Math.max(design.size.w, design.size.h) < 120 ? 300 : 200) / 96

const capture = async (node, pixelRatio) => {
  const base = { backgroundColor: '#ffffff', imagePlaceholder: BLANK, onImageErrorHandler: () => undefined, filter: (el) => !isBroken(el) }
  const attempts = [{ ...base, pixelRatio, cacheBust: true }, { ...base, pixelRatio: pixelRatio * 0.7 }, { ...base, pixelRatio: 1.5, skipFonts: true }]
  let last = null
  for (const o of attempts) {
    try {
      const url = await toPng(node, o)
      if (url && url.length > 100) return url
    } catch (err) {
      last = err
      console.warn('Card picture attempt failed, trying again:', err)
    }
  }
  throw last ?? new Error('Could not make the picture')
}

const save = (href, name) => {
  const a = document.createElement('a')
  a.download = name
  a.href = href
  document.body.appendChild(a)
  a.click()
  a.remove()
}

export function useCardExport() {
  const [job, setJob] = useState(null) // { design, data, format, name, done }
  const rootRef = useRef(null)

  useEffect(() => {
    if (!job) return undefined
    let alive = true
    const run = async () => {
      try {
        if (document.fonts?.ready) await document.fonts.ready
        const root = rootRef.current
        await picturesReady(root)
        const ratio = ratioFor(job.design)
        const file = safeFileName(job.name)
        if (job.format === 'png') {
          save(await capture(root, ratio), `${file}.png`)
        } else {
          const { jsPDF } = await import('jspdf')
          const { w, h } = job.design.size
          const pdf = new jsPDF({ orientation: w > h ? 'landscape' : 'portrait', unit: 'mm', format: [w, h] })
          const sides = [...root.querySelectorAll('[data-card-side]')]
          for (let i = 0; i < sides.length; i += 1) {
            if (i > 0) pdf.addPage([w, h], w > h ? 'landscape' : 'portrait')
            pdf.addImage(await capture(sides[i], ratio), 'PNG', 0, 0, w, h)
          }
          pdf.save(`${file}.pdf`)
        }
        job.done?.({ success: true })
      } catch (err) {
        job.done?.({ success: false, message: err?.message || 'The download could not be made' })
      }
      if (alive) setJob(null)
    }
    const id = setTimeout(run, 60)
    return () => { alive = false; clearTimeout(id) }
  }, [job])

  const portal = job ? createPortal(
    <div style={{ position: 'fixed', left: -100000, top: 0, pointerEvents: 'none' }} aria-hidden>
      <div ref={rootRef} style={{ display: 'flex', gap: 6 * PX_PER_MM, background: '#ffffff', padding: job.format === 'png' && job.design.sides.length > 1 ? 4 * PX_PER_MM : 0 }}>
        {job.design.sides.map((_, i) => (
          <div key={i} data-card-side>
            <CardSide design={job.design} side={i} data={job.data} scale={PX_PER_MM} />
          </div>
        ))}
      </div>
    </div>,
    document.body,
  ) : null

  // download(design, data, 'png' | 'pdf', name) → Promise<{ success, message }>
  const download = (design, data, format, name) => new Promise((done) => setJob({ design, data, format, name, done }))
  return { download, busy: Boolean(job), portal }
}
