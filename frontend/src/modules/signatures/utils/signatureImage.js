// Signature pictures (step 52), made in the browser: a drawn signature or a photo of one on white
// paper, turned into ink on a see-through background, cut to the ink and saved as a PNG data URL
// (at most 300 KB: the server's limit).

const MAX_W = 900
const MAX_H = 320
const MAX_BYTES = 290 * 1024

const canvasOf = (w, h) => {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

// the box around everything that is not see-through (null = nothing there)
const inkBox = (canvas) => {
  const { width: w, height: h } = canvas
  const px = canvas.getContext('2d').getImageData(0, 0, w, h).data
  let x0 = w; let y0 = h; let x1 = -1; let y1 = -1
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (px[(y * w + x) * 4 + 3] > 24) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }
}

// cut to the ink (+ a small margin) and make it at most MAX_W × MAX_H
const trim = (canvas) => {
  const box = inkBox(canvas)
  if (!box) return null
  const pad = Math.round(Math.max(box.w, box.h) * 0.04) + 4
  const sx = Math.max(0, box.x - pad)
  const sy = Math.max(0, box.y - pad)
  const sw = Math.min(canvas.width - sx, box.w + pad * 2)
  const sh = Math.min(canvas.height - sy, box.h + pad * 2)
  const k = Math.min(1, MAX_W / sw, MAX_H / sh)
  const out = canvasOf(sw * k, sh * k)
  const ctx = out.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, out.width, out.height)
  return out
}

// PNG data URL, smaller until it fits
const png = (canvas) => {
  let c = canvas
  let url = c.toDataURL('image/png')
  for (let i = 0; i < 6 && url.length * 0.75 > MAX_BYTES; i += 1) {
    const s = canvasOf(c.width * 0.8, c.height * 0.8)
    s.getContext('2d').drawImage(c, 0, 0, s.width, s.height)
    c = s
    url = c.toDataURL('image/png')
  }
  return url
}

// a drawn signature (the pad's canvas) → data URL, or null when nothing was drawn
export const drawnSignature = (canvas) => {
  const t = trim(canvas)
  return t ? png(t) : null
}

const loadImage = (file) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file)
  const img = new Image()
  img.onload = () => { URL.revokeObjectURL(url); resolve(img) }
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This picture cannot be opened')) }
  img.src = url
})

// Otsu's threshold of a brightness histogram
const otsu = (hist, total) => {
  let sum = 0
  for (let i = 0; i < 256; i += 1) sum += i * hist[i]
  let sumB = 0; let wB = 0; let best = 0; let thr = 128
  for (let t = 0; t < 256; t += 1) {
    wB += hist[t]
    if (!wB) continue
    const wF = total - wB
    if (!wF) break
    sumB += t * hist[t]
    const mB = sumB / wB
    const mF = (sum - sumB) / wF
    const between = wB * wF * (mB - mF) ** 2
    if (between > best) { best = between; thr = t }
  }
  return thr
}

// a photo of a signature on paper → the ink alone (dark blue-black) on a see-through background.
// The paper's brightness is taken from the neighbourhood (a blurred copy), so shadows and an
// uneven light do not turn into ink. keepColour (the school stamp) = the ink keeps its own colour.
export const photoSignature = async (file, { keepColour = false } = {}) => {
  const img = await loadImage(file)
  const k = Math.min(1, 1600 / img.width, 1600 / img.height)
  const c = canvasOf(img.width * k, img.height * k)
  const ctx = c.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(img, 0, 0, c.width, c.height)
  // the paper: a heavily blurred copy
  const bg = canvasOf(c.width, c.height)
  const bctx = bg.getContext('2d', { willReadFrequently: true })
  bctx.filter = `blur(${Math.max(8, Math.round(Math.max(c.width, c.height) / 60))}px)`
  bctx.drawImage(c, 0, 0)
  const data = ctx.getImageData(0, 0, c.width, c.height)
  const paper = bctx.getImageData(0, 0, c.width, c.height).data
  const px = data.data
  const n = c.width * c.height
  // darkness of each pixel compared with the paper around it (0 = paper, 255 = black ink)
  const dark = new Uint8ClampedArray(n)
  const hist = new Array(256).fill(0)
  for (let i = 0; i < n; i += 1) {
    const o = i * 4
    const lum = 0.299 * px[o] + 0.587 * px[o + 1] + 0.114 * px[o + 2]
    const pl = Math.max(1, 0.299 * paper[o] + 0.587 * paper[o + 1] + 0.114 * paper[o + 2])
    const d = Math.max(0, Math.min(255, Math.round((1 - lum / pl) * 400)))
    dark[i] = d
    hist[d] += 1
  }
  const thr = Math.max(28, otsu(hist, n) * 0.8)
  for (let i = 0; i < n; i += 1) {
    const o = i * 4
    const a = dark[i] <= thr ? 0 : Math.min(255, Math.round(((dark[i] - thr) / Math.max(1, 255 - thr)) * 255 * 2.2))
    if (keepColour && a) {
      // the stamp's own ink, a little deeper (washed-out photos)
      px[o] = Math.round(px[o] * 0.75); px[o + 1] = Math.round(px[o + 1] * 0.75); px[o + 2] = Math.round(px[o + 2] * 0.75)
    } else {
      px[o] = 22; px[o + 1] = 30; px[o + 2] = 74
    }
    px[o + 3] = a
  }
  ctx.putImageData(data, 0, 0)
  const t = trim(c)
  if (!t) throw new Error(keepColour ? 'No stamp found in this picture: stamp on plain white paper' : 'No signature found in this picture: sign on white paper with a dark pen')
  return png(t)
}
