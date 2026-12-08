const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const { listMyAssignments, listClassReport, createHomeworkBatch } = require('../services/homeworkWorkspace.service');
const { assertFormMaster } = require('../../teacher/utils/formMaster');
const { submissionCounts } = require('../services/homeworkSubmission.service');
const { HAND_IN_TYPES } = require('../utils/homeworkTypes');

const toInt = (value) => (value !== undefined && value !== null && value !== '' ? parseInt(value) : undefined);


const mineCtrl = async (req, res) => {
  const q = matchedData(req, { locations: ['query'] });
  const assignments = await listMyAssignments({
    campusId:     parseInt(req.params.campusId),
    userId:       req.user.id,
    sessionId:    parseInt(q.sessionId),
    assignedDate: q.assignedDate,
    dueDate:      q.dueDate,
    assignedFrom: q.assignedFrom,
    assignedTo:   q.assignedTo,
    classGroupId: toInt(q.classGroupId),
    sectionId:    toInt(q.sectionId),
    subjectId:    toInt(q.subjectId),
  });
  // Hand-in counts for homework and special assignment rows (the "Hand-ins" button on the boxes).
  const handedIn = (a) => HAND_IN_TYPES.includes(a.type);
  const counts = await submissionCounts(assignments.filter(handedIn).map((a) => a.id));
  for (const a of assignments) {
    if (handedIn(a)) a.setDataValue('handIns', counts.get(a.id) ?? { submitted: 0, checked: 0 });
  }
  res.json(ApiResponse.success('Assignments fetched', { assignments }));
};


// The proforma for one class: only its form master (Period 1 teacher) may read it.
const reportCtrl = async (req, res) => {
  const q = matchedData(req, { locations: ['query'] });
  const campusId     = parseInt(req.params.campusId);
  const classGroupId = parseInt(q.classGroupId);
  const sectionId    = parseInt(q.sectionId);
  await assertFormMaster(req.user.id, campusId, classGroupId, sectionId);
  const assignments = await listClassReport({
    campusId, sessionId: parseInt(q.sessionId), classGroupId, sectionId,
  });
  res.json(ApiResponse.success('Class report fetched', { assignments }));
};


const batchCtrl = async (req, res) => {
  const body = matchedData(req, { locations: ['body'] });
  const result = await createHomeworkBatch({
    campusId:     parseInt(req.params.campusId),
    userId:       req.user.id,
    sessionId:    parseInt(body.sessionId),
    assignedDate: body.assignedDate,
    dueDate:      body.dueDate,
    classwork:    body.classwork,
    homework:     body.homework,
    special:      body.special,
    targets: body.targets.map((t) => ({
      classGroupId: parseInt(t.classGroupId),
      sectionId:    parseInt(t.sectionId),
      subjectId:    parseInt(t.subjectId),
    })),
  });
  res.status(201).json(ApiResponse.success('Assignments posted', result));
};

module.exports = { mine: mineCtrl, report: reportCtrl, batch: batchCtrl };