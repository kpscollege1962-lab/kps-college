import '@fontsource/noto-nastaliq-urdu/arabic-400.css'
import '@fontsource/noto-naskh-arabic/arabic-400.css'
import '@fontsource/noto-naskh-arabic/arabic-700.css'
import '@fontsource/amiri/arabic-400.css'
import '@fontsource/amiri/arabic-700.css'

// Separate font per language written in the Arabic script (27 Dec 2026, client: "separate fonts
// styles for each language i.e. Pashto and Arabic in every module"). The language of a run of
// text is told from its own letters:
//   Pashto: letters only Pashto has (ټ ډ ړ ږ ښ ګ ڼ ې ۍ ځ څ ...)            → Naskh (Noto Naskh Arabic)
//   Arabic: Arabic-only letters (ة ي ى ك) or Quranic marks / many vowel signs → Amiri (classical Naskh)
//   Urdu:   everything else (ٹ ڈ ڑ ں ے ھ ہ ک ی ...)                          → Nastaliq
// RichText (homework sheets, papers, reports …) and the card designer use it.
export const SCRIPT_FONTS = {
  ur: { label: 'Urdu', css: "'Noori Nastaliq', 'Jameel Noori Nastaleeq', 'Noto Nastaliq Urdu', serif", lineHeight: 2.1 },
  ps: { label: 'Pashto', css: "'Noto Naskh Arabic', 'Bahij Nazanin', 'Amiri', serif", lineHeight: 1.75 },
  ar: { label: 'Arabic', css: "'Amiri', 'Traditional Arabic', 'Noto Naskh Arabic', serif", lineHeight: 1.85 },
}

const PASHTO = /[\u067C\u0681\u0685\u0689\u0693\u0696\u069A\u06AB\u06BC\u06CD\u06D0]/
const URDU_ONLY = /[\u0679\u0688\u0691\u06BA\u06BE\u06C1\u06C2\u06C3\u06D2\u06D3]/
const ARABIC_ONLY = /[\u0629\u064A\u0649\u0643]/
const VOWEL_MARKS = /[\u064B-\u0652\u0670\u06D6-\u06ED]/g

// 'ur' | 'ps' | 'ar' for a run of Arabic-script text
export const scriptLang = (text) => {
  const t = String(text ?? '')
  if (PASHTO.test(t) && !URDU_ONLY.test(t)) return 'ps'
  if (URDU_ONLY.test(t)) return 'ur'
  if (ARABIC_ONLY.test(t)) return 'ar'
  const marks = (t.match(VOWEL_MARKS) ?? []).length
  if (marks >= 3 && marks / Math.max(t.replace(/\s/g, '').length, 1) > 0.15) return 'ar'
  return 'ur'
}

export const scriptFont = (text) => SCRIPT_FONTS[scriptLang(text)]
