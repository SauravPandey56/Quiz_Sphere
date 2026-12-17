import mongoose from 'mongoose';

// Shared (multi-instance) counter of failed logins. Admin keys:
// "admin-ip:<ip>" / "admin-email:<email>"; candidate/examiner keys (Phase F):
// "login-acct-ip:<email>|<ip>" / "login-acct:<email>" / "login-ip:<ip>". Rows disappear
// after their window through the TTL index.
const loginThrottleSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  count: { type: Number, required: true, default: 0 },
  expiresAt: { type: Date, required: true }
});

loginThrottleSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('LoginThrottle', loginThrottleSchema);
