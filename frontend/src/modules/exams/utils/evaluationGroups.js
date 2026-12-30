// Evaluation (Examination → Evaluation) grouped by SUBJECT or by TEACHER, worked out from the
// class-wise answer of GET /exams/:id/analysis (each paper's section lines with their teachers).
// A line that puts papers of different totals together is in percent; several sections of ONE
// paper keep marks too.

const round2 = (n) => Math.round(n * 100) / 100

// every section line: class + paper + section with its figures and teachers
export const sectionLines = (data) => data.classes.flatMap((c) => c.papers.flatMap((p) => p.sections.map((s) => ({
  ...s, classInfo: c.classInfo, paperId: p.id, subjectId: p.subjectId, subject: p.subject, totalMarks: p.totalMarks,
}))))

// one line from several lines, in percent
export const combine = (lines) => {
  const appeared = lines.reduce((a, l) => a + l.appeared, 0)
  const passed = lines.reduce((a, l) => a + l.passed, 0)
  const withMarks = lines.filter((l) => l.averagePercent !== null && l.appeared)
  const pct = (v, l) => (v === null || v === undefined || !l.totalMarks ? null : (v / l.totalMarks) * 100)
  const highs = lines.map((l) => pct(l.highest, l)).filter((v) => v !== null)
  const lows = lines.map((l) => pct(l.lowest, l)).filter((v) => v !== null)
  const grades = {}
  for (const l of lines) for (const [g, n] of Object.entries(l.grades ?? {})) grades[g] = (grades[g] ?? 0) + n
  const weight = withMarks.reduce((a, l) => a + l.appeared, 0)
  return {
    percentOnly: true,
    appeared,
    absent: lines.reduce((a, l) => a + l.absent, 0),
    passed,
    averagePercent: weight ? round2(withMarks.reduce((a, l) => a + l.averagePercent * l.appeared, 0) / weight) : null,
    highestPercent: highs.length ? round2(Math.max(...highs)) : null,
    lowestPercent: lows.length ? round2(Math.min(...lows)) : null,
    passPercent: appeared ? round2((passed / appeared) * 100) : null,
    grades,
  }
}

// several sections of ONE paper (one total): marks as well
const rawCombine = (lines) => {
  const withMarks = lines.filter((l) => l.average !== null && l.appeared)
  const weight = withMarks.reduce((a, l) => a + l.appeared, 0)
  const highs = lines.filter((l) => l.highest !== null).map((l) => l.highest)
  const lows = lines.filter((l) => l.lowest !== null).map((l) => l.lowest)
  return {
    average: weight ? round2(withMarks.reduce((a, l) => a + l.average * l.appeared, 0) / weight) : null,
    highest: highs.length ? Math.max(...highs) : null,
    lowest: lows.length ? Math.min(...lows) : null,
  }
}

const byClass = (a, b) => (a.classInfo.level ?? 0) - (b.classInfo.level ?? 0) || String(a.classInfo.name).localeCompare(String(b.classInfo.name))
  || String(a.sectionName).localeCompare(String(b.sectionName))

// Subject-wise: a block per subject (all classes together), then each class (all its sections
// together, then each section with its teacher when there are several)
export const subjectGroups = (data) => {
  const map = new Map()
  for (const l of sectionLines(data)) {
    if (!map.has(l.subjectId)) map.set(l.subjectId, { subjectId: l.subjectId, title: l.subject, lines: [] })
    map.get(l.subjectId).lines.push(l)
  }
  return [...map.values()].sort((a, b) => String(a.title).localeCompare(String(b.title))).map((g) => {
    const classes = new Map()
    for (const l of [...g.lines].sort(byClass)) {
      if (!classes.has(l.paperId)) classes.set(l.paperId, [])
      classes.get(l.paperId).push(l)
    }
    const rows = []
    for (const lines of classes.values()) {
      const c = lines[0]
      const several = lines.length > 1
      rows.push({
        key: `c${c.paperId}`, kind: 'class', several, strong: several, classInfo: c.classInfo, totalMarks: c.totalMarks,
        line: several ? { ...combine(lines), raw: rawCombine(lines), classInfo: c.classInfo } : c,
      })
      if (several) for (const l of lines) rows.push({ key: `l${l.paperId}-${l.sectionId}`, kind: 'section', line: l })
    }
    return {
      key: `s${g.subjectId}`, title: g.title,
      sub: `${classes.size} class${classes.size === 1 ? '' : 'es'}`,
      summary: combine(g.lines), rows,
    }
  })
}

// Teacher-wise: a block per teacher (all their papers together), then each class + section +
// subject they teach; papers without a timetable teacher (marks by the exam office) last
export const NO_TEACHER = 'none'
const plainName = (n) => String(n ?? '').replace(/^(Mr\.|Miss|Mrs\.)\s+/i, '')
export const teacherGroups = (data) => {
  const map = new Map()
  for (const l of sectionLines(data)) {
    const list = l.teacherList?.length ? l.teacherList : [{ id: NO_TEACHER, name: 'No timetable teacher (exam office)' }]
    for (const t of list) {
      if (!map.has(t.id)) map.set(t.id, { id: t.id, title: t.name, lines: [] })
      map.get(t.id).lines.push(l)
    }
  }
  return [...map.values()]
    .sort((a, b) => (a.id === NO_TEACHER) - (b.id === NO_TEACHER) || plainName(a.title).localeCompare(plainName(b.title)))
    .map((g) => {
      const lines = [...g.lines].sort((a, b) => byClass(a, b) || String(a.subject).localeCompare(String(b.subject)))
      const subjects = new Set(lines.map((l) => l.subjectId))
      return {
        key: `t${g.id}`, title: g.title,
        sub: `${lines.length} paper${lines.length === 1 ? '' : 's'} · ${subjects.size} subject${subjects.size === 1 ? '' : 's'}`,
        summary: combine(lines),
        rows: lines.map((l) => ({ key: `${l.paperId}-${l.sectionId}`, kind: 'paper', line: l })),
      }
    })
}
