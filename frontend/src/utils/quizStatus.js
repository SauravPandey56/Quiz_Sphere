/**
 * Evaluates whether a quiz deployment is "Active" for candidate targeting
 * and examiner operational tracking.
 *
 * Properties available on frontend quiz objects (from mapToFrontendQuiz):
 * - isActive: boolean (quiz entity not deactivated/soft-deleted)
 * - isLive: boolean (currently within active exam window: startTime <= now <= endTime)
 * - isCompleted: boolean (exam has ended)
 * - state: 'ARCHIVED' | 'COMPLETED' | 'LIVE' | 'UPCOMING' | 'SCHEDULED' | 'APPROVED' | 'REVIEW' | 'DRAFT'
 * - status: 'DRAFT' | 'REVIEW' | 'APPROVED' (quiz question bank status)
 */
export const isQuizActive = (q) => {
  if (!q || typeof q !== 'object') return false;

  // If the quiz entity itself is explicitly disabled, it is not active
  if (q.isActive === false) return false;

  // Completed or archived exams are past lifecycle and no longer active
  if (q.isCompleted || q.state === 'COMPLETED' || q.state === 'ARCHIVED') return false;

  // Quizzes still in authoring (DRAFT) or awaiting approval (REVIEW) are not active
  if (q.state === 'DRAFT' || q.state === 'REVIEW') return false;
  if ((q.status === 'DRAFT' || q.status === 'REVIEW') && !q.isLive && !['LIVE', 'UPCOMING', 'SCHEDULED'].includes(q.state)) {
    return false;
  }

  // Active if currently LIVE, or in a scheduled/upcoming/approved delivery state
  return Boolean(
    q.isLive ||
    ['LIVE', 'UPCOMING', 'SCHEDULED', 'APPROVED'].includes(q.state)
  );
};

export const countActiveQuizzes = (quizzes) => {
  if (!Array.isArray(quizzes)) return 0;
  return quizzes.filter(isQuizActive).length;
};

/** Approval state of the question bank, as shown to examiners and admins. */
export const QUIZ_STATUS_META = {
  REVIEW: { label: 'In review', tone: 'warning' },
  APPROVED: { label: 'Approved', tone: 'success' },
  DRAFT: { label: 'Draft', tone: 'neutral' },
};

/** Exam phase for approved quizzes, from the server's `state` and pause flag. */
export const examPhase = (q) => {
  if (q.status !== 'APPROVED') return null;
  if (q.state === 'LIVE') return q.isPaused ? 'PAUSED' : 'LIVE';
  if (q.state === 'UPCOMING' || q.state === 'SCHEDULED') return q.isPaused ? 'PAUSED' : 'STARTING';
  if (q.state === 'COMPLETED') return 'COMPLETED';
  return q.startTime ? 'SCHEDULED' : 'UNSCHEDULED';
};

export const EXAM_PHASE_META = {
  LIVE: { label: 'Live', tone: 'success' },
  PAUSED: { label: 'Paused', tone: 'warning' },
  STARTING: { label: 'Starting soon', tone: 'accent' },
  SCHEDULED: { label: 'Scheduled', tone: 'accent' },
  UNSCHEDULED: { label: 'Not scheduled', tone: 'neutral' },
  COMPLETED: { label: 'Completed', tone: 'neutral' },
};
