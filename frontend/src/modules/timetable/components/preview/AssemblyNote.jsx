const short = (t) => {
  if (!t) return null
  const [h, m] = t.split(':').map(Number)
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}
const range = (timing) => {
  const start = short(timing?.start_time)
  const end = short(timing?.end_time)
  return start && end ? `${start} – ${end}` : null
}

// "Assembly: 07:55 – 08:10" once when Friday has the same time, else "… (Friday: …)".
export default function AssemblyNote({ period }) {
  if (!period) return null
  const fd = range(period.timings?.find((t) => t.config === 'full_day'))
  const fr = range(period.timings?.find((t) => t.config === 'half_day'))
  if (!fd && !fr) return null
  if (!fr || fd === fr) return <>Assembly: {fd ?? fr}</>
  if (!fd) return <>Assembly (Friday): {fr}</>
  return <>Assembly: {fd} (Friday: {fr})</>
}
