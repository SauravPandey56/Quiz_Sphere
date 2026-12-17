// Server-side exam deadline rules (E-03 / E-09). The browser timer and any
// client timestamps are never consulted: every decision uses the server clock.
//
// A session's deadline is the EARLIER of:
//   - session.startTime + deployment.duration (the candidate's own time limit;
//     admin "extend" raises deployment.duration, so it extends this too), and
//   - deployment.endTime (the exam window closing, including admin force-submit).
//
// Boundary behaviour, for a request the server receives at time t:
//   t <= deadline                       -> on time: autosave accepted; submit is
//                                          scored from the request, status 'submitted'.
//   deadline < t <= deadline + GRACE    -> network-latency grace (the client
//                                          auto-submits at 00:00): autosave accepted;
//                                          submit scored from the request, status
//                                          'auto_submitted'.
//   t > deadline + GRACE                -> late: autosave rejected; submit IGNORES the
//                                          request body and scores the last snapshot
//                                          saved within the window, status
//                                          'auto_submitted', endTime = deadline.
//
// The grace only absorbs latency for the natural deadline. An exam the admin
// force-submitted (deployment COMPLETED/ARCHIVED) is a hard stop: no grace.
export const SUBMISSION_GRACE_MS = 5000;

const isHardStopped = (deployment) => ['COMPLETED', 'ARCHIVED'].includes(deployment.status);

export const getSessionDeadline = (session, deployment) => {
  const startedAt = new Date(session.startTime).getTime();
  const durationMs = Number(deployment.duration) * 60 * 1000;
  const candidates = [];
  if (Number.isFinite(startedAt) && Number.isFinite(durationMs)) candidates.push(startedAt + durationMs);
  if (deployment.endTime) {
    const windowEnd = new Date(deployment.endTime).getTime();
    if (Number.isFinite(windowEnd)) candidates.push(windowEnd);
  }
  return candidates.length ? Math.min(...candidates) : null;
};

// True once the server-side deadline has passed (no grace applied).
export const isPastDeadline = (session, deployment, now = Date.now()) => {
  const deadline = getSessionDeadline(session, deployment);
  return deadline !== null && now > deadline;
};

// True once even the latency grace has passed: answers can no longer change.
export const isPastSubmissionWindow = (session, deployment, now = Date.now()) => {
  const deadline = getSessionDeadline(session, deployment);
  return deadline !== null && now > deadline + (isHardStopped(deployment) ? 0 : SUBMISSION_GRACE_MS);
};
