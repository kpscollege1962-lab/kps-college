// Document scanning in the browser (no server, no extra library): load a phone photo, find the
// paper's four corners, straighten it (perspective warp), clean it up like a scanner app (shadows
// removed, white background, dark text), compress, and put several pages in one PDF.
// Corners are normalised 0..1 of the photo: [topLeft, topRight, bottomRight, bottomLeft].

const LOAD_MAX = 3000 // longest side kept from the photo
const OUT_MAX = 2400 // longest side of a scanned page (A4 at ~210 dpi)

const canvasOf = (w, h) => {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

// The photo, turned the right way up (phone EXIF), at most LOAD_MAX px on its longest side.
export async function loadPhoto(file) {
  let src = null
  try {
    src = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    const url = URL.createObjectURL(file)
    try {
      src = await new Promise((resolve, reject) => {
        const img = new Image()
        img.onload = () => resolve(img)
        img.onerror = () => reject(new Error('This picture cannot be opened'))
        img.src = url
      })
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  const w = src.width
  const h = src.height
  const k = Math.min(1, LOAD_MAX / Math.max(w, h))
  const c = canvasOf(w * k, h * k)
  const ctx = c.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(src, 0, 0, c.width, c.height)
  src.close?.()
  return c
}

export const FULL_PAGE = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]

const quadArea = (q) => {
  let a = 0
  for (let i = 0; i < 4; i++) {
    const p = q[i]
    const n = q[(i + 1) % 4]
    a += p.x * n.y - n.x * p.y
  }
  return Math.abs(a) / 2
}

const isConvex = (q) => {
  let sign = 0
  for (let i = 0; i < 4; i++) {
    const a = q[i]
    const b = q[(i + 1) % 4]
    const c = q[(i + 2) % 4]
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)
    if (Math.abs(cross) < 1e-9) continue
    const s = Math.sign(cross)
    if (sign && s !== sign) return false
    sign = s
  }
  return true
}

// Otsu: the grey level that best splits paper from background.
const otsu = (gray) => {
  const hist = new Array(256).fill(0)
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++
  const total = gray.length
  let sum = 0
  for (let i = 0; i < 256; i++) sum += i * hist[i]
  let sumB = 0
  let wB = 0
  let best = 0
  let threshold = 128
  for (let t = 0; t < 256; t++) {
    wB += hist[t]
    if (!wB) continue
    const wF = total - wB
    if (!wF) break
    sumB += t * hist[t]
    const mB = sumB / wB
    const mF = (sum - sumB) / wF
    const between = wB * wF * (mB - mF) ** 2
    if (between > best) { best = between; threshold = t }
  }
  return threshold
}

// The largest connected area of `mask`: its pixel count and, per row, its leftmost and
// rightmost pixel (enough for its outline).
const largestBlob = (mask, w, h) => {
  const label = new Int32Array(w * h)
  const stack = new Int32Array(w * h)
  let best = null
  let next = 0
  for (let start = 0; start < w * h; start++) {
    if (!mask[start] || label[start]) continue
    const id = ++next
    let top = 0
    stack[top++] = start
    label[start] = id
    let count = 0
    while (top) {
      const i = stack[--top]
      count++
      const x = i % w
      if (x > 0 && mask[i - 1] && !label[i - 1]) { label[i - 1] = id; stack[top++] = i - 1 }
      if (x < w - 1 && mask[i + 1] && !label[i + 1]) { label[i + 1] = id; stack[top++] = i + 1 }
      if (i >= w && mask[i - w] && !label[i - w]) { label[i - w] = id; stack[top++] = i - w }
      if (i < w * (h - 1) && mask[i + w] && !label[i + w]) { label[i + w] = id; stack[top++] = i + w }
    }
    if (!best || count > best.count) best = { count, id }
  }
  if (!best) return null
  const pts = []
  for (let y = 0; y < h; y++) {
    let lo = -1
    let hi = -1
    for (let x = 0; x < w; x++) {
      if (label[y * w + x] === best.id) { if (lo < 0) lo = x; hi = x }
    }
    if (lo >= 0) { pts.push({ x: lo, y }, { x: hi + 1, y }, { x: lo, y: y + 1 }, { x: hi + 1, y: y + 1 }) }
  }
  return { count: best.count, pts }
}

// Convex outline (monotone chain), clockwise on screen.
const hullOf = (pts) => {
  const p = [...pts].sort((a, b) => a.x - b.x || a.y - b.y)
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const lower = []
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q) }
  const upper = []
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q) }
  return lower.slice(0, -1).concat(upper.slice(0, -1))
}

const lineCross = (a, b, c, d) => {
  const den = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x)
  if (Math.abs(den) < 1e-9) return null
  const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / den
  const u = ((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / den
  return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), t, u }
}
const triArea = (a, b, c) => Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2

// The outline cut down to four sides: each step drops the side whose two neighbours, extended
// until they meet, add the least area. A shadowed or cut-off corner is rebuilt where the paper's
// edges cross (the page is never cut). Falls back to dropping the flattest corner.
const toQuad = (hull) => {
  let poly = hull
  while (poly.length > 4) {
    const n = poly.length
    let bestI = -1
    let bestX = null
    let bestA = Infinity
    for (let i = 0; i < n; i++) {
      const p0 = poly[(i - 1 + n) % n]
      const p1 = poly[i]
      const p2 = poly[(i + 1) % n]
      const p3 = poly[(i + 2) % n]
      const x = lineCross(p0, p1, p2, p3)
      if (!x || x.t < 1 || x.u > 0) continue // the neighbours must meet beyond this side
      const area = triArea(p1, x, p2)
      if (area < bestA) { bestA = area; bestI = i; bestX = x }
    }
    if (bestI < 0) {
      let k = 0
      let small = Infinity
      for (let i = 0; i < n; i++) {
        const a = triArea(poly[(i - 1 + n) % n], poly[i], poly[(i + 1) % n])
        if (a < small) { small = a; k = i }
      }
      poly = poly.filter((_, i) => i !== k)
      continue
    }
    const out = []
    for (let i = 0; i < n; i++) {
      if (i === bestI) out.push({ x: bestX.x, y: bestX.y })
      else if (i !== (bestI + 1) % n) out.push(poly[i])
    }
    poly = out
  }
  return poly
}

// Four points as [topLeft, topRight, bottomRight, bottomLeft].
const orderQuad = (q) => {
  const cx = q.reduce((n, p) => n + p.x, 0) / 4
  const cy = q.reduce((n, p) => n + p.y, 0) / 4
  const s = [...q].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx))
  let first = 0
  s.forEach((p, i) => { if (p.x + p.y < s[first].x + s[first].y) first = i })
  return [...s.slice(first), ...s.slice(0, first)]
}

