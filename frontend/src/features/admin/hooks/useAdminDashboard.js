import { useState, useEffect, useContext, useCallback, useRef } from 'react';
import { AuthContext } from '../../auth/context/AuthContext';
import {
  fetchCourses,
  createCourse,
  deleteCourseById,
} from '../../../services/courseService';
import {
  fetchSettings,
  createSetting,
  deleteSettingById,
} from '../../../services/settingService';
import {
  fetchFeedbacks,
  fetchUnreadFeedbackCount,
  markFeedbackReadById,
  deleteFeedbackById,
} from '../../../services/feedbackService';
import {
  fetchUsers,
  fetchUserPerformance,
  createUserByAdmin,
  toggleUserBlockById,
  deleteUserById,
  fetchAdminQuizzes,
  approveQuizById,
  scheduleQuizById,
  executeQuizControl,
  handleQuizPermission,
  deleteQuizById,
} from '../services/adminService';

const DATASETS = ['courses', 'users', 'performance', 'quizzes', 'settings', 'feedbacks'];
const LOADERS = {
  courses: fetchCourses,
  users: fetchUsers,
  performance: fetchUserPerformance,
  quizzes: fetchAdminQuizzes,
  settings: fetchSettings,
  feedbacks: fetchFeedbacks,
};

const CONTROL_LABELS = {
  pause: 'Pause / resume',
  extend: 'Time extension',
  broadcast: 'Broadcast',
  'force-submit': 'Force submit',
};

const serverMessage = (err, fallback) => err?.response?.data?.message || fallback;

/**
 * State and actions for the admin panel. Every API call and its payload is the
 * same as before the redesign; what changed is presentation: per-dataset load
 * status, in-app confirmation dialogs and toasts instead of window.confirm /
 * alert, and a guard so one action cannot be submitted twice.
 */
