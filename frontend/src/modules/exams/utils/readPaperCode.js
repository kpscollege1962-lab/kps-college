import { readPageCode } from './paperSerial'

// Reads the small code (QR) of a question paper page from a photo or scan (step 74):
// { serialNo, page, pages, turns } or null. turns = quarter turns to the right that put the page
// upright (a pile fed upside down). jsQR runs in the browser, no internet needed.
let lib = null
const loadLib = () => {
  if (!lib) lib = import('jsqr').then((m) => m.default ?? m).catch((err) => { lib = null; throw err })
  return lib
}

const look = (jsQR, canvas, { x, y, w, h }, max) => {
  const k = Math.min(1, max / Math.max(w, h))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w * k))
  c.height = Math.max(1, Math.round(h * k))
  const ctx = c.getContext('2d', { willReadFrequently: true })
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(canvas, x, y, w, h, 0, 0, c.width, c.height)
  const px = ctx.getImageData(0, 0, c.width, c.height)
  const found = jsQR(px.data, px.width, px.height, { inversionAttempts: 'dontInvert' })
  const code = found && readPageCode(found.data)
  if (!code) return null
  const a = found.location.topLeftCorner
  const b = found.location.topRightCorner
  const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
  return { ...code, turns: (4 - (Math.round(angle / 90) + 4) % 4) % 4 }
}

export async function readPaperCode(canvas) {
  const jsQR = await loadLib()
  const { width: W, height: H } = canvas
  // the code is printed in a corner: the corners first (top right is the usual one), close up;
  // then the whole picture, in case the page fills only a part of the photo
  const w = W * 0.45
  const h = H * 0.3
  const corners = [[W - w, 0], [0, H - h], [0, 0], [W - w, H - h]]
  for (const [x, y] of corners) {
    const r = look(jsQR, canvas, { x, y, w, h }, 1000)
    if (r) return r
    await new Promise((ok) => setTimeout(ok, 0)) // keep the screen alive
  }
  for (const max of [1500, 2600, 900]) {
    const r = look(jsQR, canvas, { x: 0, y: 0, w: W, h: H }, max)
    if (r) return r
    await new Promise((ok) => setTimeout(ok, 0))
  }
  return null
}
