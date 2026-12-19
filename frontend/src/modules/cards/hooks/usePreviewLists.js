import { useEffect, useState } from 'react'
import { getExamService, candidatesService, resultsService, listExamsService } from '@/modules/exams/services/exams.service'
import { feeCardsService } from '@/modules/fees/services/feeOffice.service'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { admitCardData, feeCardData, resultCardData } from '../utils/printoutData'

// Designer → "Preview a person" on a printout design: besides the person's own details, the REAL
// lists of that student: the exam's papers (admit card), the exam result (result card / DMC), the
// fee months (fee card). The exam is chosen in the designer (default: the newest exam that has the
// student's class). ctx = { enrollmentId, classGroupId, sectionId } from the person preview.
export const EXAM_KINDS = ['admit_card', 'result_card']

export function usePreviewExams(campusId, kind, on) {
  const q = useFeeQuery(on && EXAM_KINDS.includes(kind) && campusId ? `${campusId}|designer-exams` : null, () => listExamsService(campusId))
  return q.data?.exams ?? []
}

export function usePreviewLists({ campusId, sessionId, kind, ctx, examId, common }) {
  const [state, setState] = useState({ key: null, data: null, note: null })
  const key = ctx ? `${campusId}|${kind}|${ctx.enrollmentId}|${examId ?? ''}` : null

  useEffect(() => {
    if (!key) return undefined
    let alive = true
    const done = (data, note = null) => { if (alive) setState({ key, data, note }) }
    const run = async () => {
      if (kind === 'fee_card') {
        const r = await feeCardsService(campusId, { sessionId, enrollmentId: ctx.enrollmentId })
        const card = r.success ? (r.data.cards ?? [])[0] : null
        return card ? done(feeCardData(common, card)) : done(null, r.success ? 'No fee months for this student yet' : r.message)
      }
      if (!EXAM_KINDS.includes(kind)) return done(null)
      if (!examId) return done(null, 'Choose an exam to see this student’s real list')
      const ex = await getExamService(campusId, examId)
      if (!ex.success) return done(null, ex.message)
      const exam = ex.data.exam
      const cls = (exam.classes ?? []).find((c) => c.id === ctx.classGroupId)
      if (!cls?.papers?.length) return done(null, 'This exam has no papers for the student’s class')
      if (kind === 'admit_card') {
        const c = await candidatesService(campusId, examId, { classGroupId: ctx.classGroupId })
        const cand = c.success ? (c.data.candidates ?? []).find((x) => x.enrollmentId === ctx.enrollmentId) : null
        return cand ? done(admitCardData(common, exam, cand, cls.papers)) : done(null, 'The student is not in this exam')
      }
      const r = await resultsService(campusId, examId, { classGroupId: ctx.classGroupId, sectionId: ctx.sectionId })
      if (!r.success) return done(null, r.message)
      const row = (r.data.rows ?? []).find((x) => x.enrollmentId === ctx.enrollmentId)
      if (!row) return done(null, 'No result for this student in this exam')
      return done(resultCardData(common, exam, row, r.data.classInfo?.name ?? cls.name, { class: r.data.classSize, section: r.data.sectionSizes?.[row.sectionId] },
        { card: r.data.cards?.[row.enrollmentId], policy: r.data.policy, declaredOn: r.data.declaredOn }))
    }
    run().catch((err) => done(null, err?.message || 'Could not load the lists'))
    return () => { alive = false }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps

  return state.key === key ? state : { data: null, note: key ? 'Loading the student’s lists…' : null }
}
