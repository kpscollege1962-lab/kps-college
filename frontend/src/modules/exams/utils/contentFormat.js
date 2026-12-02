export const QUESTION_TYPES = [
  { value: 'mcq', label: 'MCQ', long: 'Multiple choice', defaultMarks: 1 },
  { value: 'true_false', label: 'True / False', long: 'True or false', defaultMarks: 1 },
  { value: 'fill_blank', label: 'Fill in the blank', long: 'Fill in the blank', defaultMarks: 1 },
  // short / long have no fixed answer: the school calls them SLO based questions
  { value: 'short', label: 'SLO based (short)', long: 'SLO based question (short answer)', defaultMarks: 2 },
  { value: 'long', label: 'SLO based (long)', long: 'SLO based question (long answer)', defaultMarks: 5 },
]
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
