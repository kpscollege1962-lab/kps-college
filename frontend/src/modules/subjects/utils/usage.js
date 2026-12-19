// What a subject is used for (backend subjects.used_for, step 33).
export const USED_FOR = [
  { value: 'both', label: 'Timetable and exams', short: 'Timetable + exams', hint: 'Taught in the timetable and set as an exam paper' },
  { value: 'timetable', label: 'Timetable only', short: 'Timetable only', hint: 'Taught, never an exam paper (Drill, A.B.L…)' },
  { value: 'exam', label: 'Exams only', short: 'Exams only', hint: 'An exam paper only, never in the timetable (English Grammar, General Viva…)' },
]

export const usedForLabel = (v) => USED_FOR.find((u) => u.value === v)?.short ?? 'Timetable + exams'
