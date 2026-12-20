// Class names read with a superscript ordinal EVERYWHERE, by default: "3ʳᵈ", "10ᵗʰ EAGLE"
// (the same idea as the Mr. / Miss name titles, utils/personTitle.js).
//
// Unicode superscript letters are used (not HTML), so the name looks right in every place a
// plain string goes: tables, dropdowns, prints, card designs, PDFs, toasts.
//
// It is automatic: installClassOrdinals(sequelize) runs before any model is defined and gives
// these columns a getter (adds the superscript) and a setter (stores the plain "3rd"):
//   - ClassGroup.name (define option  classOrdinal: ['name']; any model may list its own),
//   - any text column called class_name, previous_class, class_of_admission, or ending _class.
// Stored values stay plain, so searches, unique keys and old data are unchanged.
// The plain stored value: record.getDataValue('<field>'); `raw: true` queries return it too.

const SUP = { s: 'ˢ', t: 'ᵗ', n: 'ⁿ', d: 'ᵈ', r: 'ʳ', h: 'ʰ' };
const PLAIN = Object.fromEntries(Object.entries(SUP).map(([k, v]) => [v, k]));

const ORDINAL = /(\d+)(st|nd|rd|th)(?![A-Za-z])/gi;
const SUP_ORDINAL = /(\d+)([ˢᵗⁿᵈʳʰ]{2})/g;

// "3rd" -> "3ʳᵈ"; "10th Eagle" -> "10ᵗʰ Eagle"; anything else unchanged
const supOrdinal = (value) => (typeof value === 'string'
  ? value.replace(ORDINAL, (m, n, s) => n + [...s.toLowerCase()].map((c) => SUP[c]).join(''))
  : value);

// "3ʳᵈ" -> "3rd" (typed or pasted back by a form)
const plainOrdinal = (value) => (typeof value === 'string'
  ? value.replace(SUP_ORDINAL, (m, n, s) => n + [...s].map((c) => PLAIN[c]).join(''))
  : value);

const TEXT_FIELD = /^(class_name|previous_class|class_of_admission|[a-z_]+_class)$/;

const asObject = (attributes, field) => {
  const def = attributes[field];
  if (def && (typeof def !== 'object' || !('type' in def))) attributes[field] = { type: def };
  return attributes[field];
};
const isText = (def) => /STRING|TEXT|CHAR/i.test(String(def?.type?.key ?? def?.type ?? ''));

const installClassOrdinals = (sequelize) => {
  sequelize.addHook('beforeDefine', 'classOrdinals', (attributes, options) => {
    if (options.classOrdinal === false) return;
    const listed = Array.isArray(options.classOrdinal) ? options.classOrdinal : [];
    const fields = Object.keys(attributes).filter((f) => listed.includes(f) || TEXT_FIELD.test(f));
    for (const field of fields) {
      const def = asObject(attributes, field);
      if (!def || !isText(def)) continue;
      const get = def.get; const set = def.set;
      def.get = function getOrdinal() {
        return supOrdinal(get ? get.call(this) : this.getDataValue(field));
      };
      def.set = function setOrdinal(value) {
        if (set) set.call(this, plainOrdinal(value));
        else this.setDataValue(field, plainOrdinal(value));
      };
    }
  });
};

module.exports = { installClassOrdinals, supOrdinal, plainOrdinal };
