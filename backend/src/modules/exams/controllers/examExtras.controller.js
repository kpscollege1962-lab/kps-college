const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const { actorOf } = require('../utils/examRules');
const { moneyActor } = require('../../../utils/moneyActor');
const exclusions = require('../services/exclusions.service');
const fines = require('../services/examFines.service');
const plan = require('../services/sittingPlan.service');
const duties = require('../services/examDuties.service');
const progress = require('../services/progress.service');
const tests = require('../services/classTests.service');
const makers = require('../services/paperMakers.service');

// Step 38: exclusions, exam fines, sitting plan + rooms, progress reports, class tests / quizzes,
// paper makers.
const campus = (req) => Number(req.params.campusId);
const d = (req) => matchedData(req);
const ok = (res, message, payload, status = 200) => res.status(status).json(ApiResponse.success(message, payload));
// the hall page: who is signed in (staff) and whether they are the exam office (reads every hall)
const hallActor = async (req) => {
  const a = await actorOf(req);
  return { ...a, office: req.ability.can('update', 'Exam') || req.ability.can('read', 'ExamResults') };
};

module.exports = {
  exclusions: async (req, res) => ok(res, 'Left out of the exam', await exclusions.listExclusions(campus(req), d(req).examId)),
  addExclusion: async (req, res) => ok(res, 'Left out of the exam', await exclusions.addExclusions(campus(req), d(req).examId, req.user.id, d(req)), 201),
  removeExclusion: async (req, res) => ok(res, 'Brought back into the exam', await exclusions.removeExclusion(campus(req), d(req).examId, d(req).exclusionId)),

  fines: async (req, res) => ok(res, 'Exam fines', await fines.listFines(campus(req), d(req).examId, d(req))),
  addFines: async (req, res) => ok(res, 'Fine recorded', await fines.addFines(campus(req), d(req).examId, req.user.id, d(req)), 201),
  fineAbsentees: async (req, res) => ok(res, 'Absentees fined', await fines.fineAbsentees(campus(req), d(req).examId, req.user.id, d(req))),
  collectFine: async (req, res) => ok(res, 'Fine collected', { fine: await fines.collectFine(campus(req), d(req).fineId, d(req), req.user.id, await moneyActor(req)) }),
  waiveFine: async (req, res) => ok(res, 'Fine waived', { fine: await fines.waiveFine(campus(req), d(req).fineId, d(req).reason, req.user.id) }),
  setFineOnFeeCard: async (req, res) => ok(res, 'Fine updated', { fine: await fines.setOnFeeCard(campus(req), d(req).fineId, d(req).onFeeCard) }),
  removeFine: async (req, res) => ok(res, 'Fine removed', await fines.removeFine(campus(req), d(req).fineId)),

  plan: async (req, res) => ok(res, 'Sitting plan', await plan.getPlan(campus(req), d(req).examId, { day: d(req).day ?? null })),
  makePlan: async (req, res) => ok(res, 'Sitting plan made', await plan.generatePlan(campus(req), d(req).examId, d(req))),
  copyPlan: async (req, res) => ok(res, 'Sitting plan copied', await plan.copyPlan(campus(req), d(req).examId, d(req))),
  clearPlan: async (req, res) => ok(res, 'Sitting plan cleared', await plan.clearPlan(campus(req), d(req).examId, { day: d(req).day ?? null })),
  moveSeat: async (req, res) => ok(res, 'Seat changed', await plan.moveSeat(campus(req), d(req).examId, d(req).enrollmentId, d(req))),
  // step 42: duties (superintendent, deputy, hall supervisors) and the hall supervisor's page
  saveDuties: async (req, res) => ok(res, 'Duties saved', await duties.saveDuties(campus(req), d(req).examId, d(req), req.user.id)),
  hall: async (req, res) => ok(res, 'Exam hall', await duties.hallView(campus(req), d(req).examId, d(req).date || null, await hallActor(req))),
  saveHall: async (req, res) => ok(res, 'Sheet numbers saved', await duties.saveHall(campus(req), d(req).examId, await hallActor(req), d(req))),
  rooms: async (req, res) => ok(res, 'Rooms', await plan.listRooms(campus(req))),
  addRoom: async (req, res) => ok(res, 'Room added', { room: await plan.saveRoom(campus(req), d(req)) }, 201),
  updateRoom: async (req, res) => ok(res, 'Room saved', { room: await plan.saveRoom(campus(req), { ...d(req), id: d(req).roomId }) }),
  removeRoom: async (req, res) => ok(res, 'Room removed', await plan.deleteRoom(campus(req), d(req).roomId)),

  sectionProgress: async (req, res) => ok(res, 'Progress', await progress.sectionProgress(campus(req), await actorOf(req), d(req))),
  studentProgress: async (req, res) => ok(res, 'Progress', await progress.oneStudentProgress(campus(req), await actorOf(req), d(req).enrollmentId)),

  testOptions: async (req, res) => ok(res, 'Classes and subjects', await tests.options(campus(req), await actorOf(req))),
  tests: async (req, res) => ok(res, 'Class tests', await tests.listTests(campus(req), await actorOf(req), d(req))),
  createTest: async (req, res) => ok(res, 'Class test arranged', { test: await tests.createTest(campus(req), await actorOf(req), d(req)) }, 201),
  updateTest: async (req, res) => ok(res, 'Class test saved', { test: await tests.updateTest(campus(req), await actorOf(req), d(req).testId, d(req)) }),
  cancelTest: async (req, res) => ok(res, 'Class test cancelled', { test: await tests.cancelTest(campus(req), await actorOf(req), d(req).testId, d(req).reason) }),
  deleteTest: async (req, res) => ok(res, 'Class test deleted', await tests.deleteTest(campus(req), await actorOf(req), d(req).testId)),
  testMarks: async (req, res) => ok(res, 'Marks', await tests.getMarks(campus(req), await actorOf(req), d(req).testId)),
  saveTestMarks: async (req, res) => ok(res, 'Marks saved', await tests.saveMarks(campus(req), await actorOf(req), d(req).testId, d(req).records)),

  makers: async (req, res) => ok(res, 'Paper makers', await makers.listMakers(campus(req))),
  addMakers: async (req, res) => ok(res, 'Paper making opened', await makers.addMakers(campus(req), req.user.id, d(req)), 201),
  removeMaker: async (req, res) => ok(res, 'Paper making closed', await makers.removeMaker(campus(req), d(req).makerId)),
  myPaperMaking: async (req, res) => {
    const actor = await actorOf(req);
    if (actor.manageContent) return ok(res, 'Paper making', { allowed: true, office: true, allExams: true, examIds: [] });
    ok(res, 'Paper making', { ...(await makers.myAccess(campus(req), actor.staffId)), office: false });
  },
};
