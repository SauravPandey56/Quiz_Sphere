import React from 'react';
import { Link } from 'react-router-dom';
import { useNow } from '../../../hooks/useNow';
import { clockTime, dayLabel, shortWhen } from '../../../utils/dayLabel';
import { formatClock } from '../../../utils/formatClock';
import { attemptDate, scorePercent } from '../../admin/utils/adminMetrics';
import { candidateSummary, completionProgress, learningStreak, quizPhase } from '../utils/candidateStats';
import { AnswerKey, AnswerStrip, Button, DataState, EmptyState, Facts, Panel, Section, Skeleton } from '../../../components/ui';

const TextLink = ({ children, ...props }) => <button type="button" className="link -my-2 inline-flex min-h-11 items-center text-sm" {...props}>{children}</button>;

const ACTIONS = { resume: 'Continue', live: 'Start', retake: 'Retake' };

/** The day's headline: the one thing to do next, worked out from the quiz list. */
const NextStep = ({ next, now, firstName, onOpenQuiz, onCheckDevice, opening, goTo }) => {
  const { quiz, phase } = next || {};
  if (!quiz) {
    return (
      <>
        <h1 className="font-serif text-headline">Nothing is open right now, {firstName}</h1>
        <p className="mt-4 text-lg text-ink-2">New quizzes appear here up to an hour before they start.</p>
        <Button variant="primary" size="lg" className="mt-8" onClick={() => goTo('quizzes')}>See all quizzes</Button>
      </>
    );
  }
  const open = phase === 'live' || phase === 'resume';
  return (
    <>
      <h1 className="font-serif text-headline break-words">
        {phase === 'resume' ? `${quiz.title} is waiting for you to finish` : phase === 'live' ? `${quiz.title} is open, ${firstName}` : `${quiz.title} opens at ${clockTime(quiz.startTime)}`}
      </h1>
      <p className="mt-4 text-lg text-ink-2">
        {quiz.duration} minutes, {quiz.totalMarks} marks. {phase === 'resume' ? 'Your time is still running.' : open ? `Start any time before ${shortWhen(quiz.endTime)}.` : <>Starts in <span className="font-medium text-ink">{formatClock((new Date(quiz.startTime) - now) / 1000)}</span>.</>}
      </p>
      <div className="mt-8 flex flex-wrap items-center gap-2">
        {open
          ? <Button variant="marker" size="lg" loading={opening} onClick={() => onOpenQuiz(quiz)}>{phase === 'resume' ? 'Continue quiz' : 'Start quiz'}</Button>
          : <Button variant="marker" size="lg" onClick={() => onCheckDevice(quiz)}>Check my device</Button>}
        <Button variant="ghost" size="lg" onClick={() => goTo('quizzes')}>All quizzes</Button>
      </div>
    </>
  );
};

