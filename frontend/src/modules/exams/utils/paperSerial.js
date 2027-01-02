// Serial number printed on every page of a question paper answered on the paper (step 74):
// "Q" + at least 5 digits. "121" / "q121" typed = Q00121. Same rule as the server (utils/serialNo.js).
export const normalSerial = (v) => {
  const m = /^\s*q?\s*0*(\d{1,9})\s*$/i.exec(String(v ?? ''))
  return m && Number(m[1]) > 0 ? `Q${m[1].padStart(5, '0')}` : null
}

// The small code (QR) on each page says the same: "KPS:Q00121/1/3" = copy Q00121, page 1 of 3.
export const pageCodeText = (serialNo, page, pages) => `KPS:${serialNo}/${page}/${pages}`
export const readPageCode = (text) => {
  const m = /^KPS:(Q\d{5,9})\/(\d{1,2})\/(\d{1,2})$/.exec(String(text ?? '').trim())
  return m ? { serialNo: m[1], page: Number(m[2]), pages: Number(m[3]) } : null
}

// "Q00001 – Q00032" for a list of serial numbers in order
export const serialRange = (list) => (!list.length ? '' : list.length === 1 ? list[0] : `${list[0]} – ${list[list.length - 1]}`)
