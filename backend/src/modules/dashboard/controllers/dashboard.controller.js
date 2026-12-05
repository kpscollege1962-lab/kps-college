const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const ApiError = require('../../../utils/ApiError');
const s = require('../services/dashboard.service');

// The office: whoever runs a campus (attendance reports, finance, exams, admissions, students).
const OFFICE = [['read', 'AttendanceReports'], ['read', 'FinanceReports'], ['manage', 'Exam'], ['read', 'EntryTest'], ['read', 'Student']];

module.exports = {
  // GET /dashboard/office?campusId= (no campusId = every campus: global roles only)
  office: async (req, res) => {
    const { campusId } = matchedData(req);
    if (!OFFICE.some(([a, sub]) => req.ability.can(a, sub))) throw new ApiError(403, 'You do not have permission to perform this action');
    res.json(ApiResponse.success('Dashboard', await s.officeDashboard({ campusIds: campusId ? [campusId] : null })));
  },
  // GET /dashboard/teacher?campusId= (the signed-in teacher's own work)
  teacher: async (req, res) => {
    const { campusId } = matchedData(req);
    res.json(ApiResponse.success('Dashboard', await s.teacherDashboard(req.user.id, campusId)));
  },
  // GET /dashboard/student (the signed-in student's own class)
  student: async (req, res) => res.json(ApiResponse.success('Dashboard', await s.studentDashboard(req.user.id))),
};
