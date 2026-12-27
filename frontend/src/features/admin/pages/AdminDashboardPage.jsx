import React, { useMemo, useState } from 'react';
import { BarChart3, Bell, ClipboardList, LayoutDashboard, RefreshCw, Users } from 'lucide-react';
import AppShell from '../../../components/layout/AppShell';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { IconButton, Notices, Popover, cx } from '../../../components/ui';
import { useAdminDashboard } from '../hooks/useAdminDashboard';
import { relativeTime } from '../utils/adminMetrics';
import OverviewSection from '../sections/OverviewSection';
import QuizzesSection from '../sections/QuizzesSection';
import UsersSection from '../sections/UsersSection';
import AnalyticsSection from '../sections/AnalyticsSection';
import SettingsSection from '../sections/SettingsSection';
import FeedbackSection from '../sections/FeedbackSection';

const SECTIONS = {
  dashboard: { label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  quizzes: { label: 'Quizzes', title: 'Quizzes and approvals', icon: ClipboardList, description: 'Review submissions, answer edit requests, schedule exams and control live ones' },
  users: { label: 'Users', icon: Users, description: 'Access, academic details and audit history' },
  results: { label: 'Analytics', icon: BarChart3, description: 'Every submitted attempt on approved quizzes' },
  feedback: { label: 'Support inbox', shortLabel: 'Inbox', description: 'Bug reports and requests sent through the platform' },
  settings: { label: 'Configuration', description: 'Academic options and the course catalogue' },
};

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const AttentionRow = ({ title, detail, meta, onClick }) => (
  <li>
    <button type="button" onClick={onClick} className="flex w-full items-baseline gap-3 px-5 py-3 text-left hover:bg-surface-3 focus-visible:-outline-offset-2">
      <span className="min-w-0 flex-1">
        <span className="block break-words text-card">{title}</span>
        {detail && <span className="block truncate text-caption text-muted">{detail}</span>}
      </span>
      {meta && <span className="whitespace-nowrap text-caption text-muted">{meta}</span>}
    </button>
  </li>
);

/** Bell menu, built only from data that is already loaded. */
const AttentionMenu = ({ reviewCount, permissionCount, liveCount, unreadCount, latestUnread, onNavigate }) => {
  const total = reviewCount + permissionCount + unreadCount;
  const moreUnread = unreadCount - latestUnread.length;
  return (
    <Popover
      label="Needs attention"
      className="w-[min(360px,calc(100vw-2rem))] max-sm:-right-12"
      renderTrigger={(props) => <IconButton {...props} icon={Bell} badge={total} label={total > 0 ? `Needs attention, ${total} open` : 'Needs attention'} />}
    >
      {(close) => {
        const go = (tab, preset) => { close(); onNavigate(tab, preset); };
        return (
          <>
            <p className="border-b border-line px-5 py-3.5 text-card">Needs attention</p>
            {total === 0 && liveCount === 0 ? <p className="px-5 py-6 text-sm text-muted">Nothing is waiting for you</p> : (
              <ul className="max-h-[60dvh] divide-y divide-line overflow-y-auto scroll-thin">
                {reviewCount > 0 && <AttentionRow title={`${plural(reviewCount, 'quiz', 'quizzes')} awaiting approval`} detail="Submitted by examiners for review" onClick={() => go('quizzes', { status: 'REVIEW' })} />}
                {permissionCount > 0 && <AttentionRow title={plural(permissionCount, 'edit request', 'edit requests')} detail="Examiners asking to change locked quizzes" onClick={() => go('quizzes', { requests: true })} />}
                {latestUnread.map((f) => <AttentionRow key={f._id} title={f.subject || 'New message'} detail={`From ${f.name}`} meta={relativeTime(f.createdAt)} onClick={() => go('feedback')} />)}
                {moreUnread > 0 && <AttentionRow title={`${plural(moreUnread, 'more unread message', 'more unread messages')}`} onClick={() => go('feedback')} />}
                {liveCount > 0 && <AttentionRow title={`${plural(liveCount, 'exam is', 'exams are')} live or starting soon`} detail="Open the exam controls" onClick={() => go('quizzes', { state: 'ACTIVE' })} />}
              </ul>
            )}
          </>
        );
      }}
    </Popover>
  );
};

const AdminDashboardPage = () => {
  const admin = useAdminDashboard();
  const { activeTab, setActiveTab, users, quizzes, performance, courses, settings, feedbacks, status, unreadFeedbackCount, notices, refreshData, lastUpdated } = admin;
  // Room for the message list and the open message side by side.
  const isWide = useMediaQuery('(min-width: 1180px)');
  const [quizPreset, setQuizPreset] = useState({ key: 0, value: null });
  const [refreshing, setRefreshing] = useState(false);

  /** Opens a section; `preset` starts the quiz list on a filter. */
  const goTo = (tab, preset = null) => {
    if (tab === 'quizzes') setQuizPreset((p) => ({ key: p.key + 1, value: preset }));
    setActiveTab(tab);
    window.scrollTo({ top: 0 });
  };

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try { await refreshData(); } finally { setRefreshing(false); }
  };

  const liveQuizzes = useMemo(() => quizzes.filter((q) => q.status === 'APPROVED' && ['LIVE', 'UPCOMING'].includes(q.state)), [quizzes]);
  const reviewCount = quizzes.filter((q) => q.status === 'REVIEW').length;
  const permissionCount = quizzes.filter((q) => q.updatePermissionStatus === 'pending').length;
  const latestUnread = useMemo(() => feedbacks.filter((f) => !f.isRead).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 3), [feedbacks]);

  const badges = {
    quizzes: { badge: reviewCount + permissionCount, badgeLabel: 'waiting for you' },
    feedback: { badge: unreadFeedbackCount, badgeLabel: 'unread' },
  };
  const items = Object.entries(SECTIONS).map(([id, section]) => ({ id, ...section, ...badges[id] }));
  const shared = { status, retry: admin.retry, isPending: admin.isPending };

  return (
    <AppShell
      workspace="Admin workspace"
      items={items}
      tabIds={['dashboard', 'quizzes', 'users', 'results']}
      activeId={activeTab}
      onSelect={(id) => goTo(id)}
      title={activeTab === 'dashboard' ? undefined : SECTIONS[activeTab].title || SECTIONS[activeTab].label}
      description={SECTIONS[activeTab].description}
      barActions={(
        <>
          <IconButton icon={RefreshCw} label={lastUpdated ? `Refresh data (updated ${relativeTime(lastUpdated)})` : 'Refresh data'} onClick={handleRefresh} disabled={refreshing} className={cx(refreshing && '[&_svg]:animate-spin')} />
          <AttentionMenu reviewCount={reviewCount} permissionCount={permissionCount} liveCount={liveQuizzes.length} unreadCount={unreadFeedbackCount} latestUnread={latestUnread} onNavigate={goTo} />
        </>
      )}
    >
      {activeTab === 'dashboard' && (
        <OverviewSection {...shared} users={users} quizzes={quizzes} performance={performance} courses={courses} feedbacks={feedbacks} liveQuizzes={liveQuizzes} onNavigate={goTo} />
      )}
      {activeTab === 'quizzes' && (
        <QuizzesSection
          key={quizPreset.key}
          {...shared}
          preset={quizPreset.value}
          quizzes={quizzes}
          courses={courses}
          handleApproveQuiz={admin.handleApproveQuiz}
          handleScheduleQuiz={admin.handleScheduleQuiz}
          executeControl={admin.executeControl}
          togglePauseQuiz={admin.togglePauseQuiz}
          forceSubmitQuiz={admin.forceSubmitQuiz}
          updateQuizPermission={admin.updateQuizPermission}
          handleDeleteQuiz={admin.handleDeleteQuiz}
        />
      )}
      {activeTab === 'users' && (
        <UsersSection
          {...shared}
          users={users}
          courses={courses}
          handleCreateUser={admin.handleCreateUser}
          toggleBlockUser={admin.toggleBlockUser}
          removeUser={admin.removeUser}
          refreshData={refreshData}
        />
      )}
      {activeTab === 'results' && <AnalyticsSection {...shared} performance={performance} />}
      {activeTab === 'settings' && (
        <SettingsSection
          {...shared}
          settings={settings}
          courses={courses}
          quizzes={quizzes}
          handleCreateSetting={admin.handleCreateSetting}
          deleteSetting={admin.deleteSetting}
          handleCreateCourse={admin.handleCreateCourse}
          deleteCourse={admin.deleteCourse}
        />
      )}
      {activeTab === 'feedback' && (
        <FeedbackSection {...shared} feedbacks={feedbacks} markFeedbackRead={admin.markFeedbackRead} deleteFeedback={admin.deleteFeedback} split={isWide} />
      )}
      <Notices notices={notices} />
    </AppShell>
  );
};

export default AdminDashboardPage;
