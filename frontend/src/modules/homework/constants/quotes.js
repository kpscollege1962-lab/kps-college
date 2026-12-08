// The sheet quote list and its order (odd numbers first, then even) live on the server
// (backend/src/constants/sheetQuotes.js): each day's quote comes from GET /homework-quotes/:date.
// This one is only the fallback when no quote could be loaded.
export const DEFAULT_QUOTE = 'It is impossible for a man to learn what he thinks he already knows.'
