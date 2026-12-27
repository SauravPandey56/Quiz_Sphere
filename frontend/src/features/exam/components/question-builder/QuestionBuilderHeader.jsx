import React from 'react';
import { AlertCircle, ArrowLeft, Check, Eye, EyeOff, Loader2 } from 'lucide-react';
import { Badge, Button, IconButton, cx } from '../../../../components/ui';
import { ThemeToggle } from '../../../../components/layout/AppShell';
import { QUIZ_STATUS_META } from '../../../../utils/quizStatus';

const SAVE_STATUS = {
  saving: { label: 'Saving…', icon: Loader2, className: 'text-muted' },
  saved: { label: 'Saved', icon: Check, className: 'text-muted' },
  unsaved: { label: 'Unsaved changes', icon: AlertCircle, className: 'text-warning' },
  error: { label: 'Not saved', icon: AlertCircle, className: 'text-danger' },
};

const QuestionBuilderHeader = ({
  quiz, questionCount, totalAllocatedMarks, saveStatus, isLocked, showPreview, onTogglePreview, onBack,
  canSubmitForReview, isSubmittingReview, onSubmitForReview,
}) => {
  const save = SAVE_STATUS[saveStatus];
  const SaveIcon = save?.icon;
  const status = QUIZ_STATUS_META[quiz.status];
  const marks = quiz.markDistributionType === 'individual' ? `${totalAllocatedMarks} of ${quiz.totalMarks ?? 0} marks assigned` : `${quiz.totalMarks ?? 0} marks`;
  const facts = [quiz.course?.name, `${questionCount} ${questionCount === 1 ? 'question' : 'questions'}`, marks].filter(Boolean);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas">
      <div className="mx-auto flex w-full max-w-[1520px] flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5 sm:px-6 lg:px-8">
        <div className="flex min-w-0 flex-1 basis-64 items-center gap-2 sm:gap-3">
          <IconButton icon={ArrowLeft} label="Back to dashboard" onClick={onBack} />
          <div className="min-w-0">
            <div className="flex items-baseline gap-3">
              <h1 className="truncate font-serif text-xl leading-7" title={quiz.title}>{quiz.title || 'Question builder'}</h1>
              {isLocked ? <Badge tone="warning">Locked</Badge> : status && <Badge tone={status.tone}>{status.label}</Badge>}
            </div>
            <p className="truncate text-caption text-muted">{facts.join(', ')}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 max-sm:w-full max-sm:pl-1">
          <p role="status" className={cx('inline-flex items-center gap-1.5 text-label max-sm:mr-auto sm:px-2', save?.className)}>
            {save && <><SaveIcon size={16} className={cx(saveStatus === 'saving' && 'animate-spin')} aria-hidden="true" />{save.label}</>}
          </p>
          <ThemeToggle className="max-sm:hidden" />
          <IconButton icon={showPreview ? EyeOff : Eye} label={showPreview ? 'Hide candidate view' : 'Show candidate view'} onClick={onTogglePreview} />
          {canSubmitForReview && (
            <Button
              variant="primary"
              loading={isSubmittingReview}
              disabled={questionCount === 0 || saveStatus === 'saving'}
              title={questionCount === 0 ? 'Add at least one question first' : undefined}
              onClick={onSubmitForReview}
            >
              Submit for review
            </Button>
          )}
        </div>
      </div>
    </header>
  );
};

export default QuestionBuilderHeader;
