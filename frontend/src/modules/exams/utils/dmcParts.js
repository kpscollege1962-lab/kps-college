// DMC subject parts and the multiple-exam DMC layout (results.service classResults / sessionCards fields)
// the parts of a subject on the DMC (results.service classResults fields)
export const DMC_PARTS = [
  { key: 'obj', label: 'Oral', total: 'objTotal', marks: 'objMarks', max: 'objMax', obtained: 'objObtained' },
  { key: 'subj', label: 'Written', total: 'subjTotal', marks: 'subjMarks', max: 'subjMax', obtained: 'subjObtained' },
  { key: 'att', label: 'Attendance', total: 'attTotal', marks: 'attMarks', max: 'attMax', obtained: 'attObtained' },
  { key: 'perf', label: 'Class perf.', total: 'perfTotal', marks: 'perfMarks', max: 'perfMax', obtained: 'perfObtained' },
]

// The exams a multiple-exam DMC shows (the ones the overall policy counts, in date order) and its
// part columns (Oral, Written, Attendance, Class perf.: only those some paper uses)
export const multiExamLayout = (rows, sheetOf) => {
  const exams = new Map()
  const used = new Set()
  for (const r of rows) {
    for (const x of sheetOf(r)?.card?.exams ?? []) {
      if (!x.counted || !x.subjects) continue
      if (!exams.has(x.examId)) exams.set(x.examId, x.name)
      for (const k of DMC_PARTS) if (x.subjects.some((sub) => sub[k.total] > 0)) used.add(k.key)
    }
  }
  const parts = DMC_PARTS.filter((k) => used.has(k.key))
  return { exams: [...exams].map(([examId, name]) => ({ examId, name })), parts: parts.length ? parts : [DMC_PARTS[1]] }
}
// a multiple-exam DMC is wide: lying A4 when the subject table has many columns
export const multiExamOrientation = (layout) => (layout.exams.length * layout.parts.length * 2 > 14 ? 'landscape' : 'portrait')

