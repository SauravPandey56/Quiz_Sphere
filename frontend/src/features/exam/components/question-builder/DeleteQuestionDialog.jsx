import React, { useEffect } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';

const DeleteQuestionDialog = ({ question, isDeleting, onCancel, onConfirm }) => {
  useEffect(() => {
    if (!question) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isDeleting) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [question, isDeleting, onCancel]);

  if (!question) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-question-title"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0">
            <AlertTriangle size={20} />
          </div>
          <div>
            <h3 id="delete-question-title" className="text-base font-bold text-[var(--text)]">
              Delete Question?
            </h3>
            <p className="text-xs text-[var(--muted)] mt-1 leading-relaxed">
              This will permanently remove this question from the quiz. This action cannot be undone.
            </p>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs text-[var(--text)] line-clamp-3">
          {question.text}
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            className="px-4 py-2 rounded-xl border border-[var(--border)] text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-2)] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
          >
            {isDeleting && <Loader2 size={14} className="animate-spin" />}
            {isDeleting ? 'Deleting...' : 'Delete Question'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default DeleteQuestionDialog;
