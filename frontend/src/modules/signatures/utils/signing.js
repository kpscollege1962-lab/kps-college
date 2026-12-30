// Signatures in prints (steps 52–54, 66: Manual / Digital per campus and document).
// `signing` (print shape) = { complete (DMC: published), mode, slots: [{ slot, title, signed: { image, stamp } | null }], codes? }
// sign_<slot> = that line's saved signature when Digital (empty when Manual or nobody has one),
// the fields of a design's signature elements
export const signFields = (signing) => ({
  ...Object.fromEntries((signing?.slots ?? []).map((s) => [`sign_${s.slot}`, s.signed?.image ?? ''])),
  // the school stamp: beside the Principal's (Campus Admin's) signature (DMCs signed before 28 Dec 2026: the Controller's)
  stamp: (signing?.slots ?? []).find((s) => s.signed?.stamp)?.signed?.stamp ?? '',
})

// the picture of a printed signature line, by its label ("Form master", "Controller of Examinations")
export const signatureByTitle = (signing) => Object.fromEntries((signing?.slots ?? []).filter((s) => s.signed).map((s) => [s.title, s.signed.image]))
export const stampByTitle = (signing) => Object.fromEntries((signing?.slots ?? []).filter((s) => s.signed?.stamp).map((s) => [s.title, s.signed.stamp]))

// the DMC check number: only once the DMCs are issued (else null = no QR)
export const dmcCode = (signing, enrollmentId) => (signing?.complete ? signing.codes?.[enrollmentId] ?? null : null)

// The DMC signing of a whole class (Results & DMCs) -> what one student's DMC prints: the form master
// line of their section + the Controller + the Principal, the check numbers only once issued.
export const dmcPrintSigning = (state, sectionId) => {
  if (!state) return null
  const fm = (state.sections ?? []).find((l) => l.sectionId === sectionId)
  return { complete: Boolean(state.issued), slots: [...(fm ? [fm] : []), ...(state.slots ?? [])], codes: state.codes ?? {} }
}

// Built-in layouts of the exam office / fee papers (step 66): `signs` = the `common` of
// usePrintDesign (or GET /signatures/print): sign_exam_controller, sign_principal, sign_accountant,
// stamp; empty strings in Manual. → { [line label]: picture } for the printed lines.
export const lineImages = (signs) => Object.fromEntries([
  ['Controller of Examinations', signs?.sign_exam_controller],
  ['Principal', signs?.sign_principal],
  ['Principal / Campus Admin', signs?.sign_principal],
  ['Accountant', signs?.sign_accountant],
].filter(([, img]) => img))
export const lineStamps = (signs) => (signs?.stamp && signs?.sign_principal ? { Principal: signs.stamp, 'Principal / Campus Admin': signs.stamp } : {})
