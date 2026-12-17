import mongoose from 'mongoose';

// Append-only audit trail for sensitive administrative changes. Nothing in the
// application updates or deletes these documents (there are no routes for it).
// New collection; no existing schema is changed.
export const AUDIT_ACTIONS = {
  ACADEMIC_DETAILS_CORRECTED: 'user.academic_details.corrected',
  LEGACY_QUIZ_STATUS_MIGRATED: 'quiz.status.legacy_migrated',
  USER_CREATED: 'user.created',
  USER_DELETED: 'user.deleted',
  USER_BLOCK_TOGGLED: 'user.block_toggled',
  QUIZ_APPROVED: 'quiz.approved',
  EXAM_FORCE_SUBMITTED: 'exam.force_submitted',
  ADMIN_LOGIN_SUCCEEDED: 'admin.login.succeeded',
  ADMIN_LOGIN_FAILED: 'admin.login.failed',
  ADMIN_LOGOUT: 'admin.logout',
  ADMIN_CREDENTIALS_SYNCED: 'admin.credentials.synced'
};

const changeSchema = new mongoose.Schema({
  field: { type: String, required: true },
  from: { type: mongoose.Schema.Types.Mixed, default: null },
  to: { type: mongoose.Schema.Types.Mixed, default: null }
}, { _id: false });

const auditLogSchema = new mongoose.Schema({
  action: { type: String, required: true, enum: Object.values(AUDIT_ACTIONS) },
  // null for system actions (e.g. a migration script run from the shell).
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  actorRole: { type: String, default: 'system' },
  targetType: { type: String, required: true, enum: ['User', 'Quiz', 'AdminLogin'] },
  // null only for failed admin logins whose email matches no admin.
  targetId: { type: mongoose.Schema.Types.ObjectId, default: null },
  changes: { type: [changeSchema], default: [] },
  reason: { type: String, trim: true, maxlength: 500 },
  // Request context for security events (IP, user agent). Never secrets.
  meta: { type: mongoose.Schema.Types.Mixed, default: undefined }
}, { timestamps: { createdAt: true, updatedAt: false } });

auditLogSchema.index({ targetType: 1, targetId: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });

const AuditLog = mongoose.model('AuditLog', auditLogSchema);

// Best-effort audit write for actions whose own change already happened: a
// failed audit write is logged (action name only) but never fails the request.
export const recordAudit = async (entry) => {
  // Without a live connection the write would only buffer and time out.
  if (mongoose.connection.readyState !== 1) {
    console.error(`Audit write skipped for ${entry?.action}: database not connected`);
    return;
  }
  try {
    await AuditLog.create(entry);
  } catch (error) {
    console.error(`Audit write failed for ${entry?.action}: ${error.message}`);
  }
};

export default AuditLog;
