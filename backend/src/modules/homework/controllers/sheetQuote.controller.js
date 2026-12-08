const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const { getDayQuote, saveDayQuote } = require('../services/sheetQuote.service');

const day = (value) => String(value).slice(0, 10);

const get = async (req, res) => {
  const { date } = matchedData(req, { locations: ['params'] });
  res.json(ApiResponse.success('Quote of the day', await getDayQuote(day(date))));
};

const save = async (req, res) => {
  const { date, quote } = matchedData(req, { locations: ['params', 'body'] });
  res.json(ApiResponse.success('Quote saved', await saveDayQuote(day(date), quote, req.user.id)));
};

module.exports = { get, save };
