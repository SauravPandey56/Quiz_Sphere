import React, { useState } from 'react';
import { paginate } from '../../admin/utils/adminMetrics';
import { DataState, EmptyState, MobileCard, Pagination, Panel, Table, Td, Th, Tr, cx } from '../../../components/ui';

const PAGE_SIZE = 25;
const place = (row) => [row.campus, row.branch, row.semester && `Semester ${row.semester}`].filter(Boolean).join(', ');

/** A register: the first three are set larger, your own results are highlighted. */
const LeaderboardTab = ({ leaderboard, ownAttemptIds, bestRank, status, retry }) => {
  const [page, setPage] = useState(1);
  const isOwn = (row) => ownAttemptIds.has(String(row._id));
  const paged = paginate(leaderboard.map((row, i) => ({ ...row, rank: i + 1 })), page, PAGE_SIZE);
  const best = bestRank && leaderboard[bestRank - 1];
  const name = (row) => <>{row.candidateName}{isOwn(row) && <span className="ml-2 text-label font-normal text-warning">You</span>}</>;

  return (
    <DataState
      status={status.leaderboard}
      onRetry={() => retry('leaderboard')}
      isEmpty={leaderboard.length === 0}
      empty={<EmptyState title="The leaderboard is empty" description="The first completed quizzes will be ranked here." />}
    >
      {best && (
        <p className="mb-8 max-w-3xl font-serif text-title">
          Your best place is <span className="highlight highlight-on highlight-title">{bestRank} of {leaderboard.length}</span>, with {best.score} marks in {best.quizTitle}
        </p>
      )}
      <Panel className="@container">
        <Table caption="Leaderboard" className="hidden @2xl:block">
          <thead><tr><Th className="w-20">Rank</Th><Th>Candidate</Th><Th>Quiz</Th><Th align="right">Marks</Th></tr></thead>
          <tbody>
            {paged.rows.map((row) => {
              const top = row.rank <= 3;
              return (
                <Tr key={row._id} highlight={isOwn(row)}>
                  <Td className={top ? 'font-serif text-title' : 'text-muted'}>{row.rank}</Td>
                  <Td className={cx(top && 'py-4!')}><span className={cx('block', top ? 'text-section' : 'font-medium')}>{name(row)}</span><span className="block text-caption text-muted">{place(row)}</span></Td>
                  <Td className="text-ink-2">{row.quizTitle}</Td>
                  <Td align="right" className={top ? 'font-serif text-title' : 'font-medium'}>{row.score}</Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
        <ol className="@2xl:hidden">
          {paged.rows.map((row) => (
            <MobileCard key={row._id} highlight={isOwn(row)}>
              <div className="flex items-baseline gap-4">
                <span className={cx('w-7 shrink-0', row.rank <= 3 ? 'font-serif text-title' : 'text-sm text-muted')}><span className="sr-only">Rank </span>{row.rank}</span>
                <span className="min-w-0 flex-1"><span className="block text-card">{name(row)}</span><span className="block text-caption text-muted">{row.quizTitle}</span></span>
                <span className={row.rank <= 3 ? 'font-serif text-title' : 'text-card'}>{row.score}<span className="sr-only"> marks</span></span>
              </div>
            </MobileCard>
          ))}
        </ol>
        <Pagination page={paged.page} pageCount={paged.pageCount} total={paged.total} pageSize={PAGE_SIZE} onPage={setPage} itemLabel="results" />
      </Panel>
    </DataState>
  );
};

export default LeaderboardTab;
