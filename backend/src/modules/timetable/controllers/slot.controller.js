const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const { upsertSlot, clearSlot, swapSlots, setSlots } = require('../services/slot.service');

// ── PUT /campuses/:campusId/timetable/periods/:periodId/classes/:classGroupId/sections/:sectionId/slot ──

const upsertSlotCtrl = async (req, res) => {
  const { campusId, classGroupId, sectionId, periodId } = matchedData(req, { locations: ['params'] });

  // Body fields are read from req.body rather than matchedData because express-validator
  // strips null values from optional-nullable fields before they reach matchedData.
  // That silently drops the caller's intent to clear a FK field (set it to null).
  // Validation has already run on these fields; we just need to parse them safely.
  const { label, subjectId1, subjectId2, staffId1, staffId2 } = req.body;

  // Converts: undefined → undefined (not sent, keep existing), null → null (clear),
  //           string/number → parsed int (set new value).
  const parseId = (v) => v === undefined ? undefined : v !== null ? parseInt(v, 10) : null;

  const slot = await upsertSlot({
    campusId:     parseInt(campusId),
    classGroupId: parseInt(classGroupId),
    sectionId:    parseInt(sectionId),
    periodId:     parseInt(periodId),
    label:        label || null,
    subjectId1:   parseId(subjectId1),
    subjectId2:   parseId(subjectId2),
    staffId1:     parseId(staffId1),
    staffId2:     parseId(staffId2),
  });
  res.json(ApiResponse.success('Slot updated', { slot }));
};

// ── DELETE /campuses/:campusId/timetable/periods/:periodId/classes/:classGroupId/sections/:sectionId/slot ──

const clearSlotCtrl = async (req, res) => {
  const { campusId, classGroupId, sectionId, periodId } = matchedData(req, { locations: ['params'] });
  // slot: the row that remains when the class has a break set (break only), else null
  const slot = await clearSlot({
    campusId:     parseInt(campusId),
    classGroupId: parseInt(classGroupId),
    sectionId:    parseInt(sectionId),
    periodId:     parseInt(periodId),
  });
  res.json(ApiResponse.success('Slot cleared', { slot }));
};

// ── POST /campuses/:campusId/timetable/slots/swap ──────────────────────────────
const swapSlotsCtrl = async (req, res) => {
  const { campusId } = matchedData(req, { locations: ['params'] });
  const { slotA, slotB } = req.body;
  const result = await swapSlots({
    campusId: parseInt(campusId),
    slotA: {
      periodId:     parseInt(slotA.periodId),
      classGroupId: parseInt(slotA.classGroupId),
      sectionId:    parseInt(slotA.sectionId),
    },
    slotB: {
      periodId:     parseInt(slotB.periodId),
      classGroupId: parseInt(slotB.classGroupId),
      sectionId:    parseInt(slotB.sectionId),
    },
  });
  res.json(ApiResponse.success('Slots swapped', result));
};

// ── PUT /campuses/:campusId/timetable/slots/batch (Undo / Reset) ──────────────
const setSlotsCtrl = async (req, res) => {
  const { campusId } = matchedData(req, { locations: ['params'] });
  const toId = (v) => (v == null ? null : parseInt(v, 10));
  const cells = (req.body.cells ?? []).map((c) => ({
    periodId: parseInt(c.periodId, 10),
    classGroupId: parseInt(c.classGroupId, 10),
    sectionId: parseInt(c.sectionId, 10),
    content: c.content ? {
      label: c.content.label ?? null,
      subjectId1: toId(c.content.subjectId1), subjectId2: toId(c.content.subjectId2),
      staffId1: toId(c.content.staffId1), staffId2: toId(c.content.staffId2),
    } : null,
  }));
  const slots = await setSlots({ campusId: parseInt(campusId), cells });
  res.json(ApiResponse.success('Timetable updated', { slots }));
};

module.exports = {
  upsertSlot: upsertSlotCtrl,
  clearSlot:  clearSlotCtrl,
  swapSlots:  swapSlotsCtrl,
  setSlots:   setSlotsCtrl,
};
