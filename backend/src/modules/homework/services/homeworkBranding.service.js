const { Campus } = require('../../../models');
const ApiError = require('../../../utils/ApiError');

const TITLE_COLUMNS = {
  english:  'title_english_url',
  urdu:     'title_urdu_url',
  combined: 'title_combined_url',
};

const getSheetBranding = async (campusId) => {
  const campus = await Campus.findByPk(campusId);
  if (!campus) throw new ApiError(404, 'Campus not found');

  const column = TITLE_COLUMNS[campus.get('assignment_title_variant')];

  return {
    titleUrl: column ? campus.get(column) ?? null : null,
    watermarkUrl: campus.get('watermark_url') ?? null,
    // every header picture + the footer, for the report print window (header / footer choice)
    titles: Object.fromEntries(Object.entries(TITLE_COLUMNS).map(([k, c]) => [k, campus.get(c) ?? null])),
    footerText: campus.get('footer_text') ?? null,
    campusName: campus.get('name') ?? null,
  };
};

module.exports = { getSheetBranding };