import test from 'node:test';
import assert from 'node:assert/strict';
import { getCourseFieldState, normalizeCourses } from '../src/utils/academicOptions.js';

test('normalizeCourses keeps valid course records and filters malformed items', () => {
  const input = [
    { _id: 'c1', name: 'B.tech' },
    { _id: 'c2', name: 'MCA' },
    null,
    { _id: '', name: 'Missing id' },
    { _id: 'c3', name: '   ' },
    { name: 'No id at all' },
  ];
  assert.deepEqual(normalizeCourses(input), [
    { _id: 'c1', name: 'B.tech' },
    { _id: 'c2', name: 'MCA' },
  ]);
});

test('normalizeCourses returns empty array for non-array responses (e.g., HTML fallback)', () => {
  assert.deepEqual(normalizeCourses('<!doctype html>'), []);
  assert.deepEqual(normalizeCourses({ courses: [] }), []);
  assert.deepEqual(normalizeCourses(null), []);
  assert.deepEqual(normalizeCourses(undefined), []);
});

test('getCourseFieldState handles loading state', () => {
  const state = getCourseFieldState({ loading: true, error: '', courses: [], selectedCourse: '' });
  assert.equal(state.disabled, true);
  assert.equal(state.placeholder, 'Loading courses…');
  assert.equal(state.canRetry, false);
});

test('getCourseFieldState handles API failure with retry', () => {
  const state = getCourseFieldState({
    loading: false,
    error: 'Could not load courses.',
    courses: [],
    selectedCourse: '',
  });
  assert.equal(state.disabled, true);
  assert.equal(state.placeholder, 'Unable to load courses');
  assert.equal(state.message, 'Could not load courses.');
  assert.equal(state.canRetry, true);
});

test('getCourseFieldState handles empty course response gracefully', () => {
  const state = getCourseFieldState({ loading: false, error: '', courses: [], selectedCourse: '' });
  assert.equal(state.disabled, true);
  assert.equal(state.placeholder, 'No courses available');
  assert.equal(state.canRetry, true);
  assert.match(state.message, /No courses are available/i);
});

test('getCourseFieldState enables select when courses are loaded and tracks valid selection', () => {
  const courses = [{ _id: 'c1', name: 'B.tech' }, { _id: 'c2', name: 'MCA' }];
  const valid = getCourseFieldState({ loading: false, error: '', courses, selectedCourse: 'c1' });
  assert.equal(valid.disabled, false);
  assert.equal(valid.placeholder, 'Choose your course');
  assert.equal(valid.hasSelected, true);
  assert.equal(valid.canRetry, false);

  const invalid = getCourseFieldState({ loading: false, error: '', courses, selectedCourse: 'unknown' });
  assert.equal(invalid.disabled, false);
  assert.equal(invalid.hasSelected, false);
});
