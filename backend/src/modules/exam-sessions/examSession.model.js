import mongoose from 'mongoose';

const responseSchema = new mongoose.Schema({
  question: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Question',
    required: true
  },
  selectedOption: {
    type: String,
    default: ''
  },
  isCorrect: {
    type: Boolean
  },
  marksAwarded: {
    type: Number,
    default: 0
  }
}, { _id: false });

const examSessionSchema = new mongoose.Schema({
  candidate: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  examDeployment: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ExamDeployment',
    required: true
  },
  startTime: {
    type: Date,
    required: true,
    default: Date.now
  },
  endTime: {
    type: Date
  },
  score: {
    type: Number,
    default: 0
  },
  status: {
    type: String,
    enum: ['not_started', 'in_progress', 'submitted', 'auto_submitted'],
    default: 'in_progress'
  },
  responses: [responseSchema],
  totalCorrect: { type: Number, default: 0 },
  totalIncorrect: { type: Number, default: 0 },
  totalNegativeMarks: { type: Number, default: 0 },
  // Monotonically-increasing client sequence counter used for concurrency control.
  // The PATCH /save endpoint rejects writes where clientSeq <= autoSaveSeq,
  // ensuring an older in-flight request can never overwrite a newer snapshot.
  autoSaveSeq: { type: Number, default: 0 }
}, { timestamps: true });

// NEW-DATA-01 — Partial unique index: at most ONE in-progress session per
// candidate per deployment at the database level.  Completed / submitted
// sessions are excluded so retakes (maxAttempts > 1) remain fully supported.
examSessionSchema.index(
  { candidate: 1, examDeployment: 1 },
  { unique: true, partialFilterExpression: { status: 'in_progress' } }
);

// Cleanup sweep (sweepStaleSessions): in-progress sessions by start time.
// Partial, so it only holds the few sessions currently in progress.
examSessionSchema.index(
  { startTime: 1, _id: 1 },
  { name: 'in_progress_by_start_time', partialFilterExpression: { status: 'in_progress' } }
);

// Phase F (B-2): non-partial lookups that previously scanned every session.
//  - candidate + deployment (+ status): the attempt-limit count and active
//    session checks at exam start; candidate prefix serves attempt history.
//  - deployment + status: active-session guards on question mutations,
//    examiner stats, leaderboard and analytics.
examSessionSchema.index(
  { candidate: 1, examDeployment: 1, status: 1 },
  { name: 'candidate_deployment_status' }
);
examSessionSchema.index(
  { examDeployment: 1, status: 1 },
  { name: 'deployment_status' }
);

export default mongoose.model('ExamSession', examSessionSchema);
