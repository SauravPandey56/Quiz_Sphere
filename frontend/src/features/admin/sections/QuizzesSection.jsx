import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowUpDown, BookOpen, CalendarClock, CheckCircle2, ClipboardList, Clock, Eye, FilePen, Megaphone, Pause, Play,
  Radio, Square, Target, Timer, Trash2, UserCog, X,
} from 'lucide-react';
import {
  Badge, Button, DataState, EmptyState, Field, Pagination, Panel, SearchInput, Segmented, SelectInput, TextArea, TextInput, cx,
} from '../components/ui/AdminUI';
import { AdminDialog } from '../components/ui/AdminDialog';
import { formatDateTime, matchesQuery, paginate, toLocalInputValue } from '../utils/adminMetrics';

const PAGE_SIZE = 10;

const STATUS_META = {
  REVIEW: { label: 'In review', tone: 'primary' },
  APPROVED: { label: 'Approved', tone: 'success' },
  DRAFT: { label: 'Draft', tone: 'neutral' },
};

/** Exam phase for approved quizzes, from the server's `state` and pause flag. */
export const examPhase = (q) => {
  if (q.status !== 'APPROVED') return null;
  if (q.state === 'LIVE') return q.isPaused ? 'PAUSED' : 'LIVE';
  if (q.state === 'UPCOMING' || q.state === 'SCHEDULED') return q.isPaused ? 'PAUSED' : 'STARTING';
  if (q.state === 'COMPLETED') return 'COMPLETED';
  return q.startTime ? 'SCHEDULED' : 'UNSCHEDULED';
};

const PHASE_META = {
  LIVE: { label: 'Live', tone: 'success' },
  PAUSED: { label: 'Paused', tone: 'warning' },
  STARTING: { label: 'Starting soon', tone: 'info' },
  SCHEDULED: { label: 'Scheduled', tone: 'info' },
  UNSCHEDULED: { label: 'Not scheduled', tone: 'neutral' },
  COMPLETED: { label: 'Completed', tone: 'neutral' },
};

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
    <AdminDialog
      open
      onClose={onClose}
      busy={busy}
      icon={CalendarClock}
      title={quiz.startTime ? 'Reschedule exam' : 'Schedule exam'}
      description={quiz.title}
      footer={(
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="primary" type="submit" form="adm-schedule-form" loading={busy}>Save schedule</Button>
        </>
      )}
    >
      <form id="adm-schedule-form" onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Start time" htmlFor="adm-sched-start" required hint="Your local time.">
          <TextInput id="adm-sched-start" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} required data-autofocus invalid={Boolean(error) && !start} />
        </Field>
        <Field label="End time" htmlFor="adm-sched-end" hint={`Optional. Without it the exam ends after its duration (${quiz.duration ?? '—'} min).`}>
          <TextInput id="adm-sched-end" type="datetime-local" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} />
        </Field>
        {error && <p role="alert" className="text-sm text-[var(--adm-danger)]">{error}</p>}
      </form>
    </AdminDialog>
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
    <AdminDialog
      open
      onClose={onClose}
      busy={busy}
      size="sm"
      icon={Timer}
      title="Extend exam time"
      description={quiz.title}
      footer={(
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="primary" type="submit" form="adm-extend-form" loading={busy}>Add time</Button>
        </>
      )}
    >
      <form id="adm-extend-form" onSubmit={submit} className="space-y-3" noValidate>
        <Field label="Minutes to add" htmlFor="adm-extend-min" required error={error}>
          <TextInput id="adm-extend-min" type="number" inputMode="numeric" min="1" step="1" value={minutes} onChange={(e) => setMinutes(e.target.value)} data-autofocus invalid={Boolean(error)} />
        </Field>
        <div className="flex flex-wrap gap-1.5">
          {[5, 10, 15, 30].map((m) => (
            <button key={m} type="button" onClick={() => { setMinutes(String(m)); setError(''); }} className={cx('h-7 px-2.5 rounded-full text-xs font-semibold border transition-colors', String(m) === minutes ? 'border-[var(--adm-primary)] bg-[var(--adm-primary-soft)] text-[var(--adm-primary)]' : 'border-[var(--adm-border)] text-[var(--adm-text-2)] hover:border-[var(--adm-border-strong)]')}>
              +{m} min
            </button>
          ))}
        </div>
      </form>
    </AdminDialog>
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
    <AdminDialog
      open
      onClose={onClose}
      busy={busy}
      icon={Megaphone}
      title="Broadcast to candidates"
      description={`Shown to everyone taking “${quiz.title}”.`}
      footer={(
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="primary" type="submit" form="adm-broadcast-form" loading={busy} icon={Megaphone}>Send broadcast</Button>
        </>
      )}
    >
      <form id="adm-broadcast-form" onSubmit={submit} noValidate>
        <Field label="Message" htmlFor="adm-broadcast-msg" required error={error}>
          <TextArea id="adm-broadcast-msg" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} data-autofocus placeholder="e.g. Question 12 has a typo: option C should read 42." />
        </Field>
      </form>
    </AdminDialog>
  );
};

