import React, { useState } from 'react';
import { useNow } from '../../../hooks/useNow';
import { attemptBelongsToQuiz } from '../utils/liveExams';
import { quizPhase } from '../utils/candidateStats';
import QuizRow from './QuizRow';
import { AnswerKey, Button, DataState, EmptyState, Section, Segmented, SelectInput } from '../../../components/ui';

const GROUPS = [
  { value: 'open', label: 'Open', title: 'Open now', phases: ['resume', 'live', 'retake', 'paused'] },
  { value: 'upcoming', label: 'Upcoming', title: 'Coming up', phases: ['prepare', 'upcoming'] },
  { value: 'past', label: 'Past', title: 'Past', phases: ['completed', 'missed'] },
];

const QuizzesTab = ({ quizzes, attempts, completedAttempts, status, retry, openQuiz, checkDevice, deviceChecks, isPending }) => {
  const now = useNow(1000);
  const [filter, setFilter] = useState('all');
  const [course, setCourse] = useState('');

  const courses = [...new Set(quizzes.map((q) => q.course?.name).filter(Boolean))].sort();
  const rows = quizzes
    .filter((quiz) => !course || quiz.course?.name === course)
    .map((quiz) => ({
      quiz,
      phase: quizPhase(quiz, attempts, now),
      best: completedAttempts.filter((a) => attemptBelongsToQuiz(a, quiz)).sort((a, b) => b.score - a.score)[0],
    }));
  // Open: what ends first comes first. Upcoming: soonest first. Past: latest first.
  const groups = GROUPS.map((group) => ({
    ...group,
    rows: rows
      .filter((row) => group.phases.includes(row.phase))
      .sort((a, b) => group.phases.indexOf(a.phase) - group.phases.indexOf(b.phase) || (new Date(a.quiz.endTime) - new Date(b.quiz.endTime)))
      .sort((a, b) => (group.value === 'past' ? new Date(b.quiz.endTime) - new Date(a.quiz.endTime) : 0)),
  }));
  const visible = groups.filter((g) => (filter === 'all' || g.value === filter) && g.rows.length > 0);
  const count = (n) => (status.quizzes === 'ready' ? n : undefined);
  const featured = groups[0].rows.find((row) => row.phase === 'resume' || row.phase === 'live');

  return (
    <>
      <div className="mb-10 flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Filter by status" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All', count: count(rows.length) }, ...groups.map((g) => ({ value: g.value, label: g.label, count: count(g.rows.length) }))]} />
        {courses.length > 1 && (
          <SelectInput aria-label="Filter by course" value={course} onChange={(e) => setCourse(e.target.value)} className="sm:w-56!">
            <option value="">All courses</option>
            {courses.map((name) => <option key={name} value={name}>{name}</option>)}
          </SelectInput>
        )}
      </div>

      <DataState
        status={status.quizzes}
        onRetry={() => retry('quizzes')}
        isEmpty={visible.length === 0}
        empty={(
          <EmptyState
            title={quizzes.length === 0 ? 'No quizzes for you yet' : 'No quizzes here'}
            description={quizzes.length === 0 ? 'Quizzes for your course, branch and semester appear here an hour before they start.' : 'Choose another status or course.'}
            action={quizzes.length > 0 && <Button onClick={() => { setFilter('all'); setCourse(''); }}>Show all quizzes</Button>}
          />
        )}
      >
        <div className="space-y-14">
          {visible.map((group) => (
            <Section key={group.value} title={group.title} actions={group.value === 'past' && <AnswerKey className="max-md:hidden" />}>
              <ul className="divide-y divide-line">
                {group.rows.map((row) => {
                  const { quiz, phase, best } = row;
                  const id = quiz.deploymentId || quiz._id;
                  return (
                    <QuizRow
                      key={quiz._id}
                      quiz={quiz}
                      phase={phase}
                      now={now}
                      bestAttempt={best}
                      deviceCheck={deviceChecks[id]}
                      opening={isPending(`open:${id}`)}
                      featured={row === featured}
                      onOpen={() => openQuiz(quiz)}
                      onCheckDevice={() => checkDevice(quiz)}
                    />
                  );
                })}
              </ul>
            </Section>
          ))}
        </div>
      </DataState>
    </>
  );
};

export default QuizzesTab;
