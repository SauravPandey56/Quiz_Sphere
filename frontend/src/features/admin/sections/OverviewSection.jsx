import React, { useMemo } from 'react';
import { Badge, Button, DataState, EmptyState, RankedBars, Section, Skeleton, Stat, StatStrip } from '../../../components/ui';
import { ChartCard, ChartTable, ScoreTrendChart } from '../../../components/charts/Charts';
import { courseDistribution, dailySeries, formatDateTime, formatShare, recentActivity, relativeTime } from '../utils/adminMetrics';

const TREND_DAYS = 14;
const count = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** One group of quizzes that need a decision or are running, three at most. */
const QuizGroup = ({ title, items, empty, detail, badge, onOpen }) => (
  <Section title={title} actions={items.length > 0 && <Button size="sm" variant="ghost" className="-my-2 -mr-3" onClick={onOpen}>{items.length > 3 ? `View all ${items.length}` : 'View'}<span className="sr-only"> {title.toLowerCase()}</span></Button>}>
    {items.length === 0 ? <p className="py-4 text-sm text-muted">{empty}</p> : (
      <ul className="divide-y divide-line">
        {items.slice(0, 3).map((q) => (
          <li key={q._id} className="py-3.5">
            <p className="flex items-baseline justify-between gap-3"><span className="min-w-0 break-words text-card">{q.title}</span>{badge?.(q)}</p>
            <p className="mt-0.5 break-words text-caption text-muted">{detail(q)}</p>
          </li>
        ))}
      </ul>
    )}
  </Section>
);

