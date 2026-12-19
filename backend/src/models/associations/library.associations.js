// Library (step 30): titles, copies, loans to students / staff.
module.exports = ({ LibraryBook, LibraryCopy, LibraryLoan, Student, Staff, User }) => {
  LibraryBook.hasMany(LibraryCopy, { foreignKey: 'book_id', as: 'copies' });
  LibraryCopy.belongsTo(LibraryBook, { foreignKey: 'book_id', as: 'book' });
  LibraryCopy.hasMany(LibraryLoan, { foreignKey: 'copy_id', as: 'loans' });
  LibraryLoan.belongsTo(LibraryCopy, { foreignKey: 'copy_id', as: 'copy' });
  LibraryLoan.belongsTo(LibraryBook, { foreignKey: 'book_id', as: 'book' });
  LibraryLoan.belongsTo(Student, { foreignKey: 'student_id', as: 'student' });
  LibraryLoan.belongsTo(Staff, { foreignKey: 'staff_id', as: 'staff' });
  LibraryLoan.belongsTo(User, { foreignKey: 'issued_by', as: 'issuer' });
};
