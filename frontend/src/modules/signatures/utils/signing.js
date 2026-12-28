// Digital signatures in prints (steps 52–54).
// `signing` (print shape) = { complete (DMC: issued; certificate: signed), slots: [{ slot, title, signed: { image, stamp } | null }], codes? }
// sign_<slot> = that signer's picture once signed (empty before), the fields of a design's signature elements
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
