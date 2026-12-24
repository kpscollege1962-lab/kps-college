// What a subject is used for (backend subjects.used_for, step 33).
// The Subjects page shows timetable subjects only (both | timetable). "Exams only" papers are made
// on the Examination date sheet ("Add exam subject", optionally "Paper of" a taught subject).
export const USED_FOR = [
  { value: 'both', label: 'Timetable and exams', short: 'Timetable + exams', hint: 'Taught in the timetable and set as an exam paper' },
  { value: 'timetable', label: 'Timetable only', short: 'Timetable only', hint: 'Taught, never an exam paper (Drill, A.B.L…)' },
]
export const EXAM_PAPER = { value: 'exam', label: 'Exam only', short: 'Exam only' }

export const usedForLabel = (v) => (v === 'exam' ? EXAM_PAPER.short : USED_FOR.find((u) => u.value === v)?.short ?? 'Timetable + exams')
