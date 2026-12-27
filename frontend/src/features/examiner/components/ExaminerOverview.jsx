import React, { Suspense, lazy } from 'react';
import { countActiveQuizzes, EXAM_PHASE_META, examPhase } from '../../../utils/quizStatus';
import { dailySeries, formatDateTime, recentActivity, relativeTime } from '../../admin/utils/adminMetrics';
import { Badge, Button, DataState, EmptyState, ErrorState, Section, Skeleton, Stat, StatStrip } from '../../../components/ui';

const ScoreTrendChart = lazy(() => import('../../../components/charts/Charts').then((m) => ({ default: m.ScoreTrendChart })));

const TREND_DAYS = 30;
const EXAM_PHASES = ['LIVE', 'PAUSED', 'STARTING', 'SCHEDULED'];

const QuizRow = ({ quiz, detail, badge, onOpen }) => (
  <li>
    <button type="button" onClick={onOpen} className="group flex w-full items-baseline gap-4 py-3.5 text-left focus-visible:-outline-offset-2">
      <span className="min-w-0 flex-1">
        <span className="block break-words text-card decoration-line-2 underline-offset-4 group-hover:underline">{quiz.title}</span>
        <span className="mt-0.5 block text-caption text-muted">{detail}</span>
      </span>
      {badge}
    </button>
  </li>
);

