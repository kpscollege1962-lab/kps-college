// Phone numbers as the office typed them ("0300-1234567", "+92 300 1234567", "0092300...") to what
// WhatsApp needs: digits with the country code, no + ("923001234567"). A father abroad keeps his
// own country code when it was typed with + or 00 ("+966 5..."). null = not a mobile number.
const LATIN = { '٠': 0, '١': 1, '٢': 2, '٣': 3, '٤': 4, '٥': 5, '٦': 6, '٧': 7, '٨': 8, '٩': 9, '۰': 0, '۱': 1, '۲': 2, '۳': 3, '۴': 4, '۵': 5, '۶': 6, '۷': 7, '۸': 8, '۹': 9 };

const one = (text) => {
  const t = text.replace(/[٠-٩۰-۹]/g, (c) => LATIN[c]).trim();
  let d = t.replace(/\D/g, '');
  const abroad = /^\+/.test(t) || /^00/.test(d);
  if (d.startsWith('00')) d = d.slice(2);
  if (abroad && !d.startsWith('92')) return /^[1-9]\d{9,14}$/.test(d) ? d : null;
  if (d.startsWith('92') && d.length >= 12) d = d.slice(2);
  if (d.startsWith('0')) d = d.slice(1);
  return /^3\d{9}$/.test(d) ? `92${d}` : null;
};

// two numbers typed in one box ("0300... / 0345..."): the first good one
const waPhone = (value) => {
  const text = String(value ?? '');
  const whole = one(text);
  if (whole) return whole;
  for (const part of text.split(/[/,;&]|\bor\b/i)) {
    const p = one(part);
    if (p) return p;
  }
  return null;
};

// what is wrong with a number, in plain words (null = it can be used)
const phoneProblem = (value) => {
  const text = String(value ?? '').trim();
  if (!text) return 'No number';
  if (waPhone(text)) return null;
  const d = text.replace(/\D/g, '');
  if (!d) return 'Not a number';
  const local = d.startsWith('92') ? `0${d.slice(2)}` : d;
  if (/^0?3/.test(local)) {
    const n = local.startsWith('0') ? local.length : local.length + 1;
    if (n < 11) return `${11 - n} digit${11 - n === 1 ? '' : 's'} missing`;
    if (n > 11) return `${n - 11} digit${n - 11 === 1 ? '' : 's'} too many`;
  }
  return 'Not a mobile number (it must start with 03)';
};

// "923001234567" -> "0300-1234567", for the screen
const showPhone = (p) => (/^923\d{9}$/.test(String(p ?? '')) ? `0${p.slice(2, 5)}-${p.slice(5)}` : p ? `+${p}` : '');

const goodEmail = (v) => {
  const e = String(v ?? '').trim().toLowerCase();
  return /^[^\s@<>,;]+@[^\s@<>,;]+\.[a-z]{2,}$/.test(e) && e.length <= 190 ? e : null;
};

module.exports = { waPhone, phoneProblem, showPhone, goodEmail };
