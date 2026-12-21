const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  return sequelize.define('Student', {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      primaryKey: true,
      autoIncrement: true,
    },
    user_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
      references: { model: 'users', key: 'id' },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
      comment: 'Null until student portal access is granted. Managed by a dedicated account-linking flow, not the student create/update endpoints.',
    },
    gr_no: {
      type: DataTypes.STRING(50),
      allowNull: false,
      comment: 'GR number, unique school-wide, assigned at registration, write-once',
    },
    full_name: {
      type: DataTypes.STRING(160),
      allowNull: false,
      // Reads "Mr. NAME" / "Miss NAME" automatically (utils/personTitle: model has `gender`).
      // Plain stored value: student.getDataValue('full_name'). father_name always reads "Mr. ...".
    },
    date_of_birth: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    // passport photo (white background), stored locally: /uploads/photos/<students|staff>/…
    photo_url: { type: DataTypes.STRING(500), allowNull: true },
    photo_public_id: { type: DataTypes.STRING(255), allowNull: true },
    gender: {
      type: DataTypes.ENUM('male', 'female'),
      allowNull: false,
    },
    b_form_no: {
      type: DataTypes.STRING(20),
      allowNull: true,
      comment: 'NADRA child registration certificate number (B-Form)',
    },
    religion: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    nationality: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    blood_group: {
      type: DataTypes.STRING(5),
      allowNull: true,
      comment: 'e.g. A+, B-, O+',
    },
    address: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    // contact emails (step 23): the student's own and the father's. Not the login account's email.
    email: {
      type: DataTypes.STRING(150),
      allowNull: true,
    },
    father_email: {
      type: DataTypes.STRING(150),
      allowNull: true,
    },
    // the student's own phone number (step 44); parents / guardians stay in student_contacts
    phone: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },
    admission_date: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    father_name: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    // Siblings for fees, set by the office by hand: students with the same code are one family;
    // '-' = never put in a family. NULL = found automatically (guardian / CNIC / parent phone).
    // Added by scripts/addStep11.js.
    fee_family_code: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    father_cnic: {
      type: DataTypes.STRING(15),
      allowNull: true,
      comment: 'Pakistani national identity card number of father',
    },
    father_occupation: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    domicile_district: {
      type: DataTypes.STRING(100),
      allowNull: true,
      comment: 'District of domicile, required for board exam registration',
    },
  }, {
    tableName: 'students',
    timestamps: true,
    paranoid: false,
    indexes: [
      { unique: true, fields: ['gr_no'], name: 'uq_gr_no' },
      { unique: true, fields: ['b_form_no'], name: 'uq_b_form_no' },
      { fields: ['user_id'], name: 'idx_student_user_id' },
    ],
  });
};
