import { Fragment } from 'react'
import { SCRIPT_FONTS, scriptLang } from '@/lib/scriptFonts'

const ARABIC = '\\u0600-\\u06FF\\u0750-\\u077F\\u08A0-\\u08FF\\uFB50-\\uFDFF\\uFE70-\\uFEFF'
const RUN = new RegExp(`([${ARABIC}]+(?:[\\s\\u200c\\u200d]+[${ARABIC}]+)*)`)

// Text in any font where an Urdu / Pashto / Arabic run gets its own language's font
// (lib/scriptFonts.js); the rest keeps the surrounding font. Line height stays as it is.
export default function ScriptText({ text }) {
  const parts = String(text ?? '').split(RUN)
  return parts.map((part, i) => {
    if (!part) return null
    if (i % 2 === 0) return <Fragment key={i}>{part}</Fragment>
    const lang = scriptLang(part)
    return <span key={i} lang={lang} style={{ fontFamily: SCRIPT_FONTS[lang].css }}>{part}</span>
  })
}