/* ------------------------------------------------------------------ card */

const MetaItem = ({ icon, children }) => {
  const Icon = icon;
  return (
  <span className="inline-flex items-center gap-1.5 min-w-0">
    <Icon size={13} className="shrink-0 text-[var(--adm-faint)]" aria-hidden="true" />
    <span className="truncate">{children}</span>
  </span>
  );
};

const QuizCard = ({ quiz: q, courseLabel, isPending, actions }) => {
  const status = STATUS_META[q.status] || { label: q.status || 'Unknown', tone: 'neutral' };
  const phase = examPhase(q);
  const phaseMeta = phase ? PHASE_META[phase] : null;
  const live = ['UPCOMING', 'LIVE'].includes(q.state);
  const targets = [q.universityCampus, q.branch, q.semester ? `Sem ${q.semester}` : null, q.section ? `Sec ${q.section}` : null].filter(Boolean);
  const controlBusy = isPending(`quiz:control:${q._id}`);

  return (
    <li className="adm-themed p-4 sm:p-5 border-b border-[var(--adm-border)] last:border-b-0 hover:bg-[var(--adm-surface-2)]/60 transition-colors">
      <div className="flex flex-col @4xl:flex-row @4xl:items-start gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <Badge tone={status.tone} dot>{status.label}</Badge>
            {phaseMeta && <Badge tone={phaseMeta.tone} icon={phase === 'LIVE' ? Radio : phase === 'PAUSED' ? Pause : undefined}>{phaseMeta.label}</Badge>}
            {q.updatePermissionStatus === 'pending' && <Badge tone="gold" icon={FilePen}>Edit requested</Badge>}
            {q.updatePermissionStatus === 'granted' && <Badge tone="neutral" icon={FilePen}>Edit access granted</Badge>}
          </div>
          <h3 className="adm-heading text-[15px] font-bold text-[var(--adm-text)] break-words">{q.title}</h3>
          <div className="mt-2 grid grid-cols-1 @xl:grid-cols-2 gap-x-6 gap-y-1.5 text-xs text-[var(--adm-text-2)] max-w-3xl">
            <MetaItem icon={BookOpen}>{courseLabel}</MetaItem>
            <MetaItem icon={UserCog}>{q.examiner?.name || 'Examiner unknown'}</MetaItem>
            <MetaItem icon={CalendarClock}>{q.startTime ? `${formatDateTime(q.startTime)} → ${formatDateTime(q.endTime)}` : 'No exam window yet'}</MetaItem>
            <MetaItem icon={Clock}>{q.duration ? `${q.duration} min` : '—'} · {q.totalMarks ?? '—'} marks</MetaItem>
            <MetaItem icon={Target}>{targets.length ? targets.join(' · ') : 'All campuses'}</MetaItem>
          </div>

          {q.updatePermissionStatus === 'pending' && (
            <div className="mt-3 rounded-[var(--adm-radius)] border border-[var(--adm-gold-bright)]/40 bg-[var(--adm-gold-soft)] p-3 max-w-3xl">
              <p className="text-xs font-semibold text-[var(--adm-gold)] flex items-center gap-1.5"><FilePen size={13} aria-hidden="true" /> Examiner asks to edit this approved quiz</p>
              <p className="text-xs text-[var(--adm-text-2)] mt-1 break-words">{q.updatePermissionMessage ? `“${q.updatePermissionMessage}”` : 'No message was included.'}</p>
              <div className="flex flex-wrap gap-2 mt-2.5">
                <Button size="sm" variant="success-soft" icon={CheckCircle2} loading={isPending(`quiz:permission:${q._id}`)} onClick={() => actions.permission(q, 'granted')}>Grant edit access</Button>
                <Button size="sm" variant="secondary" icon={X} disabled={isPending(`quiz:permission:${q._id}`)} onClick={() => actions.permission(q, 'none')}>Deny</Button>
              </div>
            </div>
          )}

          {live && (
            <div className="mt-3 rounded-[var(--adm-radius)] border border-[var(--adm-border)] bg-[var(--adm-surface-2)] p-3 max-w-3xl">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--adm-muted)] mb-2">Exam controls</p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="warning-soft" icon={q.isPaused ? Play : Pause} disabled={controlBusy} onClick={() => actions.pause(q)}>{q.isPaused ? 'Resume' : 'Pause'}</Button>
                <Button size="sm" variant="primary-soft" icon={Timer} disabled={controlBusy} onClick={() => actions.extend(q)}>Extend time</Button>
                <Button size="sm" variant="primary-soft" icon={Megaphone} disabled={controlBusy} onClick={() => actions.broadcast(q)}>Broadcast</Button>
                <Button size="sm" variant="danger-soft" icon={Square} disabled={controlBusy} onClick={() => actions.forceSubmit(q)}>Force submit</Button>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap @4xl:flex-col @4xl:items-stretch gap-2 @4xl:w-40 shrink-0">
          {q.status === 'REVIEW' && (
            <Button size="sm" variant="primary" icon={CheckCircle2} loading={isPending(`quiz:approve:${q._id}`)} onClick={() => actions.approve(q)}>Approve</Button>
          )}
          {['APPROVED', 'SCHEDULED'].includes(q.status) && (
            <Button size="sm" icon={CalendarClock} onClick={() => actions.schedule(q)}>{q.startTime ? 'Reschedule' : 'Schedule'}</Button>
          )}
          <Button size="sm" icon={Eye} onClick={() => actions.inspect(q)}>Inspect</Button>
          <Button size="sm" variant="ghost" icon={Trash2} className="text-[var(--adm-danger)] hover:text-[var(--adm-danger)] hover:bg-[var(--adm-danger-soft)]" loading={isPending(`quiz:delete:${q._id}`)} onClick={() => actions.remove(q)}>Delete</Button>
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
    <div className="adm-enter space-y-4">
      <Panel>
        <div className="@container p-4 sm:p-5 flex flex-col gap-3">
          <div className="flex flex-col @3xl:flex-row @3xl:items-center gap-2">
            <SearchInput value={query} onChange={setQuery} placeholder="Search title, course or examiner" label="Search quizzes" className="flex-1 @3xl:max-w-sm" />
            <div className="grid grid-cols-1 @md:grid-cols-2 @3xl:flex gap-2 @3xl:ml-auto">
              <label className="sr-only" htmlFor="adm-quiz-phase">Exam phase</label>
              <SelectInput id="adm-quiz-phase" value={phaseFilter} onChange={(e) => setPhaseFilter(e.target.value)} className="@3xl:w-auto @3xl:min-w-[170px]">
                <option value="ALL">Any exam phase</option>
                <option value="ACTIVE">Live or starting (controls)</option>
                {Object.entries(PHASE_META).map(([key, meta]) => <option key={key} value={key}>{meta.label}</option>)}
              </SelectInput>
              <div className="relative min-w-0">
                <ArrowUpDown size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--adm-faint)] pointer-events-none" aria-hidden="true" />
                <label className="sr-only" htmlFor="adm-quiz-sort">Sort quizzes</label>
                <SelectInput id="adm-quiz-sort" value={sort} onChange={(e) => setSort(e.target.value)} className="pl-8 @3xl:w-auto @3xl:min-w-[190px]">
                  {Object.entries(SORTS).map(([key, s]) => <option key={key} value={key}>{s.label}</option>)}
                </SelectInput>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
                'h-10 px-3 rounded-[var(--adm-radius)] border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors',
                requestsOnly ? 'border-[var(--adm-gold-bright)] bg-[var(--adm-gold-soft)] text-[var(--adm-gold)]' : 'border-[var(--adm-border)] text-[var(--adm-text-2)] hover:border-[var(--adm-border-strong)]',
              )}
            >
              <FilePen size={14} aria-hidden="true" /> Edit requests
              <span className="adm-num">{counts.requests}</span>
            </button>
            {filtersActive && <Button size="sm" variant="ghost" icon={X} onClick={clearFilters}>Clear filters</Button>}
          </div>
        </div>

        <DataState
          status={status.quizzes}
          onRetry={() => retry('quizzes')}
          isEmpty={filtered.length === 0}
          empty={quizzes.length === 0
            ? <EmptyState icon={ClipboardList} title="No quizzes yet" description="Quizzes created by examiners will appear here for approval and scheduling." />
            : <EmptyState icon={ClipboardList} title="No quizzes match these filters" description="Try a different search or clear the filters." action={<Button size="sm" onClick={clearFilters}>Clear filters</Button>} />}
        >
          <ul className="@container border-t border-[var(--adm-border)]" aria-label="Quizzes">
            {pageData.rows.map((q) => (
              <QuizCard key={q._id} quiz={q} courseLabel={courseName(q, courseNames)} isPending={isPending} actions={actions} />
            ))}
          </ul>
          <Pagination page={pageData.page} pageCount={pageData.pageCount} total={pageData.total} pageSize={PAGE_SIZE} onPage={setPage} itemLabel="quizzes" />
        </DataState>
      </Panel>

      {dialog?.kind === 'schedule' && (
        <ScheduleDialog quiz={dialog.quiz} onClose={closeDialog} busy={isPending(`quiz:schedule:${dialog.quiz._id}`)} onSubmit={(times) => handleScheduleQuiz(dialog.quiz, times)} />
      )}
      {dialog?.kind === 'extend' && (
        <ExtendDialog quiz={dialog.quiz} onClose={closeDialog} busy={isPending(`quiz:control:${dialog.quiz._id}`)} onSubmit={(payload) => executeControl(dialog.quiz, 'extend', payload)} />
      )}
      {dialog?.kind === 'broadcast' && (
        <BroadcastDialog quiz={dialog.quiz} onClose={closeDialog} busy={isPending(`quiz:control:${dialog.quiz._id}`)} onSubmit={(payload) => executeControl(dialog.quiz, 'broadcast', payload)} />
      )}
    </div>
  );
};

export default QuizzesSection;