// Square grow (max) / shrink (min) of a 0/1 mask by r pixels (separable).
const morph = (mask, w, h, r, grow) => {
  const tmp = new Uint8Array(w * h)
  const out = new Uint8Array(w * h)
  const hit = grow ? 1 : 0
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = 1 - hit
      for (let d = -r; d <= r && v !== hit; d++) {
        const xx = Math.min(w - 1, Math.max(0, x + d))
        if (mask[y * w + xx] === hit) v = hit
      }
      tmp[y * w + x] = v
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = 1 - hit
      for (let d = -r; d <= r && v !== hit; d++) {
        const yy = Math.min(h - 1, Math.max(0, y + d))
        if (tmp[yy * w + x] === hit) v = hit
      }
      out[y * w + x] = v
    }
  }
  return out
}

// Holes inside the paper (text, pictures, lines) filled: whatever dark part cannot be reached
// from the photo's border belongs to the page.
const fillHoles = (mask, w, h) => {
  const out = new Uint8Array(w * h).fill(1)
  const stack = new Int32Array(w * h)
  let top = 0
  const push = (i) => { if (!mask[i] && out[i]) { out[i] = 0; stack[top++] = i } }
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x) }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1) }
  while (top) {
    const i = stack[--top]
    const x = i % w
    if (x > 0) push(i - 1)
    if (x < w - 1) push(i + 1)
    if (i >= w) push(i - w)
    if (i < w * (h - 1)) push(i + w)
  }
  return out
}

const insideQuad = (q, x, y) => {
  let sign = 0
  for (let i = 0; i < 4; i++) {
    const a = q[i]
    const b = q[(i + 1) % 4]
    const c = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x)
    if (c === 0) continue
    const s = Math.sign(c)
    if (sign && s !== sign) return false
    sign = s
  }
  return true
}

// Is each side of `quad` (pixels of a w × h picture) a real paper edge? Sides lying on the photo's
// border are fine. Another side counts when what is outside is clearly not paper (much darker /
// coloured) or the change across it is a sharp step; a soft fade is a shadow on the paper.
const realEdges = (quad, score, lum, w, h) => {
  const at = (arr, x, y) => arr[Math.min(h - 1, Math.max(0, Math.round(y))) * w + Math.min(w - 1, Math.max(0, Math.round(x)))]
  const cx = quad.reduce((n, p) => n + p.x, 0) / 4
  const cy = quad.reduce((n, p) => n + p.y, 0) / 4
  const onBorder = (p) => p.x < 2 || p.y < 2 || p.x > w - 3 || p.y > h - 3
  for (let i = 0; i < 4; i++) {
    const a = quad[i]
    const b = quad[(i + 1) % 4]
    if (onBorder(a) && onBorder(b) && (Math.abs(a.x - b.x) < 3 || Math.abs(a.y - b.y) < 3)) continue
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
    let nx = -(b.y - a.y) / len
    let ny = (b.x - a.x) / len
    const mx = (a.x + b.x) / 2
    const my = (a.y + b.y) / 2
    if ((mx + nx - cx) ** 2 + (my + ny - cy) ** 2 < (mx - cx) ** 2 + (my - cy) ** 2) { nx = -nx; ny = -ny } // outward
    let inside = 0
    let outside = 0
    let near = 0
    let far = 0
    let n = 0
    for (let t = 0.15; t <= 0.851; t += 0.05) {
      const px = a.x + (b.x - a.x) * t
      const py = a.y + (b.y - a.y) * t
      const ix = px - nx * 6
      const iy = py - ny * 6
      const ox = px + nx * 6
      const oy = py + ny * 6
      if (ox < 0 || oy < 0 || ox > w - 1 || oy > h - 1) continue
      inside += at(score, ix, iy)
      outside += at(score, ox, oy)
      far += Math.abs(at(lum, ix, iy) - at(lum, ox, oy))
      // the steepest 3-pixel step near the line (the side may be off by a pixel or two)
      let step = 0
      for (let d = -3; d <= 3; d++) {
        const v = Math.abs(at(lum, px + nx * (d - 1.5), py + ny * (d - 1.5)) - at(lum, px + nx * (d + 1.5), py + ny * (d + 1.5)))
        if (v > step) step = v
      }
      near += step
      n++
    }
    if (!n) continue
    const darker = outside / Math.max(1, inside) < 0.55
    // a clear step (text strokes near a soft shadow are small steps with little contrast)
    const sharp = far / n > 25 && near / far > 0.6
    if (!darker && !sharp) return false
  }
  return true
}

// A smooth smaller copy in every browser: halved step by step (each step averages 2 × 2
// pixels), then drawn at the final size. (A single big drawImage step skips pixels in some
// browsers; the canvas `filter` blur does not work in Safari at all.)
const scaledCopy = (canvas, w, h) => {
  let src = canvas
  while (src.width / 2 >= w * 1.5 && src.height / 2 >= h * 1.5) {
    const half = canvasOf(src.width / 2, src.height / 2)
    const hx = half.getContext('2d')
    hx.imageSmoothingQuality = 'high'
    hx.drawImage(src, 0, 0, half.width, half.height)
    src = half
  }
  const out = canvasOf(w, h)
  const ox = out.getContext('2d', { willReadFrequently: true })
  ox.imageSmoothingQuality = 'high'
  ox.drawImage(src, 0, 0, w, h)
  return out
}

// Box blur of radius r (separable, running sums), `times` passes (2 ≈ a gaussian).
const boxBlur = (arr, w, h, r, times = 2) => {
  if (r < 1) return arr
  let a = Float32Array.from(arr)
  const tmp = new Float32Array(w * h)
  const n = 2 * r + 1
  for (let pass = 0; pass < times; pass++) {
    for (let y = 0; y < h; y++) {
      const row = y * w
      let sum = 0
      for (let d = -r; d <= r; d++) sum += a[row + Math.min(w - 1, Math.max(0, d))]
      for (let x = 0; x < w; x++) {
        tmp[row + x] = sum / n
        sum += a[row + Math.min(w - 1, x + r + 1)] - a[row + Math.max(0, x - r)]
      }
    }
    for (let x = 0; x < w; x++) {
      let sum = 0
      for (let d = -r; d <= r; d++) sum += tmp[Math.min(h - 1, Math.max(0, d)) * w + x]
      for (let y = 0; y < h; y++) {
        a[y * w + x] = sum / n
        sum += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]
      }
    }
  }
  return a
}

