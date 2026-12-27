import React from 'react';
import { useNow } from '../../../hooks/useNow';
import { shortWhen } from '../../../utils/dayLabel';
import { getLiveUnattemptedQuizzes } from '../utils/liveExams';
import { Button } from '../../../components/ui';

/** Reminder on the other tabs that a quiz is open and not taken yet. */
const LiveExamBanner = ({ quizzes, completedAttempts, onOpenQuiz, onSeeAll, isPending }) => {
  const now = useNow(5000);
  const live = getLiveUnattemptedQuizzes(quizzes, completedAttempts, now).filter((quiz) => !quiz.isPaused);
  if (live.length === 0) return null;
  const [first] = live;
  return (
    <div role="status" className="mb-10 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-card bg-marker-soft px-4 py-2.5 sm:px-5">
      <p className="min-w-0 flex-1 basis-52 break-words text-sm">
        {live.length === 1
          ? <><strong className="font-medium">{first.title}</strong> is open until {shortWhen(first.endTime)}</>
          : <><strong className="font-medium">{live.length} quizzes are open:</strong> {live.map((quiz) => quiz.title).join(', ')}</>}
      </p>
      {live.length === 1
        ? <Button size="sm" variant="marker" loading={isPending(`open:${first.deploymentId || first._id}`)} onClick={() => onOpenQuiz(first)}>Start quiz</Button>
        : <Button size="sm" variant="marker" onClick={onSeeAll}>See open quizzes</Button>}
    </div>
  );
};

export default LiveExamBanner;
