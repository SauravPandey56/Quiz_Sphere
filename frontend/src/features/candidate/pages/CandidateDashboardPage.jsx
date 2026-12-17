import React, { useMemo } from 'react';
import {
  Home, BookOpen, Clock, Activity, Award, Bell, User, Settings,
  Menu, Search, LogOut, Play, ChevronRight, CheckCircle, AlertCircle, TrendingUp, Filter, Download, Target, MessageSquare, Link2
} from 'lucide-react';
import QuizSphereLogo from '../../../components/logo/QuizSphereLogo';
import ProfileEditor from '../../profile/components/ProfileEditor';
import Timer from '../../../components/common/Timer';
import UserAvatar from '../../../components/common/UserAvatar';
import DashboardLayout from '../../../components/layout/DashboardLayout';
import Sidebar from '../../../components/layout/Sidebar';
import Navbar from '../../../components/layout/Navbar';
import CandidateQuizCard from '../components/CandidateQuizCard';
import LiveExamModal from '../components/LiveExamModal';
import { useCandidateDashboard } from '../hooks/useCandidateDashboard';

// Correct = jade, Incorrect = red (state colour; the slice is also named in the legend/tooltip).
const COLORS = ['#16A085', '#DC2626'];

const CandidateDashboardPage = () => {
  const {
    user,
    activeTab,
    setActiveTab,
    preparingEnvironments,
    feedbackCategory,
    setFeedbackCategory,
    feedbackRating,
    setFeedbackRating,
    feedbackMessage,
    setFeedbackMessage,
    isSubmittingFeedback,
    quizzes,
    attempts,
    leaderboard,
    notifications,
    completedAttempts,
    totalAttempted,
    avgScore,
    myRank,
    trendData,
    handleStartQuiz,
    handlePrepareEnvironment,
    submitFeedback,
  } = useCandidateDashboard();

  const getAvatarInitials = (name) => {
    if (!name) return 'X';
    const parts = name.split(' ');
    if (parts.length > 1) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.substring(0, 2).toUpperCase();
  };
  const accuracyData = useMemo(() => {
    return [
      { name: 'Correct', value: completedAttempts.reduce((acc, a) => acc + (a.totalCorrect || 0), 0) },
      { name: 'Incorrect', value: completedAttempts.reduce((acc, a) => acc + (a.totalIncorrect || 0), 0) }
    ];
  }, [completedAttempts]);

  const menuItems = [
    { id: 'dashboard', icon: Home, label: 'Dashboard Overview' },
    { id: 'quizzes', icon: BookOpen, label: 'Available Quizzes' },
    { id: 'history', icon: Clock, label: 'My Past Attempts' },
    { id: 'results', icon: Activity, label: 'Target Analytics' },
    { id: 'leaderboard', icon: Award, label: 'Global Leaderboard' },
    { id: 'notifications', icon: Bell, label: 'Alerts & Reminders' },
    { id: 'feedback', icon: MessageSquare, label: 'Platform Feedback' },
    { id: 'contact', icon: Link2, label: 'Get in Touch' },
    { id: 'profile', icon: User, label: 'Academic Profile' },
  ];
  const unreadCount = useMemo(() => notifications.filter(n => !n.isRead).length, [notifications]);
  const menuItemsWithBadge = useMemo(() => {
    return menuItems.map(item => 
      item.id === 'notifications' && unreadCount > 0 
        ? { ...item, badge: unreadCount } 
        : item
    );
  }, [unreadCount]);

  return (
    <DashboardLayout 
      sidebar={
        <Sidebar 
          menuItems={menuItemsWithBadge} 
          activeTab={activeTab} 
          setActiveTab={setActiveTab} 
          customTopSpace="Main Menu"
          customHeader={
            <div className="p-5 border-b border-slate-800 flex items-center space-x-3 bg-white/5">
               <UserAvatar
                 src={user.profileImage}
                 name={user.name}
                 className="w-10 h-10 rounded-full bg-gradient-to-tr from-brand-500 to-[#E5C6A0] text-white font-bold shadow-md shrink-0"
               />
               <div className="overflow-hidden">
                 <p className="text-sm font-bold text-white leading-tight truncate">{user.name}</p>
                 <p className="text-[10px] uppercase font-bold text-[#E5C6A0] tracking-widest truncate">Candidate</p>
               </div>
            </div>
          }
        />
      }
    >
      <Navbar 
        activeTabLabel={menuItems.find(m => m.id === activeTab)?.label || 'Workspace'}
        rightContent={<></>} 
      />

        {/* Dynamic Content Frame */}
        <main className="flex-1 overflow-x-hidden overflow-y-auto p-6 lg:p-8 custom-scrollbar">
          
          {/* DASHBOARD TAB */}
          {activeTab === 'dashboard' && (
            <div className="animate-fade-in space-y-8">
               <div className="bg-gradient-to-r from-brand-600 to-[#E5C6A0] rounded-[32px] p-8 text-white shadow-xl relative overflow-hidden flex flex-col md:flex-row items-center justify-between border border-white/20">
                 <div className="absolute top-0 right-0 w-64 h-64 bg-white opacity-10 rounded-full blur-3xl transform translate-x-10 -translate-y-10 pointer-events-none"></div>
                 <div className="absolute -bottom-20 -left-10 w-48 h-48 bg-brand-500 opacity-20 rounded-full blur-2xl pointer-events-none"></div>
                 
                 <div className="relative z-10 text-center md:text-left mb-6 md:mb-0">
                    <p className="text-brand-100 font-medium tracking-widest text-sm uppercase mb-1">Academic Gateway</p>
                    <h1 className="text-3xl lg:text-4xl font-black mb-2 tracking-tight">Welcome back, {user.name.split(' ')[0]}!</h1>
                    <p className="text-white/80 max-w-md text-sm md:text-base">Track your analytics, conquer new assessments, and climb the institutional leaderboard.</p>
                 </div>
                 
                 <button onClick={() => setActiveTab('quizzes')} className="relative z-10 bg-white text-brand-600 hover:bg-slate-50 font-bold py-3.5 px-8 rounded-xl shadow-lg hover:-translate-y-1 transition-all flex items-center whitespace-nowrap group">
                   Start Executing <ChevronRight size={20} className="ml-2 group-hover:translate-x-1 transition-transform" />
                 </button>
               </div>

               {/* Stats Row */}
               <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                 <div className="bg-white/60 backdrop-blur-md p-6 rounded-3xl border border-white/40 shadow-lg hover:shadow-xl hover:-translate-y-1 transition-all group">
                   <div className="flex justify-between items-start mb-4">
                     <div>
                       <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-1">Attempted</p>
                       <h3 className="text-4xl font-black text-slate-800 tracking-tight">{totalAttempted}</h3>
                     </div>
                     <div className="w-12 h-12 rounded-2xl bg-brand-100 flex items-center justify-center group-hover:bg-brand-600 transition-colors shadow-inner">
                       <BookOpen size={24} className="text-brand-600 group-hover:text-white" />
                     </div>
                   </div>
                   <div className="text-[11px] font-bold text-brand-700 bg-brand-100/50 inline-block px-2.5 py-1 rounded-md border border-brand-200">Modules Completed</div>
                 </div>

                 <div className="bg-white/60 backdrop-blur-md p-6 rounded-3xl border border-white/40 shadow-lg hover:shadow-xl hover:-translate-y-1 transition-all group">
                   <div className="flex justify-between items-start mb-4">
                     <div>
                       <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-1">Average Score</p>
                       <h3 className="text-4xl font-black text-brand-700 tracking-tight">{avgScore}</h3>
                     </div>
                     <div className="w-12 h-12 rounded-2xl bg-brand-100 flex items-center justify-center group-hover:bg-brand-600 transition-colors shadow-inner">
                       <TrendingUp size={24} className="text-brand-600 group-hover:text-white" />
                     </div>
                   </div>
                   <div className="text-[11px] font-bold text-brand-800 bg-brand-100/50 inline-block px-2.5 py-1 rounded-md border border-brand-200">System Computed</div>
                 </div>

                 <div className="bg-white/60 backdrop-blur-md p-6 rounded-3xl border border-white/40 shadow-lg hover:shadow-xl hover:-translate-y-1 transition-all group">
                   <div className="flex justify-between items-start mb-4">
                     <div>
                       <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-1">Queued Tests</p>
                       <h3 className="text-4xl font-black text-brand-700 tracking-tight">{quizzes.length}</h3>
                     </div>
                     <div className="w-12 h-12 rounded-2xl bg-brand-100 flex items-center justify-center group-hover:bg-brand-500 transition-colors shadow-inner">
                       <Clock size={24} className="text-brand-600 group-hover:text-white" />
                     </div>
                   </div>
                   <div className="text-[11px] font-bold text-brand-800 bg-brand-100/50 inline-block px-2.5 py-1 rounded-md border border-brand-200">Available to map</div>
                 </div>

                 <div className="bg-white/60 backdrop-blur-md p-6 rounded-3xl border border-white/40 shadow-lg hover:shadow-xl hover:-translate-y-1 transition-all group cursor-pointer" onClick={() => setActiveTab('leaderboard')}>
                   <div className="flex justify-between items-start mb-4">
                     <div>
                       <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-1">Global Rank</p>
                       <h3 className="text-4xl font-black text-[#142D27] tracking-tight">{myRank}</h3>
                     </div>
                     <div className="w-12 h-12 rounded-2xl bg-brand-100 flex items-center justify-center group-hover:bg-[#142D27] transition-colors shadow-inner">
                       <Award size={24} className="text-[#142D27] group-hover:text-white" />
                     </div>
                   </div>
                   <div className="flex items-center text-[11px] font-bold text-brand-800 bg-brand-100/50 inline-block px-2.5 py-1 rounded-md border border-brand-200">
                     View Ranking <ChevronRight size={12} className="ml-1 inline"/>
                   </div>
                 </div>
               </div>
            </div>
          )}

          {/* AVAILABLE QUIZZES TAB */}
          {activeTab === 'quizzes' && (
            <div className="animate-fade-in space-y-6">
              <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 gap-4">
                 <div>
                   <h1 className="text-3xl font-black text-slate-800 tracking-tight">Deployment Modules</h1>
                   <p className="text-slate-500 mt-1 font-medium">Select and securely execute your assigned examinations.</p>
                 </div>
                 <div className="flex space-x-2">
                    <span className="px-3 py-1.5 bg-brand-50 text-brand-600 border border-brand-200 rounded-lg text-xs font-bold flex items-center"><span className="w-2 h-2 rounded-full bg-brand-500 mr-2 animate-pulse"></span> {quizzes.length} Live</span>
                 </div>
              </div>

              {quizzes.length === 0 ? (
                <div className="bg-white/40 backdrop-blur border border-white/50 rounded-[32px] p-16 text-center shadow-sm">
                   <CheckCircle size={48} className="mx-auto text-slate-300 mb-4"/>
                   <h3 className="text-xl font-bold text-slate-700">All caught up!</h3>
                   <p className="text-slate-500 mt-2 max-w-sm mx-auto">There are no pending quizzes assigned to your specific branch and semester mapping.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                  {quizzes.filter(q => q.isLive).map(quiz => (
                    <CandidateQuizCard
                      key={quiz._id}
                      quiz={quiz}
                      isCompleted={completedAttempts.some(a => a.quiz?._id === quiz._id)}
                      preparingStatus={preparingEnvironments[quiz._id]}
                      onStartQuiz={() => handleStartQuiz(quiz.deploymentId || quiz._id)}
                      onPrepareEnvironment={() => handlePrepareEnvironment(quiz.deploymentId || quiz._id)}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* RESULTS & ANALYTICS TAB */}
          {activeTab === 'results' && (
            <div className="animate-fade-in space-y-6 max-w-6xl mx-auto">
               <div className="mb-8">
                 <h1 className="text-3xl font-black text-slate-800 tracking-tight">Performance Matrix</h1>
                 <p className="text-slate-500 mt-1 font-medium">Deep algorithmic breakdown of your historical assessments.</p>
               </div>

               <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Trajectory Graph */}
                  <div className="lg:col-span-2 bg-white/70 backdrop-blur-xl border border-white/50 rounded-3xl shadow-lg p-6">
                     <h3 className="text-lg font-bold text-slate-800 mb-6 flex items-center"><TrendingUp className="mr-2 text-brand-500"/> Score Trajectory</h3>
                     <div className="h-[300px] w-full">
                       {trendData.length > 0 ? (
                         <ResponsiveContainer width="100%" height="100%">
                           <LineChart data={trendData}>
                             <CartesianGrid strokeDasharray="3 3" stroke="#E1E5E3" vertical={false} />
                             <XAxis dataKey="name" stroke="#9AA39F" tick={{fontSize: 12, fontWeight: 600}} axisLine={false} tickLine={false} />
                             <YAxis stroke="#9AA39F" tick={{fontSize: 12, fontWeight: 600}} axisLine={false} tickLine={false} />
                             <RechartsTooltip 
                               contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                               labelStyle={{ fontWeight: 'bold', color: '#1B201E' }}
                             />
                             <Line type="monotone" dataKey="score" stroke="#0F7A65" strokeWidth={4} dot={{ r: 4, fill: '#0F7A65', strokeWidth: 2, stroke: 'white' }} activeDot={{ r: 6, fill: '#E5C6A0' }} />
                           </LineChart>
                         </ResponsiveContainer>
                       ) : (
                         <div className="h-full flex items-center justify-center text-slate-400 font-medium bg-slate-50/50 rounded-2xl border border-slate-100 border-dashed">No historical trajectory available.</div>
                       )}
                     </div>
                  </div>

                  {/* Accuracy Pie */}
                  <div className="bg-white/70 backdrop-blur-xl border border-white/50 rounded-3xl shadow-lg p-6 flex flex-col">
                     <h3 className="text-lg font-bold text-slate-800 mb-2 flex items-center"><Target className="mr-2 text-[#E5C6A0]"/> Total Accuracy Ratio</h3>
                     <div className="flex-1 min-h-[250px] relative">
                        {totalAttempted > 0 ? (
                          <>
                           <ResponsiveContainer width="100%" height="100%">
                             <PieChart>
                               <Pie data={accuracyData} innerRadius={60} outerRadius={80} paddingAngle={5} dataKey="value">
                                 {accuracyData.map((entry, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />)}
                               </Pie>
                               <RechartsTooltip />
                             </PieChart>
                           </ResponsiveContainer>
                           <div className="absolute inset-0 flex items-center justify-center pointer-events-none flex-col">
                             <span className="text-2xl font-black text-slate-800 tracking-tighter">
                               {Math.round((accuracyData[0].value / (accuracyData[0].value + accuracyData[1].value)) * 100 || 0)}%
                             </span>
                             <span className="text-[10px] uppercase font-bold text-slate-400 tracking-widest">Precision</span>
                           </div>
                          </>
                        ) : (
                          <div className="h-full flex items-center justify-center text-slate-400 font-medium">Matrix unpopulated.</div>
                        )}
                     </div>
                     <div className="flex justify-center space-x-6 mt-4 border-t border-slate-100 pt-4">
                        <div className="flex items-center text-xs font-bold text-slate-600"><span className="w-3 h-3 rounded-md bg-[#0F7A65] mr-2"></span> Correct</div>
                        <div className="flex items-center text-xs font-bold text-slate-600"><span className="w-3 h-3 rounded-md bg-[#DC2626] mr-2"></span> Incorrect</div>
                     </div>
                  </div>
               </div>
            </div>
          )}

          {/* HISTORY TAB */}
          {activeTab === 'history' && (
            <div className="animate-fade-in space-y-6">
              <div className="flex flex-col md:flex-row justify-between items-end mb-6">
                 <div>
                   <h1 className="text-3xl font-black text-slate-800 tracking-tight">Cryptographic Ledger</h1>
                   <p className="text-slate-500 mt-1 font-medium">Immutable records of your previous exam interactions.</p>
                 </div>
                 <button className="flex items-center space-x-2 bg-white text-slate-600 border border-slate-200 px-4 py-2 mt-4 md:mt-0 rounded-xl hover:bg-slate-50 font-bold transition-colors shadow-sm text-sm">
                   <Filter size={16}/> <span>Filter Ledger</span>
                 </button>
              </div>

              <div className="bg-white/70 backdrop-blur-xl border border-white/50 rounded-3xl shadow-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/80 border-b border-slate-200/60 backdrop-blur-md">
                        <th className="px-6 py-5.5 font-bold text-xs uppercase tracking-widest text-slate-500">Target Identifier</th>
                        <th className="px-6 py-5.5 font-bold text-xs uppercase tracking-widest text-slate-500">Timestamp</th>
                        <th className="px-6 py-5.5 font-bold text-xs uppercase tracking-widest text-slate-500">Status Vector</th>
                        <th className="px-6 py-5.5 font-bold text-xs uppercase tracking-widest text-slate-500 text-right">Computed Score</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100/60">
                      {attempts.length === 0 && (
                        <tr><td colSpan="4" className="p-10 text-center text-slate-400 font-medium">No recorded entries present in the ledger.</td></tr>
                      )}
                      {attempts.map(attempt => (
                        <tr key={attempt._id} className="hover:bg-brand-50/30 transition-colors group">
                          <td className="px-6 py-4 font-bold text-slate-800">{attempt.quiz?.title || 'Unknown Asset'}</td>
                          <td className="px-6 py-4 text-slate-500 text-sm font-medium">{new Date(attempt.createdAt).toLocaleDateString()}</td>
                          <td className="px-6 py-4">
                            <span className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-widest border ${attempt.status === 'completed' ? 'bg-brand-50/80 text-brand-600 border-brand-200' : 'bg-champagne-50/80 text-champagne-600 border-champagne-200'}`}>
                              {attempt.status}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-right">
                            {attempt.status === 'completed' ? (
                               <span className="font-black text-lg text-brand-900 group-hover:text-brand-600 transition-colors">{attempt.score}</span>
                            ) : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* LEADERBOARD TAB */}
          {activeTab === 'leaderboard' && (
            <div className="animate-fade-in max-w-5xl mx-auto">
               <div className="text-center mb-10 mt-4">
                 <div className="w-16 h-16 bg-gradient-to-tr from-[#142D27] to-[#E5C6A0] text-white rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-lg shadow-brand-500/20 transform -rotate-6">
                    <Award size={32}/>
                 </div>
                 <h1 className="text-3xl font-black text-slate-800 tracking-tight">Global Ranking Tier</h1>
                 <p className="text-slate-500 mt-2 font-medium max-w-md mx-auto">See how your algorithmic computations rack up against candidates across all mapped campuses and branches.</p>
               </div>

               <div className="bg-white/70 backdrop-blur-xl border border-white/50 rounded-3xl shadow-xl overflow-hidden p-2">
                 <ul className="divide-y divide-slate-100/80">
                   {leaderboard.length === 0 && <p className="p-8 text-center text-slate-400 font-bold">Leaderboard synchronizing...</p>}
                   {leaderboard.map((l, idx) => (
                     <li key={l._id} className={`flex items-center justify-between p-4 rounded-2xl transition-colors ${l.candidateName === user.name ? 'bg-brand-50 border border-brand-200 shadow-sm' : 'hover:bg-slate-50'}`}>
                       <div className="flex items-center space-x-4">
                         <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-black ${idx === 0 ? 'bg-gradient-to-br from-champagne-300 to-champagne-500 text-white shadow-md' : idx === 1 ? 'bg-slate-300 text-slate-700 shadow-md' : idx === 2 ? 'bg-champagne-600 text-white shadow-md' : 'bg-slate-100 text-slate-500'}`}>
                           #{idx + 1}
                         </div>
                         <div>
                           <p className="font-bold text-slate-800">{l.candidateName}</p>
                           <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{l.quizTitle} • {l.campus}</p>
                         </div>
                       </div>
                       <div className="text-right">
                         <p className="font-black text-xl text-brand-600">{l.score}</p>
                         <p className="text-[10px] text-slate-400 uppercase font-bold">Total Points</p>
                       </div>
                     </li>
                   ))}
                 </ul>
               </div>
            </div>
          )}

          {/* NOTIFICATIONS TAB */}
          {activeTab === 'notifications' && (
            <div className="animate-fade-in max-w-3xl mx-auto space-y-6">
               <h1 className="text-2xl font-black text-slate-800 tracking-tight mb-8">System Alerts</h1>
               <div className="space-y-4">
                 {notifications.length === 0 && <p className="text-slate-500 italic">No notifications yet.</p>}
                 {notifications.map(notif => (
                   <div key={notif._id || notif.id} className={`p-6 rounded-2xl border backdrop-blur-xl flex items-start space-x-4 transition-all hover:shadow-md ${notif.isRead ? 'bg-white/50 border-white/40 opacity-70' : 'bg-white/90 border-brand-200 shadow-sm'}`}>
                      <div className={`p-3 rounded-full mt-1 ${notif.isRead ? 'bg-slate-100 text-slate-400' : 'bg-brand-100 text-brand-600'}`}>
                        <Bell size={20}/>
                      </div>
                      <div className="flex-1">
                        <div className="flex justify-between items-start mb-1">
                          <h4 className={`font-bold ${notif.isRead ? 'text-slate-700' : 'text-brand-900'}`}>{notif.title}</h4>
                          <span className="text-xs font-semibold text-slate-400">{notif.createdAt ? new Date(notif.createdAt).toLocaleDateString() : (notif.time || 'recent')}</span>
                        </div>
                        <p className="text-sm text-slate-600 font-medium leading-relaxed">{notif.desc}</p>
                      </div>
                      {!notif.isRead && <div className="w-2.5 h-2.5 rounded-full bg-red-500 mt-2"></div>}
                   </div>
                 ))}
               </div>
            </div>
          )}
          {/* FEEDBACK TAB */}
          {activeTab === 'feedback' && (
            <div className="animate-fade-in max-w-4xl mx-auto space-y-6">
               <div className="mb-8">
                 <h1 className="text-3xl font-black text-slate-800 tracking-tight">System Feedback</h1>
                 <p className="text-slate-500 mt-1 font-medium">Submit diagnostic logs, feature requests, or general platform feedback directly to the engineering team.</p>
               </div>
               
               <div className="bg-white/70 backdrop-blur-xl border border-white/50 rounded-[32px] p-8 lg:p-12 shadow-xl relative overflow-hidden">
                 <div className="absolute top-0 right-0 w-64 h-64 bg-brand-500/10 rounded-full blur-[80px] pointer-events-none"></div>
                 
                 <form className="relative z-10 space-y-6" onSubmit={submitFeedback}>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <label className="text-sm font-bold text-slate-500">Authorized Reporter</label>
                        <input type="text" value={user.name} readOnly className="w-full bg-slate-50 border border-slate-200 text-slate-500 font-medium rounded-xl px-4 py-3 outline-none cursor-not-allowed shadow-inner" />
                      </div>
                      <div className="space-y-2">
                        <label className="text-sm font-bold text-slate-500">Return Address</label>
                        <input type="email" value={user.email} readOnly className="w-full bg-slate-50 border border-slate-200 text-slate-500 font-medium rounded-xl px-4 py-3 outline-none cursor-not-allowed shadow-inner" />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <label className="text-sm font-bold text-slate-700">Transmission Category</label>
                        <select value={feedbackCategory} onChange={e => setFeedbackCategory(e.target.value)} className="w-full bg-white border border-slate-200 text-slate-800 font-medium rounded-xl px-4 py-3 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200 shadow-inner transition-all appearance-none" required>
                          <option value="">Select diagnostic class...</option>
                          <option value="bug">Bug Report</option>
                          <option value="feature">Feature Request</option>
                          <option value="ui">UI Suggestion</option>
                          <option value="general">General Feedback</option>
                        </select>
                      </div>
                      <div className="space-y-2">
                        <label className="text-sm font-bold text-slate-700">Platform Experience Rating</label>
                        <div className="flex items-center space-x-2 pt-2">
                          {[1,2,3,4,5].map(star => (
                            <button key={star} onClick={() => setFeedbackRating(star)} type="button" className={`w-10 h-10 rounded-lg border-2 flex items-center justify-center font-bold transition-all hover:scale-110 shadow-sm ${feedbackRating >= star ? (feedbackRating >= 4 ? 'border-[#E5C6A0] bg-[#E5C6A0] text-white' : 'border-brand-400 bg-brand-400 text-white') : 'border-slate-200 text-slate-400 hover:border-brand-200 hover:text-brand-400'}`}>
                              {star}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-sm font-bold text-slate-700">Detailed Message</label>
                      <textarea value={feedbackMessage} onChange={e => setFeedbackMessage(e.target.value)} rows="4" className="w-full bg-white border border-slate-200 text-slate-800 font-medium rounded-xl px-4 py-3 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200 shadow-inner resize-none transition-all" placeholder="Describe your experience or outline reproduction steps..." required></textarea>
                    </div>

                    <div className="pt-4 border-t border-slate-200/60">
                      <button type="submit" disabled={isSubmittingFeedback} className="bg-gradient-to-r from-brand-600 to-brand-500 hover:from-brand-500 hover:to-brand-400 text-white font-extrabold py-3.5 px-8 rounded-xl shadow-[0_0_20px_rgba(22,160,133,0.3)] transition-all transform hover:-translate-y-1 active:scale-[0.98] w-full sm:w-auto disabled:opacity-70 disabled:hover:translate-y-0 text-center">
                        {isSubmittingFeedback ? 'Transmitting...' : 'Transmit Feedback'}
                      </button>
                    </div>
                 </form>
               </div>
            </div>
          )}

          {/* CONTACT TAB */}
          {activeTab === 'contact' && (
            <div className="animate-fade-in max-w-5xl mx-auto space-y-6">
               <div className="text-center mb-12 mt-8">
                 <h1 className="text-4xl font-black text-slate-800 tracking-tight">Direct Networking</h1>
                 <p className="text-slate-500 mt-2 font-medium max-w-xl mx-auto">Connect with the engineering architect out-of-band to discuss integrations, proposals, or networking opportunities.</p>
               </div>

               <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                 
                 {/* LinkedIn Card */}
                 <a href="https://www.linkedin.com/in/sauravpandey56" target="_blank" rel="noreferrer" className="bg-white/70 backdrop-blur-xl border border-brand-100 rounded-3xl p-8 hover:bg-white hover:border-brand-500 hover:shadow-[0_20px_40px_rgba(22,160,133,0.15)] transition-all duration-300 transform hover:-translate-y-2 group text-center block">
                   <div className="w-16 h-16 bg-brand-50 rounded-2xl flex items-center justify-center mx-auto mb-6 group-hover:scale-110 group-hover:bg-brand-500 transition-all duration-300">
                     <svg className="w-8 h-8 text-brand-600 group-hover:text-white" fill="currentColor" viewBox="0 0 24 24"><path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z"/></svg>
                   </div>
                   <h3 className="text-xl font-bold text-slate-800 mb-2">Professional Network</h3>
                   <p className="text-sm font-medium text-slate-500">Connect securely on LinkedIn</p>
                 </a>

                 {/* GitHub Card */}
                 <a href="https://github.com/SauravPandey56" target="_blank" rel="noreferrer" className="bg-white/70 backdrop-blur-xl border border-brand-100 rounded-3xl p-8 hover:bg-white hover:border-brand-500 hover:shadow-[0_20px_40px_rgba(229,198,160,0.15)] transition-all duration-300 transform hover:-translate-y-2 group text-center block">
                   <div className="w-16 h-16 bg-brand-50 rounded-2xl flex items-center justify-center mx-auto mb-6 group-hover:scale-110 group-hover:bg-brand-600 transition-all duration-300">
                     <svg className="w-8 h-8 text-brand-600 group-hover:text-white" fill="currentColor" viewBox="0 0 24 24"><path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/></svg>
                   </div>
                   <h3 className="text-xl font-bold text-slate-800 mb-2">Code Repository</h3>
                   <p className="text-sm font-medium text-slate-500">Explore the project architecture</p>
                 </a>

                 {/* Email Card */}
                 <a href="mailto:pandeysaurav108@gmail.com" className="bg-white/70 backdrop-blur-xl border border-brand-100 rounded-3xl p-8 hover:bg-white hover:border-brand-500 hover:shadow-[0_20px_40px_rgba(22,160,133,0.15)] transition-all duration-300 transform hover:-translate-y-2 group text-center block">
                   <div className="w-16 h-16 bg-brand-50 rounded-2xl flex items-center justify-center mx-auto mb-6 group-hover:scale-110 group-hover:bg-brand-600 transition-all duration-300">
                     <svg className="w-8 h-8 text-brand-600 group-hover:text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/></svg>
                   </div>
                   <h3 className="text-xl font-bold text-slate-800 mb-2">Direct Communication</h3>
                   <p className="text-sm font-medium text-slate-500">Initiate an email sequence</p>
                 </a>

               </div>
            </div>
          )}

          {/* PROFILE TAB */}
          {activeTab === 'profile' && (
            <div className="animate-fade-in max-w-4xl mx-auto pb-12">
              <div className="bg-gradient-to-br from-brand-700 via-brand-600 to-[#E5C6A0] rounded-3xl p-8 lg:p-10 shadow-2xl mb-8 relative overflow-hidden text-center sm:text-left flex flex-col sm:flex-row items-center border border-white/20">
                 <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxnIGZpbGw9IiNmZmZmZmYiIGZpbGwtb3BhY2l0eT0iMC4wNSI+PHBhdGggZD0iTTM2IDM0djI2aDJWMzRoLTIyem0wLTEwaDJWMGgtdjI0ek0yNCAzNGgtMjR2MmgyNHYtMnptMC0xMEgyNHYyaC0yNHYtMnoiLz48L2c+PC9nPjwvc3ZnPg==')] opacity-30"></div>
                 <UserAvatar
                    src={user.profileImage}
                    name={user.name}
                    className="relative z-10 w-28 h-28 rounded-full border-4 border-white/30 bg-white/10 backdrop-blur-xl text-4xl font-black text-white shadow-[0_0_40px_rgba(255,255,255,0.3)] mb-6 sm:mb-0"
                 />
                 <div className="relative z-10 sm:ml-8 text-white">
                    <h1 className="text-3xl font-black mb-1 tracking-tight">{user.name}</h1>
                    <div className="flex flex-col sm:flex-row items-center sm:space-x-3 text-white/90 text-sm font-medium">
                      <span>{user.email}</span>
                      <span className="hidden sm:inline opacity-50">•</span>
                      <span className="bg-white/20 px-3 py-1 rounded-md text-xs font-bold tracking-widest mt-3 sm:mt-0 uppercase border border-white/20">Authorized Student</span>
                    </div>
                 </div>
              </div>

              <div className="bg-white/70 backdrop-blur-xl border border-white/50 rounded-3xl p-8 shadow-xl">
                 <ProfileEditor />
              </div>
            </div>
          )}

        </main>

      {/* Global Exam Start Trigger Modal */}
      <LiveExamModal 
        quizzes={quizzes} 
        completedAttempts={completedAttempts} 
        onStartQuiz={handleStartQuiz} 
      />
    </DashboardLayout>
  );
};
export default CandidateDashboardPage;

