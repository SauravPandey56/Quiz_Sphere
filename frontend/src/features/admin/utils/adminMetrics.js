// Pure helpers that turn the admin API responses into chart and summary data.
// No invented values: empty inputs produce empty outputs, and the UI shows an
// empty state instead of a placeholder series.

const DAY_MS = 24 * 60 * 60 * 1000;

const toDate = (value) => {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** When an attempt finished (falls back to the last known timestamp). */
export const attemptDate = (session) =>
  toDate(session?.endTime) || toDate(session?.updatedAt) || toDate(session?.startTime) || toDate(session?.createdAt);

/** Score as a percentage of the quiz's total marks, or null when unknown. */
export const scorePercent = (session) => {
  const total = Number(session?.quiz?.totalMarks);
  const score = Number(session?.score);
  if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(score)) return null;
  return (score / total) * 100;
};

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * One row per calendar day (local time) for the last `days` days, oldest first:
 * { key, date, label, attempts, avgPct } — avgPct is null on days without a
 * scorable attempt so the chart shows a gap rather than a fake zero.
 */
export const dailySeries = (performance, days = 14, now = new Date()) => {
  const today = startOfDay(now);
  const rows = [];
  const index = new Map();
  for (let i = days - 1; i >= 0; i -= 1) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const row = {
      key: dayKey(date),
      date,
      label: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      attempts: 0,
      scored: 0,
      pctSum: 0,
      avgPct: null,
    };
    rows.push(row);
    index.set(row.key, row);
  }
  const from = rows[0].date.getTime();
  const to = today.getTime() + DAY_MS;
  for (const session of performance || []) {
    const d = attemptDate(session);
    if (!d || d.getTime() < from || d.getTime() >= to) continue;
    const row = index.get(dayKey(d));
    if (!row) continue;
    row.attempts += 1;
    const pct = scorePercent(session);
    if (pct !== null) { row.scored += 1; row.pctSum += pct; }
  }
  return rows.map(({ scored, pctSum, ...row }) => ({
    ...row,
    avgPct: scored > 0 ? Math.round((pctSum / scored) * 10) / 10 : null,
  }));
};

const courseIdOf = (quiz) => {
  const c = quiz?.course;
  if (!c) return null;
  return typeof c === 'object' ? String(c._id ?? '') || null : String(c);
};

/**
 * Quizzes per course, largest first. Courses with no quizzes are left out;
 * beyond `maxSlices` the rest fold into a single "Other" slice.
 * Returns { slices: [{ id, name, value, share }], total }.
 */
export const courseDistribution = (quizzes, courses, maxSlices = 5) => {
  const names = new Map((courses || []).map((c) => [String(c._id), c.name]));
  const counts = new Map();
  for (const quiz of quizzes || []) {
    const id = courseIdOf(quiz);
    const key = id || 'unassigned';
    if (!counts.has(key)) {
      const name = (id && names.get(id)) || (typeof quiz.course === 'object' && quiz.course?.name) || (id ? 'Deleted course' : 'No course');
      counts.set(key, { id: key, name, value: 0 });
    }
    counts.get(key).value += 1;
  }
  const sorted = [...counts.values()].sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
  const total = sorted.reduce((sum, s) => sum + s.value, 0);
  let slices = sorted;
  if (sorted.length > maxSlices) {
    const head = sorted.slice(0, maxSlices - 1);
    const rest = sorted.slice(maxSlices - 1);
    slices = [...head, { id: 'other', name: `Other (${rest.length} courses)`, value: rest.reduce((s, r) => s + r.value, 0), isOther: true }];
  }
  return {
    total,
    slices: slices.map((s) => ({ ...s, share: total ? s.value / total : 0 })),
  };
};

/**
 * Score distribution in 10-point bands (0–10 … 90–100). Scores below zero
 * (negative marking) get their own "Below 0%" band only when present.
 */
export const scoreHistogram = (performance) => {
  const bands = Array.from({ length: 10 }, (_, i) => ({ key: `b${i}`, label: `${i * 10}–${i * 10 + 10}%`, tick: `${i * 10}–${i * 10 + 10}`, from: i * 10, count: 0 }));
  let below = 0;
  let scored = 0;
  for (const session of performance || []) {
    const pct = scorePercent(session);
    if (pct === null) continue;
    scored += 1;
    if (pct < 0) { below += 1; continue; }
    const i = Math.min(9, Math.floor(pct / 10));
    bands[i].count += 1;
  }
  const rows = below > 0 ? [{ key: 'neg', label: 'Below 0%', tick: '<0', from: -1, count: below }, ...bands] : bands;
  return { rows, scored };
};

