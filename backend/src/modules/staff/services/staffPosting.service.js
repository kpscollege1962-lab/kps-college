const { Op } = require('sequelize');
const { StaffPosting, Staff, Campus } = require('../../../models');
const ApiError = require('../../../utils/ApiError');

// ── Employee ID (27 Dec 2026, client: "special design for GR No automation and Emp ID") ─────────
// KPS-M-0001 (Male Campus), KPS-F-0001 (Female Campus): the campus letter from its name (another
// campus: the first letter of its name), then a running number per campus. Given by itself to a
// new posting without one; the office may still type its own (unique per campus).
const campusLetter = (name) => {
  const n = String(name ?? '');
  if (/female|girls/i.test(n)) return 'F';
  if (/male|boys/i.test(n)) return 'M';
  return (n.trim()[0] ?? 'C').toUpperCase();
};
const employeePrefix = async (campusId, transaction) => {
  const campus = await Campus.findByPk(campusId, { attributes: ['id', 'name'], transaction });
  return `KPS-${campusLetter(campus?.name)}-`;
};
const nextEmployeeNo = async (campusId, transaction = null) => {
  const prefix = await employeePrefix(campusId, transaction);
  const rows = await StaffPosting.findAll({
    where: { campus_id: campusId, employee_no: { [Op.like]: `${prefix}%` } }, attributes: ['employee_no'], raw: true, transaction,
  });
  const max = rows.reduce((m, r) => Math.max(m, Number(String(r.employee_no).slice(prefix.length)) || 0), 0);
  return `${prefix}${String(max + 1).padStart(4, '0')}`;
};

// every posting of the campus without an Employee ID gets the next ones (joining date, then
// oldest first); { given: [{ staffId, employeeNo }] }
const fillEmployeeNos = async (campusId) => {
  const { sequelize } = require('../../../models');
  return sequelize.transaction(async (transaction) => {
    const missing = await StaffPosting.findAll({
      where: { campus_id: campusId, [Op.or]: [{ employee_no: null }, { employee_no: '' }] },
      order: [['joining_date', 'ASC'], ['id', 'ASC']], transaction, lock: transaction.LOCK.UPDATE,
    });
    const given = [];
    for (const p of missing) {
      const no = await nextEmployeeNo(campusId, transaction);
      await p.update({ employee_no: no }, { transaction });
      given.push({ staffId: p.staff_id, employeeNo: no });
    }
    return { given, count: given.length };
  });
};


// ── Create posting ─────────────────────────────────────────────────────────────
// Designed to be called from within an existing transaction.

const createStaffPosting = async (staffId, campusId, data, transaction = null) => {
  const { employee_no, joining_date, isTimetableEligible, allowConcurrentPeriods } = data;

  // Verify the staff identity exists
  const exists = await Staff.findByPk(staffId, { transaction });
  if (!exists) {
    throw new ApiError(404, 'Staff member not found');
  }

  const existing = await StaffPosting.findOne({
    where: { staff_id: staffId, campus_id: campusId },
    transaction,
  });
  if (existing) {
    throw new ApiError(409, 'This staff member already has a posting at this campus');
  }

  if (employee_no) {
    const empNoDuplicate = await StaffPosting.findOne({
      where: { campus_id: campusId, employee_no },
      transaction,
    });
    if (empNoDuplicate) {
      throw new ApiError(409, 'A staff member with this employee number already exists at this campus');
    }
  }

  await StaffPosting.create({
    staff_id:              staffId,
    campus_id:             campusId,
    employee_no:           employee_no || await nextEmployeeNo(campusId, transaction),
    joining_date:          joining_date || null,
    is_active:                1,
    is_timetable_eligible:    isTimetableEligible ? 1 : 0,
    allow_concurrent_periods: allowConcurrentPeriods ? 1 : 0,
  }, { transaction });
};

// ── Update posting ─────────────────────────────────────────────────────────────

const updateStaffPosting = async (campusId, staffId, data) => {
  const posting = await StaffPosting.findOne({
    where: { staff_id: staffId, campus_id: campusId },
  });
  if (!posting) throw new ApiError(404, 'Staff posting not found at this campus');

  if (data.employee_no !== undefined && data.employee_no !== null && data.employee_no !== '') {
    const empNoDuplicate = await StaffPosting.findOne({
      where: {
        campus_id: campusId,
        employee_no: data.employee_no,
        staff_id: { [Op.ne]: staffId },
      },
    });
    if (empNoDuplicate) {
      throw new ApiError(409, 'A staff member with this employee number already exists at this campus');
    }
  }

  await posting.update({
    ...(data.employee_no !== undefined && { employee_no: data.employee_no || null }),
    ...(data.joining_date !== undefined && { joining_date: data.joining_date || null }),
    ...(data.is_active !== undefined && { is_active: parseInt(data.is_active) }),
    ...(data.isTimetableEligible !== undefined && {
      is_timetable_eligible: data.isTimetableEligible ? 1 : 0,
    }),
    ...(data.allowConcurrentPeriods !== undefined && {
      allow_concurrent_periods: data.allowConcurrentPeriods ? 1 : 0,
    }),
  });

  return posting.reload();
};

module.exports = { createStaffPosting, updateStaffPosting, nextEmployeeNo, fillEmployeeNos };
