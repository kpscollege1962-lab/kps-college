const { Op, UniqueConstraintError } = require('sequelize');
const { HomeworkDayQuote } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { localToday } = require('../../rota/utils/localDate');
const { DEFAULT_QUOTE, ORDER, nextQuoteNo, quoteText, quoteNoOf } = require('../../../constants/sheetQuotes');

// The quote of the day on the assignment sheets: ONE per day for both campuses, used by every
// proforma of that day (teacher-wise, subject-wise, class-wise, form master, teacher's own).

const SEQUENCE = ORDER.map((no) => ({ no, text: quoteText(no) }));

const dto = (date, row) => ({
  date,
  quote: row ? row.quote : DEFAULT_QUOTE,
  quoteNo: row ? row.quote_no : 1,
  saved: Boolean(row),
  setByOffice: Boolean(row?.set_by_user_id),
  sequence: SEQUENCE, // the order "Generate" walks through
});

// Today or a later day without a quote gets the next one after the quote given (or changed)
// most recently, so quotes go 1, 3, 5 ... 19, 2, 4 ... 20 and never repeat until all are used.
// An earlier day without one shows the default quote (nothing is saved for it).
const giveNext = async (date) => {
  const last = await HomeworkDayQuote.findOne({
    where: { quote_no: { [Op.ne]: null } },
    order: [['updated_at', 'DESC'], ['id', 'DESC']],
  });
  const no = nextQuoteNo(last?.quote_no);
  try {
    return await HomeworkDayQuote.create({ quote_date: date, quote: quoteText(no), quote_no: no });
  } catch (err) {
    // Two sheets opened at the same moment: the other one gave it.
    if (err instanceof UniqueConstraintError) return HomeworkDayQuote.findOne({ where: { quote_date: date } });
    throw err;
  }
};

const getDayQuote = async (date) => {
  let row = await HomeworkDayQuote.findOne({ where: { quote_date: date } });
  if (!row && date >= localToday()) row = await giveNext(date);
  return dto(date, row);
};

// The office sets the day's quote (typed, or one from the list). '' = print no quote.
const saveDayQuote = async (date, quote, userId) => {
  const text = String(quote ?? '').trim();
  if (text.length > 500) throw new ApiError(422, 'The quote is too long (500 characters at most)');
  const values = { quote: text, quote_no: text ? quoteNoOf(text) : null, set_by_user_id: userId };
  const row = await HomeworkDayQuote.findOne({ where: { quote_date: date } });
  if (row) await row.update(values);
  else await HomeworkDayQuote.create({ quote_date: date, ...values });
  return getDayQuote(date);
};

module.exports = { getDayQuote, saveDayQuote };
