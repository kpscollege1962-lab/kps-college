// Sizes of a question paper answered on the paper (step 74), in mm unless said otherwise.
export const MM = 96 / 25.4 // screen pixels in a millimetre
export const PAGE_W = 194 // A4 inside the 8 mm print margins (usePrintJob)
export const PAGE_H = 278
export const STRIP_H = 20
export const BODY_H = PAGE_H - STRIP_H - 4 // a little air, so a printer's rounding never cuts the last line

export const FONT = { normal: 13, large: 18, xlarge: 24 } // px
// heights in mm: a ruled line, the gap of the four-line set, a square
export const LINE = { normal: 9, large: 11, xlarge: 14 }
export const FOUR = { normal: 3.2, large: 4, xlarge: 5 }
export const SQUARE = { normal: 7, large: 9, xlarge: 12 }
export const INK = '#8a8a8a'