export const useAdminDashboard = () => {
  const { user } = useContext(AuthContext);

  const [activeTab, setActiveTab] = useState('dashboard');

  const [data, setData] = useState({
    courses: [], users: [], performance: [], quizzes: [], settings: [], feedbacks: [],
  });
  // 'loading' until the first response, then 'ready' or 'error'. A refresh
  // keeps showing the last data instead of flashing skeletons.
  const [status, setStatus] = useState(() => Object.fromEntries(DATASETS.map((k) => [k, 'loading'])));
  const [lastUpdated, setLastUpdated] = useState(null);
  const [unreadFeedbackCount, setUnreadFeedbackCount] = useState(0);

  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirmState] = useState(null);
  const [pending, setPending] = useState({});
  const pendingRef = useRef(new Set());
  const toastId = useRef(0);
  const mounted = useRef(true);

  // Set in the effect (not only at init) so React StrictMode's mount →
  // unmount → mount in development leaves it true.
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  /* ------------------------------------------------------------ feedback UI */

  const dismissToast = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const notify = useCallback((tone, title, message) => {
    toastId.current += 1;
    const id = toastId.current;
    setToasts((list) => [...list.slice(-3), { id, tone, title, message }]);
    setTimeout(() => { if (mounted.current) dismissToast(id); }, tone === 'error' ? 7000 : 4500);
  }, [dismissToast]);

  /** Opens the confirmation dialog; resolves true when the admin confirms. */
  const requestConfirm = useCallback((options) => new Promise((resolve) => {
    setConfirmState({ ...options, resolve });
  }), []);

  const resolveConfirm = useCallback((answer) => {
    setConfirmState((current) => {
      current?.resolve(answer);
      return null;
    });
  }, []);

  /** Runs an action at most once at a time per key (double-click safe). */
  const runOnce = useCallback(async (key, fn) => {
    if (pendingRef.current.has(key)) return undefined;
    pendingRef.current.add(key);
    setPending((p) => ({ ...p, [key]: true }));
    try {
      return await fn();
    } finally {
      pendingRef.current.delete(key);
      if (mounted.current) setPending((p) => { const next = { ...p }; delete next[key]; return next; });
    }
  }, []);

  const isPending = useCallback((key) => Boolean(pending[key]), [pending]);

  /* ------------------------------------------------------------------ data */

  const loadDataset = useCallback(async (key) => {
    try {
      const result = await LOADERS[key]();
      if (!mounted.current) return;
      setData((d) => ({ ...d, [key]: Array.isArray(result) ? result : [] }));
      setStatus((s) => ({ ...s, [key]: 'ready' }));
    } catch (err) {
      console.error(err);
      if (!mounted.current) return;
      // Keep previously loaded rows on a failed refresh; only show the error
      // state when there is nothing to show.
      setStatus((s) => ({ ...s, [key]: s[key] === 'ready' ? 'ready' : 'error' }));
    }
  }, []);

  const fetchData = useCallback(() => {
    setLastUpdated(new Date());
    return Promise.all(DATASETS.map(loadDataset));
  }, [loadDataset]);

  const retry = useCallback((key) => {
    setStatus((s) => ({ ...s, [key]: 'loading' }));
    return loadDataset(key);
  }, [loadDataset]);

  useEffect(() => {
    fetchData();
  }, [activeTab, fetchData]);

  useEffect(() => {
    const fetchUnreadCount = async () => {
      try {
        const result = await fetchUnreadFeedbackCount();
        if (mounted.current) setUnreadFeedbackCount(result.unreadCount);
      } catch (err) {
        console.error('Error fetching unread count', err);
      }
    };
    fetchUnreadCount();
    const intervalId = setInterval(fetchUnreadCount, 15000);
    return () => clearInterval(intervalId);
  }, []);

  /* --------------------------------------------------------- configuration */

  const handleCreateCourse = (name) => runOnce('course:create', async () => {
    try {
      await createCourse({ name, description: 'Added by Administrator' });
      notify('success', 'Course added', `“${name}” is now available.`);
      fetchData();
      return true;
    } catch (err) {
      notify('error', 'Could not add course', serverMessage(err, 'Error creating course'));
      return false;
    }
  });

  const deleteCourse = async (course) => {
    const ok = await requestConfirm({
      title: 'Delete course?',
      message: `“${course.name}” will be removed from the course list.`,
      confirmLabel: 'Delete course',
      tone: 'danger',
    });
    if (!ok) return;
    await runOnce(`course:delete:${course._id}`, async () => {
      try {
        await deleteCourseById(course._id);
        notify('success', 'Course deleted', `“${course.name}” was removed.`);
        fetchData();
      } catch (err) {
        notify('error', 'Could not delete course', serverMessage(err, 'Error'));
      }
    });
  };

  const handleCreateSetting = (setting) => runOnce(`setting:create:${setting.type}`, async () => {
    try {
      await createSetting(setting);
      notify('success', 'Option added', `“${setting.value}” was added.`);
      fetchData();
      return true;
    } catch (err) {
      notify('error', 'Could not add option', serverMessage(err, 'Error adding setting'));
      return false;
    }
  });

  const deleteSetting = async (setting, typeLabel) => {
    const ok = await requestConfirm({
      title: `Remove ${typeLabel.toLowerCase()} option?`,
      message: `“${setting.value}” will no longer be offered as a ${typeLabel.toLowerCase()} choice.`,
      confirmLabel: 'Remove',
      tone: 'danger',
    });
    if (!ok) return;
    await runOnce(`setting:delete:${setting._id}`, async () => {
      try {
        await deleteSettingById(setting._id);
        notify('success', 'Option removed', `“${setting.value}” was removed.`);
        fetchData();
      } catch (err) {
        notify('error', 'Could not remove option', serverMessage(err, 'Error'));
      }
    });
  };

  /* ----------------------------------------------------------------- users */

  const toggleBlockUser = async (target) => {
    const blocking = target.isActive !== false;
    const ok = await requestConfirm({
      title: blocking ? `Block ${target.name}?` : `Restore access for ${target.name}?`,
      message: blocking
        ? 'They will be signed out and cannot sign in until access is restored.'
        : 'They will be able to sign in again.',
      confirmLabel: blocking ? 'Block user' : 'Restore access',
      tone: blocking ? 'warning' : 'primary',
    });
    if (!ok) return;
    await runOnce(`user:block:${target._id}`, async () => {
      try {
        await toggleUserBlockById(target._id);
        notify('success', blocking ? 'User blocked' : 'Access restored', target.name);
        fetchData();
      } catch (err) {
        notify('error', 'Could not update access', serverMessage(err, 'Error'));
      }
    });
  };

  const removeUser = async (target) => {
    const ok = await requestConfirm({
      title: `Delete ${target.name}?`,
      message: `The account ${target.email} will be permanently deleted. This cannot be undone.`,
      confirmLabel: 'Delete user',
      tone: 'danger',
    });
    if (!ok) return false;
    return runOnce(`user:delete:${target._id}`, async () => {
      try {
        await deleteUserById(target._id);
        notify('success', 'User deleted', target.email);
        fetchData();
        return true;
      } catch (err) {
        notify('error', 'Could not delete user', serverMessage(err, 'Error'));
        return false;
      }
    });
  };

  const handleCreateUser = (newUser) => runOnce('user:create', async () => {
    try {
      await createUserByAdmin(newUser);
      notify('success', 'User created', `${newUser.name} (${newUser.role}) can now sign in.`);
      fetchData();
      return { ok: true };
    } catch (err) {
      const message = serverMessage(err, 'Error creating user');
      notify('error', 'Could not create user', message);
      return { ok: false, message };
    }
  });

  /* --------------------------------------------------------------- quizzes */

  const updateQuizPermission = async (quiz, nextStatus) => {
    const granting = nextStatus === 'granted';
    if (!granting) {
      const ok = await requestConfirm({
        title: 'Deny edit request?',
        message: `The examiner's request to edit “${quiz.title}” will be declined.`,
        confirmLabel: 'Deny request',
        tone: 'danger',
      });
      if (!ok) return;
    }
    await runOnce(`quiz:permission:${quiz._id}`, async () => {
      try {
        await handleQuizPermission(quiz._id, nextStatus);
        notify('success', granting ? 'Edit access granted' : 'Request denied', quiz.title);
        fetchData();
      } catch (err) {
        notify('error', 'Could not answer request', serverMessage(err, 'Error answering request'));
      }
    });
  };

  const handleApproveQuiz = async (quiz) => {
    const ok = await requestConfirm({
      title: 'Approve this quiz?',
      message: `“${quiz.title}” will become available to eligible candidates in its exam window.`,
      confirmLabel: 'Approve quiz',
      tone: 'success',
    });
    if (!ok) return;
    await runOnce(`quiz:approve:${quiz._id}`, async () => {
      try {
        await approveQuizById(quiz._id);
        notify('success', 'Quiz approved', quiz.title);
        fetchData();
      } catch (err) {
        // Show the server's reason (e.g. not in review, no questions, window ended).
        notify('error', 'Could not approve quiz', serverMessage(err, 'Error approving quiz'));
      }
    });
  };

  const handleScheduleQuiz = (quiz, { startTime, endTime }) => runOnce(`quiz:schedule:${quiz._id}`, async () => {
    try {
      await scheduleQuizById(quiz._id, { startTime, endTime });
      notify('success', 'Schedule saved', quiz.title);
      fetchData();
      return { ok: true };
    } catch (err) {
      const message = serverMessage(err, 'Error scheduling quiz');
      notify('error', 'Could not save schedule', message);
      return { ok: false, message };
    }
  });

  const executeControl = (quiz, action, payload = {}) => runOnce(`quiz:control:${quiz._id}`, async () => {
    const label = action === 'pause' ? (quiz.isPaused ? 'Exam resumed' : 'Exam paused') : `${CONTROL_LABELS[action] || action} applied`;
    try {
      await executeQuizControl(quiz._id, action, payload);
      notify('success', label, quiz.title);
      fetchData();
      return { ok: true };
    } catch (err) {
      const message = serverMessage(err, `Failed to execute ${action}`);
      notify('error', 'Exam control failed', message);
      return { ok: false, message };
    }
  });

  const forceSubmitQuiz = async (quiz) => {
    const ok = await requestConfirm({
      title: 'Force-submit this exam?',
      message: `Every in-progress attempt on “${quiz.title}” will be submitted now with the answers saved so far.`,
      confirmLabel: 'Force submit',
      tone: 'danger',
    });
    if (!ok) return;
    await executeControl(quiz, 'force-submit');
  };

  const togglePauseQuiz = async (quiz) => {
    const ok = await requestConfirm({
      title: quiz.isPaused ? 'Resume this exam?' : 'Pause this exam?',
      message: quiz.isPaused
        ? `Candidates taking “${quiz.title}” can continue answering.`
        : `Candidates taking “${quiz.title}” will be paused until you resume it.`,
      confirmLabel: quiz.isPaused ? 'Resume exam' : 'Pause exam',
      tone: quiz.isPaused ? 'primary' : 'warning',
    });
    if (!ok) return;
    await executeControl(quiz, 'pause');
  };

  const handleDeleteQuiz = async (quiz) => {
    const ok = await requestConfirm({
      title: 'Delete this quiz?',
      message: `“${quiz.title}” and its questions will be deleted. This cannot be undone.`,
      confirmLabel: 'Delete quiz',
      tone: 'danger',
    });
    if (!ok) return;
    await runOnce(`quiz:delete:${quiz._id}`, async () => {
      try {
        await deleteQuizById(quiz._id);
        notify('success', 'Quiz deleted', quiz.title);
        fetchData();
      } catch (err) {
        notify('error', 'Could not delete quiz', serverMessage(err, 'Error deleting quiz'));
      }
    });
  };

  /* -------------------------------------------------------------- feedback */

  const markFeedbackRead = (item) => runOnce(`feedback:read:${item._id}`, async () => {
    try {
      await markFeedbackReadById(item._id);
      setUnreadFeedbackCount((prev) => Math.max(0, prev - 1));
      setData((d) => ({ ...d, feedbacks: d.feedbacks.map((f) => (f._id === item._id ? { ...f, isRead: true } : f)) }));
      fetchData();
    } catch (err) {
      notify('error', 'Could not mark as read', serverMessage(err, 'Error'));
    }
  });

  const deleteFeedback = async (item) => {
    const ok = await requestConfirm({
      title: 'Delete this message?',
      message: `The message from ${item.name}${item.subject ? ` (“${item.subject}”)` : ''} will be permanently deleted.`,
      confirmLabel: 'Delete message',
      tone: 'danger',
    });
    if (!ok) return false;
    return runOnce(`feedback:delete:${item._id}`, async () => {
      try {
        await deleteFeedbackById(item._id);
        if (!item.isRead) setUnreadFeedbackCount((prev) => Math.max(0, prev - 1));
        notify('success', 'Message deleted', item.subject || item.name);
        fetchData();
        return true;
      } catch (err) {
        notify('error', 'Could not delete message', serverMessage(err, 'Error'));
        return false;
      }
    });
  };

  return {
    user,
    activeTab,
    setActiveTab,
    ...data,
    status,
    lastUpdated,
    unreadFeedbackCount,
    toasts,
    dismissToast,
    confirmState,
    resolveConfirm,
    isPending,
    retry,
    handleCreateCourse,
    deleteCourse,
    handleCreateSetting,
    deleteSetting,
    toggleBlockUser,
    removeUser,
    handleCreateUser,
    updateQuizPermission,
    markFeedbackRead,
    deleteFeedback,
    handleApproveQuiz,
    handleScheduleQuiz,
    executeControl,
    forceSubmitQuiz,
    togglePauseQuiz,
    handleDeleteQuiz,
    refreshData: fetchData,
  };
};