// Finder 1, the paper as a bright, colourless area (works on dark / coloured tables), also when it
// runs off the photo's edges (then its corners sit on those edges). FULL_PAGE = the paper covers
// the whole photo; null = not sure. Never a part of the page: when bright paper is left outside
// the corners, the answer is "not sure".
const blobQuad = (canvas) => {
  try {
    const k = 256 / Math.max(canvas.width, canvas.height)
    const w = Math.max(8, Math.round(canvas.width * k))
    const h = Math.max(8, Math.round(canvas.height * k))
    const { data } = scaledCopy(canvas, w, h).getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h)
    const lum = new Float32Array(w * h)
    // "paperness": bright AND colourless. Paper stays greyish-white even in shadow; a wooden,
    // coloured or dark table does not.
    const soft = new Float32Array(w * h)
    for (let i = 0; i < w * h; i++) {
      const r = data[i * 4]
      const g = data[i * 4 + 1]
      const b = data[i * 4 + 2]
      lum[i] = r * 0.299 + g * 0.587 + b * 0.114
      const max = Math.max(r, g, b)
      const sat = max ? (max - Math.min(r, g, b)) / max : 0
      soft[i] = lum[i] * (1 - sat)
    }
    const blurred = boxBlur(soft, w, h, 1)
    const gray = new Uint8Array(w * h)
    for (let i = 0; i < w * h; i++) gray[i] = blurred[i] | 0
    const t = otsu(gray)
    const mask = new Uint8Array(w * h)
    let bright = 0
    for (let i = 0; i < w * h; i++) { mask[i] = gray[i] > t ? 1 : 0; bright += mask[i] }

    // join the page's pieces (text lines, folds), fill what is inside it
    const solid = fillHoles(morph(morph(mask, w, h, 3, true), w, h, 3, false), w, h)
    const blob = largestBlob(solid, w, h)
    if (!blob) return null
    const ratio = blob.count / (w * h)
    // the page covers the whole photo (already cropped)
    if (ratio > 0.97) return FULL_PAGE
    if (ratio < 0.15) return null
    const hull = hullOf(blob.pts)
    if (hull.length < 4) return null
    const px = orderQuad(toQuad(hull))
    if (!realEdges(px, gray, lum, w, h)) return null // a shadow, not the paper's edge
    const quad = px.map((p) => ({ x: Math.min(1, Math.max(0, p.x / w)), y: Math.min(1, Math.max(0, p.y / h)) }))
    // the paper must fill its four corners (not a ragged shape)
    if (!isConvex(quad) || quadArea(quad) > ratio * 1.3) return null
    // bright paper left outside the corners = only a part of the page was found
    let outside = 0
    for (let i = 0; i < w * h; i++) {
      if (mask[i] && !insideQuad(quad, (i % w) / (w - 1), Math.floor(i / w) / (h - 1))) outside++
    }
    if (bright && outside / bright > 0.12) return null
    return quad
  } catch {
    return null
  }
}

// The photo as grey levels, at most `size` px on its longest side, slightly blurred (noise and
// paper grain left out). Values 0..255.
const lumaOf = (canvas, size, blur = 1) => {
  const k = Math.min(1, size / Math.max(canvas.width, canvas.height))
  const w = Math.max(8, Math.round(canvas.width * k))
  const h = Math.max(8, Math.round(canvas.height * k))
  const { data } = scaledCopy(canvas, w, h).getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h)
  const lum = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) lum[i] = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114
  return { w, h, lum: boxBlur(lum, w, h, blur) }
}

// Grey level between pixels (bilinear); null outside the picture.
const sample = (g, x, y) => {
  if (x < 0 || y < 0 || x > g.w - 1 || y > g.h - 1) return null
  const x0 = Math.min(g.w - 2, x | 0)
  const y0 = Math.min(g.h - 2, y | 0)
  const fx = x - x0
  const fy = y - y0
  const i = y0 * g.w + x0
  const l = g.lum
  const top = l[i] + (l[i + 1] - l[i]) * fx
  const bot = l[i + g.w] + (l[i + g.w + 1] - l[i + g.w]) * fx
  return top + (bot - top) * fy
}

const centreOf = (q) => ({ x: q.reduce((n, p) => n + p.x, 0) / q.length, y: q.reduce((n, p) => n + p.y, 0) / q.length })

// The unit normal of side a→b pointing away from `c` (out of the paper).
const outward = (a, b, c) => {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
  let nx = -(b.y - a.y) / len
  let ny = (b.x - a.x) / len
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2
  if ((mx + nx - c.x) ** 2 + (my + ny - c.y) ** 2 < (mx - c.x) ** 2 + (my - c.y) ** 2) { nx = -nx; ny = -ny }
  return { nx, ny, len }
}

// Is side a→b lying on the photo's border (the paper runs off the photo there)?
const onBorderSide = (a, b, w, h) => {
  const m = Math.max(2, 0.012 * Math.max(w, h))
  return (a.x < m && b.x < m) || (a.y < m && b.y < m) || (a.x > w - 1 - m && b.x > w - 1 - m) || (a.y > h - 1 - m && b.y > h - 1 - m)
}

// How well side a→b sits on a real paper edge: the share of points along it where the paper side
// is clearly brighter than the other side (within a pixel or two). null = cannot be told (the
// other side is outside the photo).
const STEP = 8
const sideSupport = (g, a, b, c) => {
  const { nx, ny, len } = outward(a, b, c)
  const steps = Math.max(16, Math.round(len / 3))
  let hits = 0
  let total = 0
  for (let s = 0; s <= steps; s++) {
    const t = 0.04 + (0.92 * s) / steps
    const px = a.x + (b.x - a.x) * t
    const py = a.y + (b.y - a.y) * t
    let best = null
    for (let d = -2; d <= 2; d++) {
      const inside = sample(g, px + nx * (d - 3), py + ny * (d - 3))
      const out = sample(g, px + nx * (d + 3), py + ny * (d + 3))
      if (inside === null || out === null) continue
      // further out it must stay darker too: a printed line has white paper beyond it
      const far = sample(g, px + nx * (d + 9), py + ny * (d + 9))
      const step = far === null ? inside - out : Math.min(inside - out, 2 * (inside - far))
      if (best === null || step > best) best = step
    }
    if (best === null) continue
    total++
    if (best >= STEP) hits++
  }
  return total < 6 ? null : hits / total
}

// Past a real paper edge the table stays darker than the paper; past a dark band printed on the
// page (a header strip, a thick rule) it is paper again.
const beyondIsPaper = (g, a, b, c, paper) => {
  const { nx, ny } = outward(a, b, c)
  const diag = Math.hypot(g.w, g.h)
  let same = 0
  let n = 0
  for (let t = 0.1; t <= 0.91; t += 0.1) {
    for (const k of [0.04, 0.06, 0.08]) {
      const v = sample(g, a.x + (b.x - a.x) * t + nx * k * diag, a.y + (b.y - a.y) * t + ny * k * diag)
      if (v === null) continue
      n++
      if (v >= paper - 6) same++
    }
  }
  return n >= 6 && same / n > 0.6
}

