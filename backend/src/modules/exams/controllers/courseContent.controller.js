const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const { actorOf } = require('../utils/examRules');
const s = require('../services/courseContent.service');

const campus = (req) => Number(req.params.campusId);
const ok = (res, message, payload, status = 200) => res.status(status).json(ApiResponse.success(message, payload));
const d = (req) => matchedData(req);
// multipart bodies: keep every field the client sent (validated loosely, checked in the service)
const raw = (req) => ({ ...req.body, ...matchedData(req) });

module.exports = {
  subjects: async (req, res) => ok(res, 'Subjects', await s.mySubjects(campus(req), await actorOf(req))),
  chapters: async (req, res) => ok(res, 'Chapters', await s.listChapters(campus(req), await actorOf(req), d(req))),
  addChapters: async (req, res) => ok(res, 'Chapters added', await s.addChapters(campus(req), await actorOf(req), d(req)), 201),
  updateChapter: async (req, res) => ok(res, 'Chapter saved', { chapter: await s.updateChapter(campus(req), await actorOf(req), d(req).chapterId, d(req)) }),
  deleteChapter: async (req, res) => ok(res, 'Chapter removed', await s.deleteChapter(campus(req), await actorOf(req), d(req).chapterId)),

  syllabi: async (req, res) => ok(res, 'Syllabus', await s.listSyllabi(campus(req), d(req).examId, await actorOf(req))),
  saveSyllabus: async (req, res) => {
    const v = d(req);
    ok(res, v.submit ? 'Syllabus submitted' : 'Syllabus saved', await s.saveSyllabus(campus(req), v.examId, v.paperId, await actorOf(req), v));
  },
  reviewSyllabus: async (req, res) => {
    const v = d(req);
    ok(res, v.approve ? 'Syllabus approved' : 'Sent back to the teacher', await s.reviewSyllabus(campus(req), v.examId, v.paperId, await actorOf(req), v));
  },

  questions: async (req, res) => ok(res, 'Questions', await s.listQuestions(campus(req), await actorOf(req), d(req))),
  createQuestion: async (req, res) => ok(res, 'Question added', { question: await s.createQuestion(campus(req), await actorOf(req), raw(req), req.file) }, 201),
  updateQuestion: async (req, res) => ok(res, 'Question saved', { question: await s.updateQuestion(campus(req), await actorOf(req), Number(req.params.questionId), raw(req), req.file) }),
  deleteQuestion: async (req, res) => ok(res, 'Question removed', await s.deleteQuestion(campus(req), await actorOf(req), d(req).questionId)),

  questionPapers: async (req, res) => ok(res, 'Question papers', await s.listQuestionPapers(campus(req), d(req).examId, await actorOf(req))),
  createQP: async (req, res) => {
    const v = d(req);
    ok(res, 'Question paper started', await s.createQuestionPaper(campus(req), v.examId, v.paperId, await actorOf(req), v), 201);
  },
  getQP: async (req, res) => ok(res, 'Question paper', await s.getQuestionPaper(campus(req), await actorOf(req), d(req).qpId)),
  saveQP: async (req, res) => ok(res, 'Question paper saved', await s.saveQuestionPaper(campus(req), await actorOf(req), d(req).qpId, d(req))),
  submitQP: async (req, res) => ok(res, 'Question paper submitted', await s.submitQuestionPaper(campus(req), await actorOf(req), d(req).qpId)),
  reviewQP: async (req, res) => {
    const v = d(req);
    ok(res, v.approve ? 'Question paper approved' : 'Sent back to the teacher', await s.reviewQuestionPaper(campus(req), await actorOf(req), v.qpId, v));
  },
  deleteQP: async (req, res) => { await s.deleteQuestionPaper(campus(req), await actorOf(req), d(req).qpId); ok(res, 'Question paper deleted', {}); },
  // answered on the question paper: which papers, and the printed copies with serial numbers (step 74)
  answerOnPaper: async (req, res) => {
    const v = d(req);
    const r = await s.setAnswerOnPaper(campus(req), v.examId, v.items);
    ok(res, r.changed ? 'Saved' : 'Nothing changed', r);
  },
  copies: async (req, res) => ok(res, 'Copies', await s.listCopies(campus(req), await actorOf(req), d(req).qpId)),
  makeCopies: async (req, res) => ok(res, 'Copies made', await s.addCopies(campus(req), await actorOf(req), d(req).qpId, d(req)), 201),
  reprintCopies: async (req, res) => ok(res, 'Copies', await s.printCopiesAgain(campus(req), await actorOf(req), d(req).qpId, d(req))),
  deleteCopies: async (req, res) => ok(res, 'Unused copies deleted', await s.deleteUnusedCopies(campus(req), await actorOf(req), d(req).qpId)),
  suggest: async (req, res) => ok(res, 'Suggestions', await s.suggestQuestions(campus(req), await actorOf(req), d(req).qpId, d(req))),
};
