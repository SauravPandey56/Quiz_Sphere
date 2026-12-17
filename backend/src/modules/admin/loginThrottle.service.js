import LoginThrottle from './loginThrottle.model.js';

// Returns the latest expiry among keys that reached their limit, or null.
export const findActiveBlock = async (limits, now = new Date()) => {
  const rows = await LoginThrottle.find({
    key: { $in: limits.map((l) => l.key) },
    expiresAt: { $gt: now }
  }).lean();
  let blockedUntil = null;
  for (const row of rows) {
    const limit = limits.find((l) => l.key === row.key);
    if (limit && row.count >= limit.max && (!blockedUntil || row.expiresAt > blockedUntil)) {
      blockedUntil = row.expiresAt;
    }
  }
  return blockedUntil;
};

// Atomically counts one failure for a key: increments inside the current
// window, or starts a new window when the previous one expired. Safe across
// processes because it is a single update on a unique key.
export const registerFailure = async (key, windowMs, now = new Date()) => {
  const freshExpiry = new Date(now.getTime() + windowMs);
  const update = [{
    $set: {
      count: { $cond: [{ $gt: ['$expiresAt', now] }, { $add: ['$count', 1] }, 1] },
      expiresAt: { $cond: [{ $gt: ['$expiresAt', now] }, '$expiresAt', freshExpiry] }
    }
  }];
  try {
    await LoginThrottle.updateOne({ key }, update, { upsert: true, updatePipeline: true });
  } catch (error) {
    // Two first failures raced on the upsert; the row exists now.
    if (error?.code !== 11000) throw error;
    await LoginThrottle.updateOne({ key }, update, { updatePipeline: true });
  }
};

export const clearFailures = async (key) => {
  await LoginThrottle.deleteOne({ key });
};
