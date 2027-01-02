const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const { actorOf } = require('../utils/examRules');
const exams = require('../services/exams.service');
const lists = require('../services/awardLists.service');
const results = require('../services/results.service');
const files = require('../services/paperFiles.service');
const mine = require('../services/myExams.service');

const campus = (req) => Number(req.params.campusId);
const data = (req) => matchedData(req);
const ok = (res, message, payload, status = 200) => res.status(status).json(ApiResponse.success(message, payload));

module.exports = {
  // exams
  list: async (req, res) => ok(res, 'Exams', { exams: await exams.listExams(campus(req), data(req).sessionId) }),
  get: async (req, res) => ok(res, 'Exam', { exam: await exams.getExam(campus(req), data(req).examId) }),
  create: async (req, res) => ok(res, 'Exam created', { exam: await exams.createExam(campus(req), req.user.id, data(req)) }, 201),
  update: async (req, res) => {
    const d = data(req);
    ok(res, 'Exam saved', { exam: await exams.updateExam(campus(req), d.examId, req.user.id, d) });
  },
  status: async (req, res) => {
    const d = data(req);
    ok(res, 'Exam status changed', { exam: await exams.setStatus(campus(req), d.examId, req.user.id, d.status, { force: d.force }) });
  },
  remove: async (req, res) => { await exams.deleteExam(campus(req), data(req).examId); ok(res, 'Exam deleted', {}); },
  completion: async (req, res) => {
    const exam = await require('../utils/examRules').findExam(campus(req), data(req).examId);
    ok(res, 'Award lists', { completion: await exams.awardListCompletion(exam) });
  },

  // date sheet

  saveClassPapers: async (req, res) => {
    const d = data(req);
    ok(res, 'Date sheet saved', {
      exam: await exams.saveClassPapers(campus(req), d.examId, d.classGroupId, d.papers, { markers: d.markers ?? [], requireMarkers: true, userId: req.user.id }),
    });
  },
  postponePaper: async (req, res) => {
    const d = data(req);
    const result = await require('../services/postpone.service').postponePaper({
      campusId: campus(req), examId: d.examId, paperId: d.paperId, date: d.date, startTime: d.startTime || null, reason: d.reason,
      tellStudents: d.tellStudents !== false, tellStaff: Boolean(d.tellStaff), bothCampuses: d.bothCampuses !== false, userId: req.user.id,
    });
    ok(res, 'Paper postponed', result);
  },
  copyPapers: async (req, res) => {
    const d = data(req);
    ok(res, 'Papers copied', await exams.copyClassPapers(campus(req), d.examId, d.fromClassGroupId, d.toClassGroupIds, { markers: d.markers ?? [], requireMarkers: true, userId: req.user.id }));
  },

  // roll numbers
  candidates: async (req, res) => {
    const d = data(req);
    ok(res, 'Candidates', await exams.listCandidates(campus(req), d.examId, d));
  },
  rollNumbers: async (req, res) => {
    const d = data(req);
    ok(res, 'Roll numbers given', await exams.generateRollNumbers(campus(req), d.examId, d));
  },
  setRoll: async (req, res) => {
    const d = data(req);
    ok(res, 'Roll number saved', await exams.setRollNumber(campus(req), d.examId, d.enrollmentId, d.rollNo));
  },

  // award lists
  progress: async (req, res) => ok(res, 'Award lists', await lists.awardListProgress(campus(req), data(req).examId, await actorOf(req))),
  myAwardLists: async (req, res) => ok(res, 'My award lists', await lists.myAwardLists(campus(req), await actorOf(req))),
  awardList: async (req, res) => {
    const d = data(req);
    ok(res, 'Award list', { list: await lists.getAwardList(campus(req), d.examId, d.paperId, d.sectionId, await actorOf(req)) });
  },
  saveAwardList: async (req, res) => {
    const d = data(req);
    const list = await lists.saveAwardList(campus(req), d.examId, d.paperId, d.sectionId, await actorOf(req), d);
    ok(res, d.submit ? 'Award list submitted' : 'Marks saved', { list });
  },
  weightage: async (req, res) => {
    const d = data(req);
    ok(res, 'Weightage saved', { paper: await lists.setPaperWeightage(campus(req), d.examId, d.paperId, await actorOf(req), d) });
  },
  unlock: async (req, res) => {
    const d = data(req);
    ok(res, 'Award list unlocked', { list: await lists.unlockAwardList(campus(req), d.examId, d.paperId, d.sectionId, await actorOf(req), d.reason) });
  },

  // results and reports
  results: async (req, res) => {
    const d = data(req);
    ok(res, 'Results', await results.getResults(campus(req), d.examId, d, await actorOf(req)));
  },
  remarks: async (req, res) => {
    const d = data(req);
    ok(res, 'Remarks saved', await results.saveRemarks(campus(req), d.examId, d, await actorOf(req)));
  },
  analysis: async (req, res) => {
    const d = data(req);
    ok(res, 'Analysis', await results.analysis(campus(req), d.examId, d, await actorOf(req)));
  },
  gazette: async (req, res) => ok(res, 'Gazette', await results.gazette(campus(req), data(req).examId, data(req))),
  uploadAnswerSheet: async (req, res) => {
    const d = data(req);
    ok(res, 'Answer sheet attached', await lists.uploadAnswerSheet(campus(req), d.examId, d.paperId, d.enrollmentId, await actorOf(req), req.file, d.serialNo || null));
  },
  setPaperSerial: async (req, res) => {
    const d = data(req);
    ok(res, d.serialNo ? 'Serial number saved' : 'Serial number taken back', await lists.setPaperSerial(campus(req), d.examId, d.paperId, d.enrollmentId, await actorOf(req), d.serialNo || null));
  },
  uploadExtraSheet: async (req, res) => {
    const d = data(req);
    ok(res, 'Extra sheet attached', await lists.uploadExtraSheet(campus(req), d.examId, d.paperId, d.enrollmentId, await actorOf(req), req.file));
  },
  removeExtraSheet: async (req, res) => {
    const d = data(req);
    ok(res, 'Extra sheet removed', await lists.removeExtraSheet(campus(req), d.examId, d.paperId, d.enrollmentId, await actorOf(req), d.index));
  },
  removeAnswerSheet: async (req, res) => {
    const d = data(req);
    ok(res, 'Answer sheet removed', await lists.removeAnswerSheet(campus(req), d.examId, d.paperId, d.enrollmentId, await actorOf(req)));
  },
  absentees: async (req, res) => ok(res, 'Absentees', await results.absentees(campus(req), data(req).examId, data(req))),

  // papers (files)
  files: async (req, res) => {
    const d = data(req);
    ok(res, 'Papers', await files.listPaperFiles(campus(req), d.examId, await actorOf(req), d));
  },
  upload: async (req, res) => {
    const d = data(req);
    ok(res, 'File uploaded', await files.uploadPaperFile(campus(req), d.examId, d.paperId, await actorOf(req), d, req.file), 201);
  },
  updateFile: async (req, res) => {
    const d = data(req);
    ok(res, 'File updated', await files.updatePaperFile(campus(req), d.examId, d.fileId, await actorOf(req), d));
  },
  deleteFile: async (req, res) => {
    const d = data(req);
    await files.deletePaperFile(campus(req), d.examId, d.fileId, await actorOf(req));
    ok(res, 'File deleted', {});
  },

  // student (/me/exams)
  myExams: async (req, res) => ok(res, 'My exams', await mine.listMyExams(req.user.id)),
  myProgress: async (req, res) => ok(res, 'My progress', await mine.myProgress(req.user.id)),
  myResult: async (req, res) => ok(res, 'My result', await mine.myResult(req.user.id, Number(req.params.examId))),
};
