import { useRef } from 'react'
import { textParts } from './mathPalette'

// where the formulas ($ … $, \$ not counted) of a text are: [{ start, end }] (end after the
// closing $)
const formulaRanges = (value) => {
  const out = []
  let open = -1
  for (let i = 0; i < value.length; i += 1) {
    if (value[i] === '\\' && value[i + 1] === '$') { i += 1; continue }
    if (value[i] !== '$') continue
    if (open < 0) open = i
    else { out.push({ start: open, end: i + 1 }); open = -1 }
  }
  return { ranges: out, openAt: open }
}

// useMathFields(defaultKey): field(key, setValue) gives an input / textarea its props (ref +
// focus); the toolbar / formula editor write into the box focused last.
export function useMathFields(defaultKey = null) {
  const els = useRef(new Map())
  const setters = useRef(new Map())
  const active = useRef(defaultKey)
  const field = (key, setValue) => {
    setters.current.set(key, setValue)
    return {
      ref: (el) => { if (el) els.current.set(key, el); else els.current.delete(key) },
      onFocus: () => { active.current = key },
    }
  }
  const current = () => {
    const key = active.current ?? defaultKey
    const el = els.current.get(key)
    const setValue = setters.current.get(key)
    return el && setValue ? { el, setValue, value: el.value ?? '' } : null
  }
  // replace value[start, end) with text, then select [selFrom, selTo) (positions in the new text)
  const write = (f, start, end, text, selFrom, selTo) => {
    const next = f.value.slice(0, start) + text + f.value.slice(end)
    if (f.el.maxLength > 0 && next.length > f.el.maxLength) return false
    f.setValue(next)
    requestAnimationFrame(() => {
      f.el.focus()
      try { f.el.setSelectionRange(selFrom, selTo) } catch { /* not a text box */ }
    })
    return true
  }
  // the formula the cursor is in (to edit it in the formula editor): { start, end, tex } | null
  const around = () => {
    const f = current()
    if (!f) return null
    const at = f.el.selectionStart ?? 0
    const { ranges } = formulaRanges(f.value)
    const r = ranges.find((x) => at > x.start && at < x.end)
    return r ? { ...r, tex: f.value.slice(r.start + 1, r.end - 1) } : null
  }
  // a palette button: a symbol as its plain character outside a formula; a structure as a formula
  // with the main slot selected (a selected text goes into it)
  const insert = (item, { textOnly = false } = {}) => {
    const f = current()
    if (!f) return false
    const start = f.el.selectionStart ?? f.value.length
    const end = f.el.selectionEnd ?? start
    const { ranges, openAt } = formulaRanges(f.value.slice(0, start))
    const inside = openAt >= 0 || ranges.some((r) => start > r.start && start < r.end)
    if (item.char && !inside && !textOnly) {
      return write(f, start, end, item.char, start + item.char.length, start + item.char.length)
    }
    const picked = f.value.slice(start, end)
    const { left, fill, right } = textParts(item)
    const inner = picked || fill
    const wrap = inside ? '' : '$'
    const text = `${wrap}${left}${inner}${right}${wrap}`
    const from = start + wrap.length + left.length
    return picked
      ? write(f, start, end, text, start + text.length, start + text.length)
      : write(f, start, end, text, from, from + inner.length)
  }
  // the formula editor's answer: replaces the formula being edited, else goes in at the cursor
  const putFormula = (tex, range = null) => {
    const f = current()
    if (!f) return false
    const clean = String(tex ?? '').trim()
    if (range) {
      const text = clean ? `$${clean}$` : ''
      return write(f, range.start, range.end, text, range.start + text.length, range.start + text.length)
    }
    if (!clean) return true
    const start = f.el.selectionStart ?? f.value.length
    const end = f.el.selectionEnd ?? start
    const text = `$${clean}$`
    return write(f, start, end, text, start + text.length, start + text.length)
  }
  return { field, insert, around, putFormula }
}
