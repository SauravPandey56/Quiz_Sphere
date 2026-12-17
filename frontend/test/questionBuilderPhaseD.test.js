import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BULK_FORMAT_EXAMPLE,
  MAX_BULK_IMPORT,
  parseBulkQuestions,
  removeEntriesFromText,
} from '../src/features/exam/utils/bulkQuestionImport.js';
import { moveItem, questionIdsInOrder } from '../src/features/exam/utils/questionOrder.js';
import {
  getUnsavedChangesMessage,
  resolveBlockedNavigation,
  UNSAVED_CHANGES_MESSAGE,
  UNSAVED_IMPORT_MESSAGE,
  UNSAVED_QUESTION_AND_IMPORT_MESSAGE,
} from '../src/features/exam/utils/unsavedChangesGuard.js';
import {
  MAX_QUESTION_TEXT_LENGTH,
  MAX_OPTION_TEXT_LENGTH,
} from '../src/features/exam/utils/questionValidation.js';

describe('Bulk import parser', () => {
  it('parses the documented example into valid payloads', () => {
    const { entries, validCount, invalidCount } = parseBulkQuestions(BULK_FORMAT_EXAMPLE, 'individual');
    assert.equal(validCount, 2);
    assert.equal(invalidCount, 0);
    assert.deepEqual(entries[0].payload, {
      text: 'Which planet is known as the Red Planet?',
      options: ['Venus', 'Mars', 'Jupiter', 'Saturn'],
      correctAnswer: 'Mars',
      marks: 2,
      negativeMarks: 0.5,
    });
    assert.equal(entries[1].payload.correctAnswer, '144');
    assert.equal(entries[1].payload.negativeMarks, 0);
  });

  it('accepts multi-line questions, lowercase letters, "A." style options and CRLF input', () => {
    const text = 'q: First line\nsecond line\r\na. One\r\nb. Two\r\nanswer: b\r\nmarks: 1';
    const { entries } = parseBulkQuestions(text, 'individual');
    assert.equal(entries[0].isValid, true);
    assert.equal(entries[0].payload.text, 'First line\nsecond line');
    assert.equal(entries[0].payload.correctAnswer, 'Two');
  });

  it('records the line range of each question', () => {
    const { entries } = parseBulkQuestions(`\n${BULK_FORMAT_EXAMPLE}`, 'individual');
    assert.equal(entries[0].startLine, 2);
    assert.equal(entries[0].endLine, 9);
    assert.equal(entries[1].startLine, 11);
  });

  it('flags each invalid question with its own errors and keeps the valid ones', () => {
    const text = [
      'Q: Valid one',
      'A) Yes',
      'B) No',
      'Answer: A',
      'Marks: 1',
      '',
      'Q: Missing answer',
      'A) Yes',
      'B) No',
      'Marks: 1',
      '',
      'Q: Answer out of range',
      'A) Yes',
      'B) No',
      'Answer: D',
      'Marks: 1',
      '',
      'Q: Only one option',
      'A) Yes',
      'Answer: A',
      'Marks: 1',
      '',
      'Q: Letters out of order',
      'A) Yes',
      'C) No',
      'Answer: A',
      'Marks: 1',
      '',
      'Q: Duplicate options',
      'A) Same',
      'B) Same',
      'Answer: A',
      'Marks: 1',
      '',
      'Q: Bad marks',
      'A) Yes',
      'B) No',
      'Answer: A',
      'Marks: lots',
      '',
      'Q: Negative too large',
      'A) Yes',
      'B) No',
      'Answer: A',
      'Marks: 1',
      'Negative: 2',
      '',
      'Q: No marks line on individual quiz',
      'A) Yes',
      'B) No',
      'Answer: A',
    ].join('\n');
    const { entries, validCount, invalidCount } = parseBulkQuestions(text, 'individual');
    assert.equal(entries.length, 9);
    assert.equal(validCount, 1);
    assert.equal(invalidCount, 8);
    assert.equal(entries[0].isValid, true);
    const firstError = (i) => entries[i].errors.join(' | ');
    assert.match(firstError(1), /Missing "Answer:"/);
    assert.match(firstError(2), /Answer D does not match/);
    assert.match(firstError(3), /at least two answer options/);
    assert.match(firstError(4), /expected option B\) but found C\)/);
    assert.match(firstError(5), /unique/);
    assert.match(firstError(6), /Marks must be a number/);
    assert.match(firstError(7), /Negative marks cannot be greater/);
    assert.match(firstError(8), /Missing "Marks:"/);
    entries.slice(1).forEach((e) => assert.equal(e.payload, null));
  });

  it('enforces the shared limits (6 options, 2000 / 500 characters)', () => {
    const seven = ['Q: Seven', ...'ABCDEFG'.split('').map((l) => `${l}) opt ${l}`), 'Answer: A'].join('\n');
    const longText = `Q: ${'x'.repeat(MAX_QUESTION_TEXT_LENGTH + 1)}\nA) a\nB) b\nAnswer: A`;
    const longOption = `Q: Long option\nA) ${'y'.repeat(MAX_OPTION_TEXT_LENGTH + 1)}\nB) b\nAnswer: B`;
    const { entries } = parseBulkQuestions([seven, longText, longOption].join('\n\n'), 'equal');
    assert.match(entries[0].errors.join(' '), /no more than 6/);
    assert.match(entries[1].errors.join(' '), /2000/);
    assert.match(entries[2].errors.join(' '), /500/);
    assert.equal(entries.filter((e) => e.isValid).length, 0);
  });

  it('uses 1 mark on equal-marks quizzes and notes an ignored Marks line', () => {
    const { entries } = parseBulkQuestions('Q: Eq\nA) a\nB) b\nAnswer: A\nMarks: 5', 'equal');
    assert.equal(entries[0].isValid, true);
    assert.equal(entries[0].payload.marks, 1);
    assert.equal(entries[0].marksIgnored, true);
  });

  it('never silently drops text before the first "Q:" line or unrecognised lines', () => {
    const { entries } = parseBulkQuestions('Some intro\nQ: Real\nA) a\nB) b\nAnswer: A\nHint: nope', 'equal');
    assert.equal(entries.length, 2);
    assert.equal(entries[0].isValid, false);
    assert.match(entries[0].errors[0], /before the first "Q:"/);
    assert.equal(entries[1].isValid, false);
    assert.match(entries[1].errors.join(' '), /Line 6: not recognised/);
  });

  it('returns nothing for empty input', () => {
    assert.deepEqual(parseBulkQuestions('   \n\n', 'equal'), { entries: [], validCount: 0, invalidCount: 0 });
    assert.equal(parseBulkQuestions(undefined).entries.length, 0);
  });

  it('removes imported questions from the text and keeps the invalid ones for correction', () => {
    const text = 'Q: Good\nA) a\nB) b\nAnswer: A\n\nQ: Bad\nA) a\nAnswer: A\n\nQ: Good 2\nA) c\nB) d\nAnswer: B';
    const parsed = parseBulkQuestions(text, 'equal');
    const valid = parsed.entries.filter((e) => e.isValid);
    assert.equal(valid.length, 2);
    const remaining = removeEntriesFromText(text, valid);
    assert.equal(remaining, 'Q: Bad\nA) a\nAnswer: A');
    // Re-parsing the remainder yields exactly the invalid entry, so a second
    // click cannot import the same questions again.
    const again = parseBulkQuestions(remaining, 'equal');
    assert.equal(again.validCount, 0);
    assert.equal(again.invalidCount, 1);
  });

  it('caps one import at the backend batch limit', () => {
    assert.equal(MAX_BULK_IMPORT, 100);
  });
});

