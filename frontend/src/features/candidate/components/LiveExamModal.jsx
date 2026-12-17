import React, { useState, useEffect } from 'react';
import { AlertCircle, Play } from 'lucide-react';
import { getLiveUnattemptedQuizzes } from '../utils/liveExams';

const LiveExamModal = ({ quizzes, completedAttempts, onStartQuiz }) => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => {
      setNow(Date.now());
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  const liveUnattemptedQuizzes = getLiveUnattemptedQuizzes(quizzes, completedAttempts, now);

  if (liveUnattemptedQuizzes.length === 0) return null;

  return (
    // Scrollable when several cards do not fit (phones); auto margins on the
    // first/last card keep them centred when they do. justify-center pushed
    // the first card above the screen with no way to reach it.
    <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-md z-[9999] flex flex-col items-center overflow-y-auto p-4 [&>:first-child]:mt-auto [&>:last-child]:mb-auto">
      {liveUnattemptedQuizzes.map((liveQuiz) => (
        <div
          key={liveQuiz._id}
          className="bg-white p-8 md:p-10 rounded-3xl shadow-2xl max-w-md w-full text-center border-[6px] border-red-500 animate-in zoom-in fade-in duration-300 mb-6"
        >
          <div className="w-24 h-24 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner ring-8 ring-red-50">
            <AlertCircle size={48} className="animate-pulse" />
          </div>
          <h2 className="text-3xl font-black text-slate-800 mb-3 tracking-tight">Exam Starting</h2>
          <p className="text-slate-600 font-medium mb-8 text-lg">
            Your exam <b>"{liveQuiz.title}"</b> is starting now. Ensure your environment is fully prepared.
          </p>

          <button
            onClick={() => onStartQuiz(liveQuiz.deploymentId || liveQuiz._id)}
            className="w-full bg-gradient-to-r from-red-600 to-red-500 hover:from-red-500 hover:to-red-400 text-white font-black py-5 px-8 rounded-2xl shadow-xl shadow-red-500/30 transition-transform hover:-translate-y-1 active:scale-95 text-xl flex items-center justify-center uppercase tracking-widest"
          >
            Start Exam <Play size={24} className="ml-3 fill-current" />
          </button>
        </div>
      ))}
    </div>
  );
};

export default LiveExamModal;
