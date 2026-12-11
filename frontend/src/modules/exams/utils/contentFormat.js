export const QUESTION_TYPES = [
  { value: 'mcq', label: 'MCQ', long: 'Multiple choice', defaultMarks: 1 },
  { value: 'true_false', label: 'True / False', long: 'True or false', defaultMarks: 1 },
  { value: 'fill_blank', label: 'Fill in the blank', long: 'Fill in the blank', defaultMarks: 1 },
  { value: 'matching', label: 'Matching', long: 'Match the columns', defaultMarks: 5 },
  { value: 'short', label: 'Short', long: 'Short question', defaultMarks: 2 },
  { value: 'long', label: 'Long', long: 'Long question', defaultMarks: 5 },
]
// Section A of a paper: the objective questions (no writing)
export const OBJECTIVE = ['mcq', 'true_false', 'fill_blank', 'matching']
export const SECTION_TYPES = [
  { value: 'objective', label: 'Objective (MCQ, T/F, blanks, matching)' },
  ...QUESTION_TYPES.map((t) => ({ value: t.value, label: t.label })),
]
export const sectionTypeLabel = (v) => SECTION_TYPES.find((t) => t.value === v)?.label ?? 'Any type'
// The section a question of this type belongs in (objective types -> the objective section).
export const fitsSection = (sectionType, questionType) =>
  !sectionType || sectionType === questionType || (sectionType === 'objective' && OBJECTIVE.includes(questionType))

// Column B of a matching question, shuffled the same way every time (by the question id).
export const shuffledRight = (q) => {
  const items = (q.options ?? []).map((o, i) => ({ text: o.right, from: i }))
  let seed = Number(q.questionId ?? q.id ?? 1) || 1
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280 }
  for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [items[i], items[j]] = [items[j], items[i]] }
  return items
}

export const typeLabel = (v) => QUESTION_TYPES.find((t) => t.value === v)?.label ?? v

export const DIFFICULTY = [
  { value: 'easy', label: 'Easy', className: 'text-emerald-700 dark:text-emerald-400' },
  { value: 'medium', label: 'Medium', className: 'text-amber-700 dark:text-amber-400' },
  { value: 'hard', label: 'Hard', className: 'text-red-600 dark:text-red-400' },
]
export const difficultyLabel = (v) => DIFFICULTY.find((d) => d.value === v)?.label ?? v

export const REVIEW_STATUS = {
  draft: { label: 'Draft', className: 'bg-muted text-muted-foreground' },
  submitted: { label: 'Waiting for approval', className: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  approved: { label: 'Approved', className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' },
}

export const OPTION_LETTERS = ['a', 'b', 'c', 'd', 'e', 'f']
export const subjectKey = (s) => `${s.subjectId}-${s.level}`

// "Attempt any 5": the marks of a section are the best `attempt` questions.
export const sectionTotal = (s) => {
  const marks = (s.questions ?? []).map((q) => Number(q.marks) || 0).sort((a, b) => b - a)
  const attempt = Number(s.attempt) > 0 && Number(s.attempt) < marks.length ? Number(s.attempt) : marks.length
  return Math.round(marks.slice(0, attempt).reduce((a, b) => a + b, 0) * 100) / 100
}
export const paperTotal = (sections) => Math.round(sections.reduce((a, s) => a + sectionTotal(s), 0) * 100) / 100

// Where a question comes from (asked first when a question is written).
export const QUESTION_SOURCES = [
  { value: 'slo', label: 'SLO-based', short: 'SLO', hint: 'Tests a student learning outcome (SLO) of the syllabus.',
    refLabel: 'Which SLO', refPlaceholder: 'e.g. SLO 3.2: Solve simple linear equations' },
  { value: 'exercise', label: 'Exercise', short: 'Exercise', hint: 'Taken from an exercise of the textbook.',
    refLabel: 'Which exercise', refPlaceholder: 'e.g. Exercise 4.1, Q 5' },
]
export const sourceLabel = (v) => QUESTION_SOURCES.find((x) => x.value === v)?.label ?? 'Not said'
