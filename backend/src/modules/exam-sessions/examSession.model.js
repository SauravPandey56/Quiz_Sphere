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

export default mongoose.model('ExamSession', examSessionSchema);
