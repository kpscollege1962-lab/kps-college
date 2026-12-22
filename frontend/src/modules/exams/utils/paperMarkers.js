// Who enters the marks of a paper in a section (date sheet). The server sends per class
// `markers` { teachers: { [subjectId]: { [sectionId]: [{ id, name }] } } (timetable teachers, the
// default), appointed: { [subjectId]: { [sectionId]: staffId | null } } (null = the exam office) }.
// `choices` = Map `${subjectId}-${sectionId}` -> { mode: 'teacher' | 'office' | 'staff', staffId }
// changed on the page and not saved yet.

export const markerKey = (subjectId, sectionId) => `${subjectId}-${sectionId}`

// The default (timetable) teachers of a paper in a section, [] = none
export const defaultTeachers = (markers, subjectId, sectionId) => markers?.teachers?.[subjectId]?.[sectionId] ?? []

// What counts now: { mode, staffId?, names } or null (nobody: must be chosen)
export const effectiveMarker = (markers, choices, staff, subjectId, sectionId) => {
  const nameOf = (id) => staff.find((s) => s.id === id)?.name ?? 'A teacher'
  const own = defaultTeachers(markers, subjectId, sectionId)
  const pick = choices.get(markerKey(subjectId, sectionId))
  if (pick) {
    if (pick.mode === 'office') return { mode: 'office', names: ['Exam office'] }
    if (pick.mode === 'staff') return { mode: 'staff', staffId: pick.staffId, names: [nameOf(pick.staffId)] }
    return own.length ? { mode: 'teacher', names: own.map((t) => t.name) } : null
  }
  const saved = markers?.appointed?.[subjectId]
  if (saved && Object.prototype.hasOwnProperty.call(saved, sectionId)) {
    const id = saved[sectionId]
    return id == null ? { mode: 'office', names: ['Exam office'] } : { mode: 'staff', staffId: id, names: [nameOf(id)] }
  }
  return own.length ? { mode: 'teacher', names: own.map((t) => t.name) } : null
}

// The sections of the class that still have nobody for this paper
export const openSections = (markers, choices, staff, subjectId, sections) =>
  sections.filter((sec) => !effectiveMarker(markers, choices, staff, subjectId, sec.id))

// One line for the date sheet row: "Marks: Mr. Ali" or "A: Mr. Ali · B: Exam office"
export const markerLine = (markers, choices, staff, subjectId, sections) => {
  const list = sections.map((sec) => ({ sec, m: effectiveMarker(markers, choices, staff, subjectId, sec.id) }))
  if (!list.length || list.some((x) => !x.m)) return null
  const texts = list.map((x) => x.m.names.join(', '))
  if (texts.every((t) => t === texts[0])) return texts[0]
  return list.map((x, i) => `${x.sec.name}: ${texts[i]}`).join(' · ')
}
