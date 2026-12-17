import mongoose from 'mongoose';

const questionSchema = new mongoose.Schema({
  quiz: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Quiz',
    required: true
  },
  text: {
    type: String,
    required: true
  },
  options: [{
    type: String,
    required: true
  }],
  correctAnswerEncrypted: {
    type: String, // Stored encrypted
    required: true
  },
  marks: {
    type: Number,
    default: 1
    // Used if quiz markDistributionType is 'individual'
  },
  negativeMarks: {
    type: Number,
    default: 0
  },
  // Optional display position within the quiz (Phase D ordering). Questions
  // without it (created before ordering existed, or appended since the last
  // reorder) are listed after ordered ones, oldest first. No backfill needed.
  order: {
    type: Number
  }
}, { timestamps: true });

// Phase F (B-1): every exam start, autosave, submit and builder load reads a
// quiz's questions with Question.find({ quiz }). Without this index each call
// scanned the whole collection. `order` matches the display order.
questionSchema.index({ quiz: 1, order: 1 }, { name: 'quiz_order' });

export default mongoose.model('Question', questionSchema);
