const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const { Staff } = require('../../../models');
const { getMyActiveEnrollment } = require('../../me/services/myFees.service');
const s = require('../services/lecture.service');
const sy = require('../services/syllabus.service');

const campus = (req) => Number(req.params.campusId);
const ok = (res, message, payload, status = 200) => res.status(status).json(ApiResponse.success(message, payload));
const d = (req) => matchedData(req);
// multipart bodies: keep every field the client sent (checked again in the service)
const raw = (req) => ({ ...req.body, ...matchedData(req) });

// Who is acting: the staff record (teachers) and what CASL allows on CourseMaterial.
const actorOf = async (req) => {
  const staff = await Staff.findOne({ where: { user_id: req.user.id }, attributes: ['id'] });
  return {
    userId: req.user.id,
    staffId: staff?.id ?? null,
    manage: req.ability.can('manage', 'CourseMaterial'),
    read: req.ability.can('read', 'CourseMaterial'),
    teach: req.ability.can('teach', 'CourseMaterial'),
  };
};

module.exports = {
  // Lecture → Syllabus (yearly plan per class + subject)
  syllabusList: async (req, res) => ok(res, 'Syllabus', await sy.listPlans(campus(req), await actorOf(req), d(req))),
  syllabusGet: async (req, res) => ok(res, 'Syllabus', await sy.getPlan(campus(req), await actorOf(req), d(req).classGroupId, d(req).subjectId)),
  syllabusClass: async (req, res) => ok(res, 'Syllabus', await sy.classPlans(campus(req), await actorOf(req), d(req).classGroupId)),
  syllabusSave: async (req, res) => {
    const { classGroupId, subjectId, items, submit, approve } = d(req);
    const msg = approve ? 'Syllabus approved' : submit ? 'Syllabus submitted to the office' : 'Syllabus saved';
    ok(res, msg, await sy.savePlan(campus(req), await actorOf(req), classGroupId, subjectId, { items, submit, approve }));
  },
  syllabusApprove: async (req, res) => ok(res, 'Syllabus approved', await sy.approvePlan(campus(req), await actorOf(req), d(req).planId)),
  syllabusSendBack: async (req, res) => ok(res, 'Sent back to the teacher', await sy.sendBack(campus(req), await actorOf(req), d(req).planId, d(req).note)),
  syllabusDone: async (req, res) => ok(res, 'Saved', await sy.markDone(campus(req), await actorOf(req), d(req).itemId, d(req))),
  mySyllabus: async (req, res) => {
    const { enrollment, activeSession } = await getMyActiveEnrollment(req.user.id);
    ok(res, 'Syllabus', await sy.studentPlans(enrollment, activeSession.id));
  },
  options: async (req, res) => ok(res, 'Lecture options', await s.options(campus(req), await actorOf(req))),
  coverage: async (req, res) => ok(res, 'Course content coverage', await s.coverage(campus(req), await actorOf(req))),

  materials: async (req, res) => ok(res, 'Course content', await s.listMaterials(campus(req), await actorOf(req), d(req))),
  material: async (req, res) => ok(res, 'Course content', await s.getMaterial(campus(req), await actorOf(req), d(req).materialId)),
  createMaterial: async (req, res) => ok(res, 'Course content uploaded', await s.createMaterial(campus(req), await actorOf(req), raw(req), req.file), 201),
  updateMaterial: async (req, res) => ok(res, 'Course content saved', await s.updateMaterial(campus(req), await actorOf(req), Number(req.params.materialId), raw(req), req.file)),
  saveChapters: async (req, res) => ok(res, 'Chapters saved', await s.saveChapters(campus(req), await actorOf(req), d(req).materialId, d(req))),
  deleteMaterial: async (req, res) => ok(res, 'Course content deleted', await s.deleteMaterial(campus(req), await actorOf(req), d(req).materialId)),
  deleted: async (req, res) => ok(res, 'Recently deleted', await s.listDeleted(campus(req), await actorOf(req))),
  restoreMaterial: async (req, res) => ok(res, 'Course content restored', await s.restoreMaterial(campus(req), await actorOf(req), d(req).materialId)),
  purgeMaterial: async (req, res) => ok(res, 'Deleted permanently', await s.purgeMaterial(campus(req), await actorOf(req), d(req).materialId)),

  boards: async (req, res) => ok(res, 'Whiteboards', await s.listBoards(campus(req), await actorOf(req))),
  openBoard: async (req, res) => ok(res, 'Whiteboard', await s.openBoard(campus(req), await actorOf(req), d(req)), 201),
  board: async (req, res) => ok(res, 'Whiteboard', await s.getBoard(campus(req), await actorOf(req), d(req).boardId)),
  updateBoard: async (req, res) => ok(res, 'Whiteboard saved', await s.updateBoard(campus(req), await actorOf(req), d(req).boardId, d(req))),
  savePage: async (req, res) => ok(res, 'Saved', await s.savePage(campus(req), await actorOf(req), d(req).boardId, d(req).pageNo, d(req))),
  deletePage: async (req, res) => ok(res, 'Page removed', await s.deletePage(campus(req), await actorOf(req), d(req).boardId, d(req).pageNo)),
  deleteBoard: async (req, res) => ok(res, 'Whiteboard deleted', await s.deleteBoard(campus(req), await actorOf(req), d(req).boardId)),

  logs: async (req, res) => ok(res, 'Lectures', await s.listLogs(campus(req), await actorOf(req), d(req))),
  createLog: async (req, res) => ok(res, 'Lecture recorded', await s.createLog(campus(req), await actorOf(req), d(req)), 201),
  updateLog: async (req, res) => ok(res, 'Lecture saved', await s.updateLog(campus(req), await actorOf(req), d(req).logId, d(req))),
  deleteLog: async (req, res) => ok(res, 'Lecture record removed', await s.deleteLog(campus(req), await actorOf(req), d(req).logId)),

  // Students: identity = access control (class from their own active enrollment)
  myMaterials: async (req, res) => {
    const { enrollment, activeSession } = await getMyActiveEnrollment(req.user.id);
    ok(res, 'Course content', await s.studentMaterials(enrollment, activeSession.id, d(req)));
  },
  myMaterial: async (req, res) => {
    const { enrollment, activeSession } = await getMyActiveEnrollment(req.user.id);
    ok(res, 'Course content', await s.studentMaterial(enrollment, activeSession.id, d(req).materialId));
  },
};
