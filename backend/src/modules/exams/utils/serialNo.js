// Serial number of a printed question paper answered on the paper (step 74): "Q" + at least 5
// digits. Typed "q121", "121" or "Q00121" all mean Q00121. null = not such a number.
// Front copy: exams/utils/paperSerial.js.
const serialOf = (n) => `Q${String(n).padStart(5, '0')}`;
const normalSerial = (v) => {
  const m = /^\s*q?\s*0*(\d{1,9})\s*$/i.exec(String(v ?? ''));
  return m && Number(m[1]) > 0 ? serialOf(Number(m[1])) : null;
};

module.exports = { serialOf, normalSerial };
