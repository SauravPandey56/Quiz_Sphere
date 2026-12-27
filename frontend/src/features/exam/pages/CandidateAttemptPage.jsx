import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2, X } from 'lucide-react';
import { useExamAttempt } from '../hooks/useExamAttempt';
import AnswerOptions, { optionText, optionValue } from '../components/AnswerOptions';
import ExamInstructions from '../components/ExamInstructions';
import QuestionPalette from '../components/QuestionPalette';
import { usePageTitle } from '../../../hooks/usePageTitle';
import { formatClock } from '../../../utils/formatClock';
import { Button, Dialog, Facts, IconButton, PageLoader, cx } from '../../../components/ui';

const timeLevel = (timeLeft) => (timeLeft <= 60 ? 'danger' : timeLeft <= 300 ? 'warning' : 'normal');
const TIME_NOTE = { danger: 'Less than one minute left', warning: 'Less than five minutes left', normal: '' };

/** The clock is highlighted for the last five minutes and turns red for the last one. */
const ExamTimer = ({ timeLeft }) => {
  const level = timeLevel(timeLeft);
  return (
    <div className={cx('rounded-[2px] px-2 py-1 text-xl font-medium leading-7 transition-colors sm:text-2xl', { danger: 'bg-danger-solid text-white', warning: 'bg-marker text-on-marker', normal: '' }[level])}>
      <span role="timer" aria-label={`Time left ${formatClock(timeLeft)}`}>{formatClock(timeLeft)}</span>
      <span className="sr-only" role="status">{TIME_NOTE[level]}</span>
    </div>
  );
};

/** A ruler for the time: one tick per minute (per five in long quizzes), and a line that gets shorter. */
const TimeRule = ({ timeLeft, duration }) => {
  const step = duration > 60 ? 5 : 1;
  return (
    <div className="relative h-2.5 bg-surface" aria-hidden="true">
      <div className="absolute inset-0 flex items-end justify-between">
        {Array.from({ length: Math.floor(duration / step) + 1 }, (_, i) => <span key={i} className={cx('w-px bg-line-2', i % 5 === 0 ? 'h-2.5' : 'h-1.5')} />)}
      </div>
      <div className={cx('absolute inset-x-0 bottom-0 h-[3px] origin-left transition-transform duration-1000 ease-linear', timeLevel(timeLeft) === 'danger' ? 'bg-danger' : 'bg-ink')} style={{ transform: `scaleX(${Math.min(1, Math.max(0, timeLeft / (duration * 60)))})` }} />
    </div>
  );
};

const SAVE_LABELS = { saved: 'Saved', saving: 'Saving…', failed: 'Not saved yet' };
const SaveStatus = ({ state }) => (
  <span role="status" title={state === 'failed' ? 'Your answers are kept on this page and sent again with your next change or when you submit' : undefined} className={cx('text-caption', state === 'failed' ? 'text-danger' : 'text-muted')}>
    {SAVE_LABELS[state]}
  </span>
);

/** Question numbers to jump to, in the submit dialog. */
const NumberLinks = ({ title, indexes, onSelect }) => indexes.length > 0 && (
  <div>
    <h3 className="text-label">{title}</h3>
    <div className="-ml-1 mt-1 flex flex-wrap gap-1">
      {indexes.map((i) => (
        <button key={i} type="button" onClick={() => onSelect(i)} aria-label={`Go to question ${i + 1}`} className="link inline-flex size-9 items-center justify-center rounded-[2px] text-sm hover:bg-surface-3 pointer-coarse:size-11">{i + 1}</button>
      ))}
    </div>
  </div>
);

const plainNumber = (value) => Number(Number(value).toFixed(2));

