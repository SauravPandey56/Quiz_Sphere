import React, { useEffect, useMemo, useState } from 'react';
import { Activity, Award, BarChart3, Gauge, ListOrdered, Target, TrendingUp, Users, X } from 'lucide-react';
import {
  Avatar, Badge, Button, DataState, EmptyState, MobileCard, Pagination, Panel, PanelHeader, SearchInput, SelectInput, Skeleton, StatCard, Table, Td, Th, Tr,
} from '../components/ui/AdminUI';
import { ChartCard, ChartTable, CountBarChart, QuizScoreBars, ScoreTrendChart } from '../components/charts/AdminCharts';
import {
  dailySeries, formatDateTime, matchesQuery, paginate, performanceSummary, quizComparison, scoreHistogram, scorePercent,
} from '../utils/adminMetrics';

const PAGE_SIZE = 15;
const RANGES = { 14: 'Last 14 days', 30: 'Last 30 days', 90: 'Last 90 days' };

// Display bands for a single score, as before the redesign (not a pass/fail rule).
const scoreTone = (pct) => {
  if (pct === null) return 'neutral';
  if (pct > 80) return 'success';
  if (pct > 50) return 'warning';
  return 'danger';
};

const ChartSkeleton = ({ height = 240 }) => (
  <div className="flex items-end gap-2" style={{ height }} aria-busy="true" aria-label="Loading chart">
    {[30, 55, 45, 70, 50, 85, 60, 40, 75, 65].map((h, i) => <Skeleton key={i} className="flex-1" style={{ height: `${h}%` }} />)}
  </div>
);

