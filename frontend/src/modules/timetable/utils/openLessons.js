// The lessons a timetable copy could not give their teacher (copyTimetable on the server), as text:
// [{ className, period, subject, teacher, why }] -> "Give these lessons a teacher: 9ᵗʰ EAGLE P3 Physics (Mr. X: …)"
export const openLessonsText = (open) => {
  const shown = open.slice(0, 8).map((o) => `${o.className} P${o.period}${o.subject ? ` ${o.subject}` : ''} (${o.teacher}: ${o.why})`)
  return `Copied without a teacher, choose one on the Timetable page: ${shown.join(' · ')}${open.length > 8 ? ` · and ${open.length - 8} more` : ''}`
}
