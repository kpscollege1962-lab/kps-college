// Kinds of student requests, the documents that can be asked for, and the answers the office may
// give to each kind.
const REQUEST_TYPES = ['leave', 'complaint', 'document'];

const DOCUMENT_TYPES = {
  birth_certificate: 'Birth certificate (date of birth from the school record)',
  bonafide: 'Bonafide / surety certificate',
  character: 'Character certificate',
  duplicate_slc: 'Duplicate school leaving certificate (SLC)',
  other: 'Other document',
};

// the statuses the office may set, per kind (pending = not answered yet; cancelled = by the student)
const OFFICE_STATUSES = {
  leave: ['pending', 'approved', 'rejected'],
  complaint: ['pending', 'in_progress', 'resolved', 'rejected'],
  document: ['pending', 'in_progress', 'issued', 'rejected'],
};

const STATUS_LABEL = {
  pending: 'Pending', in_progress: 'In progress', approved: 'Approved', rejected: 'Rejected',
  resolved: 'Resolved', issued: 'Issued', cancelled: 'Cancelled',
};

module.exports = { REQUEST_TYPES, DOCUMENT_TYPES, OFFICE_STATUSES, STATUS_LABEL };
