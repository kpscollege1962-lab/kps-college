// Written or oral paper (step 42). A new paper whose name sounds oral (Viva, Oral, Nazira,
// Qirat…) starts as Oral; the office can change it.
export const guessPaperMode = (name) => (/\b(viva|oral|nazira|nazra|qira'?at|qirat|recitation|hifz)\b/i.test(String(name ?? '')) ? 'oral' : 'written')
