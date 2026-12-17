import React from 'react';
import {
  Plus,
  Trash2,
  CheckCircle2,
  Save,
  RotateCcw,
  Lock,
  AlertCircle,
  Info,
} from 'lucide-react';
import {
  MAX_OPTIONS,
  MIN_OPTIONS,
  MAX_QUESTION_TEXT_LENGTH,
  MAX_OPTION_TEXT_LENGTH,
} from '../../utils/questionValidation';

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

const QuestionEditor = ({
  quiz,
  selectedQuestionId,
  selectedQuestionNumber,
  formData,
  isSaving,
  // True during any builder mutation (save, duplicate, ...); locks the inputs.
  isBusy = isSaving,
  isDirty,
  isLocked,
  formError,
  successMessage,
  onTextChange,
  onOptionChange,
  onAddOption,
  onRemoveOption,
  onSelectCorrectOption,
  onMarksChange,
  onNegativeMarksChange,
  onSubmit,
  onDiscard,
  onDeleteSelected,
}) => {
  const isEditing = Boolean(selectedQuestionId);
  const isIndividual = quiz?.markDistributionType === 'individual';

  return (
    <section
      aria-label="Question editor"
      className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-5 sm:p-6 space-y-6"
    >
      {/* Editor Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--primary)]">
            {isEditing ? `Editing Question ${selectedQuestionNumber}` : 'New Question'}
          </span>
          <h2 className="text-lg font-bold text-[var(--text)] mt-0.5">
            {isEditing ? 'Update Question Details' : 'Create a New Question'}
          </h2>
        </div>

        {isEditing && !isLocked && (
          <button
            type="button"
            onClick={onDeleteSelected}
            disabled={isBusy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 text-xs font-semibold transition-colors disabled:opacity-50"
          >
            <Trash2 size={14} /> Delete Question
          </button>
        )}
      </div>

      {/* Lock Banner */}
      {isLocked && (
        <div
          role="status"
          className="flex items-start gap-2.5 p-3.5 rounded-xl bg-champagne-500/10 border border-champagne-500/30 text-champagne-700 dark:text-champagne-300 text-xs font-medium"
        >
          <Lock size={16} className="shrink-0 mt-0.5" />
          <div>
            This quiz is currently <strong>{quiz?.status}</strong> and locked for editing. Request
            update permission from an administrator on your dashboard to modify questions.
          </div>
        </div>
      )}

      {/* Inline Validation / API Error */}
      {formError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-semibold"
        >
          <AlertCircle size={16} className="shrink-0 mt-0.5" />
          <span>{formError}</span>
        </div>
      )}

      {/* Success Banner */}
      {successMessage && !formError && (
        <div
          role="status"
          className="flex items-start gap-2.5 p-3.5 rounded-xl bg-brand-500/10 border border-brand-500/30 text-brand-700 dark:text-brand-300 text-xs font-semibold"
        >
          <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
          <span>{successMessage}</span>
        </div>
      )}

      <form onSubmit={(e) => onSubmit(e, { addAnother: false })} className="space-y-6">
        {/* Question Text */}
        <div>
          <label
            htmlFor="qb-question-text"
            className="block text-sm font-semibold text-[var(--text)] mb-1.5"
          >
            Question Text <span className="text-red-500">*</span>
          </label>
          <textarea
            id="qb-question-text"
            rows={3}
            maxLength={MAX_QUESTION_TEXT_LENGTH}
            disabled={isBusy || isLocked}
            value={formData.text}
            onChange={(e) => onTextChange(e.target.value)}
            placeholder="Type the question you want candidates to answer..."
            className="w-full px-4 py-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20 disabled:opacity-60 transition-all"
          />
          <div className="flex items-start justify-between gap-3 mt-1.5">
            <p className="text-xs text-[var(--muted)]">
              Write a clear, self-contained prompt. Candidates will see this exactly as entered.
            </p>
            <span className="text-[11px] text-[var(--muted)] shrink-0 tabular-nums">
              {formData.text.length}/{MAX_QUESTION_TEXT_LENGTH}
            </span>
          </div>
        </div>

        {/* Answer Options */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="block text-sm font-semibold text-[var(--text)]">
                Answer Options <span className="text-red-500">*</span>
              </span>
              <p className="text-xs text-[var(--muted)]">
                Click the circle next to an option to mark it as the single correct answer.
              </p>
            </div>
            {!isLocked && formData.options.length < MAX_OPTIONS && (
              <button
                type="button"
                onClick={onAddOption}
                disabled={isBusy}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--primary)] text-xs font-semibold text-[var(--text)] transition-colors disabled:opacity-50"
              >
                <Plus size={14} /> Add Option
              </button>
            )}
          </div>

          {isEditing && formData.correctOptionIndex === null && !isLocked && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs text-[var(--muted)]">
              <Info size={15} className="text-[var(--primary)] shrink-0 mt-0.5" />
              <span>
                For security, saved correct answers are encrypted on the server. Please select or
                confirm the correct option below before saving your edits.
              </span>
            </div>
          )}

          <div className="space-y-2.5">
            {formData.options.map((opt, idx) => {
              const isCorrect = formData.correctOptionIndex === idx && opt.trim() !== '';
              const letter = OPTION_LETTERS[idx] || String(idx + 1);
              return (
                <div
                  key={idx}
                  className={`flex items-center gap-2.5 p-2 rounded-xl border transition-all ${
                    isCorrect
                      ? 'bg-brand-500/10 border-brand-500/50'
                      : 'bg-[var(--surface-2)]/70 border-[var(--border)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectCorrectOption(idx)}
                    disabled={isBusy || isLocked || opt.trim() === ''}
                    aria-label={`Mark option ${letter} as correct answer`}
                    aria-pressed={isCorrect}
                    title={
                      opt.trim() === ''
                        ? 'Enter option text first'
                        : `Mark Option ${letter} as correct`
                    }
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold border transition-all focus:outline-none focus:ring-2 focus:ring-[var(--primary)] ${
                      isCorrect
                        ? 'bg-brand-500 text-white border-brand-500'
                        : 'bg-[var(--surface)] text-[var(--muted)] border-[var(--border)] hover:border-[var(--primary)]'
                    } disabled:opacity-50 disabled:cursor-not-allowed`}
                  >
                    {isCorrect ? <CheckCircle2 size={16} /> : letter}
                  </button>

                  <input
                    type="text"
                    maxLength={MAX_OPTION_TEXT_LENGTH}
                    disabled={isBusy || isLocked}
                    value={opt}
                    onChange={(e) => onOptionChange(idx, e.target.value)}
                    placeholder={`Option ${letter}`}
                    aria-label={`Option ${letter}`}
                    className="flex-1 bg-transparent px-2 py-1.5 text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none disabled:opacity-60"
                  />

                  {isCorrect && (
                    <span className="hidden sm:inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-brand-500/20 text-brand-700 dark:text-brand-300">
                      Correct
                    </span>
                  )}

                  {!isLocked && formData.options.length > MIN_OPTIONS && (
                    <button
                      type="button"
                      onClick={() => onRemoveOption(idx)}
                      disabled={isBusy}
                      aria-label={`Remove option ${letter}`}
                      title={`Remove Option ${letter}`}
                      className="p-1.5 rounded-lg text-[var(--muted)] hover:text-red-500 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Marks Configuration */}
        <div className="p-4 rounded-xl bg-[var(--surface-2)]/70 border border-[var(--border)] space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text)]">Scoring</h3>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              {isIndividual
                ? 'This quiz uses per-question marks. Specify points awarded and optional negative penalty.'
                : `This quiz uses equal mark distribution (${quiz?.totalMarks ?? 0} total marks divided evenly across all questions).`}
            </p>
          </div>

          {isIndividual && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <label
                  htmlFor="qb-marks"
                  className="block text-xs font-semibold text-[var(--text)] mb-1"
                >
                  Marks for Correct Answer
                </label>
                <input
                  id="qb-marks"
                  type="number"
                  min="1"
                  step="any"
                  disabled={isBusy || isLocked}
                  value={formData.marks}
                  onChange={(e) => onMarksChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-sm text-[var(--text)] focus:outline-none focus:border-[var(--primary)] disabled:opacity-60"
                />
              </div>
              <div>
                <label
                  htmlFor="qb-neg-marks"
                  className="block text-xs font-semibold text-[var(--text)] mb-1"
                >
                  Negative Marks (Incorrect Answer)
                </label>
                <input
                  id="qb-neg-marks"
                  type="number"
                  min="0"
                  step="any"
                  disabled={isBusy || isLocked}
                  value={formData.negativeMarks}
                  onChange={(e) => onNegativeMarksChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-sm text-[var(--text)] focus:outline-none focus:border-[var(--primary)] disabled:opacity-60"
                />
              </div>
            </div>
          )}
        </div>

        {/* Actions */}
        {!isLocked && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border)]">
            <button
              type="button"
              onClick={onDiscard}
              disabled={!isDirty || isBusy}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[var(--border)] text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <RotateCcw size={14} /> Discard Changes
            </button>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={(e) => onSubmit(e, { addAnother: true })}
                disabled={isBusy}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[var(--primary)]/40 bg-[var(--primary)]/10 hover:bg-[var(--primary)]/20 text-[var(--primary)] text-xs font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Plus size={14} /> Save &amp; Add Next
              </button>

              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Save size={14} />{' '}
                {isSaving
                  ? 'Saving...'
                  : isEditing
                    ? 'Save Changes'
                    : 'Save Question'}
              </button>
            </div>
          </div>
        )}
      </form>
    </section>
  );
};

export default QuestionEditor;
