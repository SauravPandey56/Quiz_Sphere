import React from 'react';
import { useParams } from 'react-router-dom';
import {
  Timer, CheckCircle, AlertCircle, Maximize,
  ChevronRight, ChevronLeft, Flag, Info
} from 'lucide-react';
import { useExamAttempt } from '../hooks/useExamAttempt';

const CandidateAttemptPage = () => {
  const { attemptId } = useParams();
  const {
    quiz,
    questions,
    responses,
    reviewMarks,
    loading,
    error,
    timeLeft,
    currentQuestionIndex,
    isStarted,
    warnings,
    handleOptionSelect,
    handlePrevQuestion,
    handleNextQuestion,
    handleSelectQuestionIndex,
    toggleReviewMark,
    handleSubmit,
    startTest,
  } = useExamAttempt(attemptId);
  if (loading) return <div className="min-h-screen flex-1 min-w-0 flex items-center justify-center bg-slate-50"><div className="p-8 text-center animate-pulse text-brand-600 font-bold">Synchronizing Encrypted Test Environment...</div></div>;
  if (error) return <div className="p-8 text-center text-red-500 font-bold bg-slate-50 min-h-screen">{error}</div>;

  if (!isStarted) {
    return (
      <div className="min-h-screen flex-1 min-w-0 bg-slate-50 flex items-center justify-center p-6 relative overflow-hidden z-10">
        <div className="absolute top-0 right-0 w-1/2 h-1/2 bg-brand-500 rounded-full mix-blend-multiply filter blur-[150px] opacity-20 pointer-events-none -z-10"></div>
        <div className="absolute bottom-0 left-0 w-1/2 h-1/2 bg-[#E5C6A0] rounded-full mix-blend-multiply filter blur-[150px] opacity-20 pointer-events-none -z-10"></div>

        <div className="max-w-3xl mx-auto p-12 bg-white/70 backdrop-blur-xl shadow-2xl rounded-[32px] text-center border border-white/50 relative">
          <h2 className="text-4xl font-black text-slate-800 mb-8 tracking-tight leading-tight">{quiz?.title}</h2>

          <div className="bg-champagne-50 border border-champagne-200 text-champagne-800 p-8 rounded-2xl mb-10 text-left space-y-5 shadow-sm shadow-champagne-500/5">
             <h3 className="font-bold flex items-center text-xl tracking-tight"><AlertCircle className="mr-3 text-champagne-600"/> Security & Proctoring Environment</h3>
             <ul className="list-disc pl-6 space-y-3 text-champagne-900/80 font-medium">
               <li>You <b>must</b> complete the test entirely in Fullscreen mode.</li>
               <li>Do <b>not</b> switch tabs, minimize the browser, or open other background applications.</li>
               <li>System interactions, right-clicking, and keyboard shortcuts are intentionally disabled.</li>
               <li>Violating these conditions triggers an immediate warning. After 3 recorded warnings, your test is automatically isolated and submitted.</li>
             </ul>
          </div>

          <button
            onClick={startTest}
            className="bg-gradient-to-r from-brand-600 to-brand-500 hover:from-brand-500 hover:to-brand-400 text-white font-black py-4 px-12 rounded-2xl shadow-xl shadow-brand-500/30 transition-all hover:-translate-y-1 group flex items-center justify-center space-x-3 mx-auto text-xl w-full sm:w-auto"
          >
            <Maximize size={24} className="group-hover:scale-110 transition-transform" />
            <span>Enter Secure Fullscreen</span>
          </button>
        </div>
      </div>
    );
  }

  const formatTime = (seconds) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return h > 0 ? `${h}:${m}:${s}` : `${m}:${s}`;
  };

  const currentQ = questions[currentQuestionIndex];
  const progressCount = Object.keys(responses).length;
  const progressPercent = (progressCount / questions.length) * 100;
  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];

  return (
    <>
    {quiz?.isPaused && (
      <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-slate-900/95 backdrop-blur-md text-white px-4 text-center">
        <AlertCircle size={64} className="text-champagne-500 mb-6 animate-pulse"/>
        <h1 className="text-4xl font-black mb-4 tracking-tight text-white">EXAM TEMPORARILY PAUSED</h1>
        <p className="text-lg max-w-2xl text-slate-300">An administrator has paused the testing environment. Your timer will automatically adjust if necessary. Do not close this window or exit fullscreen.</p>
      </div>
    )}
    <div className="min-h-screen flex-1 min-w-0 bg-slate-50 flex flex-col pt-16 relative overflow-hidden">
      {/* Background aesthetics */}
      <div className="fixed top-0 right-0 w-1/3 h-1/2 bg-[#0F7A65]/10 rounded-full blur-[150px] pointer-events-none"></div>

      {/* Header Bar */}
      <header className="fixed top-0 left-0 right-0 h-16 bg-white/80 backdrop-blur-xl border-b border-white/50 z-50 flex items-center justify-between px-6 shadow-[0_4px_30px_rgb(0,0,0,0.03)]">
         <div className="flex items-center">
            <h1 className="text-xl font-bold text-slate-800 tracking-tight mr-4">{quiz.title}</h1>
            {warnings > 0 && <span className="font-bold text-red-600 animate-pulse flex items-center text-xs bg-red-100/50 px-2.5 py-1 rounded-md border border-red-200"><AlertCircle size={14} className="mr-1.5"/> Warning {warnings}/3</span>}
         </div>

         <div className="flex items-center space-x-6">
            <div className="flex flex-col items-end mr-4">
               <span className="text-xs font-bold text-slate-500 uppercase tracking-widest leading-tight">Test Time Remaining</span>
               <div className={`font-mono font-black text-xl flex items-center transition-colors ${timeLeft < 60 ? 'text-red-500 animate-pulse' : 'text-slate-800'}`}>
                 <Timer size={20} className="mr-1.5" /> {formatTime(timeLeft)}
               </div>
            </div>
            <button
               onClick={() => handleSubmit(false)}
               className="bg-gradient-to-r from-brand-500 to-brand-400 text-white font-bold py-2.5 px-6 rounded-lg shadow-md shadow-brand-500/20 hover:-translate-y-0.5 transition-all text-sm flex items-center"
            >
               <CheckCircle size={16} className="mr-2"/> Submit Exam
            </button>
         </div>
      </header>

      {/* Stacks below lg so the palette is reachable on phones/tablets; the
          fixed-width sidebar was pushed off-screen in a single row. */}
      <div className="flex flex-col lg:flex-row flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 gap-8 z-10 relative">

         {/* Main Question Area */}
         <div className="flex-1 flex flex-col">

            {currentQ && (
              <div className="bg-white/80 backdrop-blur-xl border border-white/50 rounded-3xl p-8 lg:p-10 shadow-xl flex-1 flex flex-col relative overflow-hidden">
                 {/* Internal Question Header */}
                 <div className="flex justify-between items-start mb-8 pb-6 border-b border-slate-100">
                    <h2 className="text-2xl font-bold text-slate-800 flex items-center font-mono">
                      <span className="bg-brand-100 text-brand-700 px-3 py-1 rounded-lg mr-3 shadow-inner">Q{currentQuestionIndex + 1}</span>
                    </h2>

                    <button
                       onClick={() => toggleReviewMark(currentQ._id)}
                       className={`flex items-center space-x-2 px-4 py-2 rounded-lg font-bold text-sm transition-colors border ${reviewMarks[currentQ._id] ? 'bg-champagne-100 border-champagne-200 text-champagne-700' : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'}`}
                    >
                       <Flag size={16} className={reviewMarks[currentQ._id] ? 'fill-champagne-500 outline-none stroke-champagne-500' : ''}/>
                       <span>{reviewMarks[currentQ._id] ? 'Marked for Review' : 'Mark for Review'}</span>
                    </button>
                 </div>

                 <p className="text-xl font-semibold text-slate-800 mb-10 leading-relaxed max-w-4xl">{currentQ.text}</p>

                 <div className="space-y-4 max-w-4xl">
                   {currentQ.options.map((opt, idx) => {
                     const optValue = typeof opt === 'object' && opt !== null
                       ? (opt.value ?? opt.id ?? opt._id ?? opt.text ?? '')
                       : String(opt ?? '');
                     const optText = typeof opt === 'object' && opt !== null
                       ? (opt.text ?? opt.label ?? opt.title ?? opt.value ?? '')
                       : String(opt ?? '');
                     const isSelected = responses[currentQ._id] === optValue || responses[currentQ._id] === opt;
                     return (
                       <label
                         key={`${currentQ._id}-${idx}`}
                         className={`group flex items-center p-5 rounded-2xl cursor-pointer transition-all duration-300 border-2 ${isSelected ? 'border-brand-500 bg-brand-50/70 shadow-md transform scale-[1.01]' : 'border-slate-200/60 hover:border-brand-300 hover:bg-slate-50/80 hover:shadow-sm'}`}
                       >
                         <input
                           type="radio" name={`question-${currentQ._id}`} value={optValue}
                           checked={isSelected}
                           onChange={() => handleOptionSelect(currentQ._id, optValue)}
                           className="hidden"
                         />
                         <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-lg mr-5 transition-all duration-300 ${isSelected ? 'bg-brand-600 text-white shadow-lg shadow-brand-200 scale-110' : 'bg-slate-100 border border-slate-200 text-slate-400 group-hover:bg-brand-100 group-hover:text-brand-600 group-hover:border-brand-200'}`}>
                           {letters[idx]}
                         </div>
                         <span className={`text-lg transition-colors font-medium flex-1 ${isSelected ? 'text-brand-900' : 'text-slate-700 group-hover:text-slate-900'}`}>{optText}</span>

                         {isSelected && <CheckCircle className="text-brand-500 ml-4 animate-in fade-in zoom-in" size={24}/>}
                       </label>
                     );
                   })}
                 </div>

                 {/* Question Footer Controls */}
                 <div className="mt-auto pt-10 flex justify-between items-center">
                    <button
                       onClick={handlePrevQuestion}
                       disabled={currentQuestionIndex === 0}
                       className={`flex items-center px-6 py-3 rounded-xl font-bold transition-all text-sm ${currentQuestionIndex === 0 ? 'opacity-0 cursor-default' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:shadow-sm'}`}
                    >
                       <ChevronLeft size={16} className="mr-1"/> Previous
                    </button>

                    <button
                       onClick={handleNextQuestion}
                       disabled={currentQuestionIndex === questions.length - 1}
                       className={`flex items-center px-8 py-3 rounded-xl font-bold transition-all text-sm ${currentQuestionIndex === questions.length - 1 ? 'opacity-0 cursor-default' : 'bg-brand-600 text-white hover:bg-brand-700 shadow-lg shadow-brand-500/20 hover:-translate-y-0.5'}`}
                    >
                       Next <ChevronRight size={16} className="ml-1"/>
                    </button>
                 </div>
              </div>
            )}
         </div>

         {/* Sidebar Navigation Palette */}
         <div className="w-full lg:w-80 shrink-0 flex flex-col space-y-6">

            {/* Legend / Status Card */}
            <div className="bg-white/80 backdrop-blur-xl border border-white/50 rounded-3xl p-6 shadow-xl">
               <h3 className="text-sm font-black text-slate-800 uppercase tracking-widest mb-5 border-b border-slate-100 pb-3">Test Metrics</h3>

               <div className="flex items-center justify-between mb-4 bg-slate-50 border border-slate-100 p-3 rounded-xl">
                  <span className="text-xs font-bold text-slate-600 uppercase">Completion Rate</span>
                  <span className="text-sm font-black text-brand-600">{progressCount} / {questions.length}</span>
               </div>

               <div className="w-full bg-slate-100 rounded-full h-2 mb-6 overflow-hidden">
                  <div className="bg-brand-500 h-2 rounded-full transition-all duration-500" style={{ width: `${progressPercent}%` }}></div>
               </div>

               <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-semibold">
                     <div className="flex items-center"><div className="w-4 h-4 rounded-md bg-brand-500 shadow-sm shadow-brand-500/20 mr-3"></div> Answered</div>
                     <span className="text-slate-400">{progressCount}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs font-semibold">
                     <div className="flex items-center"><div className="w-4 h-4 rounded-md bg-champagne-400 shadow-sm shadow-champagne-400/20 mr-3"></div> Marked for Review</div>
                     <span className="text-slate-400">{Object.values(reviewMarks).filter(Boolean).length}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs font-semibold">
                     <div className="flex items-center"><div className="w-4 h-4 rounded-md bg-white border border-slate-200 shadow-sm mr-3"></div> Not Answered</div>
                     <span className="text-slate-400">{questions.length - progressCount}</span>
                  </div>
               </div>
            </div>

            {/* Question Palette Matrix */}
            <div className="bg-white/80 backdrop-blur-xl border border-white/50 rounded-3xl p-6 shadow-xl flex-1 flex flex-col max-h-[60vh]">
               <h3 className="text-sm font-black text-slate-800 uppercase tracking-widest mb-5 border-b border-slate-100 pb-3">Question Palette</h3>

               <div className="grid grid-cols-5 gap-3 overflow-y-auto custom-scrollbar p-1 pb-4">
                 {questions.map((q, i) => {
                   const isAnswered = responses[q._id] !== undefined;
                   const isMarked = reviewMarks[q._id];
                   const isActive = currentQuestionIndex === i;

                   let stateClasses = "bg-white border-slate-200 text-slate-600 hover:border-brand-300"; // Unanswered
                   if (isMarked) stateClasses = "bg-champagne-400 border-champagne-500 text-champagne-900"; // Marked (highest visual priority usually)
                   else if (isAnswered) stateClasses = "bg-brand-500 border-brand-600 text-white shadow-brand-500/20"; // Answered

                   return (
                     <button
                       key={q._id}
                       onClick={() => handleSelectQuestionIndex(i)}
                       className={`w-full aspect-square rounded-xl font-bold text-sm flex items-center justify-center transition-all border ${stateClasses} ${isActive ? 'ring-2 ring-brand-600 ring-offset-2 scale-110 !font-black shadow-lg z-10' : 'shadow-sm hover:scale-105'}`}
                     >
                       {i + 1}
                     </button>
                   );
                 })}
               </div>

               <div className="mt-auto pt-4 border-t border-slate-100 flex items-start text-[10px] uppercase font-bold text-slate-400 tracking-widest">
                  <Info size={14} className="mr-2 shrink-0 -mt-0.5" />
                  <p>Click any block to navigate directly. Answers are saved locally implicitly.</p>
               </div>
            </div>

         </div>

      </div>
    </div>
    </>
  );
};

export default CandidateAttemptPage;

