import React from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
  Send,
  Lock,
} from 'lucide-react';

const SAVE_STATUS_CONFIG = {
  saving: {
    label: 'Saving...',
    className: 'bg-brand-500/10 text-[var(--primary)] border-[var(--primary)]/30',
    icon: Loader2,
    spin: true,
  },
  saved: {
    label: 'Saved',
    className: 'bg-brand-500/10 text-brand-600 dark:text-brand-400 border-brand-500/30',
    icon: CheckCircle2,
  },
  unsaved: {
    label: 'Unsaved changes',
    className: 'bg-champagne-500/10 text-champagne-600 dark:text-champagne-400 border-champagne-500/30',
    icon: AlertCircle,
  },
  error: {
    label: 'Save failed',
    className: 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30',
    icon: AlertCircle,
  },
};

const QuestionBuilderHeader = ({
  quiz,
  questionCount,
  totalAllocatedMarks,
  saveStatus,
  isLocked,
  showPreview,
  onTogglePreview,
  onBack,
  canSubmitForReview,
  isSubmittingReview,
  onSubmitForReview,
}) => {
  const statusInfo = SAVE_STATUS_CONFIG[saveStatus] || null;
  const StatusIcon = statusInfo?.icon;

  return (
    <header className="sticky top-0 z-30 bg-[var(--surface)]/95 backdrop-blur-md border-b border-[var(--border)] px-4 sm:px-6 py-3.5">
      <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3">
        {/* Left: Back + Title + Metadata */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--primary)]/50 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
          >
            <ArrowLeft size={15} />
            <span className="hidden sm:inline">Back to Dashboard</span>
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-lg font-bold text-[var(--text)] truncate max-w-[260px] sm:max-w-[420px]">
                {quiz?.title || 'Question Builder'}
              </h1>
              {quiz?.status && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-[var(--surface-2)] border border-[var(--border)] text-[var(--muted)]">
                  {quiz.status}
                </span>
              )}
              {isLocked && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-champagne-500/10 border border-champagne-500/30 text-champagne-600 dark:text-champagne-400">
                  <Lock size={11} /> Locked
                </span>
              )}
            </div>
            <div className="flex items-center gap-3 text-xs text-[var(--muted)] mt-0.5 flex-wrap">
              {quiz?.course?.name && (
                <span className="inline-flex items-center gap-1">
                  <BookOpen size={12} /> {quiz.course.name}
                </span>
              )}
              <span>
                <strong className="text-[var(--text)]">{questionCount}</strong>{' '}
                {questionCount === 1 ? 'Question' : 'Questions'}
              </span>
              <span>
                Total Marks:{' '}
                <strong className="text-[var(--text)]">
                  {quiz?.markDistributionType === 'individual'
                    ? `${totalAllocatedMarks} / ${quiz?.totalMarks ?? 0}`
                    : quiz?.totalMarks ?? 0}
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* Right: Save Status + Preview Toggle + Submit */}
        <div className="flex items-center gap-2.5 flex-wrap">
          {statusInfo && (
            <span
              role="status"
              aria-live="polite"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border ${statusInfo.className}`}
            >
              {StatusIcon && (
                <StatusIcon size={14} className={statusInfo.spin ? 'animate-spin' : ''} />
              )}
              {statusInfo.label}
            </span>
          )}

          <button
            type="button"
            onClick={onTogglePreview}
            aria-pressed={showPreview}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--primary)]/50 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
          >
            {showPreview ? <EyeOff size={15} /> : <Eye size={15} />}
            <span>{showPreview ? 'Hide Preview' : 'Preview'}</span>
          </button>

          {canSubmitForReview && (
            <button
              type="button"
              onClick={onSubmitForReview}
              disabled={questionCount === 0 || isSubmittingReview || saveStatus === 'saving'}
              title={
                questionCount === 0
                  ? 'Add at least one question before submitting for review'
                  : 'Submit quiz for admin review'
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
            >
              {isSubmittingReview ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Send size={14} />
              )}
              <span>{isSubmittingReview ? 'Submitting...' : 'Submit for Review'}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

export default QuestionBuilderHeader;
