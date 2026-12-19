const { isGlobalUser } = require('./globalRole');

// Who is entering money (for the cash book rules in finance/services/ledger.service.js postTxn):
//   global      Super Admin / School Admin: may take money out of a bank account for all campuses
//   mayBackdate can 'backdate' FinanceTransaction (Campus Admin, admins): dates older than 3 days
const moneyActor = async (req) => ({
  userId: req.user.id,
  global: await isGlobalUser(req.user.id),
  mayBackdate: Boolean(req.ability?.can('backdate', 'FinanceTransaction')),
});

module.exports = { moneyActor };