// The share of the strip just inside side a→b that is paper: as bright as the paper a little
// further in at the same place (so a shadow over the page is fine). An outline cut through the
// table (a patterned cloth) has table inside it.
const insidePaper = (g, a, b, c) => {
  const { nx, ny } = outward(a, b, c)
  const diag = Math.hypot(g.w, g.h)
  const at = (t, k) => sample(g, a.x + (b.x - a.x) * t - nx * k * diag, a.y + (b.y - a.y) * t - ny * k * diag)
  let ok = 0
  let n = 0
  for (let t = 0.05; t <= 0.951; t += 0.05) {
    const deeper = Math.max(at(t, 0.06) ?? 0, at(t, 0.08) ?? 0, at(t, 0.1) ?? 0)
    if (!deeper) continue
    for (const k of [0.012, 0.025]) {
      const v = at(t, k)
      if (v === null) continue
      n++
      if (v >= deeper * 0.82) ok++
    }
  }
  if (!n) return 1
  return Math.min(1, ok / n / 0.85)
}

// Score of a paper outline (pixels of g): the paper edges it lies on, weighted by length, times
// the square root of its area (the whole sheet beats a box printed on it). Sides on the photo's
// border count only as far as the paper (bright) reaches them, and less than a real edge.
const quadScore = (g, q) => {
  const c = centreOf(q)
  // the paper's own brightness: inside the outline, away from its edges
  const levels = []
  for (let i = 1; i < 6; i++) {
    for (let j = 1; j < 6; j++) {
      const top = { x: q[0].x + (q[1].x - q[0].x) * (i / 6), y: q[0].y + (q[1].y - q[0].y) * (i / 6) }
      const bot = { x: q[3].x + (q[2].x - q[3].x) * (i / 6), y: q[3].y + (q[2].y - q[3].y) * (i / 6) }
      const v = sample(g, top.x + (bot.x - top.x) * (j / 6), top.y + (bot.y - top.y) * (j / 6))
      if (v !== null) levels.push(v)
    }
  }
  levels.sort((x, y) => x - y)
  const paper = levels[Math.floor(levels.length * 0.75)] ?? 0
  let sum = 0
  let perimeter = 0
  let real = 0
  for (let i = 0; i < 4; i++) {
    const a = q[i]
    const b = q[(i + 1) % 4]
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    perimeter += len
    let support = onBorderSide(a, b, g.w, g.h) ? null : sideSupport(g, a, b, c)
    if (support !== null && beyondIsPaper(g, a, b, c, paper)) return 0 // a printed band, the page goes on
    if (support !== null) support *= insidePaper(g, a, b, c)
    if (support === null) {
      // on the border: is it paper there?
      const { nx, ny } = outward(a, b, c)
      let ok = 0
      let n = 0
      for (let t = 0.05; t <= 0.951; t += 0.05) {
        const v = sample(g, a.x + (b.x - a.x) * t - nx * 4, a.y + (b.y - a.y) * t - ny * 4)
        if (v === null) continue
        n++
        if (v >= paper - 8) ok++ // the paper itself reaches the border (a light table does not count)
      }
      support = n ? (0.7 * ok) / n : 0
    } else {
      if (support < 0.45) return 0 // not an edge
      real++
    }
    sum += support * len
  }
  if (!real) return 0
  const area = quadArea(q) / (g.w * g.h)
  return (sum / perimeter) * Math.sqrt(area)
}

const lineMeet = (l1, l2) => {
  const det = l1.c * l2.s - l1.s * l2.c
  if (Math.abs(det) < 1e-6) return null
  return { x: (l1.r * l2.s - l1.s * l2.r) / det, y: (l1.c * l2.r - l1.r * l2.c) / det }
}

const angleAt = (a, b, c) => {
  const v1x = a.x - b.x
  const v1y = a.y - b.y
  const v2x = c.x - b.x
  const v2y = c.y - b.y
  return (Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / ((Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y)) || 1)))) * 180) / Math.PI
}

