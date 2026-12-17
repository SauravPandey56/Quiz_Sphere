import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createFormFromQuestion,
  createInitialQuestionForm,
  hasUnsavedQuestionChanges,
  syncCorrectOptionOnRemove,
  validateQuestionForm,
  MAX_QUESTION_TEXT_LENGTH,
  MAX_OPTION_TEXT_LENGTH,
} from '../src/features/exam/utils/questionValidation.js';

describe('Question Builder Phase B/C — Frontend Validation & State Helpers', () => {
  it('detects unsaved changes relative to clean or loaded baseline', () => {
    const clean = createInitialQuestionForm();
    assert.equal(hasUnsavedQuestionChanges(clean), false);

    assert.equal(hasUnsavedQuestionChanges({ ...clean, text: '   ' }), false);
    assert.equal(hasUnsavedQuestionChanges({ ...clean, text: 'Draft question' }), true);
    assert.equal(
      hasUnsavedQuestionChanges({ ...clean, options: ['', 'Option B', '', ''] }),
      true
    );
    assert.equal(hasUnsavedQuestionChanges({ ...clean, correctOptionIndex: 1 }), true);
    assert.equal(hasUnsavedQuestionChanges({ ...clean, marks: 5 }), true);
    assert.equal(hasUnsavedQuestionChanges({ ...clean, negativeMarks: 1 }), true);

    const loadedBaseline = createFormFromQuestion(
      { text: 'Saved?', options: ['Yes', 'No'], marks: 2, negativeMarks: 0 },
      'Yes'
    );
    assert.equal(hasUnsavedQuestionChanges({ ...loadedBaseline }, loadedBaseline), false);
    assert.equal(
      hasUnsavedQuestionChanges({ ...loadedBaseline, text: 'Edited?' }, loadedBaseline),
      true
    );
  });

  it('synchronizes correctOptionIndex when an option is removed', () => {
    assert.equal(syncCorrectOptionOnRemove(2, 0), 1);
    assert.equal(syncCorrectOptionOnRemove(1, 1), null);
    assert.equal(syncCorrectOptionOnRemove(0, 2), 0);
    assert.equal(syncCorrectOptionOnRemove(null, 1), null);
  });

  it('rejects empty question text, empty options, and duplicate options', () => {
    const emptyText = validateQuestionForm({
      text: '   ',
      options: ['A', 'B'],
      correctOptionIndex: 0,
      marks: 1,
      negativeMarks: 0,
    });
    assert.equal(emptyText.isValid, false);
    assert.match(emptyText.error, /enter your question/i);

    const emptyOpt = validateQuestionForm({
      text: 'Valid?',
      options: ['A', '   '],
      correctOptionIndex: 0,
      marks: 1,
      negativeMarks: 0,
    });
    assert.equal(emptyOpt.isValid, false);
    assert.match(emptyOpt.error, /fill in all answer options/i);

    const dupOpt = validateQuestionForm({
      text: 'Valid?',
      options: ['Same', ' Same '],
      correctOptionIndex: 0,
      marks: 1,
      negativeMarks: 0,
    });
    assert.equal(dupOpt.isValid, false);
    assert.match(dupOpt.error, /unique/i);
  });

  it('requires valid correctOptionIndex and derives trimmed correctAnswer from current option text', () => {
    const missingCorrect = validateQuestionForm({
      text: '2+2?',
      options: ['3', '4'],
      correctOptionIndex: null,
      marks: 1,
      negativeMarks: 0,
    });
    assert.equal(missingCorrect.isValid, false);
    assert.match(missingCorrect.error, /select one correct answer/i);

    const editedCorrect = validateQuestionForm(
      {
        text: ' 2+2? ',
        options: [' 3 ', ' 4 (updated) '],
        correctOptionIndex: 1,
        marks: 4,
        negativeMarks: 1,
      },
      'individual'
    );
    assert.equal(editedCorrect.isValid, true);
    assert.equal(editedCorrect.payload.text, '2+2?');
    assert.deepEqual(editedCorrect.payload.options, ['3', '4 (updated)']);
    assert.equal(editedCorrect.payload.correctAnswer, '4 (updated)');
    assert.equal(editedCorrect.payload.marks, 4);
    assert.equal(editedCorrect.payload.negativeMarks, 1);
  });

  it('validates positive marks and non-negative negativeMarks not exceeding marks', () => {
    const badMarks = validateQuestionForm(
      {
        text: 'Q?',
        options: ['A', 'B'],
        correctOptionIndex: 0,
        marks: 0,
        negativeMarks: 0,
      },
      'individual'
    );
    assert.equal(badMarks.isValid, false);
    assert.match(badMarks.error, /greater than 0/i);

    const negMarks = validateQuestionForm(
      {
        text: 'Q?',
        options: ['A', 'B'],
        correctOptionIndex: 0,
        marks: 2,
        negativeMarks: -1,
      },
      'individual'
    );
    assert.equal(negMarks.isValid, false);
    assert.match(negMarks.error, /0 or greater/i);

    const exceedMarks = validateQuestionForm(
      {
        text: 'Q?',
        options: ['A', 'B'],
        correctOptionIndex: 0,
        marks: 2,
        negativeMarks: 3,
      },
      'individual'
    );
    assert.equal(exceedMarks.isValid, false);
    assert.match(exceedMarks.error, /cannot be greater than/i);
  });

  it('enforces max options and text length limits matching the backend', () => {
    const base = { text: 'Pick one', options: ['A', 'B'], correctOptionIndex: 0, marks: 1, negativeMarks: 0 };

    const seven = validateQuestionForm({ ...base, options: ['A', 'B', 'C', 'D', 'E', 'F', 'G'] });
    assert.equal(seven.isValid, false);
    assert.match(seven.error, /no more than 6/i);

    const six = validateQuestionForm({ ...base, options: ['A', 'B', 'C', 'D', 'E', 'F'] });
    assert.equal(six.isValid, true);

    const longText = validateQuestionForm({ ...base, text: 'x'.repeat(MAX_QUESTION_TEXT_LENGTH + 1) });
    assert.equal(longText.isValid, false);
    assert.match(longText.error, /2000 characters/);

    const maxText = validateQuestionForm({ ...base, text: 'x'.repeat(MAX_QUESTION_TEXT_LENGTH) });
    assert.equal(maxText.isValid, true);

    const longOption = validateQuestionForm({ ...base, options: ['A', 'y'.repeat(MAX_OPTION_TEXT_LENGTH + 1)] });
    assert.equal(longOption.isValid, false);
    assert.match(longOption.error, /500 characters/);
  });
});