const OverviewTab = ({ user, quizzes, attempts, completedAttempts, bestRank, status, retry, openQuiz, checkDevice, isPending, goTo }) => {
  const now = useNow(1000);
  const loading = status.quizzes === 'loading' || status.attempts === 'loading';

  const phased = quizzes.map((quiz) => ({ quiz, phase: quizPhase(quiz, attempts, now) }));
  const inPhase = (phase) => phased.filter((row) => row.phase === phase).sort((a, b) => new Date(a.quiz.endTime) - new Date(b.quiz.endTime));
  const next = [...inPhase('resume'), ...inPhase('live'), ...inPhase('prepare')][0];
  const others = [...inPhase('resume'), ...inPhase('live'), ...inPhase('prepare'), ...inPhase('upcoming'), ...inPhase('retake')].filter((row) => row !== next).slice(0, 5);

  const summary = candidateSummary(completedAttempts);
  const progress = completionProgress(quizzes, completedAttempts, now);
  const streak = learningStreak(completedAttempts);
  const recent = [...completedAttempts].sort((a, b) => attemptDate(b) - attemptDate(a)).slice(0, 6);
  const lastPct = (quiz) => {
    const last = recent.find((a) => String(a.deploymentId) === String(quiz.deploymentId || quiz._id));
    return last ? Math.round(scorePercent(last)) : null;
  };
  const note = ({ quiz, phase }) => {
    if (phase === 'retake') return lastPct(quiz) === null ? 'Retake allowed' : `Retake allowed, last score ${lastPct(quiz)}%`;
    if (phase === 'live' || phase === 'resume') return `${phase === 'live' ? 'Open now' : 'In progress'}, ${quiz.duration} min`;
    return `Opens in ${formatClock((new Date(quiz.startTime) - now) / 1000)}, ${quiz.duration} min`;
  };

  return (
    <div className="space-y-12 md:space-y-16">
      <div className="grid gap-x-20 gap-y-12 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 max-w-2xl">
          <p className="mb-3 text-muted">{new Date(now).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          {loading
            ? <div role="status" aria-label="Loading"><Skeleton className="h-11 w-full max-w-lg" /><Skeleton className="mt-3 h-11 w-3/5" /><Skeleton className="mt-6 h-5 w-72" /><Skeleton className="mt-9 h-12 w-32" /></div>
            : status.quizzes === 'error'
              ? <><h1 className="font-serif text-headline">We couldn’t load your quizzes</h1><p className="mt-4 text-lg text-ink-2">Check your connection and try again.</p><Button variant="primary" size="lg" className="mt-8" onClick={() => retry('quizzes')}>Try again</Button></>
              : <NextStep next={next} now={now} firstName={user.name.split(' ')[0]} onOpenQuiz={openQuiz} onCheckDevice={checkDevice} opening={Boolean(next && isPending(`open:${next.quiz.deploymentId || next.quiz._id}`))} goTo={goTo} />}
        </div>

        <Section title="Also today">
          <DataState status={loading ? 'loading' : status.quizzes} onRetry={() => retry('quizzes')} isEmpty={others.length === 0} empty={<EmptyState compact title="Nothing else today" description="Open quizzes, retakes and the next hour’s starts are listed here." />}>
            <ul className="divide-y divide-line">
              {others.map((row) => {
                const { quiz, phase } = row;
                const waiting = phase === 'prepare' || phase === 'upcoming';
                return (
                  <li key={quiz._id} className="grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-start gap-x-3 py-3.5">
                    <span className="text-sm font-medium">{waiting ? clockTime(quiz.startTime) : <><span className="font-normal text-muted">to</span> {clockTime(quiz.endTime)}</>}</span>
                    <span className="min-w-0">
                      <span className="block break-words text-sm font-medium">{quiz.title}</span>
                      <span className="block text-caption text-muted">{note(row)}</span>
                    </span>
                    {!waiting && <TextLink disabled={isPending(`open:${quiz.deploymentId || quiz._id}`)} onClick={() => openQuiz(quiz)} aria-label={`${ACTIONS[phase]} ${quiz.title}`}>{ACTIONS[phase]}</TextLink>}
                  </li>
                );
              })}
            </ul>
          </DataState>
        </Section>
      </div>

      <Panel as="div" className="grid gap-x-20 gap-y-10 p-5 sm:p-8 lg:grid-cols-[240px_minmax(0,1fr)] lg:p-12">
        <section aria-label="Your average">
          {status.attempts === 'loading' ? <Skeleton className="h-16 w-36" /> : <p className="font-serif text-lead">{summary.avgPct === null ? '–' : <>{summary.avgPct}<span className="text-[0.5em]">%</span></>}</p>}
          <p className="mt-2 text-sm text-muted">{summary.completed === 0 ? 'Your average, after your first quiz' : `Average over ${summary.completed} ${summary.completed === 1 ? 'quiz' : 'quizzes'}`}</p>
          <Facts
            className="mt-6 border-t border-line"
            rows={[
              ['Best score', summary.bestPct === null ? '–' : `${summary.bestPct}%`],
              ['Answered right', summary.correct + summary.incorrect > 0 ? `${summary.correct} of ${summary.correct + summary.incorrect}` : '–'],
              ['Quizzes taken', progress.opened ? `${progress.done} of ${progress.opened} opened` : summary.completed],
              ['Streak', `${streak} ${streak === 1 ? 'day' : 'days'}`],
              ['Best rank', bestRank ? <button key="rank" type="button" className="link -my-2 py-2" onClick={() => goTo('leaderboard')}>{bestRank} in the top 100</button> : '–'],
            ]}
          />
          <TextLink onClick={() => goTo('results')}>See your analytics</TextLink>
        </section>

        <Section title="Your answer sheets" className="@container" actions={recent.length > 0 && <TextLink onClick={() => goTo('history')}>All attempts</TextLink>}>
          <DataState status={status.attempts} onRetry={() => retry('attempts')} isEmpty={recent.length === 0} empty={<EmptyState compact title="No marked sheets yet" description="Every quiz you submit comes back here, one bubble per answer." />}>
            <ul className="divide-y divide-line">
              {recent.map((attempt) => {
                const pct = scorePercent(attempt);
                return (
                  <li key={attempt._id}>
                    <Link to={`/attempt/${attempt._id}/result`} className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-3.5 text-sm @2xl:grid-cols-[88px_minmax(0,1fr)_212px_88px_44px]">
                      <span className="text-muted max-@2xl:order-1 max-@2xl:text-caption">{dayLabel(attemptDate(attempt))}</span>
                      <span className="min-w-0 break-words font-medium decoration-line-2 underline-offset-4 group-hover:underline">{attempt.quiz?.title || 'Untitled quiz'}</span>
                      <AnswerStrip responses={attempt.responses} className="max-@2xl:order-2 max-@2xl:col-span-2" />
                      <span className="text-right max-@2xl:order-1 max-@2xl:text-caption max-@2xl:text-muted">{attempt.score} / {attempt.quiz?.totalMarks ?? '–'}</span>
                      <span className="text-right font-medium max-@2xl:-order-none">{pct === null ? '–' : `${Math.round(pct)}%`}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <AnswerKey className="border-t border-line pt-4" />
          </DataState>
        </Section>
      </Panel>
    </div>
  );
};

export default OverviewTab;
