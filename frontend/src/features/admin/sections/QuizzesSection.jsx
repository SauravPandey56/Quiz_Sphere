import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Button, DataState, Dialog, EmptyState, Field, Pagination, SearchInput, Segmented, SelectInput, TextArea, TextInput, cx,
} from '../../../components/ui';
import { matchesQuery, paginate, toLocalInputValue } from '../utils/adminMetrics';
import { EXAM_PHASE_META, examPhase } from '../../../utils/quizStatus';
import QuizSummary from '../../../components/common/QuizSummary';

const PAGE_SIZE = 10;

const SORTS = {
  attention: { label: 'Needs action first' },
  startAsc: { label: 'Start time (soonest)' },
  startDesc: { label: 'Start time (latest)' },
  title: { label: 'Title (A–Z)' },
};

const attentionRank = (q) => {
  if (q.updatePermissionStatus === 'pending') return 0;
  if (q.status === 'REVIEW') return 1;
  if (['LIVE', 'UPCOMING'].includes(q.state)) return 2;
  return 3;
};

const startMs = (q) => (q.startTime ? new Date(q.startTime).getTime() : null);

const courseName = (q, courseNames) => (typeof q.course === 'object' ? q.course?.name : courseNames.get(String(q.course))) || 'No course';

/* --------------------------------------------------------------- dialogs */

const ScheduleDialog = ({ quiz, onClose, onSubmit, busy }) => {
  const [start, setStart] = useState(() => toLocalInputValue(quiz.startTime));
  const [end, setEnd] = useState(() => toLocalInputValue(quiz.endTime));
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    if (!start) { setError('Choose a start time.'); return; }
    if (end && new Date(end) <= new Date(start)) { setError('The end time must be after the start time.'); return; }
    setError('');
    const result = await onSubmit({ startTime: start, endTime: end });
    if (result?.ok) onClose();
    else if (result?.message) setError(result.message);
  };
  return (
    <Dialog
      open
      onClose={onClose}
      busy={busy}
      title={quiz.startTime ? 'Reschedule exam' : 'Schedule exam'}
      description={quiz.title}
      footer={(
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="primary" type="submit" form="schedule-form" loading={busy}>Save schedule</Button>
        </>
      )}
    >
      <form id="schedule-form" onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Start time" required hint="Your local time.">
          <TextInput id="sched-start" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} required data-autofocus />
        </Field>
        <Field label="End time" hint={`Optional. Without it the exam ends after its duration (${quiz.duration ?? '–'} min).`}>
          <TextInput id="sched-end" type="datetime-local" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} />
        </Field>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </form>
    </Dialog>
  );
};

const ExtendDialog = ({ quiz, onClose, onSubmit, busy }) => {
  const [minutes, setMinutes] = useState('15');
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    const value = Number(minutes);
    if (!Number.isInteger(value) || value < 1) { setError('Enter a whole number of minutes, 1 or more.'); return; }
    setError('');
    const result = await onSubmit({ extensionMinutes: value });
    if (result?.ok) onClose();
    else if (result?.message) setError(result.message);
  };
  return (
    <Dialog
      open
      onClose={onClose}
      busy={busy}
      size="sm"
      title="Extend exam time"
      description={quiz.title}
      footer={(
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="primary" type="submit" form="extend-form" loading={busy}>Add time</Button>
        </>
      )}
    >
      <form id="extend-form" onSubmit={submit} className="space-y-3" noValidate>
        <Field label="Minutes to add" required error={error}>
          <TextInput id="extend-min" type="number" inputMode="numeric" min="1" step="1" value={minutes} onChange={(e) => setMinutes(e.target.value)} data-autofocus />
        </Field>
        <div className="flex flex-wrap gap-1.5">
          {[5, 10, 15, 30].map((m) => (
            <button key={m} type="button" onClick={() => { setMinutes(String(m)); setError(''); }} className={cx('min-h-9 max-md:min-h-11 pointer-coarse:min-h-11 px-3 rounded-control text-label border transition-colors', String(m) === minutes ? 'border-ink' : 'border-line-2 text-ink-2 hover:border-control')}>
              +{m} min
            </button>
          ))}
        </div>
      </form>
    </Dialog>
  );
};

