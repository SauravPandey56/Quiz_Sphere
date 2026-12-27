import React, { useContext, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AuthContext } from '../../auth/context/AuthContext';
import { fetchAttemptById } from '../services/examService';
import { fetchCandidateAttempts, fetchCandidateQuizzes, startQuizAttempt } from '../../candidate/services/candidateService';
import { attemptBelongsToQuiz } from '../../candidate/utils/liveExams';
import { quizPhase } from '../../candidate/utils/candidateStats';
import { formatDateTime, performanceSummary, scorePercent } from '../../admin/utils/adminMetrics';
import { answerAccuracy, resultInsights, secondsTaken } from '../utils/resultInsights';
import { optionValue } from '../components/AnswerOptions';
import { usePageTitle } from '../../../hooks/usePageTitle';
import { formatDuration } from '../../../utils/formatClock';
import QuizSphereLogo from '../../../components/logo/QuizSphereLogo';
import { ThemeToggle } from '../../../components/layout/AppShell';
import { Alert, Bubble, Button, CircledScore, EmptyState, ErrorState, Facts, OPTION_LETTERS, PageLoader, Panel, PenMark, RankedBars, Section, Segmented, isBlank } from '../../../components/ui';

const REASONS = {
  time: 'Time ran out, so your answers were submitted automatically.',
  violations: 'You left the quiz window three times, so it was submitted automatically.',
  ended: 'The administrator ended this quiz, so your answers were submitted automatically.',
};
const OUTCOMES = { correct: 'Right', incorrect: 'Wrong', unanswered: 'Blank' };
const signed = (marks) => (marks < 0 ? `−${Math.abs(marks)}` : String(marks));
const round = (value) => Number(Number(value).toFixed(2));

/** Rows for the question list: every question when we have them, otherwise the recorded answers. */
const questionRows = (result, questions) => {
  const row = (response, extra) => ({
    outcome: isBlank(response) ? 'unanswered' : response.isCorrect ? 'correct' : 'incorrect',
    answer: response?.selectedOption,
    marks: round(response?.marksAwarded || 0),
    ...extra,
  });
  const responses = result.responses || [];
  if (!questions?.length) return responses.map((r, i) => row(r, { key: String(r.question?._id || r.question || i) }));
  const byId = new Map(responses.map((r) => [String(r.question?._id || r.question), r]));
  return questions.map((q) => {
    const response = byId.get(String(q._id));
    return row(response, { key: q._id, text: q.text, letter: OPTION_LETTERS[q.options?.findIndex((opt) => optionValue(opt) === response?.selectedOption)] });
  });
};

const Insights = ({ title, items, fallback }) => (
  <div>
    <h3 className="text-label text-muted">{title}</h3>
    {items.length > 0
      ? <ul className="mt-1.5 space-y-1.5 text-sm">{items.map((item) => <li key={item}>{item}</li>)}</ul>
      : <p className="mt-1.5 text-sm text-muted">{fallback}</p>}
  </div>
);

