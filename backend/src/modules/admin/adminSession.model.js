import mongoose from 'mongoose';

// Server-side record of each admin cookie session (new collection; no existing
// schema changes). A token is only accepted while its session row exists, is
// not revoked and has not expired, which makes logout and credential rotation
// effective immediately. Expired rows are removed by the TTL index.
const adminSessionSchema = new mongoose.Schema({
  jti: { type: String, required: true, unique: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  expiresAt: { type: Date, required: true },
  revokedAt: { type: Date, default: null },
  ip: { type: String, default: '' },
  userAgent: { type: String, default: '', maxlength: 300 }
}, { timestamps: { createdAt: true, updatedAt: false } });

adminSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('AdminSession', adminSessionSchema);
