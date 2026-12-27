import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { attemptDate, formatDateTime, matchesQuery, paginate, scorePercent } from '../../admin/utils/adminMetrics';
import { AnswerKey, AnswerStrip, Button, DataState, EmptyState, MobileCard, Pagination, Panel, SearchInput, Segmented, Table, Td, Th, Tr } from '../../../components/ui';

const PAGE_SIZE = 10;

/** Only what is out of the ordinary: a normal submission needs no label. */
const statusNote = (attempt) => (attempt.status !== 'completed' ? 'In progress' : attempt.sessionStatus === 'auto_submitted' ? 'Submitted automatically' : '');

const Score = ({ attempt }) => {
  if (attempt.status !== 'completed') return <span className="text-muted">–</span>;
  const pct = scorePercent(attempt);
  return <span className="whitespace-nowrap"><span className="text-muted">{attempt.score} / {attempt.quiz?.totalMarks ?? '–'}</span>{pct !== null && <span className="ml-3 inline-block w-10 text-right font-medium">{Math.round(pct)}%</span>}</span>;
};

const AttemptsTab = ({ attempts, status, retry, goTo }) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);

  const matches = {
    all: () => true,
    completed: (a) => a.status === 'completed',
    active: (a) => a.status !== 'completed',
  };
  const rows = attempts
    .filter((a) => matches[filter](a) && matchesQuery(query, a.quiz?.title))
    .sort((a, b) => attemptDate(b) - attemptDate(a));
  const paged = paginate(rows, page, PAGE_SIZE);

  const action = (attempt) => (attempt.status === 'completed'
    ? <Button as={Link} to={`/attempt/${attempt._id}/result`} size="sm" variant="ghost" className="-mr-3" aria-label={`View result for ${attempt.quiz?.title}`}>View result</Button>
    : <Button as={Link} to={`/attempt/${attempt._id}`} size="sm" variant="marker" aria-label={`Continue ${attempt.quiz?.title}`}>Continue</Button>);

  if (status.attempts === 'ready' && attempts.length === 0) {
    return <EmptyState title="No attempts yet" description="Every quiz you take is kept here, with a bubble for each answer." action={<Button variant="primary" onClick={() => goTo('quizzes')}>Find a quiz</Button>} />;
  }

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Filter attempts"
          value={filter}
          onChange={(v) => { setFilter(v); setPage(1); }}
          options={[{ value: 'all', label: 'All' }, { value: 'completed', label: 'Completed' }, { value: 'active', label: 'In progress' }]}
        />
        <SearchInput value={query} onChange={(v) => { setQuery(v); setPage(1); }} placeholder="Search by quiz" label="Search attempts by quiz" className="w-full sm:w-72" />
      </div>
      <Panel className="@container">
        <DataState
          status={status.attempts}
          onRetry={() => retry('attempts')}
          isEmpty={rows.length === 0}
          empty={<EmptyState title="No attempts match" description="Try another search or filter." action={<Button onClick={() => { setQuery(''); setFilter('all'); }}>Clear filters</Button>} />}
        >
          <Table caption="Your quiz attempts" className="hidden @4xl:block">
            <thead><tr><Th>Submitted</Th><Th>Quiz</Th><Th>Answers</Th><Th align="right">Score</Th><Th align="right"><span className="sr-only">Actions</span></Th></tr></thead>
            <tbody>
              {paged.rows.map((attempt) => (
                <Tr key={attempt._id}>
                  <Td className="whitespace-nowrap text-muted">{formatDateTime(attemptDate(attempt))}</Td>
                  <Td><span className="font-medium">{attempt.quiz?.title || 'Untitled quiz'}</span>{statusNote(attempt) && <span className="block text-caption text-warning">{statusNote(attempt)}</span>}</Td>
                  <Td className="w-60">{attempt.status === 'completed' && <AnswerStrip responses={attempt.responses} />}</Td>
                  <Td align="right"><Score attempt={attempt} /></Td>
                  <Td align="right">{action(attempt)}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <ul className="@4xl:hidden">
            {paged.rows.map((attempt) => (
              <MobileCard key={attempt._id}>
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-card break-words">{attempt.quiz?.title || 'Untitled quiz'}</p>
                    <p className="text-caption text-muted">{formatDateTime(attemptDate(attempt))}{statusNote(attempt) && <span className="text-warning">, {statusNote(attempt).toLowerCase()}</span>}</p>
                  </div>
                  <span className="text-sm"><Score attempt={attempt} /></span>
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-3">
                  {attempt.status === 'completed' ? <AnswerStrip responses={attempt.responses} /> : <span />}
                  {action(attempt)}
                </div>
              </MobileCard>
            ))}
          </ul>
          <div className="flex flex-wrap items-center justify-between border-t border-line">
            <AnswerKey className="px-5 pt-3 sm:px-6 lg:pb-3" />
            <div className="max-lg:w-full"><Pagination page={paged.page} pageCount={paged.pageCount} total={paged.total} pageSize={PAGE_SIZE} onPage={setPage} itemLabel="attempts" /></div>
          </div>
        </DataState>
      </Panel>
    </>
  );
};

export default AttemptsTab;
