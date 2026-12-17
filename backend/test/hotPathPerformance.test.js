// Phase F §19 fixes: JWT verify key built once, and the autosave question-id
// cache (refresh on unknown id, invalidation, expiry).
import test from 'node:test';
import assert from 'node:assert/strict';
import { KeyObject } from 'node:crypto';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { getHmacVerifyKey } from '../src/shared/utils/jwtVerifyKey.js';
import Question from '../src/modules/questions/question.model.js';
import {
  CACHE_TTL_MS,
  clearQuestionIdCache,
  getQuestionIdSet,
  invalidateQuestionIds
} from '../src/modules/exam-sessions/questionIdCache.js';

const SECRET = 'unit-test-secret-that-is-at-least-32-chars';

// ------------------------------------------------------------ JWT key

test('JWT key: one KeyObject per secret value, reused across calls', () => {
  const a = getHmacVerifyKey(SECRET);
  const b = getHmacVerifyKey(SECRET);
  assert.ok(a instanceof KeyObject);
  assert.equal(a.type, 'secret');
  assert.equal(a, b, 'same secret must reuse the same key object');
  assert.notEqual(getHmacVerifyKey(`${SECRET}-rotated`), a, 'a changed secret gets a new key');
});

test('JWT key: verification behaves exactly as with the string secret', () => {
  const token = jwt.sign({ id: 'u1' }, SECRET, { algorithm: 'HS256', expiresIn: '1h' });
  const opts = { algorithms: ['HS256'] };
  assert.equal(jwt.verify(token, getHmacVerifyKey(SECRET), opts).id, 'u1');
  assert.throws(() => jwt.verify(token, getHmacVerifyKey(`${SECRET}-wrong`), opts), /invalid signature/);

  const hs512 = jwt.sign({ id: 'u1' }, SECRET, { algorithm: 'HS512' });
  assert.throws(() => jwt.verify(hs512, getHmacVerifyKey(SECRET), opts), /invalid algorithm/, 'algorithm pin still applies');

  const unsigned = jwt.sign({ id: 'u1' }, null, { algorithm: 'none' });
  assert.throws(() => jwt.verify(unsigned, getHmacVerifyKey(SECRET), opts), 'alg "none" is still rejected');

  const expired = jwt.sign({ id: 'u1', exp: Math.floor(Date.now() / 1000) - 10 }, SECRET, { algorithm: 'HS256' });
  assert.throws(() => jwt.verify(expired, getHmacVerifyKey(SECRET), opts), /jwt expired/);
});

test('JWT key: missing or empty secrets pass through so jsonwebtoken reports them as before', () => {
  assert.equal(getHmacVerifyKey(undefined), undefined);
  assert.equal(getHmacVerifyKey(''), '');
  const token = jwt.sign({ id: 'u1' }, SECRET, { algorithm: 'HS256' });
  assert.throws(() => jwt.verify(token, getHmacVerifyKey(undefined), { algorithms: ['HS256'] }), /secret or public key must be provided/);
});

// ------------------------------------------------------------ question-id cache

const quizId = new mongoose.Types.ObjectId();
const q1 = new mongoose.Types.ObjectId();
const q2 = new mongoose.Types.ObjectId();
const q3 = new mongoose.Types.ObjectId();

const stubQuestions = (t, lists) => {
  const calls = [];
  const original = Question.find;
  let i = 0;
  Question.find = (filter) => {
    calls.push(filter);
    const ids = lists[Math.min(i, lists.length - 1)];
    i += 1;
    return { select: () => ({ lean: async () => ids.map((_id) => ({ _id })) }) };
  };
  t.after(() => { Question.find = original; clearQuestionIdCache(); });
  clearQuestionIdCache();
  return calls;
};

test('question-id cache: repeated autosaves for one quiz read the questions once', async (t) => {
  const calls = stubQuestions(t, [[q1, q2]]);
  for (let n = 0; n < 5; n += 1) {
    const ids = await getQuestionIdSet(quizId, [q1.toString()]);
    assert.ok(ids.has(q1.toString()) && ids.has(q2.toString()));
  }
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], { quiz: quizId });
});

test('question-id cache: an id missing from the cached set triggers one fresh read before rejecting', async (t) => {
  const calls = stubQuestions(t, [[q1, q2], [q1, q2, q3]]);
  await getQuestionIdSet(quizId, [q1.toString()]);
  const ids = await getQuestionIdSet(quizId, [q1.toString(), q3.toString()]);
  assert.equal(calls.length, 2, 'unknown id must cause a re-read');
  assert.ok(ids.has(q3.toString()), 'a question added after caching is accepted');

  // Still unknown after the fresh read: the caller rejects it (no endless re-reads).
  const outsider = new mongoose.Types.ObjectId().toString();
  const again = await getQuestionIdSet(quizId, [outsider]);
  assert.equal(again.has(outsider), false);
  assert.equal(calls.length, 3);
});

test('question-id cache: invalidation and expiry force a fresh read', async (t) => {
  const calls = stubQuestions(t, [[q1, q2], [q1], [q2]]);
  await getQuestionIdSet(quizId);
  invalidateQuestionIds(quizId);
  const afterDelete = await getQuestionIdSet(quizId);
  assert.equal(calls.length, 2);
  assert.equal(afterDelete.has(q2.toString()), false, 'a deleted question is no longer accepted after invalidation');

  const realNow = Date.now;
  t.after(() => { Date.now = realNow; });
  Date.now = () => realNow() + CACHE_TTL_MS + 1;
  await getQuestionIdSet(quizId);
  assert.equal(calls.length, 3, 'expired entry must be re-read');
});

test('question-id cache: quizzes are cached separately', async (t) => {
  const other = new mongoose.Types.ObjectId();
  const calls = stubQuestions(t, [[q1], [q2]]);
  const a = await getQuestionIdSet(quizId);
  const b = await getQuestionIdSet(other);
  assert.equal(calls.length, 2);
  assert.ok(a.has(q1.toString()) && !a.has(q2.toString()));
  assert.ok(b.has(q2.toString()) && !b.has(q1.toString()));
});
