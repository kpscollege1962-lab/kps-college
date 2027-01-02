// Pages of a checked answer copy (step 57, same rule as the server's examRules sheetPagesOf):
// answer sheet 4 pages + 4 per double + 2 per single continuation sheet. `p` = the award list
// row's `sheetPages` { answerSheet, onPaper, doubles, singles, expected }. onPaper (step 74): the
// paper is answered on the question paper, `answerSheet` = the pages of the student's copy (null =
// no serial number yet, nothing to count).
export const sheetPagesText = (p) => [
  `${p.onPaper ? 'question paper' : 'answer sheet'} ${p.answerSheet}`,
  p.doubles ? `${p.doubles} double continuation sheet${p.doubles === 1 ? '' : 's'} (${p.doubles * 4})` : null,
  p.singles ? `${p.singles} single continuation sheet${p.singles === 1 ? '' : 's'} (${p.singles * 2})` : null,
].filter(Boolean).join(' + ')

// what is wrong with `got` pages, or null when it is right
export const pagesProblem = (p, got) => {
  if (!p || p.expected === null) return null
  if (got < p.expected) {
    const n = p.expected - got
    return `${n} page${n === 1 ? ' is' : 's are'} missing: it needs ${p.expected} pages (${sheetPagesText(p)})`
  }
  if (got > p.expected) return `${got - p.expected} page${got - p.expected === 1 ? '' : 's'} too many: the entry says ${p.expected} (${sheetPagesText(p)})`
  return null
}

// A number starting with S = single sheet (2 pages), with D = double (4 pages) (client, 31 Dec
// 2026); any other number follows the D / S switch (`singles`). Same rule as the server (examRules).
export const prefixKind = (n) => (/^\s*s/i.test(String(n ?? '')) ? 'single' : /^\s*d/i.test(String(n ?? '')) ? 'double' : null)
export const isSingleNo = (n, singles = []) => {
  const k = prefixKind(n)
  if (k) return k === 'single'
  return (singles ?? []).some((x) => String(x).trim().toLowerCase() === String(n).trim().toLowerCase())
}

// "1043 (S)" for a single continuation sheet, "1043" for a double one (prints, read-only lists);
// a number that starts with S / D already says it
export const sheetNoText = (n, singles = []) => (!prefixKind(n) && isSingleNo(n, singles) ? `${n} (S)` : n)

// the same row once its question paper (a copy of `pages` pages) is known
export const withPaperPages = (p, pages) => ({
  ...p, onPaper: true, answerSheet: pages ?? null,
  expected: pages ? pages + (p?.doubles ?? 0) * 4 + (p?.singles ?? 0) * 2 : null,
})
