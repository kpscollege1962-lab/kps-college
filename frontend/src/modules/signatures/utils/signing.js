// Digital signatures in prints (step 52). `signing` = { complete, slots: [{ slot, title, signed: { image } | null }], codes? }
// sign_<slot> = that signer's picture once signed (empty before), the fields of a design's signature elements
export const signFields = (signing) => ({
  ...Object.fromEntries((signing?.slots ?? []).map((s) => [`sign_${s.slot}`, s.signed?.image ?? ''])),
  // the school stamp, printed next to the Principal's signature once they have signed (step 53)
  stamp: (signing?.slots ?? []).find((s) => s.slot === 'principal')?.signed?.stamp ?? '',
})

// the picture of a printed signature line, by its label ("Principal", "Controller of Examinations")
export const signatureByTitle = (signing) => Object.fromEntries((signing?.slots ?? []).filter((s) => s.signed).map((s) => [s.title, s.signed.image]))
export const stampByTitle = (signing) => Object.fromEntries((signing?.slots ?? []).filter((s) => s.signed?.stamp).map((s) => [s.title, s.signed.stamp]))

// the DMC check number: only when every signer of the class has signed (else null = no QR)
export const dmcCode = (signing, enrollmentId) => (signing?.complete ? signing.codes?.[enrollmentId] ?? null : null)
