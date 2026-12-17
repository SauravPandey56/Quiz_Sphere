// One-time migration of legacy quizzes whose `status` is missing, null or not a
// workflow value (quizzes saved before 2026-04-22). They become DRAFT, so they
// go through the normal submit-for-review → approval (E-06 validation) path.
//
// Safe by construction:
//  - dry run unless `apply` is true;
//  - uses the raw collection, so Mongoose's schema default ('DRAFT') cannot
//    hide a missing field;
//  - each update repeats the legacy filter, so it is idempotent and a quiz
//    that was fixed in the meantime is never overwritten;
//  - only `status` is written; every migrated quiz gets an audit entry.
import Quiz, { QUIZ_STATUSES } from './quiz.model.js';
import AuditLog, { AUDIT_ACTIONS } from '../audit/auditLog.model.js';

export const LEGACY_STATUS_FILTER = Object.freeze({ status: { $nin: QUIZ_STATUSES } });

export const migrateLegacyQuizStatuses = async ({ apply = false } = {}) => {
  const legacy = await Quiz.collection
    .find(LEGACY_STATUS_FILTER, { projection: { title: 1, status: 1, isActive: 1, createdAt: 1 } })
    .toArray();

  const quizzes = legacy.map((q) => ({
    _id: String(q._id),
    title: q.title,
    status: q.status === undefined ? '(missing)' : q.status,
    isActive: q.isActive,
    createdAt: q.createdAt || null
  }));

  if (!apply) {
    return { mode: 'dry-run', found: legacy.length, migrated: 0, skipped: 0, quizzes };
  }

  let migrated = 0;
  let skipped = 0;
  for (const quiz of legacy) {
    const result = await Quiz.collection.updateOne(
      { _id: quiz._id, ...LEGACY_STATUS_FILTER },
      { $set: { status: 'DRAFT' } }
    );
    if (result.modifiedCount !== 1) {
      skipped += 1; // fixed by someone else between the read and the write
      continue;
    }
    migrated += 1;
    await AuditLog.create({
      action: AUDIT_ACTIONS.LEGACY_QUIZ_STATUS_MIGRATED,
      actor: null,
      actorRole: 'system',
      targetType: 'Quiz',
      targetId: quiz._id,
      changes: [{ field: 'status', from: quiz.status === undefined ? null : quiz.status, to: 'DRAFT' }],
      reason: 'One-time legacy quiz status migration'
    });
  }

  return { mode: 'apply', found: legacy.length, migrated, skipped, quizzes };
};
