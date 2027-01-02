// When is a teacher in two places at once? The ONE rule of the timetable (single cell, swap, undo,
// copy to a new session). A teacher may be in one class per period, except:
//   - PT / DRILL (one teacher runs it for several classes together);
//   - teachers allowed in several classes at once (staff Employment tab; checked by the caller);
//   - the two halves of split periods (primary in one class, alternate in another);
//   - the same class of two sessions that run together (twinClasses.js): one room, one lesson.
const CONCURRENT_EXEMPT_LABELS = ['PT', 'DRILL'];

const isConcurrentExemptLabel = (label) =>
  !!label && CONCURRENT_EXEMPT_LABELS.includes(label.trim().toUpperCase());

// A lesson is "split" only when two DIFFERENT teachers are set: then each has one half of the
// period. One teacher alone (or the same one twice) has the whole period.
const isSplitSlot = (staffId1, staffId2) =>
  staffId1 != null && staffId2 != null && staffId1 !== staffId2;

// 'primary' | 'alternate' | 'full' | null (not in this lesson)
const roleOf = (content, staffId) => {
  const split = isSplitSlot(content?.staff_id_1, content?.staff_id_2);
  if (content?.staff_id_1 === staffId) return split ? 'primary' : 'full';
  if (content?.staff_id_2 === staffId) return split ? 'alternate' : 'full';
  return null;
};

const complementary = (a, b) =>
  (a === 'primary' && b === 'alternate') || (a === 'alternate' && b === 'primary');

// Where a teacher is in one period. state: Map(position key -> { content, place }); twins: twinMap.
// -> [{ keys, role, place }], the same class of two sessions counted once.
const placesOf = (state, staffId, twins, { countDrill = false } = {}) => {
  const out = [];
  for (const [key, { content, place }] of state) {
    if (!content || (!countDrill && isConcurrentExemptLabel(content.label))) continue;
    const role = roleOf(content, staffId);
    if (!role) continue;
    const same = out.find((p) => p.keys.some((k) => twins.get(k)?.has(key)));
    if (!same) { out.push({ keys: [key], role, place }); continue; }
    same.keys.push(key);
    if (same.role !== role) same.role = 'full'; // a half in one session, the whole in the other
  }
  return out;
};

const isClash = (places) =>
  places.length > 1 && !(places.length === 2 && complementary(places[0].role, places[1].role));

module.exports = { isConcurrentExemptLabel, isSplitSlot, roleOf, complementary, placesOf, isClash };
