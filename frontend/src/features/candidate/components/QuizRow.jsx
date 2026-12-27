import React from 'react';
import { Link } from 'react-router-dom';
import { formatClock } from '../../../utils/formatClock';
import { shortWhen } from '../../../utils/dayLabel';
import { AnswerStrip, Button } from '../../../components/ui';

const OPEN_LABELS = { resume: 'Continue quiz', live: 'Start quiz', retake: 'Retake quiz' };

const windowNote = (quiz, phase, now) => ({
  resume: ['In progress', `Closes ${shortWhen(quiz.endTime)}`],
  live: ['Open', `Until ${shortWhen(quiz.endTime)}`],
  retake: ['Retake', `Until ${shortWhen(quiz.endTime)}`],
  paused: ['Paused', 'Reopens here'],
  prepare: [shortWhen(quiz.startTime), `In ${formatClock((new Date(quiz.startTime) - now) / 1000)}`],
  upcoming: [shortWhen(quiz.startTime), `In ${formatClock((new Date(quiz.startTime) - now) / 1000)}`],
  completed: ['Done', shortWhen(quiz.endTime)],
  missed: ['Missed', `Closed ${shortWhen(quiz.endTime)}`],
}[phase]);

/**
 * One line of the timetable. Quizzes you can still take are set larger than
 * the ones that are over. `phase` comes from quizPhase(); `bestAttempt` is the
 * candidate's best completed attempt, if any.
 */
const QuizRow = ({ quiz, phase, now, bestAttempt, deviceCheck, opening, featured, onOpen, onCheckDevice }) => {
  const over = phase === 'completed' || phase === 'missed';
  const canOpen = Boolean(OPEN_LABELS[phase]);
  const deviceReady = deviceCheck?.online && deviceCheck?.fullscreen;
  const [when, detail] = windowNote(quiz, phase, now);
  const resultLink = bestAttempt && <Button as={Link} size="sm" variant="ghost" to={`/attempt/${bestAttempt._id}/result`} aria-label={`View result for ${quiz.title}`}>View result</Button>;

  return (
    <li className={over
      ? 'grid items-center gap-x-8 gap-y-1 py-3 md:grid-cols-[136px_minmax(0,1fr)_auto]'
      : 'grid items-start gap-x-8 gap-y-3 py-6 md:grid-cols-[136px_minmax(0,1fr)_auto]'}
    >
      <p className={over ? 'text-caption text-muted max-md:order-1' : 'text-sm'}>
        {over ? detail : <><span className="block font-medium">{when}</span><span className="block text-caption text-muted">{detail}</span></>}
      </p>
      <div className="min-w-0">
        <h3 className={over ? 'break-words text-sm font-medium' : 'break-words font-serif text-title'}>{quiz.title}</h3>
        {!over && quiz.description && <p className="mt-1 max-w-2xl text-sm text-ink-2">{quiz.description}</p>}
        {!over && <p className="mt-2 text-caption text-muted">{[quiz.course?.name, `${quiz.duration} min`, `${quiz.totalMarks} marks`].filter(Boolean).join(', ')}</p>}
        {phase === 'paused' && <p className="mt-2 text-sm text-warning">An administrator paused this quiz. It reopens here by itself.</p>}
      </div>
      <div className={over ? 'flex flex-wrap items-center gap-x-5 gap-y-2 max-md:order-2' : 'flex flex-wrap items-center gap-2 md:flex-row-reverse'}>
        {canOpen && <Button variant={featured ? 'marker' : 'secondary'} loading={opening} onClick={onOpen}>{OPEN_LABELS[phase]}</Button>}
        {phase === 'prepare' && <Button onClick={onCheckDevice}>{deviceReady ? 'Device ready' : 'Check my device'}</Button>}
        {over && bestAttempt && (
          <>
            <AnswerStrip responses={bestAttempt.responses} className="md:w-52" />
            <span className="w-20 text-sm md:text-right">{bestAttempt.score} / {quiz.totalMarks}</span>
          </>
        )}
        {over && !bestAttempt && <span className="text-sm text-muted">Not taken</span>}
        {(over || phase === 'retake') && resultLink}
      </div>
    </li>
  );
};

export default QuizRow;