describe('Question reordering helper', () => {
  const list = [{ _id: 'a' }, { _id: 'b' }, { _id: 'c' }, { _id: 'd' }];

  it('moves an item down and up without mutating the input', () => {
    assert.deepEqual(questionIdsInOrder(moveItem(list, 0, 2)), ['b', 'c', 'a', 'd']);
    assert.deepEqual(questionIdsInOrder(moveItem(list, 3, 0)), ['d', 'a', 'b', 'c']);
    assert.deepEqual(questionIdsInOrder(list), ['a', 'b', 'c', 'd']);
  });

  it('returns the same array for no-op or invalid moves so no request is sent', () => {
    assert.equal(moveItem(list, 1, 1), list);
    assert.equal(moveItem(list, -1, 2), list);
    assert.equal(moveItem(list, 0, 4), list);
    assert.equal(moveItem(list, 0.5, 1), list);
    assert.equal(moveItem(null, 0, 1), null);
  });
});

describe('Unsaved work messages', () => {
  it('picks the message for the kind of unsaved work', () => {
    assert.equal(getUnsavedChangesMessage({ questionDirty: true }), UNSAVED_CHANGES_MESSAGE);
    assert.equal(getUnsavedChangesMessage({ importPending: true }), UNSAVED_IMPORT_MESSAGE);
    assert.equal(
      getUnsavedChangesMessage({ questionDirty: true, importPending: true }),
      UNSAVED_QUESTION_AND_IMPORT_MESSAGE
    );
  });

  it('passes a custom message to the confirm while keeping the default', () => {
    const seen = [];
    const blocker = { state: 'blocked', proceed() {}, reset() {} };
    resolveBlockedNavigation(blocker, (m) => (seen.push(m), false));
    resolveBlockedNavigation(blocker, (m) => (seen.push(m), false), UNSAVED_IMPORT_MESSAGE);
    assert.deepEqual(seen, [UNSAVED_CHANGES_MESSAGE, UNSAVED_IMPORT_MESSAGE]);
  });
});