// Finder 2, the paper's straight edges (works on light tables and when the paper runs off the
// photo): edge points (Sobel, thinned), straight lines through them (Hough, each point votes only
// along its own edge direction), then every outline of two across + two down lines (or the photo's
// border) is scored and the best one kept. Pixels of `g`, or null.
const linesQuad = (g) => {
  const { w, h, lum } = g
  const mag = new Float32Array(w * h)
  const ang = new Float32Array(w * h)
  const mags = []
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      const gx = lum[i - w + 1] + 2 * lum[i + 1] + lum[i + w + 1] - lum[i - w - 1] - 2 * lum[i - 1] - lum[i + w - 1]
      const gy = lum[i + w - 1] + 2 * lum[i + w] + lum[i + w + 1] - lum[i - w - 1] - 2 * lum[i - w] - lum[i - w + 1]
      const m = Math.hypot(gx, gy)
      mag[i] = m
      ang[i] = Math.atan2(gy, gx)
      if ((x + y) % 7 === 0) mags.push(m)
    }
  }
  mags.sort((a, b) => a - b)
  // a fixed bar (a share of all points would rise with every printed line on the page)
  const thr = Math.min(60, Math.max(14, mags[Math.floor(mags.length * 0.6)] ?? 0))
  const diag = Math.ceil(Math.hypot(w, h))
  const T = 180
  const acc = new Float32Array(T * (2 * diag + 1))
  const cos = new Float32Array(T)
  const sin = new Float32Array(T)
  for (let t = 0; t < T; t++) { cos[t] = Math.cos((t * Math.PI) / T); sin[t] = Math.sin((t * Math.PI) / T) }
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const i = y * w + x
      const m = mag[i]
      if (m < thr) continue
      // thin the edge: keep only the strongest point across it
      const a = ang[i]
      const dx = Math.round(Math.cos(a))
      const dy = Math.round(Math.sin(a))
      if (mag[i + dy * w + dx] > m || mag[i - dy * w - dx] >= m) continue
      const t0 = Math.round(((((a * 180) / Math.PI) % 180) + 180) % 180)
      for (let dt = -2; dt <= 2; dt++) {
        const t = (t0 + dt + T) % T
        const r = Math.round(x * cos[t] + y * sin[t])
        acc[t * (2 * diag + 1) + r + diag] += 1
      }
    }
  }
  // the strongest lines (local peaks, near-duplicates dropped)
  const minVotes = 0.1 * Math.min(w, h)
  const peaks = []
  const R = 2 * diag + 1
  for (let t = 0; t < T; t++) {
    for (let r = 0; r < R; r++) {
      const v = acc[t * R + r]
      if (v < minVotes) continue
      let top = true
      for (let dt = -3; dt <= 3 && top; dt++) {
        const tt = (t + dt + T) % T
        for (let dr = -5; dr <= 5; dr++) {
          const rr = r + dr
          if (rr < 0 || rr >= R || (!dt && !dr)) continue
          const o = acc[tt * R + rr]
          if (o > v || (o === v && (dt < 0 || (!dt && dr < 0)))) { top = false; break }
        }
      }
      if (top) peaks.push({ t, r: r - diag, v })
    }
  }
  peaks.sort((a, b) => b.v - a.v)
  const lines = []
  for (const p of peaks) {
    if (lines.length >= 14) break
    if (lines.some((l) => Math.min(Math.abs(l.t - p.t), T - Math.abs(l.t - p.t)) < 5 && Math.abs(l.r - p.r) < 8)) continue
    lines.push({ t: p.t, r: p.r, c: cos[p.t], s: sin[p.t] })
  }
  // across (horizontal-ish: normal near 90°) and down lines, plus the photo's border
  const across = lines.filter((l) => l.t >= 50 && l.t <= 130)
  const down = lines.filter((l) => l.t < 40 || l.t > 140)
  across.push({ c: 0, s: 1, r: 0, border: true }, { c: 0, s: 1, r: h - 1, border: true })
  down.push({ c: 1, s: 0, r: 0, border: true }, { c: 1, s: 0, r: w - 1, border: true })
  const yAt = (l) => (l.r - (w / 2) * l.c) / l.s
  const xAt = (l) => (l.r - (h / 2) * l.s) / l.c
  across.sort((a, b) => yAt(a) - yAt(b))
  down.sort((a, b) => xAt(a) - xAt(b))
  let best = null
  let bestScore = 0
  const slackX = 0.02 * w
  const slackY = 0.02 * h
  for (let i = 0; i < across.length; i++) {
    for (let j = i + 1; j < across.length; j++) {
      if (yAt(across[j]) - yAt(across[i]) < 0.25 * h) continue
      for (let k = 0; k < down.length; k++) {
        for (let m = k + 1; m < down.length; m++) {
          const top = across[i]
          const bot = across[j]
          const left = down[k]
          const right = down[m]
          if (top.border && bot.border && left.border && right.border) continue
          if (xAt(right) - xAt(left) < 0.25 * w) continue
          const q = [lineMeet(top, left), lineMeet(top, right), lineMeet(bot, right), lineMeet(bot, left)]
          if (q.some((p) => !p || p.x < -slackX || p.y < -slackY || p.x > w - 1 + slackX || p.y > h - 1 + slackY)) continue
          const cq = q.map((p) => ({ x: Math.min(w - 1, Math.max(0, p.x)), y: Math.min(h - 1, Math.max(0, p.y)) }))
          if (!isConvex(cq) || quadArea(cq) < 0.18 * w * h) continue
          let square = true
          for (let n = 0; n < 4 && square; n++) {
            const an = angleAt(cq[(n + 3) % 4], cq[n], cq[(n + 1) % 4])
            if (an < 55 || an > 125) square = false
          }
          if (!square) continue
          const sc = quadScore(g, cq)
          if (sc > bestScore) { bestScore = sc; best = cq }
        }
      }
    }
  }
  return best ? { quad: best, score: bestScore } : null
}

// A side moved onto the paper's real edge: along it, the steepest bright → dark step (paper →
// table) within `reach` px is found, and a straight line is fitted through those points
// (stray points left out). null = no clear edge.
const fitSide = (g, a, b, c, reach) => {
  const { nx, ny, len } = outward(a, b, c)
  const pts = []
  const N = 48
  let tried = 0
  for (let s = 0; s <= N; s++) {
    const t = 0.06 + (0.88 * s) / N
    const px = a.x + (b.x - a.x) * t
    const py = a.y + (b.y - a.y) * t
    // the step at each distance; beyond a real edge it stays dark (beyond printed text or a
    // line, it is white paper again)
    const steps = []
    let best = 0
    for (let d = -reach; d <= reach; d += 0.5) {
      const inside = sample(g, px + nx * (d - 2), py + ny * (d - 2))
      const out = sample(g, px + nx * (d + 2), py + ny * (d + 2))
      if (inside === null || out === null) continue
      const far = sample(g, px + nx * (d + 8), py + ny * (d + 8))
      const e = far === null ? inside - out : Math.min(inside - out, 2 * (inside - far))
      steps.push([d, e])
      if (e > best) best = e
    }
    tried++
    if (best < 8) continue
    // the outermost clear step (the paper's edge lies outside anything printed on it)
    let at = null
    for (const [d, e] of steps) if (e >= best * 0.6) at = d
    // the top of that step
    let top = -1
    for (const [d, e] of steps) if (Math.abs(d - at) <= 2 && e > top) { top = e; at = d }
    pts.push({ x: px + nx * at, y: py + ny * at })
  }
  if (pts.length < tried * 0.4) return null
  let use = pts
  let line = null
  for (let round = 0; round < 4; round++) {
    const mx = use.reduce((n, p) => n + p.x, 0) / use.length
    const my = use.reduce((n, p) => n + p.y, 0) / use.length
    let sxx = 0
    let sxy = 0
    let syy = 0
    for (const p of use) { sxx += (p.x - mx) ** 2; sxy += (p.x - mx) * (p.y - my); syy += (p.y - my) ** 2 }
    const th = 0.5 * Math.atan2(2 * sxy, sxx - syy)
    line = { x: mx, y: my, dx: Math.cos(th), dy: Math.sin(th) }
    const res = pts.map((p) => Math.abs((p.x - line.x) * line.dy - (p.y - line.y) * line.dx))
    const sorted = [...res].sort((p, q) => p - q)
    const mad = sorted[Math.floor(sorted.length / 2)]
    const keep = Math.max(1.2, 2.5 * mad)
    use = pts.filter((_, i) => res[i] <= keep)
    if (use.length < 3) return null
  }
  if (use.length < tried * 0.3) return null
  // never turn the side much
  const cosA = Math.abs(((b.x - a.x) * line.dx + (b.y - a.y) * line.dy) / (len || 1))
  if (cosA < Math.cos((7 * Math.PI) / 180)) return null
  return line
}

const meetLines = (l1, l2) => {
  const den = l1.dx * l2.dy - l1.dy * l2.dx
  if (Math.abs(den) < 1e-9) return null
  const t = ((l2.x - l1.x) * l2.dy - (l2.y - l1.y) * l2.dx) / den
  return { x: l1.x + l1.dx * t, y: l1.y + l1.dy * t }
}

