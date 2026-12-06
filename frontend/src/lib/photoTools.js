// Passport photos in the browser: read the picked picture, optionally cut the person out and put
// them on a plain WHITE background, shrink it, and return a JPG ready to upload.
//
// The cut-out uses Google's MediaPipe "selfie segmenter" (Apache-2.0). Everything it needs ships
// with the app (the model in public/models, the WebAssembly files from node_modules), so it works
// without internet and costs nothing. It is loaded only the first time a photo is processed.
import wasmLoaderSimd from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'
import wasmBinarySimd from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'
import wasmLoaderNoSimd from '@mediapipe/tasks-vision/vision_wasm_nosimd_internal.js?url'
import wasmBinaryNoSimd from '@mediapipe/tasks-vision/vision_wasm_nosimd_internal.wasm?url'

const MODEL_URL = `${import.meta.env.BASE_URL}models/selfie_segmenter.tflite`
const MAX_SIDE = 900 // the saved photo: longest side in pixels

let segmenterPromise = null
const getSegmenter = () => {
  if (!segmenterPromise) {
    segmenterPromise = (async () => {
      const { ImageSegmenter, FilesetResolver } = await import('@mediapipe/tasks-vision')
      const simd = await FilesetResolver.isSimdSupported().catch(() => false)
      const fileset = simd
        ? { wasmLoaderPath: wasmLoaderSimd, wasmBinaryPath: wasmBinarySimd }
        : { wasmLoaderPath: wasmLoaderNoSimd, wasmBinaryPath: wasmBinaryNoSimd }
      return ImageSegmenter.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
        runningMode: 'IMAGE',
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      })
    })().catch((err) => { segmenterPromise = null; throw err })
  }
  return segmenterPromise
}

// The picked file as an <img> (the browser turns phone photos the right way up).
export const loadImage = (file) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file)
  const img = new Image()
  img.onload = () => { URL.revokeObjectURL(url); resolve(img) }
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This file is not a picture the browser can open')) }
  img.src = url
})

const toCanvas = (img, maxSide = MAX_SIDE) => {
  const w0 = img.naturalWidth || img.width
  const h0 = img.naturalHeight || img.height
  const k = Math.min(1, maxSide / Math.max(w0, h0))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w0 * k))
  c.height = Math.max(1, Math.round(h0 * k))
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#ffffff' // transparent PNGs get a white background too
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(img, 0, 0, c.width, c.height)
  return c
}

// Soften the mask edge a little (box blur, a few pixels) so hair does not look cut with scissors.
const blur = (src, w, h, r) => {
  if (r < 1) return src
  const tmp = new Float32Array(src.length)
  const out = new Float32Array(src.length)
  const span = r * 2 + 1
  for (let y = 0; y < h; y += 1) {
    let acc = 0
    const row = y * w
    for (let x = -r; x <= r; x += 1) acc += src[row + Math.min(w - 1, Math.max(0, x))]
    for (let x = 0; x < w; x += 1) {
      tmp[row + x] = acc / span
      acc += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)]
    }
  }
  for (let x = 0; x < w; x += 1) {
    let acc = 0
    for (let y = -r; y <= r; y += 1) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x]
    for (let y = 0; y < h; y += 1) {
      out[y * w + x] = acc / span
      acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]
    }
  }
  return out
}

const smooth = (v, lo, hi) => {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)))
  return t * t * (3 - 2 * t)
}

// Background colours offered for a photo (cards, slips, DMCs). White is the default.
export const PHOTO_BACKGROUNDS = [
  { key: 'white', label: 'White', hex: '#ffffff', rgb: [255, 255, 255] },
  { key: 'blue', label: 'Light blue', hex: '#a9d3f5', rgb: [169, 211, 245] },
  { key: 'royal', label: 'Blue', hex: '#2f7fd1', rgb: [47, 127, 209] },
]
export const backgroundOf = (key) => PHOTO_BACKGROUNDS.find((b) => b.key === key) ?? PHOTO_BACKGROUNDS[0]

// How much of each pixel is the person (0..1, one value per pixel of `canvas`).
// Throws when no person is found. This is the slow part: done once per picture.
export const personMask = async (canvas) => {
  const segmenter = await getSegmenter()
  const result = segmenter.segment(canvas)
  const mask = result.confidenceMasks?.[0]
  if (!mask) throw new Error('The background could not be found in this picture')
  const w = mask.width
  const h = mask.height
  let p = mask.getAsFloat32Array().slice()
  result.close?.()

  // The mask is "how sure: person". Check it is not the other way round (centre should be the person).
  const at = (x, y) => p[Math.floor(y * (h - 1)) * w + Math.floor(x * (w - 1))]
  const centre = (at(0.5, 0.45) + at(0.5, 0.6) + at(0.45, 0.5) + at(0.55, 0.5)) / 4
  const corners = (at(0.02, 0.02) + at(0.98, 0.02)) / 2
  if (centre < corners) p = p.map((v) => 1 - v)
  let personShare = 0
  for (let i = 0; i < p.length; i += 1) personShare += p[i] > 0.5 ? 1 : 0
  personShare /= p.length
  if (personShare < 0.03) throw new Error('No person was found in this picture')

  p = blur(p, w, h, Math.max(1, Math.round(Math.max(w, h) / 300)))

  // mask size = picture size for this model; scale if not
  const alpha = new Float32Array(canvas.width * canvas.height)
  const sx = w / canvas.width
  const sy = h / canvas.height
  for (let y = 0; y < canvas.height; y += 1) {
    const my = Math.min(h - 1, Math.floor(y * sy)) * w
    for (let x = 0; x < canvas.width; x += 1) {
      alpha[y * canvas.width + x] = smooth(p[my + Math.min(w - 1, Math.floor(x * sx))], 0.4, 0.75)
    }
  }
  return alpha
}

// The person (alpha from personMask) on a plain background colour [r, g, b]. Returns a new canvas.
export const onBackground = (canvas, alpha, rgb = [255, 255, 255]) => {
  const out = document.createElement('canvas')
  out.width = canvas.width
  out.height = canvas.height
  const src = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
  const px = src.data
  const [r, g, b] = rgb
  for (let j = 0; j < alpha.length; j += 1) {
    const a = alpha[j]
    const i = j * 4
    px[i] = px[i] * a + r * (1 - a)
    px[i + 1] = px[i + 1] * a + g * (1 - a)
    px[i + 2] = px[i + 2] * a + b * (1 - a)
    px[i + 3] = 255
  }
  out.getContext('2d').putImageData(src, 0, 0)
  return out
}

export const canvasToJpeg = (canvas, quality = 0.9) => new Promise((resolve, reject) => {
  canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The photo could not be prepared'))), 'image/jpeg', quality)
})

// Picked file -> { original, alpha } (alpha = null when the cut-out was not asked for or failed,
// with `error`). Put it on a colour with onBackground(original, alpha, rgb).
export const preparePhoto = async (file, { removeBackground = true } = {}) => {
  const img = await loadImage(file)
  const original = toCanvas(img)
  if (!removeBackground) return { original, alpha: null, error: null }
  try {
    return { original, alpha: await personMask(original), error: null }
  } catch (err) {
    console.warn('Background removal failed:', err)
    return { original, alpha: null, error: err?.message || 'The background could not be removed' }
  }
}

// A canvas as a File for the upload form (field "photo").
export const canvasToFile = async (canvas, name = 'photo.jpg') => {
  const blob = await canvasToJpeg(canvas)
  return new File([blob], name, { type: 'image/jpeg' })
}
