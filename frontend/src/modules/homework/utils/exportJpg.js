import { toJpeg } from 'html-to-image'

export const safeFileName = (text) =>
  String(text ?? '').replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim() || 'report'

// A transparent 1x1 picture used in place of any picture that cannot be read.
const BLANK = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='

// Wait (at most `ms`) for the sheet's pictures to finish loading.
const picturesReady = (node, ms = 4000) => {
  const pending = [...node.querySelectorAll('img')].filter((img) => !img.complete)
  if (!pending.length) return Promise.resolve()
  const loaded = Promise.all(pending.map((img) => new Promise((done) => {
    img.addEventListener('load', done, { once: true })
    img.addEventListener('error', done, { once: true })
  })))
  return Promise.race([loaded, new Promise((done) => setTimeout(done, ms))])
}

// A picture the browser could not show (missing file, wrong link) is left out of the image.
const isBrokenPicture = (el) => el?.tagName === 'IMG' && el.complete && el.naturalWidth === 0

// The sheet as a JPG. A missing / unreadable picture (title, watermark …) never stops the
// download: it is left blank. If the first try fails (very long sheet, fonts that cannot be
// read) it is tried again smaller and without the web fonts.
export const downloadNodeAsJpg = async (node, fileName) => {
  if (document.fonts?.ready) await document.fonts.ready
  await picturesReady(node)

  const base = {
    quality: 0.95,
    backgroundColor: '#a9ddf7',
    imagePlaceholder: BLANK,
    onImageErrorHandler: () => undefined,
    filter: (el) => !isBrokenPicture(el),
  }
  const attempts = [
    { ...base, pixelRatio: 2, cacheBust: true },
    { ...base, pixelRatio: 1.5 },
    { ...base, pixelRatio: 1, skipFonts: true },
  ]

  let dataUrl = null
  let lastError = null
  for (const options of attempts) {
    try {
      dataUrl = await toJpeg(node, options)
      if (dataUrl && dataUrl.length > 100) break
      dataUrl = null
    } catch (err) {
      lastError = err
      console.warn('JPG attempt failed, trying again:', err)
    }
  }
  if (!dataUrl) throw lastError ?? new Error('Could not create the image')

  const link = document.createElement('a')
  link.download = fileName
  link.href = dataUrl
  document.body.appendChild(link)
  link.click()
  link.remove()
}
