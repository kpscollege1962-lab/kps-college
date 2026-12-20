// Class names read with a superscript ordinal everywhere: "3ʳᵈ", "10ᵗʰ EAGLE". The server already
// sends them that way (backend utils/classOrdinal.js); this is the same rule for names built or
// kept in the browser (e.g. "3" -> "3ʳᵈ" via classNameText). Unicode superscript letters, so it
// works in plain text too (dropdowns, inputs, document titles, toasts, prints).
const SUP = { s: 'ˢ', t: 'ᵗ', n: 'ⁿ', d: 'ᵈ', r: 'ʳ', h: 'ʰ' }
const PLAIN = Object.fromEntries(Object.entries(SUP).map(([k, v]) => [v, k]))

const ORDINAL = /(\d+)(st|nd|rd|th)(?![A-Za-z])/gi
export const SUP_ORDINAL = /(\d+)([ˢᵗⁿᵈʳʰ]{2})/g

// "3rd" -> "3ʳᵈ"
export const supOrdinal = (value) => (typeof value === 'string'
  ? value.replace(ORDINAL, (m, n, s) => n + [...s.toLowerCase()].map((c) => SUP[c]).join(''))
  : value)

// "3ʳᵈ" -> "3rd"
export const plainOrdinal = (value) => (typeof value === 'string'
  ? value.replace(SUP_ORDINAL, (m, n, s) => n + [...s].map((c) => PLAIN[c]).join(''))
  : value)
