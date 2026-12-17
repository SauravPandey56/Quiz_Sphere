import React, { useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, ClipboardList, LayoutDashboard, MessageSquare, Settings, Users } from 'lucide-react';
import { AuthContext } from '../../../context/AuthContext';
import { ThemeContext } from '../../../context/ThemeContext';
import { useAdminDashboard } from '../hooks/useAdminDashboard';
import AdminSidebar from '../components/layout/AdminSidebar';
import AdminHeader from '../components/layout/AdminHeader';
import { SectionHeader } from '../components/ui/AdminUI';
import { ConfirmDialog, ToastRegion } from '../components/ui/AdminDialog';
import OverviewSection from '../sections/OverviewSection';
import QuizzesSection from '../sections/QuizzesSection';
import UsersSection from '../sections/UsersSection';
import AnalyticsSection from '../sections/AnalyticsSection';
import SettingsSection from '../sections/SettingsSection';
import FeedbackSection from '../sections/FeedbackSection';
import '../styles/adminTheme.css';

const SECTIONS = {
  dashboard: { label: 'Dashboard', group: 'Overview', icon: LayoutDashboard, description: 'Platform health at a glance: people, quizzes, attempts and what needs your attention.' },
  results: { label: 'Performance Analytics', group: 'Overview', icon: Activity, description: 'Participation and scores across every submitted attempt on approved quizzes.' },
  quizzes: { label: 'Quizzes & Approvals', group: 'Management', icon: ClipboardList, description: 'Review submissions, answer edit requests, schedule exams and control live ones.' },
  users: { label: 'User Directory', group: 'Management', icon: Users, description: 'Candidates, examiners and administrators: access, academic details and audit history.' },
  settings: { label: 'System Configuration', group: 'System', icon: Settings, description: 'Academic targeting options and the course catalogue.' },
  feedback: { label: 'Support & Feedback', group: 'System', icon: MessageSquare, description: 'Bug reports and requests sent through the platform.' },
};
const NAV_ORDER = [
  { label: 'Overview', ids: ['dashboard', 'results'] },
  { label: 'Management', ids: ['quizzes', 'users'] },
  { label: 'System', ids: ['settings', 'feedback'] },
];
const SIDEBAR_KEY = 'qs-admin-sidebar';
const DESKTOP_QUERY = '(min-width: 1024px)';
// Wide enough for the feedback list and message side by side with the full sidebar open.
const WIDE_QUERY = '(min-width: 1280px)';

const useMediaQuery = (query) => useSyncExternalStore(
  (onChange) => {
    const mql = window.matchMedia(query);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  },
  () => window.matchMedia(query).matches,
  () => true,
);

