// Seconds left on an attempt when it is loaded (E-03 / E-09).
// Prefers the server's deadline measured against the server's own clock, so a
// wrong device clock cannot shift the countdown. Falls back to the previous
// client-side calculation for responses without those fields.
export const computeRemainingSeconds = (attempt, quizDuration, now = Date.now()) => {
  const deadline = attempt?.deadline ? new Date(attempt.deadline).getTime() : NaN;
  const serverNow = attempt?.serverNow ? new Date(attempt.serverNow).getTime() : NaN;

  let remaining;
  if (Number.isFinite(deadline) && Number.isFinite(serverNow)) {
    remaining = Math.floor((deadline - serverNow) / 1000);
  } else {
    const startTime = new Date(attempt?.startTime || attempt?.createdAt).getTime();
    remaining = Math.floor((startTime + Number(quizDuration) * 60 * 1000 - now) / 1000);
  }
  return Number.isFinite(remaining) && remaining > 0 ? remaining : 0;
};