const AnalyticsSection = ({ performance, status, retry }) => {
  const [range, setRange] = useState('30');
  const [query, setQuery] = useState('');
  const [quizFilter, setQuizFilter] = useState('all');
  const [page, setPage] = useState(1);

  const summary = useMemo(() => performanceSummary(performance), [performance]);
  const days = Number(range);
  const series = useMemo(() => dailySeries(performance, days), [performance, days]);
  const seriesHasData = series.some((d) => d.attempts > 0);
  const histogram = useMemo(() => scoreHistogram(performance), [performance]);
  const byQuiz = useMemo(() => quizComparison(performance, 8), [performance]);
  const quizOptions = useMemo(() => quizComparison(performance, Infinity).sort((a, b) => a.title.localeCompare(b.title)), [performance]);

  const rows = useMemo(() => performance.filter((p) => (quizFilter === 'all' || String(p.quizId || p.quiz?._id) === quizFilter)
    && matchesQuery(query, p.candidate?.name, p.candidate?.email, p.quiz?.title, p.quiz?.course?.name, p.candidate?.universityCampus, p.candidate?.branch)), [performance, quizFilter, query]);

  useEffect(() => { setPage(1); }, [query, quizFilter]);
  const pageData = paginate(rows, page, PAGE_SIZE);
  const loading = status.performance === 'loading';
  const fmtPct = (v) => (v === null ? '—' : `${v}%`);

  const scoreBadge = (p) => {
    const pct = scorePercent(p);
    return (
      <Badge tone={scoreTone(pct)} className="adm-num">
        {p.score} / {p.quiz?.totalMarks ?? '—'}{pct !== null && <span className="opacity-75 font-medium"> · {Math.round(pct)}%</span>}
      </Badge>
    );
  };

  return (
    <div className="adm-enter space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard label="Submitted attempts" value={summary.attempts.toLocaleString()} icon={Activity} accent="primary" loading={loading} footnote={`Across ${summary.quizzes.toLocaleString()} approved ${summary.quizzes === 1 ? 'quiz' : 'quizzes'}`} />
        <StatCard label="Candidates assessed" value={summary.candidates.toLocaleString()} icon={Users} accent="info" loading={loading} footnote={summary.candidates ? `${(summary.attempts / summary.candidates).toFixed(1)} attempts per candidate` : 'No candidates yet'} />
        <StatCard label="Average score" value={fmtPct(summary.avgPct)} icon={Gauge} accent="success" loading={loading} footnote="Mean of score ÷ total marks" />
        <StatCard label="Highest score" value={fmtPct(summary.bestPct)} icon={Award} accent="gold" highlight={summary.bestPct !== null} loading={loading} footnote="Best single attempt" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <ChartCard
          title="Participation"
          description={`Submitted attempts per day · ${RANGES[range].toLowerCase()}`}
          icon={BarChart3}
          actions={(
            <>
              <label className="sr-only" htmlFor="adm-an-range">Time range</label>
              <SelectInput id="adm-an-range" value={range} onChange={(e) => setRange(e.target.value)} className="w-auto! h-8! text-xs!">
                {Object.entries(RANGES).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </SelectInput>
            </>
          )}
          table={seriesHasData && (
            <ChartTable caption="Attempts and average score per day" columns={[
              { key: 'label', label: 'Day' },
              { key: 'attempts', label: 'Attempts', align: 'right' },
              { key: 'avgPct', label: 'Average score', align: 'right', render: (r) => fmtPct(r.avgPct) },
            ]} rows={[...series].reverse()} />
          )}
        >
          <DataState status={status.performance} onRetry={() => retry('performance')} loading={<ChartSkeleton />} isEmpty={!seriesHasData}
            empty={<EmptyState icon={BarChart3} title="No attempts in this period" description="Pick a longer range or check back after the next exam." />}>
            <CountBarChart data={series} dataKey="attempts" valueLabel="Attempts" ariaLabel="Submitted attempts per day"
              tooltipTitle={(row) => row.date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} />
          </DataState>
        </ChartCard>

        <ChartCard
          title="Score trend"
          description={`Average score per day · ${RANGES[range].toLowerCase()}`}
          icon={TrendingUp}
        >
          <DataState status={status.performance} onRetry={() => retry('performance')} loading={<ChartSkeleton />} isEmpty={!seriesHasData}
            empty={<EmptyState icon={TrendingUp} title="No scores in this period" description="Average scores appear once candidates submit." />}>
            <ScoreTrendChart data={series} height={240} />
          </DataState>
        </ChartCard>

        <ChartCard
          title="Score distribution"
          description={`${histogram.scored.toLocaleString()} scored attempts in 10-point score bands (%)`}
          icon={Target}
          table={histogram.scored > 0 && (
            <ChartTable caption="Attempts per score band" columns={[
              { key: 'label', label: 'Score band' },
              { key: 'count', label: 'Attempts', align: 'right' },
            ]} rows={histogram.rows} />
          )}
        >
          <DataState status={status.performance} onRetry={() => retry('performance')} loading={<ChartSkeleton />} isEmpty={histogram.scored === 0}
            empty={<EmptyState icon={Target} title="No scored attempts yet" />}>
            <CountBarChart data={histogram.rows} dataKey="count" tickKey="tick" showAllTicks valueLabel="Attempts" ariaLabel="Attempts per score band" />
          </DataState>
        </ChartCard>

        <ChartCard
          title="Average score by quiz"
          description="The 8 most-attempted quizzes"
          icon={ListOrdered}
          table={byQuiz.length > 0 && (
            <ChartTable caption="Attempts and average score for the most-attempted quizzes" columns={[
              { key: 'title', label: 'Quiz' },
              { key: 'attempts', label: 'Attempts', align: 'right' },
              { key: 'avgPct', label: 'Average score', align: 'right', render: (r) => fmtPct(r.avgPct) },
            ]} rows={byQuiz} />
          )}
        >
          <DataState status={status.performance} onRetry={() => retry('performance')} loading={<ChartSkeleton />} isEmpty={byQuiz.length === 0}
            empty={<EmptyState icon={ListOrdered} title="No quiz results yet" />}>
            <QuizScoreBars data={byQuiz} />
          </DataState>
        </ChartCard>
      </div>

      <Panel>
        <PanelHeader title="All results" description="Every submitted attempt on an approved quiz, newest first" icon={Activity} />
        <div className="@container px-4 sm:px-5 pb-4 flex flex-col @3xl:flex-row gap-2">
          <SearchInput value={query} onChange={setQuery} placeholder="Search candidate, quiz, course or campus" label="Search results" className="flex-1 @3xl:max-w-sm" />
          <label className="sr-only" htmlFor="adm-an-quiz">Filter by quiz</label>
          <SelectInput id="adm-an-quiz" value={quizFilter} onChange={(e) => setQuizFilter(e.target.value)} className="@3xl:w-72 @3xl:ml-auto">
            <option value="all">All quizzes ({quizOptions.length})</option>
            {quizOptions.map((q) => <option key={q.id} value={q.id}>{q.title} ({q.attempts})</option>)}
          </SelectInput>
          {(query || quizFilter !== 'all') && <Button variant="ghost" icon={X} onClick={() => { setQuery(''); setQuizFilter('all'); }}>Clear</Button>}
        </div>
        <DataState
          status={status.performance}
          onRetry={() => retry('performance')}
          isEmpty={rows.length === 0}
          empty={performance.length === 0
            ? <EmptyState icon={Activity} title="No attempts recorded yet" description="Results appear here when candidates submit approved quizzes." />
            : <EmptyState icon={Activity} title="No results match" description="Try a different search or quiz." />}
        >
          <div className="@container">
          <div className="hidden @2xl:block">
            <Table caption="Submitted attempts">
              <thead>
                <tr>
                  <Th>Candidate</Th>
                  <Th className="hidden @4xl:table-cell">Academic details</Th>
                  <Th>Quiz</Th>
                  <Th className="hidden @5xl:table-cell">Submitted</Th>
                  <Th align="right">Score</Th>
                </tr>
              </thead>
              <tbody>
                {pageData.rows.map((p, idx) => (
                  <Tr key={p._id || idx}>
                    <Td className="max-w-[260px]">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar name={p.candidate?.name} size={34} />
                        <div className="min-w-0">
                          <p className="font-semibold text-[var(--adm-text)] truncate">{p.candidate?.name || 'Unknown'}</p>
                          <p className="text-xs text-[var(--adm-muted)] truncate">{p.candidate?.email}</p>
                        </div>
                      </div>
                    </Td>
                    <Td className="hidden @4xl:table-cell text-xs">
                      <p className="text-[var(--adm-text-2)]">{p.candidate?.universityCampus || 'Campus not set'}</p>
                      <p className="text-[var(--adm-muted)]">{[p.candidate?.branch, p.candidate?.semester && `Sem ${p.candidate.semester}`, p.candidate?.section && `Sec ${p.candidate.section}`].filter(Boolean).join(' · ') || '—'}</p>
                    </Td>
                    <Td className="max-w-[260px]">
                      <p className="font-medium text-[var(--adm-text)] truncate">{p.quiz?.title || 'Unknown quiz'}</p>
                      <p className="text-xs text-[var(--adm-muted)] truncate">{p.quiz?.course?.name || 'No course'}</p>
                    </Td>
                    <Td className="hidden @5xl:table-cell text-xs text-[var(--adm-muted)] whitespace-nowrap">{formatDateTime(p.endTime)}</Td>
                    <Td align="right">{scoreBadge(p)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </div>
          <ul className="@2xl:hidden border-t border-[var(--adm-border)]" aria-label="Submitted attempts">
            {pageData.rows.map((p, idx) => (
              <MobileCard key={p._id || idx}>
                <div className="flex items-start gap-3">
                  <Avatar name={p.candidate?.name} size={34} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-sm text-[var(--adm-text)] truncate">{p.candidate?.name || 'Unknown'}</p>
                    <p className="text-xs text-[var(--adm-muted)] truncate">{p.quiz?.title || 'Unknown quiz'}</p>
                    <p className="text-[11px] text-[var(--adm-faint)] mt-0.5">{formatDateTime(p.endTime)}</p>
                  </div>
                  {scoreBadge(p)}
                </div>
              </MobileCard>
            ))}
          </ul>
          </div>
          <Pagination page={pageData.page} pageCount={pageData.pageCount} total={pageData.total} pageSize={PAGE_SIZE} onPage={setPage} itemLabel="attempts" />
        </DataState>
      </Panel>
    </div>
  );
};

export default AnalyticsSection;
