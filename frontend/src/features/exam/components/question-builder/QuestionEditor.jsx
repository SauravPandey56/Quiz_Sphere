import React from 'react';
import { Trash2 } from 'lucide-react';
import { Alert, Bubble, Button, Field, IconButton, Panel, TextArea, TextInput, OPTION_LETTERS, cx, fieldClass } from '../../../../components/ui';
import { QUIZ_STATUS_META } from '../../../../utils/quizStatus';
import { MAX_OPTIONS, MIN_OPTIONS, MAX_QUESTION_TEXT_LENGTH, MAX_OPTION_TEXT_LENGTH } from '../../utils/questionValidation';

const QuestionEditor = ({
  quiz, selectedQuestionId, selectedQuestionNumber, formData, isSaving,
  // True during any builder mutation (save, duplicate, …); locks the inputs.
  isBusy = isSaving,
  isDirty, isLocked, formError, successMessage,
  onTextChange, onOptionChange, onAddOption, onRemoveOption, onSelectCorrectOption, onMarksChange, onNegativeMarksChange,
  onSubmit, onDiscard, onDeleteSelected,
}) => {
  const isEditing = Boolean(selectedQuestionId);
  const isIndividual = quiz.markDistributionType === 'individual';
  const disabled = isBusy || isLocked;

  return (
    <Panel aria-labelledby="qb-editor">
      <div className="flex min-h-16 items-center justify-between gap-3 px-5 pt-3 sm:px-8 sm:pt-5">
        <h2 id="qb-editor" className="font-serif text-title">{isEditing ? `Question ${selectedQuestionNumber}` : 'New question'}</h2>
        {isEditing && !isLocked && (
          <Button size="sm" variant="danger-soft" onClick={onDeleteSelected} disabled={isBusy} className="-mr-3">Delete</Button>
        )}
      </div>

      <form onSubmit={(e) => onSubmit(e, { addAnother: false })} noValidate>
        <div className="space-y-8 p-5 sm:px-8 sm:py-6">
          {isLocked && (
            <Alert tone="warning" title="This quiz is locked">
              Its status is {(QUIZ_STATUS_META[quiz.status]?.label || quiz.status).toLowerCase()}. To change questions, ask for edit access from your quiz list.
            </Alert>
          )}
          {formError && <Alert tone="danger">{formError}</Alert>}
          {successMessage && !formError && <Alert tone="success">{successMessage}</Alert>}

          <Field
            label="Question"
            required
            hint="Candidates see this exactly as you write it."
            labelEnd={<span className="text-caption tabular-nums text-muted">{formData.text.length}/{MAX_QUESTION_TEXT_LENGTH}</span>}
          >
            <TextArea rows={3} maxLength={MAX_QUESTION_TEXT_LENGTH} disabled={disabled} value={formData.text} onChange={(e) => onTextChange(e.target.value)} placeholder="What do you want to ask?" className="font-serif text-xl! leading-8!" />
          </Field>

          <fieldset>
            <legend className="text-label">Answers<span className="ml-0.5 text-danger" aria-hidden="true">*</span></legend>
            <p className="mt-0.5 text-caption text-muted">Select the letter of the one correct answer.</p>

            {isEditing && formData.correctOptionIndex === null && !isLocked && (
              <Alert className="mt-3">Saved answers are encrypted, so they are not shown here. Choose the correct one again before you save.</Alert>
            )}

            <ul className="mt-2 divide-y divide-line border-y border-line">
              {formData.options.map((opt, idx) => {
                const isCorrect = formData.correctOptionIndex === idx && opt.trim() !== '';
                const letter = OPTION_LETTERS[idx];
                return (
                  <li key={idx} className="flex items-center gap-2 py-2">
                    <button
                      type="button"
                      onClick={() => onSelectCorrectOption(idx)}
                      disabled={disabled || opt.trim() === ''}
                      aria-label={`Mark option ${letter} as the correct answer`}
                      aria-pressed={isCorrect}
                      title={opt.trim() === '' ? 'Write the answer first' : `Mark ${letter} as correct`}
                      className="group -ml-1.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full disabled:cursor-not-allowed"
                    >
                      <Bubble letter={letter} filled={isCorrect} size="lg" className={isCorrect ? '' : 'group-enabled:group-hover:border-ink group-enabled:group-hover:text-ink'} />
                    </button>
                    <span className="relative min-w-0 flex-1">
                      <input
                        type="text"
                        maxLength={MAX_OPTION_TEXT_LENGTH}
                        disabled={disabled}
                        value={opt}
                        onChange={(e) => onOptionChange(idx, e.target.value)}
                        placeholder={`Answer ${letter}`}
                        aria-label={`Option ${letter}`}
                        className={cx(fieldClass, isCorrect && 'sm:pr-20')}
                      />
                      {isCorrect && <span className="pointer-events-none absolute right-3.5 top-1/2 hidden -translate-y-1/2 text-caption text-success sm:block">Correct</span>}
                    </span>
                    {!isLocked && formData.options.length > MIN_OPTIONS && (
                      <IconButton icon={Trash2} tone="danger" size="sm" label={`Remove option ${letter}`} onClick={() => onRemoveOption(idx)} disabled={isBusy} />
                    )}
                  </li>
                );
              })}
            </ul>
            {!isLocked && formData.options.length < MAX_OPTIONS && (
              <Button size="sm" onClick={onAddOption} disabled={isBusy} className="mt-3 min-h-11!">Add answer</Button>
            )}
          </fieldset>

          <div>
            <h3 className="text-label">Scoring</h3>
            {isIndividual ? (
              <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Marks for a correct answer">
                  <TextInput type="number" inputMode="decimal" min="1" step="any" disabled={disabled} value={formData.marks} onChange={(e) => onMarksChange(e.target.value)} />
                </Field>
                <Field label="Marks lost for a wrong answer" hint="Use 0 for no penalty.">
                  <TextInput type="number" inputMode="decimal" min="0" step="any" disabled={disabled} value={formData.negativeMarks} onChange={(e) => onNegativeMarksChange(e.target.value)} />
                </Field>
              </div>
            ) : <p className="mt-0.5 text-sm text-muted">This quiz splits its {quiz.totalMarks ?? 0} marks equally between all questions.</p>}
          </div>
        </div>

        {!isLocked && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-4 sm:px-8">
            <Button variant="ghost" onClick={onDiscard} disabled={!isDirty || isBusy} className="sm:-ml-3 sm:mr-auto">Discard changes</Button>
            <Button onClick={(e) => onSubmit(e, { addAnother: true })} disabled={isBusy} className="max-sm:flex-1">Save and add next</Button>
            <Button type="submit" variant="primary" loading={isSaving} disabled={isBusy} className="max-sm:flex-1">{isEditing ? 'Save changes' : 'Save question'}</Button>
          </div>
        )}
      </form>
    </Panel>
  );
};

export default QuestionEditor;