const CandidateAttemptPage = () => {
  const { attemptId } = useParams();
  const {
    quiz, questions, responses, reviewMarks, loading, error, timeLeft, currentQuestionIndex, isStarted,
    warnings, maxWarnings, showViolation, acknowledgeViolation, announcement, dismissAnnouncement, saveState, submitState, startError,
    handleOptionSelect, handlePrevQuestion, handleNextQuestion, handleSelectQuestionIndex, toggleReviewMark, handleSubmit, startTest,
  } = useExamAttempt(attemptId);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const headingRef = useRef(null);
  const shownIndex = useRef(currentQuestionIndex);

  // Moving to another question starts reading at its text.
  useEffect(() => {
    if (shownIndex.current === currentQuestionIndex) return;
    shownIndex.current = currentQuestionIndex;
    window.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, [currentQuestionIndex]);

  usePageTitle(quiz?.title || 'Quiz');

  if (loading) return <PageLoader label="Loading your quiz" />;
  if (error) {
    return (
      <main role="alert" className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-6">
        <h1 className="font-serif text-headline">Your quiz did not open</h1>
        <p className="mt-3 text-base text-ink-2">{error}</p>
        <div className="mt-8 flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => window.location.reload()}>Try again</Button>
          <Button as={Link} to="/" variant="ghost">Back to dashboard</Button>
        </div>
      </main>
    );
  }

  const total = questions.length;
  const blank = questions.flatMap((q, i) => (responses[q._id] === undefined ? [i] : []));
  const marked = questions.flatMap((q, i) => (reviewMarks[q._id] ? [i] : []));
  const answered = total - blank.length;

  if (!isStarted) {
    return <ExamInstructions quiz={quiz} questionCount={total} timeLeft={timeLeft} resumed={Object.keys(responses).length > 0} maxWarnings={maxWarnings} startError={startError} onStart={startTest} />;
  }

  const question = questions[currentQuestionIndex];
  const isMarked = Boolean(question && reviewMarks[question._id]);
  const isLast = currentQuestionIndex === total - 1;
  const mustSubmit = timeLeft <= 0 || warnings >= maxWarnings;
  // Same rule as the server's scoring: equal quizzes split the total evenly.
  const marks = question && plainNumber(quiz.markDistributionType === 'equal' ? quiz.totalMarks / total : question.marks);
  const penalty = question && plainNumber(question.negativeMarks || 0);
  const sheet = (onSelect) => <QuestionPalette questions={questions} responses={responses} reviewMarks={reviewMarks} currentIndex={currentQuestionIndex} onSelect={onSelect} />;
  const jumpTo = (index) => {
    setConfirmOpen(false);
    setPaletteOpen(false);
    handleSelectQuestionIndex(index);
  };

  return (
    <div className="flex min-h-dvh select-none flex-col">
      <header className="sticky top-0 z-30">
        <div className="bg-surface">
          <div className="mx-auto flex min-h-16 max-w-[1360px] items-center gap-3 px-4 sm:gap-6 sm:px-6 lg:px-10">
            <div className="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-4">
              <h1 className="truncate text-card">{quiz.title}</h1>
              <SaveStatus state={saveState} />
            </div>
            {warnings > 0 && <span className="shrink-0 text-label text-danger"><span className="max-sm:sr-only">Warnings</span> {warnings} of {maxWarnings}</span>}
            <ExamTimer timeLeft={timeLeft} />
            <Button size="sm" onClick={() => setConfirmOpen(true)} className="max-sm:hidden">Submit</Button>
          </div>
        </div>
        <TimeRule timeLeft={timeLeft} duration={quiz.duration} />
        {announcement && (
          <div role="alert" className="bg-marker text-on-marker">
            <div className="mx-auto flex max-w-[1360px] items-start gap-3 px-4 py-2.5 text-sm sm:px-6 lg:px-10">
              <p className="min-w-0 flex-1 break-words py-0.5"><strong className="font-semibold">{announcement.title}.</strong> {announcement.text}</p>
              <IconButton icon={X} size="sm" label="Dismiss message" onClick={dismissAnnouncement} className="-my-1.5 text-on-marker! hover:bg-marker-hover!" />
            </div>
          </div>
        )}
      </header>

      <div className="mx-auto grid w-full max-w-[1360px] flex-1 items-start gap-x-12 px-4 pb-32 pt-8 sm:px-6 sm:pb-16 sm:pt-12 lg:grid-cols-[minmax(0,1fr)_296px] lg:px-10 lg:pt-16">
        <main className="min-w-0">
          {question ? (
            <div key={question._id} className="animate-enter grid max-w-[880px] gap-x-12 gap-y-5 lg:grid-cols-[88px_minmax(0,1fr)]">
              <div className="flex items-end gap-4 lg:block">
                <p className="font-serif text-[3.5rem] leading-[0.9] tracking-[-0.02em] lg:text-[4rem]"><span className="sr-only">Question </span>{currentQuestionIndex + 1}</p>
                <p className="text-caption text-muted max-lg:flex max-lg:flex-wrap max-lg:gap-x-3 lg:mt-4 lg:*:block">
                  <span>of {total}</span>
                  <span>{marks} {marks === 1 ? 'mark' : 'marks'}</span>
                  {penalty > 0 && <span>−{penalty} if wrong</span>}
                </p>
              </div>

              <div className="min-w-0">
                <fieldset>
                  <legend ref={headingRef} tabIndex={-1} className="mb-7 whitespace-pre-wrap break-words font-serif text-question outline-none sm:mb-9">{question.text}</legend>
                  <AnswerOptions
                    name={`question-${question._id}`}
                    options={question.options.map((opt) => ({ value: optionValue(opt), text: optionText(opt) }))}
                    value={responses[question._id]}
                    onChange={(value) => handleOptionSelect(question._id, value)}
                  />
                </fieldset>

                <div className="mt-6 flex flex-wrap items-center gap-2 sm:mt-8">
                  <Button variant="ghost" onClick={handlePrevQuestion} disabled={currentQuestionIndex === 0} className="-ml-4 max-sm:hidden">Previous</Button>
                  <Button variant="ghost" aria-pressed={isMarked} onClick={() => toggleReviewMark(question._id)} className="max-sm:-ml-4">
                    <span className={cx('font-serif text-xl font-medium leading-none transition-colors', isMarked ? 'text-danger' : 'text-muted')} aria-hidden="true">?</span>
                    {isMarked ? 'Marked for review' : 'Mark for review'}
                  </Button>
                  <Button size="lg" variant="primary" onClick={isLast ? () => setConfirmOpen(true) : handleNextQuestion} className="ml-auto max-sm:hidden">{isLast ? 'Submit quiz' : 'Next question'}</Button>
                </div>
              </div>
            </div>
          ) : <p className="py-20 font-serif text-title">This quiz has no questions</p>}
        </main>

        <aside aria-label="Answer sheet" className="sticky top-28 hidden rounded-card bg-surface shadow-card lg:block">
          <h2 className="flex items-baseline justify-between px-5 pb-2 pt-4 text-card">Answer sheet <span className="text-caption text-muted">{answered} of {total}</span></h2>
          <div className="max-h-[calc(100dvh-12rem)] overflow-y-auto scroll-thin pb-3">{sheet(handleSelectQuestionIndex)}</div>
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t border-line bg-surface px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:justify-center lg:hidden">
        <Button size="lg" icon={ArrowLeft} aria-label="Previous question" onClick={handlePrevQuestion} disabled={currentQuestionIndex === 0} className="px-4! sm:hidden" />
        <Button size="lg" onClick={() => setPaletteOpen(true)} className="whitespace-nowrap px-3! sm:px-6!"><span><span className="max-[359px]:sr-only">Answer </span><span className="max-[359px]:capitalize">sheet</span></span> <span className="font-normal text-muted">{answered}/{total}</span></Button>
        <Button size="lg" variant="primary" onClick={isLast ? () => setConfirmOpen(true) : handleNextQuestion} className="flex-1 px-3! sm:hidden">{isLast ? 'Submit' : 'Next'}</Button>
      </div>

      <Dialog open={paletteOpen} onClose={() => setPaletteOpen(false)} title="Answer sheet" description={`${answered} of ${total} answered`} footer={<Button onClick={() => { setPaletteOpen(false); setConfirmOpen(true); }}>Submit quiz</Button>}>
        <div className="-ml-5 sm:-ml-6">{sheet(jumpTo)}</div>
      </Dialog>

      <Dialog
        open={confirmOpen && !showViolation}
        onClose={() => setConfirmOpen(false)}
        busy={submitState === 'submitting'}
        title={blank.length > 0 ? `Submit with ${blank.length} blank?` : 'Submit your quiz?'}
        description="You cannot change your answers after submitting"
        size="sm"
        footer={(
          <>
            <Button onClick={() => setConfirmOpen(false)} disabled={submitState === 'submitting'}>Keep working</Button>
            <Button variant="primary" data-autofocus loading={submitState === 'submitting'} onClick={() => handleSubmit()}>{submitState === 'submitting' ? 'Submitting…' : 'Submit quiz'}</Button>
          </>
        )}
      >
        <Facts className="border-y border-line" rows={[['Answered', `${answered} of ${total}`], ['Time left', formatClock(timeLeft)]]} />
        <div className="mt-4 space-y-3 empty:hidden">
          <NumberLinks title="Left blank" indexes={blank} onSelect={jumpTo} />
          <NumberLinks title="Marked for review" indexes={marked} onSelect={jumpTo} />
        </div>
        {submitState === 'failed' && <p role="alert" className="mt-4 text-sm font-medium text-danger">Your quiz was not submitted. Check your connection and try again.</p>}
      </Dialog>

      <Dialog
        open={showViolation}
        onClose={acknowledgeViolation}
        title={`Warning ${warnings} of ${maxWarnings}: you left the quiz`}
        size="sm"
        closeLabel="Return to the quiz"
        footer={<Button variant="primary" data-autofocus onClick={acknowledgeViolation}>Return to the quiz</Button>}
      >
        <p className="text-sm text-ink-2">
          Do not switch tabs, minimise the window or open other apps. {warnings === maxWarnings - 1 ? 'This is your last warning. Leaving once more submits your quiz.' : 'The next time is your final warning.'}
        </p>
      </Dialog>

      {/* The exam has ended by itself: nothing left to do but submit. */}
      {mustSubmit && (
        <div role="alertdialog" aria-modal="true" aria-label="Submitting your quiz" className="fixed inset-0 z-[1100] flex items-center justify-center bg-canvas px-6">
          <div className="w-full max-w-md">
            {submitState === 'failed' ? (
              <>
                <h2 className="font-serif text-headline text-danger">Your quiz was not submitted</h2>
                <p className="mt-3 text-base text-ink-2">Check your connection and try again. Do not close this page.</p>
                <Button autoFocus variant="primary" className="mt-8" onClick={() => handleSubmit(timeLeft <= 0 ? 'time' : 'violations')}>Try again</Button>
              </>
            ) : (
              <>
                <h2 className="font-serif text-headline">{timeLeft <= 0 ? 'Time is up' : 'Your quiz has ended'}</h2>
                <p className="mt-3 flex items-center gap-3 text-base text-ink-2"><Loader2 size={18} className="animate-spin" aria-hidden="true" />Submitting your answers</p>
              </>
            )}
          </div>
        </div>
      )}

      {quiz.isPaused && !mustSubmit && (
        <div role="alertdialog" aria-modal="true" aria-labelledby="paused-title" className="fixed inset-0 z-[1050] flex items-center justify-center bg-canvas px-6">
          <div className="w-full max-w-md">
            <h2 id="paused-title" className="font-serif text-headline">Quiz paused</h2>
            <p className="mt-3 text-base text-ink-2">An administrator has paused this quiz. Keep this window open and stay in full screen; the quiz comes back by itself.</p>
            <Facts className="mt-6 border-y border-line" rows={[['Time left', formatClock(timeLeft)], ['Answered', `${answered} of ${total}`]]} />
          </div>
        </div>
      )}
    </div>
  );
};

export default CandidateAttemptPage;
