import React from 'react';
import { Link } from 'react-router-dom';
import QuizSphereLogo from '../../../components/logo/QuizSphereLogo';
import { formatClock } from '../../../utils/formatClock';
import { Alert, Button, Facts } from '../../../components/ui';

/** Cover page of the paper. The attempt already exists, so its clock is running. */
const ExamInstructions = ({ quiz, questionCount, timeLeft, resumed, maxWarnings, startError, onStart }) => {
  const rules = [
    { title: 'Stay in full screen', text: 'The quiz opens in full screen and stays there until you submit.' },
    { title: 'Do not leave the quiz window', text: `Switching tabs, minimising or opening other apps gives you a warning. Warning ${maxWarnings} submits your quiz. Copy, paste, right-click and refresh are turned off.` },
    { title: 'Your answers save themselves', text: 'You can change any answer until you submit. If your connection drops, come back and continue.' },
    { title: 'Answer in any order', text: 'Your answer sheet lists every question. Mark the ones you want to come back to.' },
    { title: 'When time runs out, the quiz is submitted', text: 'Everything you have answered by then is graded.' },
  ];

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-[1080px] items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <QuizSphereLogo />
        <Button as={Link} to="/" size="sm" variant="ghost" className="-mr-3">Back to dashboard</Button>
      </header>
      <main className="animate-enter mx-auto grid w-full max-w-[1080px] flex-1 content-start gap-x-20 gap-y-10 px-4 pb-16 pt-6 sm:px-6 sm:pt-14 lg:grid-cols-[1fr_300px]">
        <div className="lg:col-span-2">
          <h1 className="max-w-3xl font-serif text-headline break-words">{quiz.title}</h1>
          {quiz.description && <p className="mt-3 max-w-2xl text-base text-ink-2">{quiz.description}</p>}
        </div>

        <aside className="lg:order-last">
          <p className="border-t-[1.5px] border-ink pt-4 text-label">Time left</p>
          <p className="font-serif text-lead" role="timer">{formatClock(timeLeft)}</p>
          <p className="mt-2 text-sm text-ink-2">{resumed ? 'Your saved answers are here and your time is still running.' : 'Your time is already running. Read the rules, then start.'}</p>
          <Facts className="mt-5 border-t border-line" rows={[['Questions', questionCount], ['Total marks', quiz.totalMarks], ['Duration', `${quiz.duration} min`]]} />
        </aside>

        <div>
          <h2 className="border-b-[1.5px] border-ink pb-3 text-section">Before you start</h2>
          <ol className="divide-y divide-line">
            {rules.map(({ title, text }, i) => (
              <li key={title} className="grid grid-cols-[2rem_1fr] py-4">
                <span className="font-serif text-lg leading-6" aria-hidden="true">{i + 1}</span>
                <div>
                  <p className="text-card">{title}</p>
                  <p className="mt-0.5 max-w-xl text-sm text-muted">{text}</p>
                </div>
              </li>
            ))}
          </ol>
          {startError && <Alert tone="danger" className="mt-4">{startError}</Alert>}
          <Button variant="marker" size="lg" onClick={onStart} className="mt-6 w-full sm:w-auto">{resumed ? 'Continue in full screen' : 'Start in full screen'}</Button>
        </div>
      </main>
    </div>
  );
};

export default ExamInstructions;
