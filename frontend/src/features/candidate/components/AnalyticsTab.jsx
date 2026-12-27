import React, { Suspense, lazy } from 'react';
import { quizComparison } from '../../admin/utils/adminMetrics';
import { candidateSummary, scoreHistory } from '../utils/candidateStats';
import { AnswerSplit, Button, EmptyState, ErrorState, RankedBars, Section, Skeleton, Stat, StatStrip } from '../../../components/ui';

const AnalyticsCharts = lazy(() => import('./AnalyticsCharts'));

const AnalyticsTab = ({ completedAttempts, status, retry, goTo }) => {
  if (status.attempts === 'error') return <ErrorState onRetry={() => retry('attempts')} />;
  const loading = status.attempts === 'loading';
  if (!loading && completedAttempts.length === 0) {
    return <EmptyState title="Your analytics start with your first quiz" description="Complete a quiz to see your score trend, accuracy and strongest topics." action={<Button variant="primary" onClick={() => goTo('quizzes')}>Find a quiz</Button>} />;
  }

  const summary = candidateSummary(completedAttempts);
  const history = scoreHistory(completedAttempts);
  const byScore = quizComparison(completedAttempts, Infinity).filter((q) => q.avgPct !== null).sort((a, b) => b.avgPct - a.avgPct);
  const weakest = byScore.length > 1 ? byScore.at(-1) : null;
  const chartLoading = <Skeleton className="h-96 w-full" />;

  return (
    <div className="space-y-14">
      <StatStrip>
        <Stat lead label="Average score" loading={loading} value={summary.avgPct === null ? '–' : `${summary.avgPct}%`} footnote={`Across ${summary.completed} ${summary.completed === 1 ? 'quiz' : 'quizzes'}`} />
        <Stat label="Best score" loading={loading} value={summary.bestPct === null ? '–' : `${summary.bestPct}%`} footnote="Your highest result" />
        <Stat label="Accuracy" loading={loading} value={summary.accuracy === null ? '–' : `${summary.accuracy}%`} footnote="Right out of answered" />
        <Stat label="Marks lost" loading={loading} value={summary.negative} footnote="To wrong answers" />
      </StatStrip>

      {loading ? chartLoading : (
        <>
          <div className="grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Suspense fallback={chartLoading}><AnalyticsCharts history={history} /></Suspense>
            <div className="space-y-10">
              <Section title="All your answers" description="Across every completed quiz"><div className="pt-5"><AnswerSplit correct={summary.correct} incorrect={summary.incorrect} /></div></Section>
              {weakest && (
                <div>
                  <h2 className="text-label text-muted">Go over this next</h2>
                  <p className="mt-2 font-serif text-title leading-10 break-words"><span className="highlight highlight-on highlight-title">{weakest.title}</span></p>
                  <p className="mt-2 text-sm text-ink-2">{weakest.avgPct}% on average, your lowest score</p>
                </div>
              )}
            </div>
          </div>
          <Section title="Score by quiz" description="Strongest first">
            <RankedBars
              label="Score by quiz"
              className="pt-5 lg:columns-2 lg:gap-16 *:break-inside-avoid"
              rows={byScore.map((row) => ({ key: row.id, label: row.title, note: row.attempts > 1 ? `${row.attempts} attempts` : undefined, value: `${row.avgPct}%`, share: row.avgPct }))}
            />
          </Section>
        </>
      )}
    </div>
  );
};

export default AnalyticsTab;
