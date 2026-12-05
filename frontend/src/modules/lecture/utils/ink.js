// Whiteboard writing ("ink"). Every stroke is stored in PAGE units: x and y are 0..1 of the page
// width / height, and widths / text sizes are pixels on a page drawn 1000 px wide. So the writing
// fits the page whatever the screen size or zoom.
//
//   pen / hl (highlighter):        { t, c, w, p: [[x, y], ...] }
//   line / arrow / rect / ellipse: { t, c, w, a: [x, y], b: [x, y], f? (filled, rect / ellipse) }
//   text:                          { t: 'text', c, s, x, y, v: 'the text' }

export const COLORS = ['#111827', '#2563eb', '#dc2626', '#16a34a', '#ea580c', '#9333ea', '#facc15', '#ffffff']
export const SIZES = {
  pen: [2, 4, 8],
  hl: [14, 24, 36],
  shape: [2, 4, 8],
  text: [18, 28, 44],
  eraser: [12, 28, 60],
}
export const BACKGROUNDS = [
  { value: 'plain', label: 'Plain white' },
  { value: 'lined', label: 'Lined' },
  { value: 'grid', label: 'Squares' },
  { value: 'dark', label: 'Chalkboard' },
]
export const BLANK_ASPECT = 9 / 16 // blank pages are widescreen (height / width)

const r4 = (n) => Math.round(n * 10000) / 10000
export const pt = (x, y) => [r4(x), r4(y)]

const isShape = (t) => t === 'line' || t === 'arrow' || t === 'rect' || t === 'ellipse'

const fontPx = (s, W) => Math.max(6, (s * W) / 1000)
export const textFont = (s, W) => `500 ${fontPx(s, W)}px ui-sans-serif, system-ui, "Segoe UI", Arial, sans-serif`

const tracePoints = (ctx, pts, W, H) => {
  const P = pts.map(([x, y]) => [x * W, y * H])
  ctx.beginPath()
  if (P.length === 1) {
    ctx.moveTo(P[0][0], P[0][1])
    ctx.lineTo(P[0][0] + 0.01, P[0][1] + 0.01)
    return
  }
  ctx.moveTo(P[0][0], P[0][1])
  // smooth: quadratic curves through the mid points
  for (let i = 1; i < P.length - 1; i += 1) {
    const mx = (P[i][0] + P[i + 1][0]) / 2
    const my = (P[i][1] + P[i + 1][1]) / 2
    ctx.quadraticCurveTo(P[i][0], P[i][1], mx, my)
  }
  const last = P[P.length - 1]
  ctx.lineTo(last[0], last[1])
}

// Draw one stroke on a 2D context whose page is W x H pixels.
export const drawStroke = (ctx, s, W, H) => {
  const k = W / 1000
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = s.c
  ctx.fillStyle = s.c
  if (s.t === 'pen' || s.t === 'hl') {
    if (s.t === 'hl') {
      ctx.globalAlpha = 0.35
      ctx.globalCompositeOperation = 'multiply'
      ctx.lineCap = 'butt'
    }
    ctx.lineWidth = Math.max(1, s.w * k)
    tracePoints(ctx, s.p ?? [], W, H)
    ctx.stroke()
  } else if (isShape(s.t)) {
    const [ax, ay] = [s.a[0] * W, s.a[1] * H]
    const [bx, by] = [s.b[0] * W, s.b[1] * H]
    ctx.lineWidth = Math.max(1, s.w * k)
    ctx.beginPath()
    if (s.t === 'line' || s.t === 'arrow') {
      ctx.moveTo(ax, ay)
      ctx.lineTo(bx, by)
      ctx.stroke()
      if (s.t === 'arrow') {
        const ang = Math.atan2(by - ay, bx - ax)
        const head = Math.max(10, s.w * k * 4)
        ctx.beginPath()
        ctx.moveTo(bx, by)
        ctx.lineTo(bx - head * Math.cos(ang - Math.PI / 7), by - head * Math.sin(ang - Math.PI / 7))
        ctx.lineTo(bx - head * Math.cos(ang + Math.PI / 7), by - head * Math.sin(ang + Math.PI / 7))
        ctx.closePath()
        ctx.fill()
      }
    } else if (s.t === 'rect') {
      ctx.rect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay))
      if (s.f) { ctx.globalAlpha = 0.25; ctx.fill(); ctx.globalAlpha = 1 }
      ctx.stroke()
    } else {
      ctx.ellipse((ax + bx) / 2, (ay + by) / 2, Math.abs(bx - ax) / 2, Math.abs(by - ay) / 2, 0, 0, Math.PI * 2)
      if (s.f) { ctx.globalAlpha = 0.25; ctx.fill(); ctx.globalAlpha = 1 }
      ctx.stroke()
    }
  } else if (s.t === 'text') {
    ctx.font = textFont(s.s, W)
    ctx.textBaseline = 'top'
    const lh = fontPx(s.s, W) * 1.25
    String(s.v ?? '').split('\n').forEach((line, i) => ctx.fillText(line, s.x * W, s.y * H + i * lh))
  }
  ctx.restore()
}

