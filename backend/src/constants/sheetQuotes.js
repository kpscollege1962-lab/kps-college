// The quotes printed on the assignment sheets (proformas). Numbered from 1 in this order.
// Each new day takes the next one in ORDER: the odd numbers first (1, 3, 5 ... 19), then the
// even ones (2, 4 ... 20), then it starts again, so no quote repeats until all have been used.
// Add new quotes at the END only: a saved day keeps its number (quote_no).
const DEFAULT_QUOTE = 'It is impossible for a man to learn what he thinks he already knows.'

const QUOTES = [
  DEFAULT_QUOTE,
  'Education is the most powerful weapon which you can use to change the world.',
  'An investment in knowledge pays the best interest.',
  'Learning never exhausts the mind.',
  'It does not matter how slowly you go as long as you do not stop.',
  'Education is not the filling of a pail, but the lighting of a fire.',
  'Live as if you were to die tomorrow. Learn as if you were to live forever.',
  'The expert in anything was once a beginner.',
  'Success is the sum of small efforts, repeated day in and day out.',
  'The beautiful thing about learning is that no one can take it away from you.',
  'The roots of education are bitter, but the fruit is sweet.',
  'Tell me and I forget. Teach me and I remember. Involve me and I learn.',
  'A person who never made a mistake never tried anything new.',
  'The future belongs to those who prepare for it today.',
  'Mistakes are proof that you are trying.',
  'Believe you can and you are halfway there.',
  "Don't watch the clock; do what it does. Keep going.",
  'Practice makes progress.',
  'Small steps every day lead to big results.',
  'The only person who is educated is the one who has learned how to learn and change.',
]

const numbers = QUOTES.map((_, i) => i + 1);
const ORDER = [...numbers.filter((n) => n % 2 === 1), ...numbers.filter((n) => n % 2 === 0)];

// The quote number that comes after `no` in ORDER (the first one when there is none).
const nextQuoteNo = (no) => {
  const at = ORDER.indexOf(Number(no));
  return at === -1 ? ORDER[0] : ORDER[(at + 1) % ORDER.length];
};

const quoteText = (no) => QUOTES[no - 1] ?? null;

// The list number of a text (any letter case, outer quote marks and spaces ignored); null = typed.
const clean = (q) => String(q ?? '').trim().replace(/^["“”]+|["“”]+$/g, '').trim().toLowerCase();
const quoteNoOf = (text) => {
  const at = QUOTES.findIndex((q) => clean(q) === clean(text));
  return at === -1 ? null : at + 1;
};

module.exports = { DEFAULT_QUOTE, QUOTES, ORDER, nextQuoteNo, quoteText, quoteNoOf };
