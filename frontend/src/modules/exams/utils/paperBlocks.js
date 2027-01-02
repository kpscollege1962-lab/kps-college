import { sectionTotal } from './contentFormat'

// The heading printed for each kind of question (instead of "Section A / B / C").
const TYPE_INSTRUCTION = {
  mcq: 'Choose the correct answer.',
  true_false: 'Write True or False.',
  fill_blank: 'Fill in the blanks.',
  matching: 'Match the columns.',
  short: 'Answer the following short questions.',
  long: 'Answer the following questions in detail.',
}
// Old default section texts are covered by the headings above, so they are not printed twice.
const DEFAULT_TEXTS = ['Answer the following questions briefly.', 'Answer the following questions in detail.', 'Encircle the correct answer.', 'Encircle the correct option.']

// The paper as questions Q.1, Q.2 …: each section is split by question kind (in the order they
// appear), and each part is headed by its instruction ("Fill in the blanks.", "Answer the
// following short questions." …) with its marks; the questions under it are (i), (ii) ….
export const paperBlocks = (sections) => {
  const blocks = []
  for (const s of sections) {
    const kinds = []
    for (const q of s.questions) if (!kinds.includes(q.type)) kinds.push(q.type)
    for (const kind of kinds) {
      const questions = s.questions.filter((q) => q.type === kind)
      const own = s.instructions && !DEFAULT_TEXTS.includes(s.instructions.trim()) ? s.instructions.trim() : ''
      const attempt = kinds.length === 1 && s.attempt && s.attempt < questions.length ? s.attempt : null
      blocks.push({
        key: `${s.key}-${kind}`,
        kind,
        instruction: TYPE_INSTRUCTION[kind] ?? s.title,
        note: [attempt ? `Attempt any ${attempt} of the ${questions.length}.` : '', own].filter(Boolean).join(' '),
        marks: kinds.length === 1 ? sectionTotal(s) : Math.round(questions.reduce((a, q) => a + (Number(q.marks) || 0), 0) * 100) / 100,
        questions,
      })
    }
  }
  return blocks
}
