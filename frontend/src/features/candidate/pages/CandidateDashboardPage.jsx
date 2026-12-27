import React from 'react';
import { BarChart3, BookOpen, History, Home } from 'lucide-react';
import AppShell from '../../../components/layout/AppShell';
import SupportPanel from '../../../components/common/SupportPanel';
import { Notices } from '../../../components/ui';
import ProfileEditor from '../../profile/components/ProfileEditor';
import { useCandidateDashboard } from '../hooks/useCandidateDashboard';
import AnalyticsTab from '../components/AnalyticsTab';
import AttemptsTab from '../components/AttemptsTab';
import LeaderboardTab from '../components/LeaderboardTab';
import LiveExamBanner from '../components/LiveExamBanner';
import NotificationsTab from '../components/NotificationsTab';
import OverviewTab from '../components/OverviewTab';
import QuizzesTab from '../components/QuizzesTab';

// Today has no title here: its headline is the next thing to do.
const TITLES = {
  quizzes: ['Quizzes', 'Assigned to your course, branch and semester'],
  history: ['Attempts', 'Every quiz you have taken, with how each question was marked'],
  results: ['Analytics', 'How your scores and accuracy are developing'],
  leaderboard: ['Leaderboard', 'The top 100 results across all quizzes and campuses'],
  notifications: ['Notifications', 'Quiz openings, results and announcements'],
  profile: ['Profile and settings', 'Your details, password and appearance'],
  support: ['Help and feedback', 'Tell us what works and what does not'],
};

const CandidateDashboardPage = () => {
  const dashboard = useCandidateDashboard();
  const { user, activeTab, setActiveTab, notifications, notices } = dashboard;
  const unread = notifications.filter((n) => !n.isRead).length;

  const items = [
    { id: 'dashboard', label: 'Today', icon: Home },
    { id: 'quizzes', label: 'Quizzes', icon: BookOpen },
    { id: 'history', label: 'Attempts', icon: History },
    { id: 'results', label: 'Analytics', icon: BarChart3 },
    { id: 'leaderboard', label: 'Leaderboard' },
    { id: 'notifications', label: 'Notifications', badge: unread, badgeLabel: 'unread' },
    { id: 'profile', label: 'Profile and settings', menu: true },
    { id: 'support', label: 'Help and feedback', menu: true },
  ];
  const [title, description] = TITLES[activeTab] || [];
  const props = { ...dashboard, isPending: notices.isPending, goTo: setActiveTab };

  return (
    <AppShell workspace="Candidate workspace" items={items} tabIds={['dashboard', 'quizzes', 'history', 'results']} activeId={activeTab} onSelect={setActiveTab} title={title} description={description}>
      {activeTab !== 'dashboard' && activeTab !== 'quizzes' && (
        <LiveExamBanner quizzes={dashboard.quizzes} completedAttempts={dashboard.completedAttempts} onOpenQuiz={dashboard.openQuiz} onSeeAll={() => setActiveTab('quizzes')} isPending={notices.isPending} />
      )}
      {activeTab === 'dashboard' && <OverviewTab {...props} />}
      {activeTab === 'quizzes' && <QuizzesTab {...props} />}
      {activeTab === 'history' && <AttemptsTab {...props} />}
      {activeTab === 'results' && <AnalyticsTab {...props} />}
      {activeTab === 'leaderboard' && <LeaderboardTab {...props} />}
      {activeTab === 'notifications' && <NotificationsTab {...props} />}
      {activeTab === 'profile' && <ProfileEditor />}
      {activeTab === 'support' && <SupportPanel user={user} />}
      <Notices notices={notices} />
    </AppShell>
  );
};

export default CandidateDashboardPage;