// The outline put exactly on the paper's edges at a high resolution (each side fitted to the edge,
// the corners where the sides cross). Sides on the photo's border, or without a clear edge,
// stay. Normalised quad in and out.
export function refineQuad(canvas, quad, size = 1400) {
  try {
    const g = lumaOf(canvas, size, 1)
    const { w, h } = g
    let px = quad.map((p) => ({ x: p.x * (w - 1), y: p.y * (h - 1) }))
    const diag = Math.hypot(w, h)
    for (const reach of [0.025 * diag, 0.008 * diag]) {
      const c = centreOf(px)
      const sides = px.map((a, i) => {
        const b = px[(i + 1) % 4]
        const keep = { x: a.x, y: a.y, dx: b.x - a.x, dy: b.y - a.y }
        if (onBorderSide(a, b, w, h)) return keep
        return fitSide(g, a, b, c, Math.round(reach)) ?? keep
      })
      const next = px.map((_, i) => meetLines(sides[(i + 3) % 4], sides[i]))
      if (next.some((p, i) => !p || Math.hypot(p.x - px[i].x, p.y - px[i].y) > reach * 2.5
        || p.x < -0.01 * w || p.y < -0.01 * h || p.x > 1.01 * w || p.y > 1.01 * h)) break
      const cl = next.map((p) => ({ x: Math.min(w - 1, Math.max(0, p.x)), y: Math.min(h - 1, Math.max(0, p.y)) }))
      if (!isConvex(cl)) break
      px = cl
    }
    // a hair inside the edge, so no dark rim of the table shows on the page
    const c = centreOf(px)
    const pull = 0.0012 * diag
    px = px.map((p) => {
      const d = Math.hypot(c.x - p.x, c.y - p.y) || 1
      const onX = p.x <= 0.5 || p.x >= w - 1.5
      const onY = p.y <= 0.5 || p.y >= h - 1.5
      return {
        x: onX ? p.x : p.x + ((c.x - p.x) / d) * pull,
        y: onY ? p.y : p.y + ((c.y - p.y) / d) * pull,
      }
    })
    return px.map((p) => ({ x: Math.min(1, Math.max(0, p.x / (w - 1))), y: Math.min(1, Math.max(0, p.y / (h - 1))) }))
  } catch {
    return quad
  }
}

// Finds the paper in the photo with both finders (bright area, straight edges) and keeps the
// outline that sits best on real paper edges, then (unless `fast`, e.g. the live camera) puts it
// exactly on the edges at a high resolution. FULL_PAGE = the paper covers the whole photo;
// null = not sure (the whole photo is then used and the corners can be dragged).
export function findPaper(canvas, { fast = false } = {}) {
  try {
    let blob = blobQuad(canvas)
    const g = lumaOf(canvas, 400, 1)
    const toPx = (q) => q.map((p) => ({ x: p.x * (g.w - 1), y: p.y * (g.h - 1) }))
    // the bright area reaches every border: the page fills the photo, unless a white / light
    // table looks like paper too and the paper's own four edges are clearly there
    let full = blob === FULL_PAGE || (blob && toPx(blob).every((p, i, q) => onBorderSide(p, q[(i + 1) % 4], g.w, g.h)))
    if (full) blob = null
    let quad = null
    let score = 0
    if (blob) {
      score = quadScore(g, toPx(blob)) * 1.2
      if (score > 0) quad = blob
      else blob = null
    }
    const lines = linesQuad(g)
    if (full) {
      const q = lines?.quad
      const own = q && q.every((p, i) => !onBorderSide(p, q[(i + 1) % 4], g.w, g.h))
      if (!own || lines.score < 0.55 || quadArea(q) > 0.92 * g.w * g.h) return FULL_PAGE
    }
    if (lines && lines.score > score) {
      quad = lines.quad.map((p) => ({ x: p.x / (g.w - 1), y: p.y / (g.h - 1) }))
      score = lines.score
    }
    if (!quad || (score < 0.3 && !blob)) return null
    return fast ? quad : refineQuad(canvas, quad)
  } catch {
    return null
  }
}

// The paper's corners, else (not found) the outline seen on the live camera when the photo was
// taken, else the whole photo (nothing cut off; the corners can be dragged).
export const detectCorners = (canvas, hint = null) => findPaper(canvas) ?? (hint ? refineQuad(canvas, hint) : FULL_PAGE)

// A live camera inside the page needs https (or localhost); otherwise phones open their own
// camera app through a file input with `capture`.
export const hasLiveCamera = () => typeof window !== 'undefined' && window.isSecureContext && Boolean(navigator.mediaDevices?.getUserMedia)

// Solves the 8 numbers of the projective map taking `from` points to `to` points.
const homography = (from, to) => {
  const A = []
  const b = []
  for (let i = 0; i < 4; i++) {
    const { x, y } = from[i]
    const { x: u, y: v } = to[i]
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u)
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v)
  }
  // Gaussian elimination with partial pivoting
  for (let col = 0; col < 8; col++) {
    let pivot = col
    for (let r = col + 1; r < 8; r++) if (Math.abs(A[r][col]) > Math.abs(A[pivot][col])) pivot = r
    ;[A[col], A[pivot]] = [A[pivot], A[col]]
    ;[b[col], b[pivot]] = [b[pivot], b[col]]
    const p = A[col][col] || 1e-12
    for (let r = 0; r < 8; r++) {
      if (r === col) continue
      const f = A[r][col] / p
      if (!f) continue
      for (let c = col; c < 8; c++) A[r][c] -= f * A[col][c]
      b[r] -= f * b[col]
    }
  }
  return b.map((v, i) => v / (A[i][i] || 1e-12))
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

// The page inside `quad`, straightened into a rectangle (at most OUT_MAX px).
export function warpPage(canvas, quad) {
  const pts = quad.map((p) => ({ x: p.x * (canvas.width - 1), y: p.y * (canvas.height - 1) }))
  const [tl, tr, br, bl] = pts
  let W = Math.max(dist(tl, tr), dist(bl, br))
  let H = Math.max(dist(tl, bl), dist(tr, br))
  const k = Math.min(1, OUT_MAX / Math.max(W, H))
  W = Math.max(1, Math.round(W * k))
  H = Math.max(1, Math.round(H * k))
  const full = quad.every((p, i) => Math.abs(p.x - FULL_PAGE[i].x) < 1e-6 && Math.abs(p.y - FULL_PAGE[i].y) < 1e-6)
  const out = canvasOf(W, H)
  const octx = out.getContext('2d')
  if (full) {
    octx.drawImage(canvas, 0, 0, W, H)
    return out
  }
  const sw = canvas.width
  const sh = canvas.height
  const src = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, sw, sh).data
  const img = octx.createImageData(W, H)
  const dst = img.data
  const m = homography([{ x: 0, y: 0 }, { x: W - 1, y: 0 }, { x: W - 1, y: H - 1 }, { x: 0, y: H - 1 }], pts)
  let o = 0
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const d = m[6] * x + m[7] * y + 1
      let sx = (m[0] * x + m[1] * y + m[2]) / d
      let sy = (m[3] * x + m[4] * y + m[5]) / d
      if (sx < 0) sx = 0; else if (sx > sw - 1.001) sx = sw - 1.001
      if (sy < 0) sy = 0; else if (sy > sh - 1.001) sy = sh - 1.001
      const x0 = sx | 0
      const y0 = sy | 0
      const fx = sx - x0
      const fy = sy - y0
      const i00 = (y0 * sw + x0) * 4
      const i01 = i00 + 4
      const i10 = i00 + sw * 4
      const i11 = i10 + 4
      for (let c = 0; c < 3; c++) {
        const top = src[i00 + c] + (src[i01 + c] - src[i00 + c]) * fx
        const bot = src[i10 + c] + (src[i11 + c] - src[i10 + c]) * fx
        dst[o + c] = top + (bot - top) * fy
      }
      dst[o + 3] = 255
      o += 4
    }
  }
  octx.putImageData(img, 0, 0)
  return out
}

