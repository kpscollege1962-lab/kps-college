import { useCallback, useState } from 'react'

const LIMIT = 100

// Undo / redo for the designer. change(fn) records a step; typing in one box within a second is one
// step (`group`). live(fn) changes without a step (while dragging) and checkpoint(before) records the
// whole drag as one step at the end.
export const useDesignHistory = (initial) => {
  const [h, setH] = useState({ past: [], present: initial, future: [], group: null, at: 0 })

  const change = useCallback((fn, group = null) => setH((s) => {
    const next = typeof fn === 'function' ? fn(s.present) : fn
    if (next === s.present) return s
    const now = Date.now()
    if (group && s.group === group && now - s.at < 1000) return { ...s, present: next, at: now }
    return { past: [...s.past, s.present].slice(-LIMIT), present: next, future: [], group, at: now }
  }), [])

  const live = useCallback((fn) => setH((s) => ({ ...s, present: typeof fn === 'function' ? fn(s.present) : fn })), [])

  const checkpoint = useCallback((before) => setH((s) => (
    before === s.present ? s : { past: [...s.past, before].slice(-LIMIT), present: s.present, future: [], group: null, at: 0 }
  )), [])

  const undo = useCallback(() => setH((s) => (s.past.length
    ? { past: s.past.slice(0, -1), present: s.past[s.past.length - 1], future: [s.present, ...s.future], group: null, at: 0 }
    : s)), [])
  const redo = useCallback(() => setH((s) => (s.future.length
    ? { past: [...s.past, s.present], present: s.future[0], future: s.future.slice(1), group: null, at: 0 }
    : s)), [])
  const reset = useCallback((value) => setH({ past: [], present: value, future: [], group: null, at: 0 }), [])

  return { design: h.present, change, live, checkpoint, undo, redo, reset, canUndo: h.past.length > 0, canRedo: h.future.length > 0 }
}
