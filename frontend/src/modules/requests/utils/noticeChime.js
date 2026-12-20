// The announcement sound: a short, soft chime made in the browser (Web Audio, no sound file).
// Browsers only play sound after the person has used the page (clicked / typed); before that the
// chime waits for the first click or key.
let ctx = null
let waiting = false

const notes = (important) => (important ? [659.25, 880, 1318.5] : [784, 1174.7]) // E5 A5 E6 / G5 D6

const ring = (important) => {
  const t0 = ctx.currentTime + 0.02
  notes(important).forEach((f, i) => {
    const start = t0 + i * 0.16
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(f, start)
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(0.22, start + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.9)
    // a soft overtone makes it bell-like
    const over = ctx.createOscillator()
    const overGain = ctx.createGain()
    over.type = 'sine'
    over.frequency.setValueAtTime(f * 2, start)
    overGain.gain.setValueAtTime(0.0001, start)
    overGain.gain.exponentialRampToValueAtTime(0.05, start + 0.02)
    overGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.5)
    osc.connect(gain).connect(ctx.destination)
    over.connect(overGain).connect(ctx.destination)
    osc.start(start); osc.stop(start + 1)
    over.start(start); over.stop(start + 0.6)
  })
}

export function playNoticeChime(important = false) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return
    if (!ctx) ctx = new AC()
    if (ctx.state === 'running') { ring(important); return }
    ctx.resume().then(() => { if (ctx.state === 'running') ring(important) }).catch(() => {})
    if (ctx.state !== 'running' && !waiting) {
      // not allowed yet: ring on the first click / key
      waiting = true
      const go = () => {
        waiting = false
        window.removeEventListener('pointerdown', go)
        window.removeEventListener('keydown', go)
        ctx.resume().then(() => ring(important)).catch(() => {})
      }
      window.addEventListener('pointerdown', go, { once: true })
      window.addEventListener('keydown', go, { once: true })
    }
  } catch {
    // no sound: the pop-up still shows
  }
}