const AttemptResultPage = () => {
  const { attemptId } = useParams();
  const { state } = useLocation();
  const { user } = useContext(AuthContext);
  const navigate = useNavigate();
  const isCandidate = user?.role === 'candidate';
  usePageTitle('Quiz result');

  const [result, setResult] = useState(state?.result || null);
  const [failed, setFailed] = useState(false);
  const [history, setHistory] = useState([]);
  const [listing, setListing] = useState(null);
  const [filter, setFilter] = useState('all');
  const [retaking, setRetaking] = useState(false);
  const [retakeError, setRetakeError] = useState('');

  const loadResult = () => {
    setFailed(false);
    fetchAttemptById(attemptId).then(setResult).catch(() => setFailed(true));
  };

  useEffect(() => {
    if (!result) loadResult();
    // Loads once per attempt; the submit flow already passes the result along.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptId]);

  // Comparison and retake are extras: the result stands without them.
  useEffect(() => {
    if (!isCandidate) return;
    fetchCandidateAttempts().then(setHistory).catch(() => {});
    fetchCandidateQuizzes().then(setListing).catch(() => {});
  }, [isCandidate, attemptId]);

  if (failed) return <main className="flex min-h-dvh items-center justify-center px-6"><div><ErrorState title="We couldn’t load this result" onRetry={loadResult} /><Button as={Link} to="/" variant="ghost" className="-ml-4">Back to dashboard</Button></div></main>;
  if (!result) return <PageLoader label="Loading your result" />;
  if (result.status === 'in-progress') {
    return (
      <main className="flex min-h-dvh items-center justify-center px-6">
        <EmptyState title="This quiz is still in progress" description="Your result is ready once you submit it." action={<Button as={Link} to={`/attempt/${attemptId}`} variant="primary">Continue quiz</Button>} />
      </main>
    );
  }

  const quiz = state?.quiz || result.quiz;
  const questions = state?.questions;
  const pct = scorePercent({ ...result, quiz });
  const accuracy = answerAccuracy(result);
  const taken = secondsTaken(result);
  const rows = questionRows(result, questions);
  const count = (outcome) => rows.filter((r) => r.outcome === outcome).length;
  const tally = [[result.totalCorrect ?? 0, 'right'], [result.totalIncorrect ?? 0, 'wrong'], [count('unanswered'), 'left blank']].filter(([n], i) => i < 2 || n > 0).map(([n, word]) => `${n} ${word}`).join(', ');
  const visible = rows.map((r, i) => ({ ...r, number: i + 1 })).filter((r) => filter === 'all' || r.outcome === filter);

  const attemptRef = { deploymentId: result.deploymentId || quiz?.deploymentId, quizId: quiz?.quizId || result.quizId };
  const others = history.filter((a) => a.status === 'completed' && String(a._id) !== String(result._id || attemptId));
  const sameQuiz = others.filter((a) => attemptBelongsToQuiz(a, attemptRef) && scorePercent(a) !== null).sort((a, b) => new Date(b.endTime) - new Date(a.endTime));
  const { avgPct } = performanceSummary(others);
  const { strengths, improvements } = resultInsights({ result, quiz, scorePct: pct, questionCount: questions?.length || null, averagePct: avgPct });
  const listed = listing?.find((q) => attemptBelongsToQuiz(attemptRef, q));
  const canRetake = Boolean(listed && quizPhase(listed, history) === 'retake');
  const automatic = REASONS[state?.reason] || (result.lateSubmission || (result.sessionStatus || result.status) === 'auto_submitted' ? 'This quiz was submitted automatically with the answers saved in time.' : '');

  const retake = async () => {
    setRetaking(true);
    setRetakeError('');
    try {
      const session = await startQuizAttempt(listed.deploymentId || listed._id);
      navigate(`/attempt/${session._id}`);
    } catch (err) {
      setRetakeError(err.response?.data?.message || 'The retake could not be started. Check your connection and try again.');
      setRetaking(false);
    }
  };

  const comparison = pct === null ? [] : [
    { key: 'this', label: 'This attempt', value: pct },
    sameQuiz[0] && { key: 'previous', label: 'Previous attempt', note: formatDateTime(sameQuiz[0].endTime), value: scorePercent(sameQuiz[0]) },
    avgPct !== null && { key: 'average', label: 'Average of your other quizzes', value: avgPct },
  ].filter(Boolean);

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-[1360px] items-center justify-between gap-2 px-4 py-4 sm:px-6 lg:px-10">
        <QuizSphereLogo />
        <div className="-mr-2 flex items-center gap-1"><Button as={Link} to="/" size="sm" variant="ghost">Back to dashboard</Button><ThemeToggle /></div>
      </header>

      <main className="mx-auto grid max-w-[1360px] items-start gap-x-20 gap-y-12 px-4 pb-20 pt-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,620px)] lg:px-10 lg:pt-10">
        <div className="min-w-0 space-y-12">
          <section aria-labelledby="result-title">
            <h1 id="result-title" className="font-serif text-headline break-words">{quiz?.title}</h1>
            <p className="mt-3 text-muted">Submitted {formatDateTime(result.endTime)}</p>
            <CircledScore className="-ml-3 mt-8">
              <span className="sr-only">Score </span>{result.score}<span className="text-[0.45em]"> / {quiz?.totalMarks ?? '–'}</span>
            </CircledScore>
            <p className="mt-6 max-w-lg text-lg leading-7">
              {tally}.{result.totalNegativeMarks > 0 && ` Wrong answers cost you ${round(result.totalNegativeMarks)} ${result.totalNegativeMarks === 1 ? 'mark' : 'marks'}.`}
            </p>
            {automatic && <Alert tone="warning" className="mt-5 max-w-lg">{automatic}</Alert>}
            <div className="mt-7 flex flex-wrap gap-2">
              {canRetake && <Button variant="marker" loading={retaking} onClick={retake}>Retake quiz</Button>}
              <Button as="a" href="#answers" variant={canRetake ? 'secondary' : 'primary'} className="lg:hidden">Review answers</Button>
              <Button as={Link} to={isCandidate ? '/?tab=quizzes' : '/'}>{isCandidate ? 'More quizzes' : 'Back to dashboard'}</Button>
            </div>
            {retakeError && <Alert tone="danger" className="mt-4 max-w-lg">{retakeError}</Alert>}
          </section>

          <Section title="How it went">
            <Facts
              rows={[
                ['Score', pct === null ? '–' : `${Math.round(pct)}%`],
                ['Accuracy, right out of answered', accuracy === null ? '–' : `${accuracy}%`],
                ['Time taken', taken === null ? '–' : `${formatDuration(taken)}${quiz?.duration ? ` of ${quiz.duration} min` : ''}`],
              ]}
            />
            <div className="grid gap-x-10 gap-y-6 border-t border-line pt-5 sm:grid-cols-2">
              <Insights title="What went well" items={strengths} fallback="Nothing stands out yet. The next quiz will tell more." />
              <Insights title="Work on" items={improvements} fallback="Nothing to flag in this quiz." />
            </div>
          </Section>

          {isCandidate && (
            <Section title="Next to your other quizzes">
              {comparison.length > 1
                ? <RankedBars label="Score comparison" className="pt-5" rows={comparison.map((row) => ({ ...row, value: `${Math.round(row.value)}%`, share: row.value }))} />
                : <EmptyState compact title="Nothing to compare yet" description="Your next quiz will be measured against this one." />}
            </Section>
          )}
        </div>

        <Panel id="answers" className="scroll-mt-4 pb-2" aria-labelledby="answers-title">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 px-5 pt-5 sm:px-8 sm:pt-7">
            <div>
              <h2 id="answers-title" className="font-serif text-title">Your marked answers</h2>
              {!questions?.length && rows.length > 0 && <p className="mt-1 max-w-md text-caption text-muted">Only the answers you gave are kept. Question texts are shown right after you submit.</p>}
            </div>
            {rows.length > 0 && (
              <Segmented
                label="Filter answers"
                value={filter}
                onChange={setFilter}
                options={[{ value: 'all', label: 'All', count: rows.length }, ...Object.entries(OUTCOMES).map(([value, label]) => ({ value, label, count: count(value) })).filter((o) => o.count > 0)]}
              />
            )}
          </div>
          {rows.length === 0 ? <EmptyState compact title="No answers were recorded" /> : (
            <ol className="mt-4 divide-y divide-line border-t border-line">
              {visible.map((row) => (
                <li key={row.key} className="flex items-start gap-3 py-3.5 pr-5 sm:pr-8">
                  <span className="mt-2.5 h-1 w-3 shrink-0 bg-ink sm:mr-2" aria-hidden="true" />
                  <span className="w-6 shrink-0 text-sm font-medium leading-6">{row.number}</span>
                  <div className="min-w-0 flex-1 text-sm leading-6">
                    {row.text && <p className="mb-1.5 whitespace-pre-wrap break-words font-serif text-base">{row.text}</p>}
                    <p className="flex items-start gap-2.5">
                      {row.letter && <Bubble letter={row.letter} filled />}
                      <span className={row.answer ? 'min-w-0 break-words' : 'text-muted'}>{row.answer || 'Left blank'}</span>
                    </p>
                  </div>
                  <span className="sr-only">{OUTCOMES[row.outcome]}</span>
                  {row.outcome !== 'unanswered' && <PenMark right={row.outcome === 'correct'} />}
                  <span className="w-10 shrink-0 text-right font-serif text-lg leading-6 text-danger">{signed(row.marks)}<span className="sr-only"> marks</span></span>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </main>
    </div>
  );
};

export default AttemptResultPage;
