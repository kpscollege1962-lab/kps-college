// Text with maths: $ … $ = a formula (MathText draws it with KaTeX).
// (no regex look-behind: older school browsers fail on it)
// [{ math: bool, text }] pieces of the text; \$ = a plain dollar sign
export const mathPieces = (text) => {
  const s = String(text ?? '')
  const out = []
  let buf = '' // text outside a formula
  let math = null // the formula being read (null = outside one)
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i]
    if (c === '\\' && s[i + 1] === '$') {
      if (math === null) buf += '$'
      else math += '\\$'
      i += 1
    } else if (c === '$' && math === null) {
      if (buf) out.push({ math: false, text: buf })
      buf = ''
      math = ''
    } else if (c === '$') {
      if (math.trim()) out.push({ math: true, text: math })
      math = null
    } else if (math === null) buf += c
    else math += c
  }
  if (math !== null) buf += `$${math}` // an unclosed $ stays text
  if (buf) out.push({ math: false, text: buf })
  return out
}

export const hasMath = (text) => mathPieces(text).some((p) => p.math)

