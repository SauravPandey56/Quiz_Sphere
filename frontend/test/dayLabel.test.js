import test from 'node:test';
import assert from 'node:assert/strict';
import { clockTime, dayLabel, shortWhen } from '../src/utils/dayLabel.js';

const now = new Date(2026, 11, 27, 9, 0);

test('days near today are named, others are dated', () => {
  assert.equal(dayLabel(new Date(2026, 11, 27, 23, 59), now), 'Today');
  assert.equal(dayLabel(new Date(2026, 11, 26, 23, 59), now), 'Yesterday');
  assert.equal(dayLabel(new Date(2026, 11, 28, 0, 1), now), 'Tomorrow');
  assert.doesNotMatch(dayLabel(new Date(2026, 11, 20), now), /2026/);
  assert.match(dayLabel(new Date(2025, 11, 20), now), /2025/);
});

test('shortWhen adds the day only when it is not today', () => {
  const later = new Date(2026, 11, 27, 20, 42);
  assert.equal(shortWhen(later, now), clockTime(later));
  assert.match(shortWhen(new Date(2026, 11, 28, 20, 42), now), /^Tomorrow, /);
});