/** Per-quiz attempts and average score, most-attempted first. */
export const quizComparison = (performance, limit = 8) => {
  const byQuiz = new Map();
  for (const session of performance || []) {
    const id = String(session?.quizId || session?.quiz?._id || '');
    if (!id) continue;
    if (!byQuiz.has(id)) {
      byQuiz.set(id, { id, title: session.quiz?.title || 'Untitled quiz', course: session.quiz?.course?.name || '', attempts: 0, scored: 0, pctSum: 0 });
    }
    const row = byQuiz.get(id);
    row.attempts += 1;
    const pct = scorePercent(session);
    if (pct !== null) { row.scored += 1; row.pctSum += pct; }
  }
  return [...byQuiz.values()]
    .sort((a, b) => b.attempts - a.attempts || a.title.localeCompare(b.title))
    .slice(0, limit)
    .map(({ scored, pctSum, ...row }) => ({ ...row, avgPct: scored ? Math.round((pctSum / scored) * 10) / 10 : null }));
};

/** Headline numbers for the analytics section. */
export const performanceSummary = (performance) => {
  const list = performance || [];
  const candidates = new Set();
  const quizzes = new Set();
  let scored = 0;
  let pctSum = 0;
  let best = null;
  for (const session of list) {
    const cid = session?.candidate?._id || session?.candidate;
    if (cid) candidates.add(String(cid));
    const qid = session?.quizId || session?.quiz?._id;
    if (qid) quizzes.add(String(qid));
    const pct = scorePercent(session);
    if (pct !== null) {
      scored += 1;
      pctSum += pct;
      best = best === null ? pct : Math.max(best, pct);
    }
  }
  return {
    attempts: list.length,
    candidates: candidates.size,
    quizzes: quizzes.size,
    avgPct: scored ? Math.round((pctSum / scored) * 10) / 10 : null,
    bestPct: best === null ? null : Math.round(best * 10) / 10,
  };
};

/** Latest submissions and feedback messages, newest first. */
export const recentActivity = (performance, feedbacks, limit = 8) => {
  const items = [];
  for (const session of performance || []) {
    const at = attemptDate(session);
    if (!at) continue;
    items.push({
      id: `s-${session._id}`,
      kind: 'submission',
      at,
      title: session.candidate?.name || 'A candidate',
      detail: session.quiz?.title || 'a quiz',
      score: session.score,
      total: session.quiz?.totalMarks,
    });
  }
  for (const f of feedbacks || []) {
    const at = toDate(f.createdAt);
    if (!at) continue;
    items.push({ id: `f-${f._id}`, kind: 'feedback', at, title: f.name || 'Someone', detail: f.subject || 'No subject', unread: !f.isRead });
  }
  return items.sort((a, b) => b.at - a.at).slice(0, limit);
};

/** "5 min ago", "3 h ago", "2 d ago", then a date. */
export const relativeTime = (value, now = new Date()) => {
  const d = toDate(value);
  if (!d) return '—';
  const diff = now.getTime() - d.getTime();
  if (diff < 0) return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  const days = Math.floor(h / 24);
  if (days < 7) return `${days} d ago`;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
};

export const formatDateTime = (value) => {
  const d = toDate(value);
  if (!d) return '—';
  return d.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

/** Value for <input type="datetime-local"> in the browser's local time. */
export const toLocalInputValue = (value) => {
  const d = toDate(value);
  if (!d) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Share 0–1 as a label; tiny non-zero shares read '<1%' rather than '0%'. */
export const formatShare = (share) => {
  if (!share) return '0%';
  const pct = share * 100;
  return pct > 0 && pct < 1 ? '<1%' : `${Math.round(pct)}%`;
};

/** Case-insensitive match of `query` against any of the given fields. */
export const matchesQuery = (query, ...fields) => {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return true;
  return fields.some((f) => f !== undefined && f !== null && String(f).toLowerCase().includes(q));
};

/** Slice for client-side pagination; clamps `page` into range. */
export const paginate = (rows, page, pageSize) => {
  const total = rows.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), pageCount);
  return { rows: rows.slice((current - 1) * pageSize, current * pageSize), page: current, pageCount, total };
};
