// Kinds of work (homeworks.type):
//   classwork  done in class on the assigned day (due date = assigned date)
//   homework   the day's homework
//   special    a special assignment (project, extra work) with its own assigned and due date;
//              several allowed, never counted as the day's classwork / homework
// Students hand in (upload) homework and special assignments.
const HAND_IN_TYPES = ['homework', 'special'];
const DAILY_TYPES = ['classwork', 'homework'];
const TYPE_LABEL = { classwork: 'Classwork', homework: 'Homework', special: 'Special assignment' };

module.exports = { HAND_IN_TYPES, DAILY_TYPES, TYPE_LABEL };
