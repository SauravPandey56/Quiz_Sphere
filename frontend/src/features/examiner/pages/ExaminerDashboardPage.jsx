import React, { Suspense, lazy } from 'react';
import { BarChart3, ClipboardList, Home, SquarePen } from 'lucide-react';
import AppShell from '../../../components/layout/AppShell';
import SupportPanel from '../../../components/common/SupportPanel';
import { Button, Notices, Panel, SkeletonRows } from '../../../components/ui';
import ProfileEditor from '../../profile/components/ProfileEditor';
import ExaminerOverview from '../components/ExaminerOverview';
import ExaminerQuizzes from '../components/ExaminerQuizzes';
import QuizWizard from '../components/QuizWizard';
import { useExaminerDashboard } from '../hooks/useExaminerDashboard';

// Shared with the admin workspace; loaded on demand because it brings the charts.
const AnalyticsSection = lazy(() => import('../../admin/sections/AnalyticsSection'));

const ITEMS = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: Home },
  { id: 'quizzes', label: 'Your quizzes', shortLabel: 'Quizzes', icon: ClipboardList, description: 'Edit questions, submit drafts and ask for changes' },
  { id: 'create', label: 'Create a quiz', shortLabel: 'Create', icon: SquarePen, description: 'Four short steps. You add the questions afterwards.' },
  { id: 'analytics', label: 'Analytics', icon: BarChart3, description: 'Participation and scores across your quizzes' },
  { id: 'profile', label: 'Profile and settings', menu: true, description: 'Your details, password and appearance' },
  { id: 'support', label: 'Help and feedback', menu: true, description: 'Tell us what works and what does not' },
];

const ExaminerDashboardPage = () => {
  const dashboard = useExaminerDashboard();
  const { user, activeTab, setActiveTab, notices, status, retry } = dashboard;
  const tab = ITEMS.find((item) => item.id === activeTab);

  return (
    <AppShell
      workspace="Examiner workspace"
      items={ITEMS}
      tabIds={['dashboard', 'quizzes', 'create', 'analytics']}
      activeId={activeTab}
      onSelect={setActiveTab}
      title={activeTab === 'dashboard' ? undefined : tab.label}
      description={tab.description}
      actions={activeTab === 'quizzes' && <Button variant="primary" onClick={() => setActiveTab('create')} className="max-md:hidden">Create a quiz</Button>}
    >
      {activeTab === 'dashboard' && <ExaminerOverview {...dashboard} />}
      {activeTab === 'quizzes' && <ExaminerQuizzes {...dashboard} />}
      {activeTab === 'create' && <QuizWizard {...dashboard} />}
      {activeTab === 'analytics' && (
        <Suspense fallback={<Panel><SkeletonRows /></Panel>}>
          <AnalyticsSection performance={dashboard.completedAttempts} status={{ performance: status.attempts }} retry={() => retry('attempts')} />
        </Suspense>
      )}
      {activeTab === 'profile' && <ProfileEditor />}
      {activeTab === 'support' && <SupportPanel user={user} />}
      <Notices notices={notices} />
    </AppShell>
  );
};

export default ExaminerDashboardPage;
