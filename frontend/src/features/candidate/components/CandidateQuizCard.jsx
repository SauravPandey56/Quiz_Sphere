import React, { useState, useEffect } from 'react';
import { Clock, Play, AlertCircle } from 'lucide-react';
import Timer from '../../../components/common/Timer';

const CandidateQuizCard = ({
  quiz,
  isCompleted,
  preparingStatus,
  onStartQuiz,
  onPrepareEnvironment,
}) => {
  const [now, setNow] = useState(() => Date.now());

  const startTime = quiz.startTime ? new Date(quiz.startTime).getTime() : null;
  const endTime = quiz.endTime ? new Date(quiz.endTime).getTime() : null;

  const isLive = Boolean(quiz.isLive && startTime && endTime && startTime <= now && endTime >= now);
  const isNotStarted = Boolean(startTime && now < startTime);
  const isUpcoming = Boolean(isNotStarted && startTime - now > 10 * 60 * 1000);
  const isEnvReady = Boolean(isNotStarted && startTime - now <= 10 * 60 * 1000);
  const diffSeconds = startTime && now < startTime ? Math.max(0, Math.floor((startTime - now) / 1000)) : 0;

  const isPrepared = preparingStatus === 'ready';
  const isPreparing = preparingStatus === 'preparing';

  useEffect(() => {
    if (isCompleted) return;
    if (endTime && now > endTime) return;

    const interval = setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => clearInterval(interval);
  }, [isCompleted, endTime]);

  return (
    <div className="bg-white/70 backdrop-blur-xl border border-white/40 rounded-3xl p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] hover:shadow-2xl hover:-translate-y-2 transition-all flex flex-col group relative overflow-hidden">
      <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-bl from-brand-500/10 to-transparent rounded-bl-full pointer-events-none"></div>

      <div className="flex justify-between items-start mb-4">
        <span
          className={`px-2.5 py-1 text-[10px] font-black uppercase tracking-widest rounded-md border backdrop-blur-sm shadow-sm ${
            isCompleted
              ? 'bg-slate-100 text-slate-500 border-slate-200'
              : isLive
                ? 'bg-red-50 text-red-600 border-red-200 animate-pulse'
                : isEnvReady
                  ? 'bg-champagne-50 text-champagne-600 border-champagne-200'
                  : 'bg-brand-50/80 text-brand-600 border-brand-200'
          }`}
        >
          {isCompleted ? 'Completed' : isLive ? 'Live' : isEnvReady ? 'Prepare Environment' : 'Upcoming'}
        </span>
        <span className="text-xs font-bold text-slate-400 bg-slate-50 border border-slate-100 px-2 py-1 rounded bg-white/50">
          Target: {quiz.totalMarks}
        </span>
      </div>

      <h3 className="text-xl font-bold text-slate-800 group-hover:text-brand-600 transition-colors leading-tight mb-2 line-clamp-2">
        {quiz.title}
      </h3>
      <p className="text-sm font-medium text-slate-500 line-clamp-2 mb-6 flex-1">
        {quiz.description || 'No specific instructions explicitly provided by the Examiner.'}
      </p>

      <div className="space-y-3 mb-6">
        <div className="flex items-center text-xs font-semibold text-slate-600 bg-slate-50/50 p-2.5 rounded-lg border border-slate-100">
          <Clock size={16} className="text-brand-400 mr-2 shrink-0" /> {quiz.duration} Minutes Duration
        </div>
        {(isUpcoming || isEnvReady) && (
          <div className="flex items-center text-sm font-black text-slate-700 bg-brand-50/50 p-3 rounded-lg border border-brand-100">
            <span className="mr-2">Exam starts in:</span>
            <Timer duration={diffSeconds} size={18} className="text-brand-500" />
          </div>
        )}
        {isLive && !isCompleted && (
          <div className="flex items-center text-sm font-black text-red-600 bg-red-50/50 p-3 rounded-lg border border-red-100">
            <AlertCircle size={18} className="mr-2 shrink-0 animate-pulse" /> EXAM IS LIVE NOW
          </div>
        )}
      </div>

      {isCompleted ? (
        <button
          disabled
          className="w-full py-3 rounded-xl font-bold flex items-center justify-center bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed"
        >
          Quiz Completed
        </button>
      ) : isLive && !isCompleted ? (
        <button
          onClick={onStartQuiz}
          className="w-full py-3 rounded-xl font-bold flex items-center justify-center transition-all shadow-md bg-gradient-to-r from-red-600 to-red-500 text-white hover:shadow-red-500/30 active:scale-[0.98]"
        >
          Enter Live Exam <Play size={16} className="ml-2" />
        </button>
      ) : isEnvReady ? (
        <button
          onClick={onPrepareEnvironment}
          disabled={isPrepared || isPreparing}
          className={`w-full py-3 rounded-xl font-bold flex items-center justify-center transition-all shadow-md ${
            isPrepared
              ? 'bg-brand-100 text-brand-700 border border-brand-200'
              : isPreparing
                ? 'bg-champagne-100 text-champagne-700 border border-champagne-200 cursor-wait'
                : 'bg-champagne-500 hover:bg-champagne-600 text-white'
          }`}
        >
          {isPrepared ? 'Environment Ready' : isPreparing ? 'Preparing Environment...' : 'Prepare Environment'}
        </button>
      ) : isNotStarted ? (
        <button
          disabled
          className="w-full py-3 rounded-xl font-bold flex items-center justify-center bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200 shadow-sm"
        >
          Not Started <Play size={16} className="ml-2 opacity-50" />
        </button>
      ) : (
        <button
          disabled
          className="w-full py-3 rounded-xl font-bold flex items-center justify-center bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200"
        >
          Unavailable
        </button>
      )}
    </div>
  );
};

export default CandidateQuizCard;
