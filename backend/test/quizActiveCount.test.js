import test from 'node:test';
import assert from 'node:assert/strict';

import { isQuizActive, countActiveQuizzes } from '../../frontend/src/utils/quizStatus.js';

test('NEW-BUG-01: isQuizActive identifies LIVE exams as active', () => {
  const liveQuiz = {
    _id: 'q1',
    title: 'Operating Systems Midterm',
    isActive: true,
    isLive: true,
    state: 'LIVE',
    status: 'APPROVED'
  };
  assert.equal(isQuizActive(liveQuiz), true);
});

test('NEW-BUG-01: isQuizActive identifies UPCOMING and SCHEDULED exams as active (not only LIVE)', () => {
  const upcomingQuiz = {
    _id: 'q2',
    title: 'Data Structures Quiz',
    isActive: true,
    isLive: false,
    state: 'UPCOMING',
    status: 'APPROVED'
  };
  const scheduledQuiz = {
    _id: 'q3',
    title: 'Database Systems Final',
    isActive: true,
    isLive: false,
    state: 'SCHEDULED',
    status: 'APPROVED'
  };
  assert.equal(isQuizActive(upcomingQuiz), true);
  assert.equal(isQuizActive(scheduledQuiz), true);
});

test('NEW-BUG-01: isQuizActive identifies APPROVED exams as active', () => {
  const approvedQuiz = {
    _id: 'q4',
    title: 'Discrete Mathematics',
    isActive: true,
    isLive: false,
    state: 'APPROVED',
    status: 'APPROVED'
  };
  assert.equal(isQuizActive(approvedQuiz), true);
});

test('NEW-BUG-01: isQuizActive rejects DRAFT and REVIEW quizzes', () => {
  const draftQuiz = {
    _id: 'q5',
    title: 'Draft Quiz in Formulation',
    isActive: true,
    isLive: false,
    state: 'DRAFT',
    status: 'DRAFT'
  };
  const reviewQuiz = {
    _id: 'q6',
    title: 'Quiz Submitted for Admin Review',
    isActive: true,
    isLive: false,
    state: 'REVIEW',
    status: 'REVIEW'
  };
  assert.equal(isQuizActive(draftQuiz), false);
  assert.equal(isQuizActive(reviewQuiz), false);
});

test('NEW-BUG-01: isQuizActive rejects COMPLETED and ARCHIVED exams', () => {
  const completedQuiz = {
    _id: 'q7',
    title: 'Past Chemistry Quiz',
    isActive: true,
    isLive: false,
    isCompleted: true,
    state: 'COMPLETED',
    status: 'APPROVED'
  };
  const archivedQuiz = {
    _id: 'q8',
    title: 'Archived Physics Exam',
    isActive: true,
    isLive: false,
    state: 'ARCHIVED',
    status: 'APPROVED'
  };
  assert.equal(isQuizActive(completedQuiz), false);
  assert.equal(isQuizActive(archivedQuiz), false);
});

test('NEW-BUG-01: isQuizActive rejects deactivated quizzes (isActive: false)', () => {
  const deactivatedQuiz = {
    _id: 'q9',
    title: 'Deactivated Exam',
    isActive: false,
    isLive: true,
    state: 'LIVE',
    status: 'APPROVED'
  };
  assert.equal(isQuizActive(deactivatedQuiz), false);
});

test('NEW-BUG-01: isQuizActive safely handles null, undefined, and non-object inputs', () => {
  assert.equal(isQuizActive(null), false);
  assert.equal(isQuizActive(undefined), false);
  assert.equal(isQuizActive('invalid'), false);
  assert.equal(isQuizActive(123), false);
  assert.equal(isQuizActive({}), false);
});

test('NEW-BUG-01: countActiveQuizzes counts only active quizzes in mixed collection', () => {
  const mixedQuizzes = [
    { _id: '1', isActive: true, isLive: true, state: 'LIVE' },            // active
    { _id: '2', isActive: true, state: 'SCHEDULED' },                     // active
    { _id: '3', isActive: true, state: 'UPCOMING' },                      // active
    { _id: '4', isActive: true, state: 'APPROVED' },                      // active
    { _id: '5', isActive: true, state: 'DRAFT', status: 'DRAFT' },         // inactive
    { _id: '6', isActive: true, state: 'REVIEW', status: 'REVIEW' },       // inactive
    { _id: '7', isActive: true, isCompleted: true, state: 'COMPLETED' },   // inactive
    { _id: '8', isActive: true, state: 'ARCHIVED' },                      // inactive
    { _id: '9', isActive: false, state: 'SCHEDULED' },                    // inactive
  ];

  assert.equal(countActiveQuizzes(mixedQuizzes), 4);
  assert.equal(countActiveQuizzes([]), 0);
  assert.equal(countActiveQuizzes(null), 0);
});
