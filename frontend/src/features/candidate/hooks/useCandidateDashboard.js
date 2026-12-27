import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthContext } from '../../auth/context/AuthContext';
import { useDatasets } from '../../../hooks/useDatasets';
import { useNotices } from '../../../hooks/useNotices';
import { useTabParam } from '../../../hooks/useTabParam';
import { attemptBelongsToQuiz } from '../utils/liveExams';
import {
  fetchCandidateAttempts,
  fetchCandidateQuizzes,
  fetchLeaderboard,
  fetchNotifications,
  markAllNotificationsRead,
  startQuizAttempt,
} from '../services/candidateService';

const TABS = ['dashboard', 'quizzes', 'history', 'results', 'leaderboard', 'notifications', 'profile', 'support'];

const LOADERS = {
  quizzes: fetchCandidateQuizzes,
  attempts: fetchCandidateAttempts,
  leaderboard: fetchLeaderboard,
  notifications: fetchNotifications,
};
const NO_DATA = { quizzes: [], attempts: [], leaderboard: [], notifications: [] };

export const useCandidateDashboard = () => {
  const { user } = useContext(AuthContext);
  const navigate = useNavigate();
  const notices = useNotices();
  const { notify, runOnce } = notices;
  const [activeTab, setActiveTab] = useTabParam(TABS);

  const { data, setData, status, load, retry } = useDatasets(LOADERS, NO_DATA);
  const [deviceChecks, setDeviceChecks] = useState({});

  useEffect(() => {
    load();
  }, [activeTab, load]);

  // Quiz polling every 30s with overlap guard (notifications decoupled)
  const isPollingRef = useRef(false);
  useEffect(() => {
    if (activeTab !== 'dashboard' && activeTab !== 'quizzes') return undefined;
    const pollInterval = setInterval(async () => {
      if (isPollingRef.current) return;
      isPollingRef.current = true;
      await load(['quizzes']);
      isPollingRef.current = false;
    }, 30000);
    return () => clearInterval(pollInterval);
  }, [activeTab, load]);

  // Opening the notifications tab marks them read; `isNew` keeps the ones that
  // were unread recognisable until the tab is left.
  const { notifications } = data;
  useEffect(() => {
    if (activeTab !== 'notifications' || !notifications.some((n) => !n.isRead)) return;
    markAllNotificationsRead()
      .then(() => setData((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => ({ ...n, isNew: n.isNew || !n.isRead, isRead: true })),
      })))
      .catch((err) => console.error('Failed to mark notifications as read', err));
  }, [activeTab, notifications, setData]);

  const { attempts, leaderboard } = data;
  const completedAttempts = useMemo(() => attempts.filter((a) => a.status === 'completed'), [attempts]);
  const ownAttemptIds = useMemo(() => new Set(attempts.map((a) => String(a._id))), [attempts]);
  // Leaderboard rows are attempts, so ids identify the candidate; names can repeat.
  const bestRank = useMemo(() => {
    const index = leaderboard.findIndex((row) => ownAttemptIds.has(String(row._id)));
    return index === -1 ? null : index + 1;
  }, [leaderboard, ownAttemptIds]);

  /** Opens a quiz: continues an attempt in progress, otherwise starts one. */
  const openQuiz = (quiz) => {
    const deploymentId = quiz.deploymentId || quiz._id;
    return runOnce(`open:${deploymentId}`, async () => {
      const active = attempts.find((a) => a.status !== 'completed' && attemptBelongsToQuiz(a, quiz));
      if (active) {
        navigate(`/attempt/${active._id}`);
        return;
      }
      try {
        const session = await startQuizAttempt(deploymentId);
        navigate(`/attempt/${session._id}`);
      } catch (err) {
        // 409: an attempt is already in progress and comes back in the body.
        if (err.response?.status === 409 && err.response.data?._id) {
          navigate(`/attempt/${err.response.data._id}`);
          return;
        }
        notify('error', 'This quiz could not be opened', err.response?.data?.message || 'Check your connection and try again.');
        load(['quizzes', 'attempts']);
      }
    });
  };

  /** Checks the two things an exam needs from the device before it starts. */
  const checkDevice = (quiz) => {
    const result = { online: navigator.onLine, fullscreen: Boolean(document.fullscreenEnabled) };
    setDeviceChecks((prev) => ({ ...prev, [quiz.deploymentId || quiz._id]: result }));
    if (!result.online) notify('error', 'You are offline', 'Reconnect before the exam starts.');
    else if (!result.fullscreen) notify('error', 'Full screen is not available', 'Exams run in full screen. Use a current version of Chrome, Edge or Firefox on a computer.');
    else notify('success', 'Your device is ready', 'You are online and full screen works in this browser.');
  };

  return {
    user,
    notices,
    activeTab,
    setActiveTab,
    ...data,
    status,
    retry,
    completedAttempts,
    ownAttemptIds,
    bestRank,
    openQuiz,
    checkDevice,
    deviceChecks,
  };
};
