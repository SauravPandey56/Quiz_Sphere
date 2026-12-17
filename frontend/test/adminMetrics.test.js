// Admin panel redesign: the chart/summary helpers must only ever reflect real
// data (no placeholder series) and handle negative marking and missing fields.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  courseDistribution, dailySeries, matchesQuery, paginate, performanceSummary, quizComparison,
  recentActivity, scoreHistogram, scorePercent, toLocalInputValue,
} from '../src/features/admin/utils/adminMetrics.js';

const NOW = new Date(2026, 11, 16, 12, 0, 0); // 16 Dec 2026, local time
const daysAgo = (n, hour = 10) => new Date(2026, 11, 16 - n, hour, 0, 0).toISOString();
const session = (id, score, total, end, quizId = 'q1', candidate = 'c1') => ({
  _id: id, score, endTime: end, quizId, candidate: { _id: candidate, name: `Cand ${candidate}` }, quiz: { _id: quizId, title: `Quiz ${quizId}`, totalMarks: total },
});

describe('adminMetrics: no invented data', () => {
  it('returns empty structures for empty input (no "Attempt 1" / "Empty" placeholders)', () => {
    assert.equal(dailySeries([], 7, NOW).every((d) => d.attempts === 0 && d.avgPct === null), true);
    assert.deepEqual(courseDistribution([], []), { total: 0, slices: [] });
    assert.equal(scoreHistogram([]).scored, 0);
    assert.deepEqual(quizComparison([]), []);
    assert.deepEqual(recentActivity([], []), []);
    assert.deepEqual(performanceSummary([]), { attempts: 0, candidates: 0, quizzes: 0, avgPct: null, bestPct: null });
  });

  it('only counts courses that actually have quizzes', () => {
    const courses = [{ _id: 'a', name: 'Algebra' }, { _id: 'b', name: 'Biology' }];
    const { slices, total } = courseDistribution([{ course: 'a' }, { course: { _id: 'a' } }], courses);
    assert.equal(total, 2);
    assert.deepEqual(slices.map((s) => [s.name, s.value]), [['Algebra', 2]]);
  });
});

describe('adminMetrics: calculations', () => {
  it('scorePercent handles negative marking and unknown totals', () => {
    assert.equal(scorePercent(session('s', 5, 10)), 50);
    assert.equal(scorePercent(session('s', -2, 10)), -20);
    assert.equal(scorePercent(session('s', 5, 0)), null);
    assert.equal(scorePercent({ score: 3 }), null);
  });

  it('dailySeries buckets by local day, oldest first, with gaps as null', () => {
    const rows = dailySeries([session('a', 5, 10, daysAgo(0)), session('b', 10, 10, daysAgo(0)), session('c', 2, 10, daysAgo(2)), session('old', 9, 10, daysAgo(30))], 3, NOW);
    assert.equal(rows.length, 3);
    assert.deepEqual(rows.map((r) => r.attempts), [1, 0, 2]);
    assert.deepEqual(rows.map((r) => r.avgPct), [20, null, 75]);
  });

  it('courseDistribution folds the tail into "Other" and keeps shares summing to 1', () => {
    const courses = 'abcdefg'.split('').map((id) => ({ _id: id, name: id.toUpperCase() }));
    const quizzes = 'aaaabbbccdefg'.split('').map((c) => ({ course: c }));
    const { slices, total } = courseDistribution(quizzes, courses, 5);
    assert.equal(total, 13);
    assert.equal(slices.length, 5);
    assert.equal(slices[4].isOther, true);
    assert.equal(slices[4].value, 13 - 4 - 3 - 2 - 1);
    assert.ok(Math.abs(slices.reduce((s, x) => s + x.share, 0) - 1) < 1e-9);
  });

  it('scoreHistogram adds a "Below 0%" band only when needed and puts 100% in the top band', () => {
    const plain = scoreHistogram([session('a', 10, 10), session('b', 0, 10)]);
    assert.equal(plain.rows.length, 10);
    assert.equal(plain.rows[9].count, 1);
    assert.equal(plain.rows[0].count, 1);
    const neg = scoreHistogram([session('a', -1, 10)]);
    assert.equal(neg.rows[0].label, 'Below 0%');
    assert.equal(neg.rows[0].count, 1);
  });

  it('quizComparison and performanceSummary aggregate per quiz and per candidate', () => {
    const list = [session('1', 5, 10, daysAgo(1), 'q1', 'c1'), session('2', 10, 10, daysAgo(1), 'q1', 'c2'), session('3', 2, 4, daysAgo(1), 'q2', 'c1')];
    const cmp = quizComparison(list);
    assert.deepEqual(cmp.map((r) => [r.id, r.attempts, r.avgPct]), [['q1', 2, 75], ['q2', 1, 50]]);
    assert.deepEqual(performanceSummary(list), { attempts: 3, candidates: 2, quizzes: 2, avgPct: 66.7, bestPct: 100 });
  });

  it('recentActivity merges submissions and feedback newest first', () => {
    const items = recentActivity([session('s1', 1, 2, daysAgo(2))], [{ _id: 'f1', name: 'Asha', subject: 'Hi', createdAt: daysAgo(1), isRead: false }]);
    assert.deepEqual(items.map((i) => [i.kind, i.unread ?? null]), [['feedback', true], ['submission', null]]);
  });
});

describe('adminMetrics: UI helpers', () => {
  it('toLocalInputValue formats in local time for datetime-local inputs', () => {
    assert.equal(toLocalInputValue(new Date(2026, 0, 5, 9, 7)), '2026-01-05T09:07');
    assert.equal(toLocalInputValue(null), '');
    assert.equal(toLocalInputValue('not a date'), '');
  });

  it('matchesQuery is case-insensitive across fields and ignores empty queries', () => {
    assert.equal(matchesQuery('', 'x'), true);
    assert.equal(matchesQuery('ALG', null, 'Algebra'), true);
    assert.equal(matchesQuery('zzz', 'Algebra', undefined), false);
  });

  it('paginate clamps the page into range', () => {
    const rows = Array.from({ length: 23 }, (_, i) => i);
    assert.deepEqual(paginate(rows, 3, 10), { rows: [20, 21, 22], page: 3, pageCount: 3, total: 23 });
    assert.equal(paginate(rows, 99, 10).page, 3);
    assert.equal(paginate([], 1, 10).pageCount, 1);
  });
});
