import React, { useMemo } from 'react';
import { Activity, ArrowRight, ClipboardCheck, FilePen, FileText, Layers, MessageSquare, Radio, TrendingUp, Users } from 'lucide-react';
import { Avatar, Badge, Button, DataState, EmptyState, Panel, PanelHeader, Skeleton, StatCard } from '../components/ui/AdminUI';
import { ChartCard, ChartTable, DistributionDonut, ScoreTrendChart } from '../components/charts/AdminCharts';
import { courseDistribution, dailySeries, formatDateTime, formatShare, recentActivity, relativeTime } from '../utils/adminMetrics';

const TREND_DAYS = 14;

const ChartSkeleton = ({ height = 260 }) => (
  <div className="flex items-end gap-2" style={{ height }} aria-busy="true" aria-label="Loading chart">
    {[40, 65, 50, 80, 55, 70, 45, 85, 60, 75].map((h, i) => <Skeleton key={i} className="flex-1" style={{ height: `${h}%` }} />)}
  </div>
);

const OverviewSection = ({ users, quizzes, performance, courses, feedbacks, status, retry, onNavigate, liveQuizzes }) => {
  const counts = useMemo(() => {
    const byRole = { candidate: 0, examiner: 0, admin: 0 };
    for (const u of users) byRole[u.role] = (byRole[u.role] || 0) + 1;
    const review = quizzes.filter((q) => q.status === 'REVIEW');
    const approved = quizzes.filter((q) => q.status === 'APPROVED').length;
    const permission = quizzes.filter((q) => q.updatePermissionStatus === 'pending');
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const lastWeek = performance.filter((p) => new Date(p.endTime || p.updatedAt || 0).getTime() >= weekAgo).length;
    return { byRole, review, approved, permission, lastWeek };
  }, [users, quizzes, performance]);

  const trend = useMemo(() => dailySeries(performance, TREND_DAYS), [performance]);
  const trendHasData = trend.some((d) => d.attempts > 0);
  const distribution = useMemo(() => courseDistribution(quizzes, courses, 3), [quizzes, courses]);
  const activity = useMemo(() => recentActivity(performance, feedbacks, 7), [performance, feedbacks]);

  const loading = (...keys) => keys.some((k) => status[k] === 'loading');

  return (
    <div className="adm-enter space-y-6">
      {/* KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Total users"
          value={users.length.toLocaleString()}
          icon={Users}
          accent="primary"
          loading={loading('users')}
          footnote={`${counts.byRole.candidate.toLocaleString()} candidates · ${counts.byRole.examiner.toLocaleString()} examiners`}
          onClick={() => onNavigate('users')}
        />
        <StatCard
          label="Total quizzes"
          value={quizzes.length.toLocaleString()}
          icon={FileText}
          accent="info"
          loading={loading('quizzes')}
          footnote={`${counts.approved.toLocaleString()} approved · ${counts.review.length} in review`}
          onClick={() => onNavigate('quizzes')}
        />
        <StatCard
          label="Total attempts"
          value={performance.length.toLocaleString()}
          icon={Activity}
          accent="success"
          loading={loading('performance')}
          footnote={`${counts.lastWeek.toLocaleString()} in the last 7 days`}
          onClick={() => onNavigate('results')}
        />
        <StatCard
          label="Pending updates"
          value={counts.permission.length.toLocaleString()}
          icon={FilePen}
          accent="gold"
          highlight={counts.permission.length > 0}
          loading={loading('quizzes')}
          footnote={counts.permission.length > 0 ? 'Edit requests waiting for you' : 'No edit requests waiting'}
          onClick={() => onNavigate('quizzes', { requests: true })}
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <ChartCard
          className="lg:col-span-3"
          title="Performance trend"
          description={`Average score per day, last ${TREND_DAYS} days`}
          icon={TrendingUp}
          table={trendHasData && (
            <ChartTable
              caption={`Average score and attempts per day, last ${TREND_DAYS} days`}
              columns={[
                { key: 'label', label: 'Day' },
                { key: 'attempts', label: 'Attempts', align: 'right' },
                { key: 'avgPct', label: 'Average score', align: 'right', render: (r) => (r.avgPct === null ? '—' : `${r.avgPct}%`) },
              ]}
              rows={[...trend].reverse()}
            />
          )}
        >
          <DataState
            status={status.performance}
            onRetry={() => retry('performance')}
            loading={<ChartSkeleton />}
            isEmpty={!trendHasData}
            empty={<EmptyState icon={TrendingUp} title="No attempts in the last two weeks" description="Scores appear here as soon as candidates submit approved quizzes." />}
          >
            <ScoreTrendChart data={trend} />
          </DataState>
        </ChartCard>

        <ChartCard
          className="lg:col-span-2"
          title="Course distribution"
          description="Quizzes per course"
          icon={Layers}
          table={distribution.total > 0 && (
            <ChartTable
              caption="Quizzes per course"
              columns={[
                { key: 'name', label: 'Course' },
                { key: 'value', label: 'Quizzes', align: 'right' },
                { key: 'share', label: 'Share', align: 'right', render: (r) => formatShare(r.share) },
              ]}
              rows={distribution.slices}
            />
          )}
        >
          <DataState
            status={status.quizzes === 'ready' && status.courses === 'error' ? 'ready' : status.quizzes}
            onRetry={() => retry('quizzes')}
            loading={<div className="flex items-center gap-5"><Skeleton className="w-[176px] h-[176px] rounded-full" /><div className="flex-1 space-y-3">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-3" />)}</div></div>}
            isEmpty={distribution.total === 0}
            empty={<EmptyState icon={Layers} title="No quizzes yet" description="Once examiners create quizzes, their split across courses shows here." />}
          >
            <DistributionDonut slices={distribution.slices} total={distribution.total} centerLabel="Quizzes" />
          </DataState>
        </ChartCard>
      </div>

      {/* Activity + attention */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <Panel className="lg:col-span-3 flex flex-col">
          <PanelHeader title="Recent activity" description="Latest submissions and support messages" icon={Activity} />
          <DataState
            status={status.performance === 'error' && status.feedbacks === 'error' ? 'error' : (loading('performance', 'feedbacks') ? 'loading' : 'ready')}
            onRetry={() => { retry('performance'); retry('feedbacks'); }}
            isEmpty={activity.length === 0}
            empty={<EmptyState compact icon={Activity} title="No activity yet" description="Submissions and support messages will be listed here." />}
          >
            <ul className="px-2 pb-2">
              {activity.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate(item.kind === 'feedback' ? 'feedback' : 'results')}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[var(--adm-radius)] text-left hover:bg-[var(--adm-surface-2)] transition-colors"
                  >
                    {item.kind === 'feedback'
                      ? <span className="w-9 h-9 rounded-full bg-[var(--adm-info-soft)] text-[var(--adm-info)] flex items-center justify-center shrink-0"><MessageSquare size={16} aria-hidden="true" /></span>
                      : <Avatar name={item.title} size={36} />}
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] text-[var(--adm-text)] truncate">
                        <strong className="font-semibold">{item.title}</strong>
                        <span className="text-[var(--adm-muted)]">{item.kind === 'feedback' ? ' sent a message' : ' submitted a quiz'}</span>
                      </span>
                      <span className="block text-xs text-[var(--adm-text-2)] truncate">{item.detail}</span>
                      <span className="block text-[11px] text-[var(--adm-faint)]" title={formatDateTime(item.at)}>{relativeTime(item.at)}</span>
                    </span>
                    {item.kind === 'submission' && item.total > 0 && (
                      <Badge tone="neutral" className="adm-num">{item.score} / {item.total}</Badge>
                    )}
                    {item.kind === 'feedback' && item.unread && <Badge tone="gold" dot>Unread</Badge>}
                  </button>
                </li>
              ))}
            </ul>
          </DataState>
        </Panel>

        <Panel className="lg:col-span-2 flex flex-col">
          <PanelHeader title="Needs your attention" description="Approvals, requests and running exams" icon={ClipboardCheck} />
          <DataState status={status.quizzes} onRetry={() => retry('quizzes')} isEmpty={false}>
            <div className="px-5 pb-5 space-y-4">
              <AttentionGroup
                title="Awaiting approval"
                empty="No quizzes are waiting for review."
                items={counts.review}
                render={(q) => (
                  <>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-semibold text-[var(--adm-text)] truncate">{q.title}</span>
                      <span className="block text-[11px] text-[var(--adm-muted)] truncate">{q.examiner?.name ? `by ${q.examiner.name}` : 'Examiner unknown'}</span>
                    </span>
                    <Badge tone="primary">Review</Badge>
                  </>
                )}
                onOpen={() => onNavigate('quizzes', { status: 'REVIEW' })}
              />
              <AttentionGroup
                title="Edit requests"
                empty="No edit requests."
                items={counts.permission}
                render={(q) => (
                  <>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-semibold text-[var(--adm-text)] truncate">{q.title}</span>
                      <span className="block text-[11px] text-[var(--adm-muted)] truncate">{q.updatePermissionMessage ? `“${q.updatePermissionMessage}”` : 'No message'}</span>
                    </span>
                    <Badge tone="gold">Request</Badge>
                  </>
                )}
                onOpen={() => onNavigate('quizzes', { requests: true })}
              />
              <AttentionGroup
                title="Live and upcoming exams"
                empty="No exam is live or about to start."
                items={liveQuizzes}
                icon={Radio}
                render={(q) => (
                  <>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-semibold text-[var(--adm-text)] truncate">{q.title}</span>
                      <span className="block text-[11px] text-[var(--adm-muted)] truncate">{q.state === 'LIVE' ? `Ends ${formatDateTime(q.endTime)}` : `Starts ${formatDateTime(q.startTime)}`}</span>
                    </span>
                    <Badge tone={q.isPaused ? 'warning' : q.state === 'LIVE' ? 'success' : 'info'} dot>{q.isPaused ? 'Paused' : q.state === 'LIVE' ? 'Live' : 'Upcoming'}</Badge>
                  </>
                )}
                onOpen={() => onNavigate('quizzes', { state: 'ACTIVE' })}
              />
            </div>
          </DataState>
        </Panel>
      </div>
    </div>
  );
};

const AttentionGroup = ({ title, items, empty, render, onOpen }) => (
  <div>
    <div className="flex items-center justify-between mb-2">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--adm-muted)]">
        {title} <span className="adm-num text-[var(--adm-text-2)]">· {items.length}</span>
      </p>
      {items.length > 0 && (
        <Button size="xs" variant="ghost" onClick={onOpen}>View <ArrowRight size={12} aria-hidden="true" /></Button>
      )}
    </div>
    {items.length === 0
      ? <p className="text-xs text-[var(--adm-faint)]">{empty}</p>
      : (
        <ul className="space-y-1.5">
          {items.slice(0, 3).map((q) => (
            <li key={q._id} className="flex items-center gap-3 p-2.5 rounded-[var(--adm-radius)] bg-[var(--adm-surface-2)] border border-[var(--adm-border)]">{render(q)}</li>
          ))}
          {items.length > 3 && <li className="text-[11px] text-[var(--adm-muted)] pl-1">+{items.length - 3} more</li>}
        </ul>
      )}
  </div>
);

export default OverviewSection;
