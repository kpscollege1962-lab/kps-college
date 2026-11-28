module.exports = (db) => {
  const {
    Campus, User, Staff, FeePayment,
    FinanceAccount, FinanceTransaction, ExpenseCategory, Expense,
    StaffSalaryStructure, StaffAdvance, PayrollRun, Payslip,
  } = db;

  Campus.hasMany(FinanceAccount, { foreignKey: 'campus_id', as: 'financeAccounts' });
  FinanceAccount.belongsTo(Campus, { foreignKey: 'campus_id', as: 'campus' });

  FinanceAccount.hasMany(FinanceTransaction, { foreignKey: 'account_id', as: 'transactions' });
  FinanceTransaction.belongsTo(FinanceAccount, { foreignKey: 'account_id', as: 'account' });
  FinanceTransaction.belongsTo(User, { foreignKey: 'created_by', as: 'createdByUser' });
  FinanceTransaction.belongsTo(User, { foreignKey: 'voided_by', as: 'voidedByUser' });

  FeePayment.belongsTo(FinanceAccount, { foreignKey: 'account_id', as: 'account' });

  Expense.belongsTo(ExpenseCategory, { foreignKey: 'category_id', as: 'category' });
  Expense.belongsTo(FinanceAccount, { foreignKey: 'account_id', as: 'account' });
  Expense.belongsTo(User, { foreignKey: 'created_by', as: 'createdByUser' });
  Expense.belongsTo(User, { foreignKey: 'approved_by', as: 'approvedByUser' });
  Expense.belongsTo(User, { foreignKey: 'closed_by', as: 'closedByUser' });

  StaffSalaryStructure.belongsTo(Staff, { foreignKey: 'staff_id', as: 'staff' });
  Staff.hasMany(StaffSalaryStructure, { foreignKey: 'staff_id', as: 'salaryStructures' });

  StaffAdvance.belongsTo(Staff, { foreignKey: 'staff_id', as: 'staff' });
  StaffAdvance.belongsTo(FinanceAccount, { foreignKey: 'account_id', as: 'account' });

  PayrollRun.hasMany(Payslip, { foreignKey: 'payroll_run_id', as: 'payslips' });
  Payslip.belongsTo(PayrollRun, { foreignKey: 'payroll_run_id', as: 'run' });
  Payslip.belongsTo(Staff, { foreignKey: 'staff_id', as: 'staff' });
  Payslip.belongsTo(StaffAdvance, { foreignKey: 'advance_id', as: 'advance' });
  PayrollRun.belongsTo(FinanceAccount, { foreignKey: 'account_id', as: 'account' });
  PayrollRun.belongsTo(User, { foreignKey: 'approved_by', as: 'approvedByUser' });
};
