import { SCRIPT_FONTS } from '@/lib/scriptFonts'

// kept for the places that print a fixed Urdu line (sheet headings); runs of text pick their own
// font by language (lib/scriptFonts.js: Urdu / Pashto / Arabic)
export const URDU_FONT = SCRIPT_FONTS.ur.css
