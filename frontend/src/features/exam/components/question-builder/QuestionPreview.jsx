import React, { useState } from 'react';
import { Eye } from 'lucide-react';

const QuestionPreview = ({ formData, questionNumber, markDistributionType, quizTotalMarks, totalQuestions }) => {
  const [selectedPreviewIdx, setSelectedPreviewIdx] = useState(null);

  const previewText = formData.text?.trim() || 'Your question prompt will appear here as candidates see it.';
  const options = Array.isArray(formData.options) ? formData.options : [];
  const equalMarks =
    totalQuestions > 0 ? (Number(quizTotalMarks || 0) / totalQuestions).toFixed(1) : quizTotalMarks || 0;

  return (
    <aside
      aria-label="Candidate view preview"
      className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-5 space-y-4"
    >
      <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-2">
          <Eye size={16} className="text-[var(--primary)]" />
          <h2 className="text-sm font-bold text-[var(--text)]">Candidate Preview</h2>
        </div>
        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--surface-2)] border border-[var(--border)] text-[var(--muted)]">
          {markDistributionType === 'individual'
            ? `${formData.marks || 1} ${Number(formData.marks) === 1 ? 'mark' : 'marks'}`
            : `~${equalMarks} marks`}
        </span>
      </div>

      <div className="space-y-4">
        <div className="space-y-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--primary)]">
            Question {questionNumber}
          </span>
          <p className="text-sm font-semibold text-[var(--text)] leading-relaxed whitespace-pre-wrap break-words">
            {previewText}
          </p>
        </div>

        <div className="space-y-2">
          {options.map((opt, idx) => {
            const label = opt.trim() || `Option ${idx + 1}`;
            const isSelected = selectedPreviewIdx === idx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setSelectedPreviewIdx(idx)}
                className={`w-full text-left flex items-center gap-3 p-3 rounded-xl border text-xs sm:text-sm transition-all ${
                  isSelected
                    ? 'bg-[var(--primary)]/10 border-[var(--primary)] text-[var(--text)] font-semibold'
                    : 'bg-[var(--surface-2)]/60 border-[var(--border)] text-[var(--text)] hover:border-[var(--primary)]/40'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center ${
                    isSelected ? 'border-[var(--primary)]' : 'border-[var(--muted)]/50'
                  }`}
                >
                  {isSelected && <span className="w-2 h-2 rounded-full bg-[var(--primary)]" />}
                </span>
                <span className="break-words">{label}</span>
              </button>
            );
          })}
        </div>

        <p className="text-[11px] text-[var(--muted)] pt-1 border-t border-[var(--border)]">
          Correct answers are never shown to candidates during an exam. Click an option above to
          preview selection state.
        </p>
      </div>
    </aside>
  );
};

export default QuestionPreview;