export const FILTERS = [
  { value: 'auto', label: 'Auto colour' },
  { value: 'lighten', label: 'Lighten' },
  { value: 'grey', label: 'Grey' },
  { value: 'bw', label: 'Black & white' },
  { value: 'original', label: 'Original' },
]

// The page's paper colour at every point, per colour channel (writing left out): a small copy,
// brightest nearby value (dark writing disappears), smoothed, stretched back to full size.
const backgroundOf = (canvas) => {
  const k = 180 / Math.max(canvas.width, canvas.height)
  const w = Math.max(4, Math.round(canvas.width * k))
  const h = Math.max(4, Math.round(canvas.height * k))
  const small = scaledCopy(canvas, w, h)
  const sctx = small.getContext('2d', { willReadFrequently: true })
  const img = sctx.getImageData(0, 0, w, h)
  const d = img.data
  const r = 3
  const ch = [new Float32Array(w * h), new Float32Array(w * h), new Float32Array(w * h)]
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // the pixel with the brightest grey nearby gives all three channels (keeps the paper's tint)
      let best = -1
      let at = 0
      for (let dy = -r; dy <= r; dy++) {
        const yy = Math.min(h - 1, Math.max(0, y + dy))
        for (let dx = -r; dx <= r; dx++) {
          const j = (yy * w + Math.min(w - 1, Math.max(0, x + dx))) * 4
          const v = d[j] + d[j + 1] + d[j + 2]
          if (v > best) { best = v; at = j }
        }
      }
      const o = y * w + x
      ch[0][o] = d[at]; ch[1][o] = d[at + 1]; ch[2][o] = d[at + 2]
    }
  }
  const soft = ch.map((a) => boxBlur(a, w, h, 2))
  for (let i = 0; i < w * h; i++) {
    d[i * 4] = soft[0][i]; d[i * 4 + 1] = soft[1][i]; d[i * 4 + 2] = soft[2][i]; d[i * 4 + 3] = 255
  }
  sctx.putImageData(img, 0, 0)
  const bg = canvasOf(canvas.width, canvas.height)
  const bctx = bg.getContext('2d', { willReadFrequently: true })
  bctx.imageSmoothingQuality = 'high'
  bctx.drawImage(small, 0, 0, bg.width, bg.height)
  return bctx.getImageData(0, 0, bg.width, bg.height).data
}

// A slightly soft copy (half size and back, smooth in every browser), for sharpening.
const softCopy = (canvas) => {
  const half = canvasOf(canvas.width / 2, canvas.height / 2)
  const hx = half.getContext('2d')
  hx.imageSmoothingQuality = 'high'
  hx.drawImage(canvas, 0, 0, half.width, half.height)
  const back = canvasOf(canvas.width, canvas.height)
  const bx = back.getContext('2d', { willReadFrequently: true })
  bx.imageSmoothingQuality = 'high'
  bx.drawImage(half, 0, 0, back.width, back.height)
  return bx.getImageData(0, 0, back.width, back.height).data
}

const MIN_WIDTH = 1700 // small photos are enlarged (smoothly) so the text is not blocky