export const drawAll = (ctx, strokes, W, H, skip = null) => {
  for (let i = 0; i < strokes.length; i += 1) {
    if (skip?.has(i)) continue
    drawStroke(ctx, strokes[i], W, H)
  }
}

// ── Hit testing (eraser) ─────────────────────────────────────────────────────

const segDist = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax
  const dy = by - ay
  const len = dx * dx + dy * dy
  let t = len ? ((px - ax) * dx + (py - ay) * dy) / len : 0
  t = Math.max(0, Math.min(1, t))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

let measureCtx = null
const textBox = (s, W, H) => {
  if (!measureCtx && typeof document !== 'undefined') measureCtx = document.createElement('canvas').getContext('2d')
  const lines = String(s.v ?? '').split('\n')
  const size = fontPx(s.s, W)
  let w = 0
  if (measureCtx) {
    measureCtx.font = textFont(s.s, W)
    for (const l of lines) w = Math.max(w, measureCtx.measureText(l).width)
  } else w = Math.max(...lines.map((l) => l.length)) * size * 0.55
  return { x: s.x * W, y: s.y * H, w, h: lines.length * size * 1.25 }
}

// Does the stroke pass within `r` pixels of (px, py)? (page W x H pixels)
export const hits = (s, px, py, r, W, H) => {
  const half = ((s.w ?? 2) * W) / 2000
  if (s.t === 'pen' || s.t === 'hl') {
    const P = s.p ?? []
    if (P.length === 1) return Math.hypot(P[0][0] * W - px, P[0][1] * H - py) <= r + half
    for (let i = 1; i < P.length; i += 1) {
      if (segDist(px, py, P[i - 1][0] * W, P[i - 1][1] * H, P[i][0] * W, P[i][1] * H) <= r + half) return true
    }
    return false
  }
  if (s.t === 'line' || s.t === 'arrow') return segDist(px, py, s.a[0] * W, s.a[1] * H, s.b[0] * W, s.b[1] * H) <= r + half
  if (s.t === 'rect') {
    const x1 = Math.min(s.a[0], s.b[0]) * W
    const x2 = Math.max(s.a[0], s.b[0]) * W
    const y1 = Math.min(s.a[1], s.b[1]) * H
    const y2 = Math.max(s.a[1], s.b[1]) * H
    if (s.f && px >= x1 && px <= x2 && py >= y1 && py <= y2) return true
    return [[x1, y1, x2, y1], [x2, y1, x2, y2], [x2, y2, x1, y2], [x1, y2, x1, y1]].some(([a, b, c, d]) => segDist(px, py, a, b, c, d) <= r + half)
  }
  if (s.t === 'ellipse') {
    const cx = ((s.a[0] + s.b[0]) / 2) * W
    const cy = ((s.a[1] + s.b[1]) / 2) * H
    const rx = Math.max(1, (Math.abs(s.b[0] - s.a[0]) * W) / 2)
    const ry = Math.max(1, (Math.abs(s.b[1] - s.a[1]) * H) / 2)
    const d = Math.hypot((px - cx) / rx, (py - cy) / ry)
    if (s.f && d <= 1) return true
    return Math.abs(d - 1) * Math.min(rx, ry) <= r + half
  }
  if (s.t === 'text') {
    const b = textBox(s, W, H)
    return px >= b.x - r && px <= b.x + b.w + r && py >= b.y - r && py <= b.y + b.h + r
  }
  return false
}

// Background of a blank board page.
export const drawBackground = (ctx, kind, W, H) => {
  ctx.save()
  ctx.fillStyle = kind === 'dark' ? '#1e3a2f' : '#ffffff'
  ctx.fillRect(0, 0, W, H)
  if (kind === 'lined') {
    const gap = H / 22
    ctx.strokeStyle = '#bfdbfe'
    ctx.lineWidth = Math.max(1, W / 1200)
    for (let y = gap * 2; y < H; y += gap) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke() }
    ctx.strokeStyle = '#fca5a5'
    ctx.beginPath(); ctx.moveTo(W * 0.08, 0); ctx.lineTo(W * 0.08, H); ctx.stroke()
  } else if (kind === 'grid') {
    const gap = W / 40
    ctx.strokeStyle = '#e5e7eb'
    ctx.lineWidth = Math.max(1, W / 1500)
    for (let x = gap; x < W; x += gap) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke() }
    for (let y = gap; y < H; y += gap) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke() }
  }
  ctx.restore()
}

// Keep a dragged shape square / at 45° steps (Shift held).
export const constrain = (t, a, b, aspectHW) => {
  // work in pixel-like units: y scaled by the page aspect
  const dx = b[0] - a[0]
  const dy = (b[1] - a[1]) * aspectHW
  if (t === 'rect' || t === 'ellipse') {
    const m = Math.max(Math.abs(dx), Math.abs(dy))
    return [a[0] + Math.sign(dx || 1) * m, a[1] + (Math.sign(dy || 1) * m) / aspectHW]
  }
  const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4)
  const len = Math.hypot(dx, dy)
  return [a[0] + Math.cos(ang) * len, a[1] + (Math.sin(ang) * len) / aspectHW]
}