const AdminDashboardPage = () => {
  const admin = useAdminDashboard();
  const {
    activeTab, setActiveTab, users, quizzes, performance, courses, settings, feedbacks, status, unreadFeedbackCount,
    toasts, dismissToast, confirmState, resolveConfirm, refreshData, lastUpdated,
  } = admin;
  const { logout, user, adminPortalPath } = useContext(AuthContext);
  const { theme, toggleTheme } = useContext(ThemeContext);
  const navigate = useNavigate();
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const isWide = useMediaQuery(WIDE_QUERY);
  const mainRef = useRef(null);

  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(SIDEBAR_KEY) === 'collapsed'; } catch { return false; }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const navOpenerRef = useRef(null);
  const openMobileNav = useCallback(() => {
    navOpenerRef.current = document.activeElement;
    setMobileOpen(true);
  }, []);
  // Explicit close (Escape, backdrop, X) hands focus back to the menu button.
  const closeMobileNav = useCallback(() => {
    setMobileOpen(false);
    requestAnimationFrame(() => navOpenerRef.current?.focus?.({ preventScroll: true }));
  }, []);
  const [quizPreset, setQuizPreset] = useState({ key: 0, value: null });
  const [refreshing, setRefreshing] = useState(false);

  const section = SECTIONS[activeTab] || SECTIONS.dashboard;

  useEffect(() => {
    const previous = document.title;
    document.title = `${section.label} · QuizSphere Admin`;
    return () => { document.title = previous; };
  }, [section.label]);

  useEffect(() => { if (isDesktop) setMobileOpen(false); }, [isDesktop]);

  const toggleCollapsed = () => setCollapsed((c) => {
    const next = !c;
    try { localStorage.setItem(SIDEBAR_KEY, next ? 'collapsed' : 'expanded'); } catch { /* storage unavailable */ }
    return next;
  });

  const goTo = useCallback((tab, preset = null) => {
    if (tab === 'quizzes') setQuizPreset((p) => ({ key: p.key + 1, value: preset }));
    setActiveTab(tab);
    setMobileOpen(false);
    mainRef.current?.scrollTo({ top: 0 });
  }, [setActiveTab]);

  // Same sign-out as before the redesign: end the session, then back to the
  // admin portal sign-in (admins) or /login.
  const handleSignOut = () => {
    const next = user?.isAdminSession && adminPortalPath ? adminPortalPath : '/login';
    logout();
    navigate(next);
  };

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try { await refreshData(); } finally { setRefreshing(false); }
  };

  const liveQuizzes = useMemo(
    () => quizzes.filter((q) => q.status === 'APPROVED' && ['LIVE', 'UPCOMING'].includes(q.state)),
    [quizzes],
  );
  const reviewCount = useMemo(() => quizzes.filter((q) => q.status === 'REVIEW').length, [quizzes]);
  const permissionCount = useMemo(() => quizzes.filter((q) => q.updatePermissionStatus === 'pending').length, [quizzes]);
  const latestUnread = useMemo(
    () => feedbacks.filter((f) => !f.isRead).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 3),
    [feedbacks],
  );

  const badges = { quizzes: reviewCount + permissionCount, feedback: unreadFeedbackCount };
  const badgeLabels = { quizzes: 'waiting for you', feedback: 'unread' };
  const navGroups = NAV_ORDER.map((g) => ({
    label: g.label,
    items: g.ids.map((id) => ({ id, label: SECTIONS[id].label, icon: SECTIONS[id].icon, badge: badges[id] || 0, badgeLabel: badgeLabels[id] })),
  }));

  const shared = { status, retry: admin.retry, isPending: admin.isPending };

  return (
    <div className="adm flex flex-1 min-w-0 w-full h-[100dvh] overflow-hidden">
      <a href="#adm-main" className="sr-only focus:not-sr-only focus:fixed focus:z-[1200] focus:top-3 focus:left-3 focus:px-4 focus:py-2 focus:rounded-[var(--adm-radius)] focus:bg-[var(--adm-primary)] focus:text-white focus:text-sm focus:font-semibold">
        Skip to content
      </a>

      <AdminSidebar
        groups={navGroups}
        activeId={activeTab}
        onSelect={(id) => goTo(id)}
        collapsed={collapsed}
        onToggleCollapsed={toggleCollapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={closeMobileNav}
        isDesktop={isDesktop}
        user={user}
        onSignOut={handleSignOut}
      />

      <div ref={mainRef} inert={!isDesktop && mobileOpen} className="flex-1 min-w-0 h-full overflow-y-auto overflow-x-hidden adm-scroll flex flex-col">
        <AdminHeader
          title={section.label}
          groupLabel={section.group}
          onOpenNav={isDesktop ? toggleCollapsed : openMobileNav}
          navLabel={isDesktop ? (collapsed ? 'Expand sidebar' : 'Collapse sidebar') : 'Open navigation'}
          navExpanded={isDesktop ? !collapsed : mobileOpen}
          theme={theme}
          onToggleTheme={toggleTheme}
          onRefresh={handleRefresh}
          refreshing={refreshing}
          lastUpdated={lastUpdated}
          attention={{ reviewCount, permissionCount, liveCount: liveQuizzes.length, unreadCount: unreadFeedbackCount, latestUnread }}
          user={user}
          onNavigate={goTo}
          onSignOut={handleSignOut}
        />

        <main id="adm-main" tabIndex={-1} className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 outline-none">
          <SectionHeader title={section.label} description={section.description} />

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
            <FeedbackSection
              {...shared}
              feedbacks={feedbacks}
              markFeedbackRead={admin.markFeedbackRead}
              deleteFeedback={admin.deleteFeedback}
              split={isWide || (isDesktop && collapsed)}
            />
          )}
        </main>
      </div>

      <ConfirmDialog state={confirmState} onResolve={resolveConfirm} />
      <ToastRegion toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};

export default AdminDashboardPage;
