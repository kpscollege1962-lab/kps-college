// Document scanning in the browser (no server, no extra library): load a phone photo, find the
// paper's four corners, straighten it (perspective warp), clean it up like a scanner app (shadows
// removed, white background, dark text), compress, and put several pages in one PDF.
// Corners are normalised 0..1 of the photo: [topLeft, topRight, bottomRight, bottomLeft].

const LOAD_MAX = 2400 // longest side kept from the photo
const OUT_MAX = 2000 // longest side of a scanned page (A4 at ~240 dpi)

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

// Finds the paper in the photo, also when it runs off the photo's edges (then its corners sit on
// those edges). FULL_PAGE = the paper covers the whole photo; null = not sure. Never returns a part of the page: when bright paper is left outside the
// corners, the answer is "not sure" (the whole photo is then used and the corners can be dragged).
export function findPaper(canvas) {
  try {
    const k = 256 / Math.max(canvas.width, canvas.height)
    const w = Math.max(8, Math.round(canvas.width * k))
    const h = Math.max(8, Math.round(canvas.height * k))
    const small = canvasOf(w, h)
    const sctx = small.getContext('2d', { willReadFrequently: true })
    sctx.drawImage(canvas, 0, 0, w, h)
    const sharpData = sctx.getImageData(0, 0, w, h).data
    const lum = new Float32Array(w * h)
    for (let i = 0; i < w * h; i++) lum[i] = sharpData[i * 4] * 0.299 + sharpData[i * 4 + 1] * 0.587 + sharpData[i * 4 + 2] * 0.114
    sctx.filter = 'blur(2px)'
    sctx.drawImage(canvas, 0, 0, w, h)
    const { data } = sctx.getImageData(0, 0, w, h)
    // "paperness": bright AND colourless. Paper stays greyish-white even in shadow; a wooden,
    // coloured or dark table does not.
    const gray = new Uint8Array(w * h)
    for (let i = 0; i < w * h; i++) {
      const r = data[i * 4]
      const g = data[i * 4 + 1]
      const b = data[i * 4 + 2]
      const max = Math.max(r, g, b)
      const sat = max ? (max - Math.min(r, g, b)) / max : 0
      gray[i] = ((r * 0.299 + g * 0.587 + b * 0.114) * (1 - sat)) | 0
    }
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
    let quad = px.map((p) => ({ x: Math.min(1, Math.max(0, p.x / w)), y: Math.min(1, Math.max(0, p.y / h)) }))
    // the paper must fill its four corners (not a ragged shape)
    if (!isConvex(quad) || quadArea(quad) > ratio * 1.3) return null
    // bright paper left outside the corners = only a part of the page was found
    let outside = 0
    for (let i = 0; i < w * h; i++) {
      if (mask[i] && !insideQuad(quad, (i % w) / (w - 1), Math.floor(i / w) / (h - 1))) outside++
    }
    if (bright && outside / bright > 0.12) return null
    // the blur pulls the edges in a little: give them back
    const cx = quad.reduce((n, p) => n + p.x, 0) / 4
    const cy = quad.reduce((n, p) => n + p.y, 0) / 4
    quad = quad.map((p) => ({
      x: Math.min(1, Math.max(0, p.x + Math.sign(p.x - cx) * 0.004)),
      y: Math.min(1, Math.max(0, p.y + Math.sign(p.y - cy) * 0.004)),
    }))
    return quad
  } catch {
    return null
  }
}

// The paper's corners, else the whole photo (nothing cut off; the corners can be dragged).
export const detectCorners = (canvas) => findPaper(canvas) ?? FULL_PAGE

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
  { value: 'grey', label: 'Grey' },
  { value: 'bw', label: 'Black & white' },
  { value: 'original', label: 'Original' },
]

// The page's paper colour at every point, per colour channel (writing left out): a small copy,
// brightest nearby value (dark writing disappears), blurred, stretched back to full size.
const backgroundOf = (canvas) => {
  const k = 160 / Math.max(canvas.width, canvas.height)
  const w = Math.max(4, Math.round(canvas.width * k))
  const h = Math.max(4, Math.round(canvas.height * k))
  const small = canvasOf(w, h)
  const sctx = small.getContext('2d', { willReadFrequently: true })
  sctx.drawImage(canvas, 0, 0, w, h)
  const img = sctx.getImageData(0, 0, w, h)
  const d = img.data
  const r = 3
  const out = new Uint8ClampedArray(d.length)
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
      const o = (y * w + x) * 4
      out[o] = d[at]; out[o + 1] = d[at + 1]; out[o + 2] = d[at + 2]; out[o + 3] = 255
    }
  }
  img.data.set(out)
  sctx.putImageData(img, 0, 0)
  const bg = canvasOf(canvas.width, canvas.height)
  const bctx = bg.getContext('2d', { willReadFrequently: true })
  bctx.filter = `blur(${Math.max(2, Math.round(canvas.width / 80))}px)`
  bctx.drawImage(small, 0, 0, bg.width, bg.height)
  return bctx.getImageData(0, 0, bg.width, bg.height).data
}