const ExaminerOverview = ({ quizzes, stats, completedAttempts, status, retry, setActiveTab, openBuilder }) => {
  const trend = dailySeries(completedAttempts, TREND_DAYS);
  const recent = recentActivity(completedAttempts, [], 6);
  const exams = quizzes
    .filter((q) => EXAM_PHASES.includes(examPhase(q)))
    .sort((a, b) => EXAM_PHASES.indexOf(examPhase(a)) - EXAM_PHASES.indexOf(examPhase(b)) || new Date(a.startTime) - new Date(b.startTime))
    .slice(0, 5);
  const toFinish = quizzes.filter((q) => q.status === 'DRAFT' || q.updatePermissionStatus === 'granted');
  const live = quizzes.filter((q) => examPhase(q) === 'LIVE');
  const inReview = quizzes.filter((q) => q.status === 'REVIEW').length;
  const loadingQuizzes = status.quizzes === 'loading';

  // The one thing worth knowing first, from the quiz list.
  let headline = 'Everything is submitted or approved';
  if (status.quizzes === 'error') headline = 'Dashboard';
  else if (live.length === 1) headline = `${live[0].title} is running now`;
  else if (live.length > 1) headline = `${live.length} of your exams are running now`;
  else if (toFinish.length > 0) headline = `${toFinish.length} ${toFinish.length === 1 ? 'quiz is' : 'quizzes are'} waiting for your questions`;
  else if (quizzes.length === 0) headline = 'Create your first quiz';

  return (
    <div className="space-y-14">
      <div>
        <p className="mb-3 text-muted">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        {loadingQuizzes ? <Skeleton className="h-11 w-full max-w-lg" /> : <h1 className="max-w-3xl break-words font-serif text-headline">{headline}</h1>}
        <Button variant="marker" size="lg" className="mt-7" onClick={() => setActiveTab('create')}>Create a quiz</Button>
      </div>

      <div className="grid items-start gap-x-16 gap-y-12 lg:grid-cols-2">
        <Section title="Live and scheduled" description="Your approved exams, soonest first">
          <DataState status={status.quizzes} onRetry={() => retry('quizzes')} isEmpty={exams.length === 0} empty={<EmptyState compact title="No exams scheduled" description="Approved quizzes appear here once they have an exam window." />}>
            <ul className="divide-y divide-line">
              {exams.map((q) => {
                const phase = examPhase(q);
                const running = phase === 'LIVE' || phase === 'PAUSED';
                return <QuizRow key={q._id} quiz={q} detail={running ? `Closes ${formatDateTime(q.endTime)}` : `Opens ${formatDateTime(q.startTime)}`} badge={<Badge tone={EXAM_PHASE_META[phase].tone} dot={phase === 'LIVE'}>{EXAM_PHASE_META[phase].label}</Badge>} onOpen={() => openBuilder(q)} />;
              })}
            </ul>
          </DataState>
        </Section>

        <Section title="Ready for you" description="Quizzes you can edit right now">
          <DataState
            status={status.quizzes}
            onRetry={() => retry('quizzes')}
            isEmpty={toFinish.length === 0}
            empty={quizzes.length === 0
              ? <EmptyState compact title="No quizzes yet" description="Set one up in four short steps, then add its questions." />
              : <EmptyState compact title="Nothing left to finish" description="Every quiz is submitted or approved." />}
          >
            <ul className="divide-y divide-line">
              {toFinish.slice(0, 5).map((q) => (
                <QuizRow
                  key={q._id}
                  quiz={q}
                  detail={q.status === 'DRAFT' ? 'Add questions, then submit it for review' : 'An administrator unlocked this quiz for changes'}
                  badge={<Badge tone={q.status === 'DRAFT' ? 'neutral' : 'accent'}>{q.status === 'DRAFT' ? 'Draft' : 'Unlocked'}</Badge>}
                  onOpen={() => openBuilder(q)}
                />
              ))}
            </ul>
          </DataState>
        </Section>
      </div>

      <div className="border-y border-line py-8">
        {status.stats === 'error' && status.quizzes === 'error' ? <ErrorState compact onRetry={() => { retry('stats'); retry('quizzes'); }} /> : (
          <StatStrip>
            <Stat label="Average score" value={stats?.avgScore ?? '–'} loading={status.stats === 'loading'} footnote="Across all your quizzes" onClick={() => setActiveTab('analytics')} />
            <Stat label="Candidates" value={stats?.totalStudents ?? '–'} loading={status.stats === 'loading'} footnote="Took at least one quiz" onClick={() => setActiveTab('analytics')} />
            <Stat label="Your quizzes" value={quizzes.length} loading={loadingQuizzes} footnote={inReview > 0 ? `${inReview} in review` : 'None in review'} onClick={() => setActiveTab('quizzes')} />
            <Stat label="Active exams" value={countActiveQuizzes(quizzes)} loading={loadingQuizzes} footnote="Approved and not finished" />
          </StatStrip>
        )}
      </div>

      <div className="grid items-start gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Section
          title="Score trend"
          description={`Average score per day, last ${TREND_DAYS} days`}
          actions={completedAttempts.length > 0 && <Button size="sm" variant="ghost" className="-my-2 -mr-3" onClick={() => setActiveTab('analytics')}>Open analytics</Button>}
        >
          <div className="pt-5">
            <DataState
              status={status.attempts}
              onRetry={() => retry('attempts')}
              loading={<Skeleton className="h-72 w-full" />}
              isEmpty={!trend.some((day) => day.attempts > 0)}
              empty={<EmptyState compact title="No results in the last 30 days" description="Scores appear here when candidates submit." />}
            >
              <Suspense fallback={<Skeleton className="h-72 w-full" />}><ScoreTrendChart data={trend} height={288} /></Suspense>
            </DataState>
          </div>
        </Section>

        <Section title="Latest results" description="Newest submissions to your quizzes">
          <DataState status={status.attempts} onRetry={() => retry('attempts')} isEmpty={recent.length === 0} empty={<EmptyState compact title="No submissions yet" />}>
            <ul className="divide-y divide-line">
              {recent.map((item) => (
                <li key={item.id} className="flex items-baseline gap-4 py-3 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-medium">{item.title}</span>
                    <span className="block break-words text-caption text-muted">{item.detail}, {relativeTime(item.at)}</span>
                  </span>
                  <span className="shrink-0 font-medium">{item.score}<span className="font-normal text-muted"> / {item.total ?? '–'}</span></span>
                </li>
              ))}
            </ul>
          </DataState>
        </Section>
      </div>
    </div>
  );
};

export default ExaminerOverview;