const OverviewSection = ({ users, quizzes, performance, courses, feedbacks, status, retry, onNavigate, liveQuizzes }) => {
  const counts = useMemo(() => {
    const byRole = { candidate: 0, examiner: 0, admin: 0 };
    for (const u of users) byRole[u.role] = (byRole[u.role] || 0) + 1;
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return {
      byRole,
      review: quizzes.filter((q) => q.status === 'REVIEW'),
      approved: quizzes.filter((q) => q.status === 'APPROVED').length,
      permission: quizzes.filter((q) => q.updatePermissionStatus === 'pending'),
      lastWeek: performance.filter((p) => new Date(p.endTime || p.updatedAt || 0).getTime() >= weekAgo).length,
    };
  }, [users, quizzes, performance]);

  const trend = useMemo(() => dailySeries(performance, TREND_DAYS), [performance]);
  const trendHasData = trend.some((d) => d.attempts > 0);
  const distribution = useMemo(() => courseDistribution(quizzes, courses, 3), [quizzes, courses]);
  const activity = useMemo(() => recentActivity(performance, feedbacks, 7), [performance, feedbacks]);

  const loading = (...keys) => keys.some((k) => status[k] === 'loading');
  const waiting = counts.review.length + counts.permission.length;

  return (
    <div className="space-y-14">
      <div>
        <p className="mb-3 text-muted">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        {loading('quizzes')
          ? <Skeleton className="h-11 w-full max-w-lg" />
          : <h1 className="font-serif text-headline">{status.quizzes === 'error' ? 'Dashboard' : waiting === 0 ? 'No quiz is waiting for you' : `${count(waiting, 'quiz needs', 'quizzes need')} your decision`}</h1>}
        <div className="mt-10">
          <DataState status={status.quizzes} onRetry={() => retry('quizzes')}>
            <div className="grid gap-x-12 gap-y-10 md:grid-cols-2 xl:grid-cols-3">
              <QuizGroup title="Awaiting approval" empty="No quizzes are waiting for review" items={counts.review} detail={(q) => (q.examiner?.name ? `By ${q.examiner.name}` : 'Examiner unknown')} onOpen={() => onNavigate('quizzes', { status: 'REVIEW' })} />
              <QuizGroup title="Edit requests" empty="No examiner is asking to edit" items={counts.permission} detail={(q) => (q.updatePermissionMessage ? `“${q.updatePermissionMessage}”` : 'No message')} onOpen={() => onNavigate('quizzes', { requests: true })} />
              <QuizGroup
                title="Live and upcoming exams"
                empty="No exam is live or about to start"
                items={liveQuizzes}
                detail={(q) => (q.state === 'LIVE' ? `Ends ${formatDateTime(q.endTime)}` : `Starts ${formatDateTime(q.startTime)}`)}
                badge={(q) => <Badge tone={q.isPaused ? 'warning' : q.state === 'LIVE' ? 'success' : 'neutral'} dot={q.state === 'LIVE' && !q.isPaused}>{q.isPaused ? 'Paused' : q.state === 'LIVE' ? 'Live' : 'Upcoming'}</Badge>}
                onOpen={() => onNavigate('quizzes', { state: 'ACTIVE' })}
              />
            </div>
          </DataState>
        </div>
      </div>

      <StatStrip className="border-y border-line py-8">
        <Stat label="Attempts" value={performance.length.toLocaleString()} loading={loading('performance')} footnote={`${counts.lastWeek.toLocaleString()} in the last 7 days`} onClick={() => onNavigate('results')} />
        <Stat label="Quizzes" value={quizzes.length.toLocaleString()} loading={loading('quizzes')} footnote={`${counts.approved.toLocaleString()} approved, ${counts.review.length} in review`} onClick={() => onNavigate('quizzes')} />
        <Stat label="Users" value={users.length.toLocaleString()} loading={loading('users')} footnote={`${count(counts.byRole.candidate, 'candidate')}, ${count(counts.byRole.examiner, 'examiner')}`} onClick={() => onNavigate('users')} />
      </StatStrip>

      <div className="grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <ChartCard
          title="Performance trend"
          description={`Average score per day, last ${TREND_DAYS} days`}
          table={trendHasData && (
            <ChartTable
              caption={`Average score and attempts per day, last ${TREND_DAYS} days`}
              columns={[
                { key: 'label', label: 'Day' },
                { key: 'attempts', label: 'Attempts', align: 'right' },
                { key: 'avgPct', label: 'Average score', align: 'right', render: (r) => (r.avgPct === null ? '–' : `${r.avgPct}%`) },
              ]}
              rows={[...trend].reverse()}
            />
          )}
        >
          <DataState
            status={status.performance}
            onRetry={() => retry('performance')}
            loading={<Skeleton className="h-72 w-full" />}
            isEmpty={!trendHasData}
            empty={<EmptyState compact title="No attempts in the last two weeks" description="Scores appear here as soon as candidates submit approved quizzes." />}
          >
            <ScoreTrendChart data={trend} height={288} />
          </DataState>
        </ChartCard>

        <Section title="Quizzes by course" description={distribution.total > 0 ? `${count(distribution.total, 'quiz', 'quizzes')} in total` : undefined}>
          <DataState
            status={status.quizzes}
            onRetry={() => retry('quizzes')}
            isEmpty={distribution.total === 0}
            empty={<EmptyState compact title="No quizzes yet" description="Once examiners create quizzes, their split across courses shows here." />}
          >
            <RankedBars label="Quizzes by course" className="pt-5" rows={distribution.slices.map((s) => ({ key: s.id, label: s.name, note: formatShare(s.share), value: s.value.toLocaleString(), share: s.share * 100 }))} />
          </DataState>
        </Section>
      </div>

      <Section title="Recent activity" description="Latest submissions and support messages">
        <DataState
          status={status.performance === 'error' && status.feedbacks === 'error' ? 'error' : (loading('performance', 'feedbacks') ? 'loading' : 'ready')}
          onRetry={() => { retry('performance'); retry('feedbacks'); }}
          isEmpty={activity.length === 0}
          empty={<EmptyState compact title="No activity yet" description="Submissions and support messages will be listed here." />}
        >
          <ul className="divide-y divide-line">
            {activity.map((item) => (
              <li key={item.id}>
                <button type="button" onClick={() => onNavigate(item.kind === 'feedback' ? 'feedback' : 'results')} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6 gap-y-0.5 py-3.5 text-left text-sm hover:bg-surface-3 focus-visible:-outline-offset-2 md:grid-cols-[136px_minmax(0,1fr)_auto]">
                  <span className="text-caption text-muted max-md:order-2" title={formatDateTime(item.at)}>{relativeTime(item.at)}</span>
                  <span className="min-w-0 break-words"><span className="font-medium">{item.title}</span> <span className="text-muted">{item.kind === 'feedback' ? 'sent a message:' : 'submitted'}</span> {item.detail}</span>
                  {item.kind === 'submission' && item.total > 0 && <span className="text-right font-medium max-md:order-1">{item.score} / {item.total}</span>}
                  {item.kind === 'feedback' && item.unread && <Badge tone="warning" className="max-md:order-1">Unread</Badge>}
                </button>
              </li>
            ))}
          </ul>
        </DataState>
      </Section>
    </div>
  );
};

export default OverviewSection;