const MIN_WIDTH = 1600 // small photos are enlarged (smoothly) so the text is not blocky

// Scanner look. auto = shadows and paper tint removed (white paper), sharper, darker ink, ink
// colours kept (blue pen, red marks); grey = the same in grey; bw = black text on white.
export function applyFilter(canvas, filter) {
  if (filter === 'original') return canvas
  const k = Math.min(2, 2600 / Math.max(canvas.width, canvas.height), Math.max(1, MIN_WIDTH / Math.min(canvas.width, canvas.height)))
  const out = canvasOf(canvas.width * k, canvas.height * k)
  const ctx = out.getContext('2d', { willReadFrequently: true })
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(canvas, 0, 0, out.width, out.height)
  const img = ctx.getImageData(0, 0, out.width, out.height)
  const d = img.data
  // a soft copy for sharpening (unsharp mask)
  const soft = canvasOf(out.width, out.height)
  const sx = soft.getContext('2d', { willReadFrequently: true })
  sx.filter = `blur(${Math.max(1, Math.round(out.width / 1000))}px)`
  sx.drawImage(out, 0, 0)
  const b = sx.getImageData(0, 0, out.width, out.height).data
  const bg = backgroundOf(out)
  const SHARP = 0.9
  const LOW = 0.38 // ink darker than this share of the paper becomes full black
  const HIGH = 0.86 // lighter than this share = paper (white)
  const curve = (v) => {
    const n = (v - LOW) / (HIGH - LOW)
    if (n <= 0) return 0
    if (n >= 1) return 255
    return 255 * n ** 1.5
  }
  for (let i = 0; i < d.length; i += 4) {
    const r = (d[i] + SHARP * (d[i] - b[i])) / Math.max(40, bg[i])
    const g = (d[i + 1] + SHARP * (d[i + 1] - b[i + 1])) / Math.max(40, bg[i + 1])
    const bl = (d[i + 2] + SHARP * (d[i + 2] - b[i + 2])) / Math.max(40, bg[i + 2])
    const y = r * 0.299 + g * 0.587 + bl * 0.114
    if (filter === 'auto') {
      if (y >= HIGH) { d[i] = d[i + 1] = d[i + 2] = 255; continue }
      // keep real ink colour, drop faint colour noise
      const sat = Math.max(r, g, bl) - Math.min(r, g, bl)
      const keep = sat > 0.12 ? 1 : sat / 0.12
      const yy = curve(y)
      d[i] = yy + (curve(r) - yy) * keep
      d[i + 1] = yy + (curve(g) - yy) * keep
      d[i + 2] = yy + (curve(bl) - yy) * keep
    } else {
      const v = curve(y)
      d[i] = d[i + 1] = d[i + 2] = filter === 'bw' ? (v < 140 ? 0 : 255) : v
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

// The scanned pages as ONE file: a PDF (each page A4 wide, its own height) or, for one page, a
// JPG. Made smaller (quality, then size) until it fits `maxBytes`.
export async function buildFile(pages, { asPdf = true, name = 'scan', maxBytes = 9.5 * 1024 * 1024 } = {}) {
  const tries = [[0.75, 1], [0.6, 1], [0.6, 0.8], [0.5, 0.65], [0.45, 0.5]]
  let last = null
  for (const [quality, k] of tries) {
    const blobs = await Promise.all(pages.map((p) => toBlob(shrink(p, k), 'image/jpeg', quality)))
    let file
    if (!asPdf && blobs.length === 1) {
      file = new File([blobs[0]], `${name}.jpg`, { type: 'image/jpeg' })
    } else {
      const { jsPDF } = await import('jspdf')
      let doc = null
      for (let i = 0; i < blobs.length; i++) {
        const c = pages[i]
        const w = 210
        const h = Math.round((210 * c.height) / c.width * 10) / 10
        const orientation = w > h ? 'l' : 'p'
        if (!doc) doc = new jsPDF({ unit: 'mm', format: [w, h], orientation, compress: true })
        else doc.addPage([w, h], orientation)
        const bytes = new Uint8Array(await blobs[i].arrayBuffer())
        doc.addImage(bytes, 'JPEG', 0, 0, w, h, undefined, 'NONE')
      }
      file = new File([doc.output('blob')], `${name}.pdf`, { type: 'application/pdf' })
    }
    last = file
    if (file.size <= maxBytes) return file
  }
  return last
}

export const fileSize = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)
