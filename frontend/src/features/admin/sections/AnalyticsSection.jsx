import React, { useEffect, useMemo, useState } from 'react';
import {
  Button, DataState, EmptyState, MobileCard, Pagination, Panel, PanelHeader, RankedBars, SearchInput, Section, SelectInput, Skeleton, Stat, StatStrip, Table, Td, Th, Tr,
} from '../../../components/ui';
import { ChartCard, ChartTable, CountBarChart, ScoreTrendChart } from '../../../components/charts/Charts';
import {
  dailySeries, formatDateTime, matchesQuery, paginate, performanceSummary, quizComparison, scoreHistogram, scorePercent,
} from '../utils/adminMetrics';

const PAGE_SIZE = 15;
const RANGES = { 14: 'Last 14 days', 30: 'Last 30 days', 90: 'Last 90 days' };

const ChartSkeleton = () => <Skeleton className="h-60 w-full" />;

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
  // Only the admin API sends campus, branch and semester with each attempt.
  const hasAcademic = performance.some((p) => p.candidate?.universityCampus || p.candidate?.branch);
  const loading = status.performance === 'loading';
  const fmtPct = (v) => (v === null ? '–' : `${v}%`);

  const scoreText = (p) => {
    const pct = scorePercent(p);
    return (
      <span className="whitespace-nowrap text-sm">
        <span className="text-muted">{p.score} / {p.quiz?.totalMarks ?? '–'}</span>{pct !== null && <span className="ml-3 inline-block w-10 text-right font-medium">{Math.round(pct)}%</span>}
      </span>
    );
  };

  return (
    <div className="space-y-14">
      <StatStrip>
        <Stat lead label="Average score" value={fmtPct(summary.avgPct)} loading={loading} footnote="Of the total marks" />
        <Stat label="Submitted attempts" value={summary.attempts.toLocaleString()} loading={loading} footnote={`Across ${summary.quizzes.toLocaleString()} ${summary.quizzes === 1 ? 'quiz' : 'quizzes'}`} />
        <Stat label="Candidates" value={summary.candidates.toLocaleString()} loading={loading} footnote={summary.candidates ? `${(summary.attempts / summary.candidates).toFixed(1)} attempts each on average` : 'No candidates yet'} />
        <Stat label="Highest score" value={fmtPct(summary.bestPct)} loading={loading} footnote="Best single attempt" />
      </StatStrip>

      <div className="grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <ChartCard
          title="Score trend"
          description={`Average score per day, ${RANGES[range].toLowerCase()}`}
          actions={(
            <>
              <label className="sr-only" htmlFor="an-range">Time range</label>
              <SelectInput id="an-range" value={range} onChange={(e) => setRange(e.target.value)} className="w-auto! md:min-h-9! md:text-label!">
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
          <DataState status={status.performance} onRetry={() => retry('performance')} loading={<Skeleton className="h-80 w-full" />} isEmpty={!seriesHasData}
            empty={<EmptyState compact title="No scores in this period" description="Pick a longer range or check back after the next exam." />}>
            <ScoreTrendChart data={series} height={320} />
          </DataState>
        </ChartCard>
        <Section title="Average score by quiz" description="The 8 most-attempted quizzes">
          <DataState status={status.performance} onRetry={() => retry('performance')} isEmpty={byQuiz.length === 0} empty={<EmptyState compact title="No quiz results yet" />}>
            <RankedBars label="Average score by quiz" className="pt-5" rows={byQuiz.map((q) => ({ key: q.id, label: q.title, note: `${q.attempts} ${q.attempts === 1 ? 'attempt' : 'attempts'}`, value: fmtPct(q.avgPct), share: q.avgPct ?? 0 }))} />
          </DataState>
        </Section>
      </div>

      <div className="grid gap-x-16 gap-y-12 lg:grid-cols-2">
        <ChartCard
          title="Participation"
          description={`Submitted attempts per day, ${RANGES[range].toLowerCase()}`}
        >
          <DataState status={status.performance} onRetry={() => retry('performance')} loading={<ChartSkeleton />} isEmpty={!seriesHasData}
            empty={<EmptyState compact title="No attempts in this period" description="Pick a longer range or check back after the next exam." />}>
            <CountBarChart data={series} dataKey="attempts" valueLabel="Attempts" ariaLabel="Submitted attempts per day"
              tooltipTitle={(row) => row.date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} />
          </DataState>
        </ChartCard>

        <ChartCard
          title="Score distribution"
          description={`${histogram.scored.toLocaleString()} scored attempts in 10-point score bands (%)`}
          table={histogram.scored > 0 && (
            <ChartTable caption="Attempts per score band" columns={[
              { key: 'label', label: 'Score band' },
              { key: 'count', label: 'Attempts', align: 'right' },
            ]} rows={histogram.rows} />
          )}
        >
          <DataState status={status.performance} onRetry={() => retry('performance')} loading={<ChartSkeleton />} isEmpty={histogram.scored === 0}
            empty={<EmptyState compact title="No scored attempts yet" />}>
            <CountBarChart data={histogram.rows} dataKey="count" tickKey="tick" showAllTicks valueLabel="Attempts" ariaLabel="Attempts per score band" />
          </DataState>
        </ChartCard>
      </div>

      <Panel className="@container">
        <PanelHeader title="All results" description="Every submitted attempt on an approved quiz" />
        <div className="px-5 sm:px-6 pb-4 flex flex-col @3xl:flex-row gap-2">
          <SearchInput value={query} onChange={setQuery} placeholder="Search candidate or quiz" label="Search results" className="flex-1 @3xl:max-w-sm" />
          <label className="sr-only" htmlFor="an-quiz">Filter by quiz</label>
          <SelectInput id="an-quiz" value={quizFilter} onChange={(e) => setQuizFilter(e.target.value)} className="@3xl:w-72 @3xl:ml-auto">
            <option value="all">All quizzes ({quizOptions.length})</option>
            {quizOptions.map((q) => <option key={q.id} value={q.id}>{q.title} ({q.attempts})</option>)}
          </SelectInput>
          {(query || quizFilter !== 'all') && <Button variant="ghost" onClick={() => { setQuery(''); setQuizFilter('all'); }}>Clear</Button>}
        </div>
        <DataState
          status={status.performance}
          onRetry={() => retry('performance')}
          isEmpty={rows.length === 0}
          empty={performance.length === 0
            ? <EmptyState compact title="No attempts recorded yet" description="Results appear here when candidates submit approved quizzes." />
            : <EmptyState compact title="No results match" description="Try a different search or quiz." />}
        >
          <div className="@container">
          <div className="hidden @2xl:block">
            <Table caption="Submitted attempts">
              <thead>
                <tr>
                  <Th>Candidate</Th>
                  {hasAcademic && <Th className="hidden @4xl:table-cell">Academic details</Th>}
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
                        
                        <div className="min-w-0">
                          <p className="font-medium text-ink truncate">{p.candidate?.name || 'Unknown'}</p>
                          <p className="text-caption text-muted truncate">{p.candidate?.email}</p>
                        </div>
                      </div>
                    </Td>
                    {hasAcademic && (
                      <Td className="hidden @4xl:table-cell text-caption">
                        <p className="text-ink-2">{p.candidate?.universityCampus || 'Campus not set'}</p>
                        <p className="text-muted">{[p.candidate?.branch, p.candidate?.semester && `Sem ${p.candidate.semester}`, p.candidate?.section && `Sec ${p.candidate.section}`].filter(Boolean).join(', ') || '–'}</p>
                      </Td>
                    )}
                    <Td className="max-w-[260px]">
                      <p className="font-medium text-ink truncate">{p.quiz?.title || 'Unknown quiz'}</p>
                      <p className="text-caption text-muted truncate">{p.quiz?.course?.name}</p>
                    </Td>
                    <Td className="hidden @5xl:table-cell text-caption text-muted whitespace-nowrap">{formatDateTime(p.endTime)}</Td>
                    <Td align="right">{scoreText(p)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </div>
          <ul className="@2xl:hidden border-t border-line" aria-label="Submitted attempts">
            {pageData.rows.map((p, idx) => (
              <MobileCard key={p._id || idx}>
                <div className="flex items-start gap-3">
                  
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-sm text-ink truncate">{p.candidate?.name || 'Unknown'}</p>
                    <p className="text-caption text-muted truncate">{p.quiz?.title || 'Unknown quiz'}</p>
                    <p className="text-caption text-muted mt-0.5">{formatDateTime(p.endTime)}</p>
                  </div>
                  {scoreText(p)}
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
