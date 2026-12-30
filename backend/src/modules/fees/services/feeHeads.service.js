const { Op } = require('sequelize');
const { FeeHead } = require('../../../models');
const ApiError = require('../../../utils/ApiError');

const getFeeHeadById = async (feeHeadId, campusId) => {
  const feeHead = await FeeHead.findOne({ where: { id: feeHeadId, campus_id: campusId } });
  if (!feeHead) throw new ApiError(404, 'Fee head not found');
  return feeHead;
};

const listFeeHeads = async ({ campusId, search, category, isActive, page = 1, limit = 20 }) => {
  const where = { campus_id: campusId };
  if (search)   where.name     = { [Op.like]: `%${search}%` };
  if (category) where.category = category;
  if (isActive !== undefined) where.is_active = isActive;

  const offset = (page - 1) * limit;
  const { count, rows } = await FeeHead.findAndCountAll({
    where,
    order: [['category', 'ASC'], ['name', 'ASC']],
    limit,
    offset,
  });
  return { data: rows, total: count, page, limit };
};

// The challan a head is billed on (step 67): '' / "Main" = the main fee challan (NULL), else a
// separate challan of that group. Spaces tidied, the spelling of a group the campus already has is
// kept ("transport" → "Transport"), so one group never splits in two.
const MAIN_NAMES = ['', 'main', 'main fee', 'fee', 'fees'];
const groupFor = async (campusId, raw) => {
  // "transport challan" → "Transport" (a new group starts with a capital letter)
  const name = String(raw ?? '').replace(/\s+/g, ' ').trim().replace(/\s*challans?$/i, '').trim();
  if (MAIN_NAMES.includes(name.toLowerCase())) return null;
  const heads = await FeeHead.findAll({ where: { campus_id: campusId, challan_group: { [Op.ne]: null } }, attributes: ['challan_group'] });
  return heads.map((h) => h.challan_group).find((g) => g.toLowerCase() === name.toLowerCase())
    ?? name.charAt(0).toUpperCase() + name.slice(1);
};

// Fines are always one-time (step 55): charged on the next challan only, never fetched again.
const frequencyFor = (category, frequency) => (category === 'fines' ? 'once' : frequency);

const createFeeHead = async ({ campusId, name, category, frequency, challan_group: group }) => {
  const trimmed = name.trim();
  const duplicate = await FeeHead.findOne({ where: { campus_id: campusId, name: trimmed } });
  if (duplicate) {
    throw new ApiError(409, `A fee head named "${trimmed}" already exists for this campus`);
  }
  return FeeHead.create({
    campus_id: campusId, name: trimmed, category, frequency: frequencyFor(category, frequency || 'monthly'),
    challan_group: await groupFor(campusId, group),
  });
};

const updateFeeHead = async (feeHeadId, campusId, { name, category, frequency, is_active, challan_group: group }) => {
  const feeHead = await getFeeHeadById(feeHeadId, campusId);
  if (name !== undefined) {
    const trimmed = name.trim();
    const duplicate = await FeeHead.findOne({
      where: { campus_id: campusId, name: trimmed, id: { [Op.ne]: feeHeadId } },
    });
    if (duplicate) throw new ApiError(409, `A fee head named "${trimmed}" already exists for this campus`);
  }
  const nextCategory = category ?? feeHead.category;
  const nextFrequency = frequencyFor(nextCategory, frequency ?? feeHead.frequency);
  await feeHead.update({
    ...(name      !== undefined && { name: name.trim() }),
    ...(category  !== undefined && { category }),
    frequency: nextFrequency,
    ...(is_active !== undefined && { is_active }),
    ...(group !== undefined && { challan_group: await groupFor(campusId, group) }),
  });
  return feeHead.reload();
};

const deleteFeeHead = async (feeHeadId, campusId) => {
  const feeHead = await getFeeHeadById(feeHeadId, campusId);
  await feeHead.destroy();
};

module.exports = { listFeeHeads, getFeeHeadById, createFeeHead, updateFeeHead, deleteFeeHead };