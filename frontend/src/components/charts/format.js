// Short numbers for chart axes and labels: 12,500 -> 13K, 1,250,000 -> 1.3M.
export const compact = (v) => {
  const n = Number(v) || 0
  const a = Math.abs(n)
  if (a >= 1e6) return `${(n / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M`
  if (a >= 1e4) return `${Math.round(n / 1e3)}K`
  return n.toLocaleString('en-US', { maximumFractionDigits: 1 })
}
