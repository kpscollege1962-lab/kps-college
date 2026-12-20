import { useCallback, useMemo, useState } from 'react'

// Column sorting for plain tables, the same as the Students' profile table (DataTable):
// click a heading = sort by it (A→Z, then Z→A, then back to the original order); Shift + click =
// add it as a further sort (e.g. Class, then Name). `getters` = { key: (row) => value }.
// Numbers and texts with numbers (GR No 1756-0, roll no 301, "3rd") sort naturally; empty
// values ('' / null / '—') always go last. Rows keep their original order until a heading is clicked.
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
const isEmpty = (v) => v === null || v === undefined || v === '' || v === '—' || (typeof v === 'number' && Number.isNaN(v))

export function compareValues(a, b) {
  const ea = isEmpty(a), eb = isEmpty(b)
  if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (typeof a === 'boolean' || typeof b === 'boolean') return Number(a) - Number(b)
  return collator.compare(plain(a), plain(b))
}
// names sort by the name itself, not the title in front ("Mr." / "Miss")
const plain = (v) => String(v).replace(/^(mr|miss|mrs|ms)\.?\s+/i, '')

export function useTableSort(rows, getters, { initial = [] } = {}) {
  const [sorting, setSorting] = useState(initial) // [{ key, desc }]

  const toggle = useCallback((key, multi = false) => {
    setSorting((cur) => {
      const at = cur.findIndex((s) => s.key === key)
      const next = at < 0 ? { key, desc: false } : cur[at].desc ? null : { key, desc: true }
      if (!multi) return next ? [next] : []
      if (at < 0) return [...cur, next]
      return next ? cur.map((s, i) => (i === at ? next : s)) : cur.filter((_, i) => i !== at)
    })
  }, [])

  const sorted = useMemo(() => {
    const list = rows || []
    const active = sorting.filter((s) => getters?.[s.key])
    if (!active.length) return list
    return list
      .map((row, i) => ({ row, i }))
      .sort((x, y) => {
        for (const s of active) {
          const get = getters[s.key]
          const c = compareValues(get(x.row), get(y.row))
          if (c) {
            const ex = isEmpty(get(x.row)), ey = isEmpty(get(y.row))
            return ex || ey ? c : s.desc ? -c : c // empty values stay last both ways
          }
        }
        return x.i - y.i
      })
      .map((x) => x.row)
    // getters is a fresh object on each render; the sort depends on the rows and the chosen columns
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sorting])

  const dirOf = useCallback((key) => {
    const s = sorting.find((x) => x.key === key)
    return s ? (s.desc ? 'desc' : 'asc') : false
  }, [sorting])
  const orderOf = useCallback((key) => (sorting.length > 1 ? sorting.findIndex((x) => x.key === key) + 1 : 0), [sorting])

  return { rows: sorted, sorting, toggle, dirOf, orderOf, clear: () => setSorting([]), isSorted: sorting.length > 0 }
}
