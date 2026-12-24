module.exports = (db) => {
  const {
    Campus,
    AcademicSession,
    ClassGroup,
    Section,
    Enrollment,
    User,
    FeeHead,
    FeeStructure,
    FeeChallan,
    FeeChallanItem,
    FeePayment,
    CampusFeeSettings,
    StudentConcession,
  } = db;

  // ── FeeHead ───────────────────────────────────────────────────────────────
  Campus.hasMany(FeeHead, { foreignKey: 'campus_id', as: 'feeHeads' });
  FeeHead.belongsTo(Campus, { foreignKey: 'campus_id', as: 'campus' });

  FeeHead.hasMany(FeeStructure, { foreignKey: 'fee_head_id', as: 'feeStructures' });
  FeeHead.hasMany(FeeChallanItem, { foreignKey: 'fee_head_id', as: 'challanItems' });

  // ── FeeStructure ──────────────────────────────────────────────────────────
  Campus.hasMany(FeeStructure, { foreignKey: 'campus_id', as: 'feeStructures' });
  FeeStructure.belongsTo(Campus, { foreignKey: 'campus_id', as: 'campus' });

  AcademicSession.hasMany(FeeStructure, { foreignKey: 'session_id', as: 'feeStructures' });
  FeeStructure.belongsTo(AcademicSession, { foreignKey: 'session_id', as: 'session' });

  ClassGroup.hasMany(FeeStructure, { foreignKey: 'class_group_id', as: 'feeStructures' });
  FeeStructure.belongsTo(ClassGroup, { foreignKey: 'class_group_id', as: 'classGroup' });

  Section.hasMany(FeeStructure, { foreignKey: 'section_id', as: 'feeStructures' });
  FeeStructure.belongsTo(Section, { foreignKey: 'section_id', as: 'section' });

  FeeStructure.belongsTo(FeeHead, { foreignKey: 'fee_head_id', as: 'feeHead' });

  // ── FeeChallan ────────────────────────────────────────────────────────────
  Enrollment.hasMany(FeeChallan, { foreignKey: 'enrollment_id', as: 'feeChallans' });
  FeeChallan.belongsTo(Enrollment, { foreignKey: 'enrollment_id', as: 'enrollment' });

  Campus.hasMany(FeeChallan, { foreignKey: 'campus_id', as: 'feeChallans' });
  FeeChallan.belongsTo(Campus, { foreignKey: 'campus_id', as: 'campus' });

  AcademicSession.hasMany(FeeChallan, { foreignKey: 'session_id', as: 'feeChallans' });
  FeeChallan.belongsTo(AcademicSession, { foreignKey: 'session_id', as: 'session' });

  FeeChallan.hasMany(FeeChallanItem, { foreignKey: 'challan_id', as: 'items' });
  FeeChallanItem.belongsTo(FeeChallan, { foreignKey: 'challan_id', as: 'challan' });

  FeeChallan.hasMany(FeePayment, { foreignKey: 'challan_id', as: 'payments' });
  FeePayment.belongsTo(FeeChallan, { foreignKey: 'challan_id', as: 'challan' });

  // ── FeeChallanItem ────────────────────────────────────────────────────────
  FeeChallanItem.belongsTo(FeeHead, { foreignKey: 'fee_head_id', as: 'feeHead' });

  // ── FeePayment ────────────────────────────────────────────────────────────
  User.hasMany(FeePayment, { foreignKey: 'received_by', as: 'receivedFeePayments' });
  FeePayment.belongsTo(User, { foreignKey: 'received_by', as: 'receivedByUser' });

  FeePayment.belongsTo(User, { foreignKey: 'voided_by', as: 'voidedByUser' });

  // ── Carried-forward challans (arrears) ────────────────────────────────────
  FeeChallan.belongsTo(FeeChallan, { foreignKey: 'carried_to_challan_id', as: 'carriedTo' });

  // ── Campus fee settings ───────────────────────────────────────────────────
  Campus.hasOne(CampusFeeSettings, { foreignKey: 'campus_id', as: 'feeSettings' });
  CampusFeeSettings.belongsTo(Campus, { foreignKey: 'campus_id', as: 'campus' });

  // ── Student concessions ───────────────────────────────────────────────────
  Enrollment.hasMany(StudentConcession, { foreignKey: 'enrollment_id', as: 'concessions' });
  StudentConcession.belongsTo(Enrollment, { foreignKey: 'enrollment_id', as: 'enrollment' });
  StudentConcession.belongsTo(FeeHead, { foreignKey: 'fee_head_id', as: 'feeHead' });
  StudentConcession.belongsTo(db.Student, { foreignKey: 'student_id', as: 'student' });
  StudentConcession.belongsTo(User, { foreignKey: 'approved_by_user_id', as: 'approvedBy' });

  // Opening balances (old dues)
  db.FeeOpeningBalance.belongsTo(db.Enrollment, { foreignKey: 'enrollment_id', as: 'enrollment' });
  db.FeeOpeningBalance.belongsTo(db.FeeChallan, { foreignKey: 'carried_challan_id', as: 'carriedChallan' });

  // Fee clearance (account closed for the SLC)
  db.FeeClearance.belongsTo(db.Student, { foreignKey: 'student_id', as: 'student' });
  db.FeeClearance.belongsTo(db.Enrollment, { foreignKey: 'enrollment_id', as: 'enrollment' });
  db.FeeClearance.belongsTo(db.Campus, { foreignKey: 'campus_id', as: 'campus' });
  db.FeeClearance.belongsTo(db.User, { foreignKey: 'closed_by', as: 'closedByUser' });
  db.FeeClearance.belongsTo(db.User, { foreignKey: 'reopened_by', as: 'reopenedByUser' });

  // Student fees (own amount per fee head)
  db.StudentFeeItem.belongsTo(db.Enrollment, { foreignKey: 'enrollment_id', as: 'enrollment' });
  db.StudentFeeItem.belongsTo(db.FeeHead, { foreignKey: 'fee_head_id', as: 'feeHead' });
};