const BroadcastDialog = ({ quiz, onClose, onSubmit, busy }) => {
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    if (!message.trim()) { setError('Write the message candidates should see.'); return; }
    setError('');
    const result = await onSubmit({ message });
    if (result?.ok) onClose();
    else if (result?.message) setError(result.message);
  };
  return (
    <Dialog
      open
      onClose={onClose}
      busy={busy}
      title="Broadcast to candidates"
      description={`Shown to everyone taking “${quiz.title}”.`}
      footer={(
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="primary" type="submit" form="broadcast-form" loading={busy}>Send broadcast</Button>
        </>
      )}
    >
      <form id="broadcast-form" onSubmit={submit} noValidate>
        <Field label="Message" required error={error}>
          <TextArea id="broadcast-msg" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} data-autofocus placeholder="e.g. Question 12 has a typo: option C should read 42." />
        </Field>
      </form>
    </Dialog>
  );
};

/* ------------------------------------------------------------------ card */

const QuizCard = ({ quiz: q, courseLabel, isPending, actions }) => {
  const live = ['UPCOMING', 'LIVE'].includes(q.state);
  const controlBusy = isPending(`quiz:control:${q._id}`);

  return (
    <li className="border-b border-line py-6 last:border-b-0">
      <div className="flex flex-col gap-4 @4xl:flex-row @4xl:items-start @4xl:gap-10">
        <div className="min-w-0 flex-1">
          <QuizSummary quiz={q} courseLabel={courseLabel} showExaminer />

          {q.updatePermissionStatus === 'pending' && (
            <div className="mt-4 max-w-3xl border-l-2 border-marker py-1 pl-4">
              <p className="text-label">The examiner asks to edit this quiz</p>
              <p className="mt-1 break-words text-sm text-ink-2">{q.updatePermissionMessage ? `“${q.updatePermissionMessage}”` : 'No message was included.'}</p>
              <div className="flex flex-wrap gap-2 mt-2.5">
                <Button size="sm" variant="primary" loading={isPending(`quiz:permission:${q._id}`)} onClick={() => actions.permission(q, 'granted')}>Grant edit access</Button>
                <Button size="sm" variant="secondary" disabled={isPending(`quiz:permission:${q._id}`)} onClick={() => actions.permission(q, 'none')}>Deny</Button>
              </div>
            </div>
          )}

          {live && (
            <div className="mt-3 max-w-3xl">
              <p className="mb-2 text-caption text-muted">Exam controls</p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" disabled={controlBusy} onClick={() => actions.pause(q)}>{q.isPaused ? 'Resume' : 'Pause'}</Button>
                <Button size="sm" variant="secondary" disabled={controlBusy} onClick={() => actions.extend(q)}>Extend time</Button>
                <Button size="sm" variant="secondary" disabled={controlBusy} onClick={() => actions.broadcast(q)}>Broadcast</Button>
                <Button size="sm" variant="danger-soft" disabled={controlBusy} onClick={() => actions.forceSubmit(q)}>Force submit</Button>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap @4xl:flex-col @4xl:items-stretch gap-2 @4xl:w-40 shrink-0">
          {q.status === 'REVIEW' && (
            <Button size="sm" variant="primary" loading={isPending(`quiz:approve:${q._id}`)} onClick={() => actions.approve(q)}>Approve</Button>
          )}
          {['APPROVED', 'SCHEDULED'].includes(q.status) && (
            <Button size="sm" onClick={() => actions.schedule(q)}>{q.startTime ? 'Reschedule' : 'Schedule'}</Button>
          )}
          <Button size="sm" onClick={() => actions.inspect(q)}>Inspect</Button>
          <Button size="sm" variant="danger-soft" loading={isPending(`quiz:delete:${q._id}`)} onClick={() => actions.remove(q)}>Delete</Button>
        </div>
      </div>
    </li>
  );
};

/* --------------------------------------------------------------- section */

const QuizzesSection = ({
  quizzes, courses, status, retry, isPending, preset,
  handleApproveQuiz, handleScheduleQuiz, executeControl, togglePauseQuiz, forceSubmitQuiz, updateQuizPermission, handleDeleteQuiz,
}) => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState(preset?.status || 'ALL');
  const [phaseFilter, setPhaseFilter] = useState(preset?.state === 'ACTIVE' ? 'ACTIVE' : 'ALL');
  const [requestsOnly, setRequestsOnly] = useState(Boolean(preset?.requests));
  const [sort, setSort] = useState('attention');
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState(null); // { kind, quiz }

  const courseNames = useMemo(() => new Map(courses.map((c) => [String(c._id), c.name])), [courses]);

  const counts = useMemo(() => {
    const c = { ALL: quizzes.length, REVIEW: 0, APPROVED: 0, DRAFT: 0, requests: 0 };
    for (const q of quizzes) {
      if (c[q.status] !== undefined) c[q.status] += 1;
      if (q.updatePermissionStatus === 'pending') c.requests += 1;
    }
    return c;
  }, [quizzes]);

  const filtered = useMemo(() => {
    const rows = quizzes.filter((q) => {
      if (statusFilter !== 'ALL' && q.status !== statusFilter) return false;
      if (requestsOnly && q.updatePermissionStatus !== 'pending') return false;
      if (phaseFilter !== 'ALL') {
        const phase = examPhase(q);
        if (phaseFilter === 'ACTIVE' ? !['UPCOMING', 'LIVE'].includes(q.state) : phase !== phaseFilter) return false;
      }
      return matchesQuery(query, q.title, courseName(q, courseNames), q.examiner?.name, q.examiner?.email, q.universityCampus, q.branch);
    });
    const byTitle = (a, b) => String(a.title).localeCompare(String(b.title));
    const sorters = {
      attention: (a, b) => attentionRank(a) - attentionRank(b) || (startMs(a) ?? Infinity) - (startMs(b) ?? Infinity) || byTitle(a, b),
      startAsc: (a, b) => (startMs(a) ?? Infinity) - (startMs(b) ?? Infinity) || byTitle(a, b),
      startDesc: (a, b) => (startMs(b) ?? -Infinity) - (startMs(a) ?? -Infinity) || byTitle(a, b),
      title: byTitle,
    };
    return rows.sort(sorters[sort]);
  }, [quizzes, statusFilter, requestsOnly, phaseFilter, query, sort, courseNames]);

  useEffect(() => { setPage(1); }, [query, statusFilter, phaseFilter, requestsOnly, sort]);

  const pageData = paginate(filtered, page, PAGE_SIZE);
  const filtersActive = query || statusFilter !== 'ALL' || phaseFilter !== 'ALL' || requestsOnly;
  const clearFilters = () => { setQuery(''); setStatusFilter('ALL'); setPhaseFilter('ALL'); setRequestsOnly(false); };

  const actions = {
    approve: handleApproveQuiz,
    schedule: (q) => setDialog({ kind: 'schedule', quiz: q }),
    inspect: (q) => navigate(`/quizzes/${q.deploymentId || q._id}/builder`, { state: { quiz: q } }),
    remove: handleDeleteQuiz,
    permission: updateQuizPermission,
    pause: togglePauseQuiz,
    extend: (q) => setDialog({ kind: 'extend', quiz: q }),
    broadcast: (q) => setDialog({ kind: 'broadcast', quiz: q }),
    forceSubmit: forceSubmitQuiz,
  };
  const closeDialog = () => setDialog(null);

  return (
    <>
      <div>
        <div className="@container flex flex-col gap-3 border-b-[1.5px] border-ink pb-3">
          <div className="flex flex-col @3xl:flex-row @3xl:items-center gap-2">
            <SearchInput value={query} onChange={setQuery} placeholder="Search title, course or examiner" label="Search quizzes" className="flex-1 @3xl:max-w-sm" />
            <div className="grid grid-cols-1 @md:grid-cols-2 @3xl:flex gap-2 @3xl:ml-auto">
              <label className="sr-only" htmlFor="quiz-phase">Exam phase</label>
              <SelectInput id="quiz-phase" value={phaseFilter} onChange={(e) => setPhaseFilter(e.target.value)} className="@3xl:w-auto @3xl:min-w-[170px]">
                <option value="ALL">Any exam phase</option>
                <option value="ACTIVE">Live or starting (controls)</option>
                {Object.entries(EXAM_PHASE_META).map(([key, meta]) => <option key={key} value={key}>{meta.label}</option>)}
              </SelectInput>
              <div className="min-w-0">
                <label className="sr-only" htmlFor="quiz-sort">Sort quizzes</label>
                <SelectInput id="quiz-sort" value={sort} onChange={(e) => setSort(e.target.value)} className="@3xl:w-auto @3xl:min-w-[190px]">
                  {Object.entries(SORTS).map(([key, s]) => <option key={key} value={key}>{s.label}</option>)}
                </SelectInput>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <Segmented
              label="Approval status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'ALL', label: 'All', count: counts.ALL },
                { value: 'REVIEW', label: 'In review', count: counts.REVIEW },
                { value: 'APPROVED', label: 'Approved', count: counts.APPROVED },
                { value: 'DRAFT', label: 'Draft', count: counts.DRAFT },
              ]}
            />
            <button
              type="button"
              aria-pressed={requestsOnly}
              onClick={() => setRequestsOnly((v) => !v)}
              className={cx(
                'inline-flex min-h-9 items-center gap-1.5 text-sm max-md:min-h-11 pointer-coarse:min-h-11',
                requestsOnly ? 'font-medium' : 'text-muted hover:text-ink',
              )}
            >
              <span className={cx('highlight mx-0!', requestsOnly && 'highlight-on')}>Edit requests</span>
              <span className="text-caption">{counts.requests}</span>
            </button>
            {filtersActive && <Button size="sm" variant="ghost" onClick={clearFilters}>Clear filters</Button>}
          </div>
        </div>

        <DataState
          status={status.quizzes}
          onRetry={() => retry('quizzes')}
          isEmpty={filtered.length === 0}
          empty={quizzes.length === 0
            ? <EmptyState title="No quizzes yet" description="Quizzes created by examiners will appear here for approval and scheduling." />
            : <EmptyState title="No quizzes match these filters" description="Try a different search or clear the filters." action={<Button size="sm" onClick={clearFilters}>Clear filters</Button>} />}
        >
          <ul className="@container" aria-label="Quizzes">
            {pageData.rows.map((q) => (
              <QuizCard key={q._id} quiz={q} courseLabel={courseName(q, courseNames)} isPending={isPending} actions={actions} />
            ))}
          </ul>
          <Pagination page={pageData.page} pageCount={pageData.pageCount} total={pageData.total} pageSize={PAGE_SIZE} onPage={setPage} itemLabel="quizzes" />
        </DataState>
      </div>

      {dialog?.kind === 'schedule' && (
        <ScheduleDialog quiz={dialog.quiz} onClose={closeDialog} busy={isPending(`quiz:schedule:${dialog.quiz._id}`)} onSubmit={(times) => handleScheduleQuiz(dialog.quiz, times)} />
      )}
      {dialog?.kind === 'extend' && (
        <ExtendDialog quiz={dialog.quiz} onClose={closeDialog} busy={isPending(`quiz:control:${dialog.quiz._id}`)} onSubmit={(payload) => executeControl(dialog.quiz, 'extend', payload)} />
      )}
      {dialog?.kind === 'broadcast' && (
        <BroadcastDialog quiz={dialog.quiz} onClose={closeDialog} busy={isPending(`quiz:control:${dialog.quiz._id}`)} onSubmit={(payload) => executeControl(dialog.quiz, 'broadcast', payload)} />
      )}
    </>
  );
};

export default QuizzesSection;
