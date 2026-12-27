import React from 'react';
import { formatDateTime } from '../../features/admin/utils/adminMetrics';
import { EXAM_PHASE_META, QUIZ_STATUS_META, examPhase } from '../../utils/quizStatus';
import { Badge } from '../ui';

/** Title, status and key facts of one quiz, for the admin and examiner lists. */
const QuizSummary = ({ quiz, courseLabel, showExaminer = false }) => {
  const status = QUIZ_STATUS_META[quiz.status] || { label: quiz.status || 'Unknown', tone: 'neutral' };
  const phase = examPhase(quiz);
  const target = [quiz.universityCampus, quiz.branch, quiz.semester && `Semester ${quiz.semester}`, quiz.section && `Section ${quiz.section}`].filter(Boolean);
  return (
    <>
      <h2 className="font-serif text-xl leading-7 break-words">{quiz.title}</h2>
      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
        <Badge tone={status.tone}>{status.label}</Badge>
        {phase && <Badge tone={EXAM_PHASE_META[phase].tone} dot={phase === 'LIVE'}>{EXAM_PHASE_META[phase].label}</Badge>}
        {quiz.updatePermissionStatus === 'pending' && <Badge tone="warning">Edit requested</Badge>}
        {quiz.updatePermissionStatus === 'granted' && <Badge tone="accent">Edit access granted</Badge>}
      </div>
      <ul className="mt-3 grid max-w-3xl grid-cols-1 gap-x-10 gap-y-0.5 text-sm text-ink-2 @xl:grid-cols-2">
        <li className="break-words">{quiz.startTime ? `${formatDateTime(quiz.startTime)} to ${formatDateTime(quiz.endTime)}` : 'No exam window yet'}</li>
        <li>{quiz.duration ? `${quiz.duration} min, ` : ''}{quiz.totalMarks ?? 0} marks</li>
        <li className="break-words">{courseLabel}{showExaminer && `, by ${quiz.examiner?.name || 'unknown examiner'}`}</li>
        <li className="break-words">{target.length ? target.join(', ') : 'All campuses, branches and semesters'}</li>
      </ul>
    </>
  );
};

export default QuizSummary;
