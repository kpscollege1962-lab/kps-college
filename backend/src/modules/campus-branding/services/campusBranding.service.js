const { Campus } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { uploadExists } = require('../../../utils/localFiles');

// A picture whose file is gone (deleted folder, not copied to this computer) is left out, so the
// sheets print without it instead of showing a broken picture (and the JPG download still works).
const present = (url) => (url && uploadExists(url) ? url : null);

const TITLE_COLUMNS = {
  english:  'title_english_url',
  urdu:     'title_urdu_url',
  combined: 'title_combined_url',
};

const titleFor = (campus, variant) => {
  const column = TITLE_COLUMNS[variant];
  return column ? present(campus.get(column)) : null;
};

// Everything the printed sheets need from a campus, in one small payload.
const getPrintBranding = async (campusId) => {
  const campus = await Campus.findByPk(campusId);
  if (!campus) throw new ApiError(404, 'Campus not found');

  return {
    timetableTitleUrl:  titleFor(campus, campus.get('active_title_variant')),
    assignmentTitleUrl: titleFor(campus, campus.get('assignment_title_variant')),
    watermarkUrl:       present(campus.get('watermark_url')),
    footerText:         campus.get('footer_text') || null,
  };
};

module.exports = { getPrintBranding };