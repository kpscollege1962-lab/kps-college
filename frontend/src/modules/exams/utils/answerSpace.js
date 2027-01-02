// Room to write the answer on the question paper itself (papers answered on the paper, step 74).
// A question keeps its own choice (`space` { kind, rows }); without one it is automatic, by the
// kind of question, the subject, the class and the marks.

export const SPACE_KINDS = [
  { value: 'lines', label: 'Ruled lines', unit: 'lines' },
  { value: 'four', label: 'Four-line English', unit: 'lines' },
  { value: 'squares', label: 'Squares (maths)', unit: 'rows' },
  { value: 'box', label: 'Empty box (drawing)', unit: 'cm high' },
  { value: 'none', label: 'No extra space', unit: '' },
]
export const spaceLabel = (s) => {
  const k = SPACE_KINDS.find((x) => x.value === s.kind)
  return s.kind === 'none' ? k.label : `${k.label} × ${s.rows}${s.kind === 'box' ? ' cm' : ''}`
}

export const TEXT_SIZES = [
  { value: 'normal', label: 'Normal' },
  { value: 'large', label: 'Large' },
  { value: 'xlarge', label: 'Extra large' },
]
// class levels: Nursery 2, KG 3, 1st 4, 2nd 5 … the smallest classes read and write bigger
const textSizeByLevel = (level) => (level <= 3 ? 'xlarge' : level <= 5 ? 'large' : 'normal')
export const textSizeOf = (size, level) => size ?? textSizeByLevel(level ?? 99)

const isMaths = (subject) => /math|arithmetic|ریاضی|حساب/i.test(subject ?? '')
const isEnglish = (subject) => /english|phonic/i.test(subject ?? '')
// a blank already typed in the sentence: "____", "....", "…"
const hasBlank = (text) => /_{2,}|\.{4,}|…|ـ{3,}/.test(text ?? '')
const between = (min, n, max) => Math.min(max, Math.max(min, Math.ceil(n)))

export const autoSpace = (q, paper) => {
  const marks = Number(q.marks) || 1
  if (q.type === 'fill_blank') return hasBlank(q.text) ? { kind: 'none', rows: 0 } : { kind: 'lines', rows: 1 }
  if (q.type !== 'short' && q.type !== 'long') return { kind: 'none', rows: 0 } // ticked / joined on the paper
  const kind = isMaths(paper.subject) ? 'squares' : isEnglish(paper.subject) && (paper.level ?? 99) <= 5 ? 'four' : 'lines'
  const rows = q.type === 'short' ? between(2, marks, 6) : between(6, marks * 1.5, 20)
  return { kind, rows: kind === 'squares' ? rows + 2 : rows }
}
export const spaceOf = (q, paper) => q.space ?? autoSpace(q, paper)
