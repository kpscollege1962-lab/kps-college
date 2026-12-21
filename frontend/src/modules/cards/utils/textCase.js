// Letter case of a text / table on a design (like Word's "Change case"): applied to the FILLED
// text, so {fields} follow it too. 'none' = as typed / as the data has it.
export const TEXT_CASES = [
  { value: 'none', label: '–', title: 'As typed' },
  { value: 'upper', label: 'AA', title: 'UPPERCASE' },
  { value: 'lower', label: 'aa', title: 'lowercase' },
  { value: 'title', label: 'Aa', title: 'Capitalize Each Word' },
  { value: 'sentence', label: 'A.', title: 'Sentence case.' },
]
const MODES = new Set(TEXT_CASES.map((c) => c.value))

// a text element: textCase, else the older "CAPITAL LETTERS" switch (upper)
export const caseOfText = (t) => (MODES.has(t?.textCase) ? t.textCase : t?.upper ? 'upper' : 'none')

export const applyCase = (value, mode) => {
  const s = String(value ?? '')
  if (!s || !mode || mode === 'none') return s
  if (mode === 'upper') return s.toUpperCase()
  if (mode === 'lower') return s.toLowerCase()
  if (mode === 'title') return s.toLowerCase().replace(/(^|[\s\-/(.,&"'])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())
  // sentence: lower case, a capital at the start and after . ! ? (and at each new line)
  return s.toLowerCase().replace(/(^\s*|[.!?]\s+|\n\s*)(\p{L})/gu, (m, a, b) => a + b.toUpperCase())
}
