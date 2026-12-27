import React, { useState } from 'react';
import QuizSummary from '../../../components/common/QuizSummary';
import { Button, DataState, Dialog, EmptyState, Field, SearchInput, Segmented, TextArea } from '../../../components/ui';
import { matchesQuery } from '../../admin/utils/adminMetrics';

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'DRAFT', label: 'Drafts' },
  { value: 'REVIEW', label: 'In review' },
  { value: 'APPROVED', label: 'Approved' },
];

const EditAccessDialog = ({ quiz, busy, onClose, onSend }) => {
  const [message, setMessage] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    if (await onSend(quiz, message.trim())) onClose();
  };
  return (
    <Dialog
      open
      onClose={onClose}
      busy={busy}
      title="Request edit access"
      description={`An administrator decides whether “${quiz.title}” is unlocked for changes.`}
      footer={(
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" form="edit-access" variant="primary" loading={busy}>Send request</Button>
        </>
      )}
    >
      <form id="edit-access" onSubmit={submit}>
        <Field label="What do you need to change?" hint="A clear reason helps the administrator answer faster.">
          <TextArea data-autofocus rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Question 4 has a typo in option B." />
        </Field>
      </form>
    </Dialog>
  );
};

const ExaminerQuizzes = ({ quizzes, status, retry, isPending, setActiveTab, openBuilder, submitForReview, requestEditAccess }) => {
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [requestFor, setRequestFor] = useState(null);

  const found = quizzes.filter((q) => matchesQuery(query, q.title, q.course?.name));
  const visible = found.filter((q) => filter === 'all' || q.status === filter);
  const newQuiz = <Button variant="primary" onClick={() => setActiveTab('create')}>Create a quiz</Button>;

  return (
    <>
      <section aria-label="Your quizzes">
        <div className="flex flex-col gap-3 border-b-[1.5px] border-ink pb-3 lg:flex-row lg:items-center lg:justify-between">
          <Segmented
            label="Filter by status"
            className="self-start"
            value={filter}
            onChange={setFilter}
            options={FILTERS.map((f) => ({ ...f, count: status.quizzes === 'ready' ? found.filter((q) => f.value === 'all' || q.status === f.value).length : undefined }))}
          />
          <SearchInput value={query} onChange={setQuery} placeholder="Search title or course" label="Search quizzes" className="lg:w-72" />
        </div>
        <DataState
          status={status.quizzes}
          onRetry={() => retry('quizzes')}
          isEmpty={visible.length === 0}
          empty={quizzes.length === 0
            ? <EmptyState title="You have no quizzes yet" description="Create one, add its questions and submit it for review." action={newQuiz} />
            : <EmptyState title="No quizzes match" description="Try another search or status." action={<Button onClick={() => { setFilter('all'); setQuery(''); }}>Show all quizzes</Button>} />}
        >
          <ul className="@container divide-y divide-line">
            {visible.map((quiz) => {
              const draft = quiz.status === 'DRAFT';
              const editable = draft || quiz.updatePermissionStatus === 'granted';
              return (
                <li key={quiz._id} className="flex flex-col gap-4 py-6 @4xl:flex-row @4xl:items-start @4xl:justify-between @4xl:gap-10">
                  <div className="min-w-0 flex-1"><QuizSummary quiz={quiz} courseLabel={quiz.course?.name || 'No course'} /></div>
                  <div className="flex flex-wrap gap-2 @4xl:w-48 @4xl:flex-col">
                    <Button onClick={() => openBuilder(quiz)}>{editable ? 'Edit questions' : 'View questions'}</Button>
                    {draft && <Button variant="primary" loading={isPending(`review:${quiz._id}`)} onClick={() => submitForReview(quiz)}>Submit for review</Button>}
                    {!editable && quiz.updatePermissionStatus !== 'pending' && <Button variant="ghost" onClick={() => setRequestFor(quiz)}>Request edit access</Button>}
                  </div>
                </li>
              );
            })}
          </ul>
        </DataState>
      </section>
      {requestFor && <EditAccessDialog quiz={requestFor} busy={isPending(`request:${requestFor._id}`)} onClose={() => setRequestFor(null)} onSend={requestEditAccess} />}
    </>
  );
};

export default ExaminerQuizzes;