// Scanner look. auto = shadows and paper tint removed (white paper), sharper, darker ink, ink
// colours kept (blue pen, red marks); lighten = shadows and tint removed, everything else as it
// is (pictures, coloured pages); grey = auto in grey; bw = black text on white (soft letter edges).
export function applyFilter(canvas, filter) {
  if (filter === 'original') return canvas
  const k = Math.min(2, 2800 / Math.max(canvas.width, canvas.height), Math.max(1, MIN_WIDTH / Math.min(canvas.width, canvas.height)))
  const out = canvasOf(canvas.width * k, canvas.height * k)
  const ctx = out.getContext('2d', { willReadFrequently: true })
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(canvas, 0, 0, out.width, out.height)
  const img = ctx.getImageData(0, 0, out.width, out.height)
  const d = img.data
  const b = softCopy(out)
  const bg = backgroundOf(out)
  const SHARP = filter === 'lighten' ? 0.5 : 1.1
  const ratio = (i) => {
    const r = (d[i] + SHARP * (d[i] - b[i])) / Math.max(40, bg[i])
    const g = (d[i + 1] + SHARP * (d[i + 1] - b[i + 1])) / Math.max(40, bg[i + 1])
    const bl = (d[i + 2] + SHARP * (d[i + 2] - b[i + 2])) / Math.max(40, bg[i + 2])
    return r * 0.299 + g * 0.587 + bl * 0.114
  }
  const W = out.width
  const H = out.height
  const ys = new Float32Array(W * H)
  for (let i = 0, j = 0; j < W * H; i += 4, j++) ys[j] = ratio(i)
  // how dark the ink is NEAR each point (faded print, pencil, a lighter column, a soft photo):
  // the darkest ink around becomes full black. Darkest value per 4 × 4 block, then the darkest
  // within a few blocks (about a line of text), smoothed.
  const B = 4
  const sw = Math.ceil(W / B)
  const sh = Math.ceil(H / B)
  let low = new Float32Array(sw * sh).fill(2)
  for (let y = 0; y < H; y++) {
    const row = ((y / B) | 0) * sw
    for (let x = 0; x < W; x++) {
      const v = ys[y * W + x]
      const k = row + ((x / B) | 0)
      if (v < low[k]) low[k] = v
    }
  }
  const R = 5
  const tmp = new Float32Array(sw * sh)
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      let m = 2
      for (let d2 = Math.max(0, x - R); d2 <= Math.min(sw - 1, x + R); d2++) m = Math.min(m, low[y * sw + d2])
      tmp[y * sw + x] = m
    }
  }
  for (let x = 0; x < sw; x++) {
    for (let y = 0; y < sh; y++) {
      let m = 2
      for (let d2 = Math.max(0, y - R); d2 <= Math.min(sh - 1, y + R); d2++) m = Math.min(m, tmp[d2 * sw + x])
      low[y * sw + x] = m
    }
  }
  low = boxBlur(low, sw, sh, 4)
  // the darkest 1% of the whole page: the black level where nothing darker is near
  const seen = []
  for (let j = 0; j < ys.length; j += 37) seen.push(ys[j])
  seen.sort((x, y) => x - y)
  const ink = seen[Math.floor(seen.length * 0.01)] ?? 0.3
  const HIGH = 0.86 // lighter than this share of the paper = paper (white)
  const LOW = Math.min(0.62, Math.max(0.3, ink + 0.1)) // darker than this = full black
  const lowAt = (x, y) => {
    const fx = Math.min(sw - 1.001, Math.max(0, x / B - 0.5))
    const fy = Math.min(sh - 1.001, Math.max(0, y / B - 0.5))
    const x0 = fx | 0
    const y0 = fy | 0
    const i0 = y0 * sw + x0
    const t = low[i0] + (low[i0 + 1] - low[i0]) * (fx - x0)
    const u = low[i0 + sw] + (low[i0 + sw + 1] - low[i0 + sw]) * (fx - x0)
    const local = t + (u - t) * (fy - y0)
    // real writing nearby (clearly darker than paper): its own darkness sets the black level
    return local < 0.8 ? Math.min(0.7, Math.max(LOW, local + 0.08)) : LOW
  }
  const curveAt = (v, lo) => {
    const n = (v - lo) / (HIGH - lo)
    if (n <= 0) return 0
    if (n >= 1) return 255
    return 255 * n ** 1.5
  }
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const r = (d[i] + SHARP * (d[i] - b[i])) / Math.max(40, bg[i])
    const g = (d[i + 1] + SHARP * (d[i + 1] - b[i + 1])) / Math.max(40, bg[i + 1])
    const bl = (d[i + 2] + SHARP * (d[i + 2] - b[i + 2])) / Math.max(40, bg[i + 2])
    if (filter === 'lighten') {
      // paper white, the rest in proportion (a little more contrast)
      d[i] = 268 * r - 13
      d[i + 1] = 268 * g - 13
      d[i + 2] = 268 * bl - 13
      continue
    }
    const y = ys[j]
    if (y >= HIGH) { d[i] = d[i + 1] = d[i + 2] = 255; continue }
    const lo = lowAt(j % W, (j / W) | 0)
    if (filter === 'auto') {
      // keep real ink colour, drop faint colour noise
      const sat = Math.max(r, g, bl) - Math.min(r, g, bl)
      const keep = sat > 0.12 ? 1 : sat / 0.12
      const yy = curveAt(y, lo)
      d[i] = yy + (curveAt(r, lo) - yy) * keep
      d[i + 1] = yy + (curveAt(g, lo) - yy) * keep
      d[i + 2] = yy + (curveAt(bl, lo) - yy) * keep
    } else if (filter === 'bw') {
      // black & white with a short soft ramp, so letters keep smooth edges
      const cut = lo + (HIGH - lo) * 0.62
      d[i] = d[i + 1] = d[i + 2] = ((y - cut) / 0.07 + 0.5) * 255
    } else {
      d[i] = d[i + 1] = d[i + 2] = curveAt(y, lo)
    }
  }
  ctx.putImageData(img, 0, 0)
  return out
}

// Turned by 90° steps (clockwise).
export function rotateCanvas(canvas, turns) {
  const t = ((turns % 4) + 4) % 4
  if (!t) return canvas
  const side = t % 2 === 1
  const out = canvasOf(side ? canvas.height : canvas.width, side ? canvas.width : canvas.height)
  const ctx = out.getContext('2d')
  ctx.translate(out.width / 2, out.height / 2)
  ctx.rotate((t * Math.PI) / 2)
  ctx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2)
  return out
}

// One page from the photo with its settings.
export function scanPage(photo, { quad, filter, turns }) {
  return rotateCanvas(applyFilter(warpPage(photo, quad), filter), turns)
}

export const toBlob = (canvas, type = 'image/jpeg', quality = 0.75) => new Promise((resolve, reject) => {
  canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make the picture'))), type, quality)
})

const shrink = (canvas, k) => {
  if (k >= 1) return canvas
  const c = canvasOf(canvas.width * k, canvas.height * k)
  const ctx = c.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(canvas, 0, 0, c.width, c.height)
  return c
}

// A page (canvas, or a picture Blob) as a canvas, `k` of its size.
const pageCanvas = async (page, k) => {
  let c = page
  if (!(typeof page.getContext === 'function')) {
    const bmp = await createImageBitmap(page)
    c = canvasOf(bmp.width, bmp.height)
    c.getContext('2d').drawImage(bmp, 0, 0)
    bmp.close?.()
  }
  return shrink(c, k)
}

// The scanned pages as ONE file: a PDF (each page A4 wide, its own height) or, for one page, a
// JPG. Pages are canvases or picture Blobs, worked one at a time (so 100+ pages fit in a
// phone's memory) and kept in their order. Made smaller (quality, then size) until it fits
// `maxBytes`. `onProgress(done, total)` while it works.
export async function buildFile(pages, { asPdf = true, name = 'scan', maxBytes = 9.5 * 1024 * 1024, onProgress } = {}) {
  const tries = [[0.8, 1], [0.7, 1], [0.6, 0.85], [0.5, 0.7], [0.45, 0.55]]
  let last = null
  for (const [quality, k] of tries) {
    let file
    if (!asPdf && pages.length === 1) {
      const blob = await toBlob(await pageCanvas(pages[0], k), 'image/jpeg', quality)
      file = new File([blob], `${name}.jpg`, { type: 'image/jpeg' })
    } else {
      const { jsPDF } = await import('jspdf')
      let doc = null
      for (let i = 0; i < pages.length; i++) {
        const c = await pageCanvas(pages[i], k)
        const w = 210
        const h = Math.round(((210 * c.height) / c.width) * 10) / 10
        const orientation = w > h ? 'l' : 'p'
        if (!doc) doc = new jsPDF({ unit: 'mm', format: [w, h], orientation, compress: true })
        else doc.addPage([w, h], orientation)
        const bytes = new Uint8Array(await (await toBlob(c, 'image/jpeg', quality)).arrayBuffer())
        doc.addImage(bytes, 'JPEG', 0, 0, w, h, undefined, 'NONE')
        onProgress?.(i + 1, pages.length)
        if (i % 4 === 3) await new Promise((r) => setTimeout(r, 0)) // let the screen update
      }
      file = new File([doc.output('blob')], `${name}.pdf`, { type: 'application/pdf' })
    }
    last = file
    if (file.size <= maxBytes) return file
  }
  return last
}

export const fileSize = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)
