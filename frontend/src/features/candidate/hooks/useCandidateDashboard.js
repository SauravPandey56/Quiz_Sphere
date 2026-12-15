import { useState, useEffect, useRef, useMemo, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthContext } from '../../auth/context/AuthContext';
import { submitFeedback as submitFeedbackApi } from '../../../services/feedbackService';
import {
  fetchCandidateAttempts,
  fetchCandidateQuizzes,
  fetchLeaderboard,
  fetchNotifications,
  markAllNotificationsRead,
  startQuizAttempt,
} from '../services/candidateService';

export const useCandidateDashboard = () => {
  const { user } = useContext(AuthContext);
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('dashboard');
  const [preparingEnvironments, setPreparingEnvironments] = useState({});

  const [feedbackCategory, setFeedbackCategory] = useState('');
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);

  const [quizzes, setQuizzes] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [notifications, setNotifications] = useState([]);

  const completedAttempts = useMemo(
    () => attempts.filter((a) => a.status === 'completed'),
    [attempts]
  );
  const totalAttempted = completedAttempts.length;
  const avgScore = useMemo(() => {
    return totalAttempted > 0
      ? (
          completedAttempts.reduce((acc, curr) => acc + (curr.score || 0), 0) /
          totalAttempted
        ).toFixed(1)
      : 0;
  }, [completedAttempts, totalAttempted]);

  const myRank = useMemo(() => {
    const studentRankObj = leaderboard.find((l) => l.candidateName === user.name);
    return studentRankObj ? leaderboard.indexOf(studentRankObj) + 1 : '-';
  }, [leaderboard, user?.name]);

  const fetchDashboardData = async () => {
    try {
      const [quizList, attemptList, leaderList, notifList] = await Promise.all([
        fetchCandidateQuizzes().catch(() => []),
        fetchCandidateAttempts().catch(() => []),
        fetchLeaderboard().catch(() => []),
        fetchNotifications().catch(() => []),
      ]);

      setQuizzes(quizList);
      setAttempts(attemptList);
      setLeaderboard(leaderList);
      setNotifications(notifList);
    } catch (err) {
      console.error('Data synchronization error:', err);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [activeTab]);

  // Quiz polling every 30s with overlap guard (notifications decoupled)
  const isPollingRef = useRef(false);
  useEffect(() => {
    let pollInterval;
    if (activeTab === 'dashboard' || activeTab === 'quizzes') {
      pollInterval = setInterval(async () => {
        if (isPollingRef.current) return;
        isPollingRef.current = true;
        try {
          const quizList = await fetchCandidateQuizzes();
          setQuizzes(quizList);
        } catch {
          // Ignore polling errors quietly
        } finally {
          isPollingRef.current = false;
        }
      }, 30000);
    }

    return () => {
      if (pollInterval) clearInterval(pollInterval);
    };
  }, [activeTab]);

  // Mark as read when opening notifications tab (isolated effect)
  useEffect(() => {
    if (activeTab === 'notifications') {
      const hasUnread = notifications.some((n) => !n.isRead);
      if (hasUnread) {
        markAllNotificationsRead()
          .then(() => {
            setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
          })
          .catch((err) => console.error('Failed to mark notifications as read', err));
      }
    }
  }, [activeTab, notifications]);

  const handleStartQuiz = async (deploymentId) => {
    try {
      const data = await startQuizAttempt(deploymentId);
      navigate(`/attempt/${data._id}`);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to initialize testing environment');
    }
  };

  const handlePrepareEnvironment = (quizId) => {
    setPreparingEnvironments((prev) => ({ ...prev, [quizId]: 'preparing' }));

    setTimeout(() => {
      setPreparingEnvironments((prev) => ({ ...prev, [quizId]: 'ready' }));
    }, 4000);
  };

  const submitFeedback = async (e) => {
    e.preventDefault();
    if (!feedbackCategory) return alert('Please select a transmission category.');

    setIsSubmittingFeedback(true);
    try {
      const payload = {
        name: user.name,
        email: user.email,
        subject: `[${feedbackCategory.toUpperCase()}] Rating: ${feedbackRating}/5`,
        message: feedbackMessage,
      };
      const res = await submitFeedbackApi(payload);
      if (res.status === 200 || res.status === 201) {
        alert('Transmission successful: Thank you for your feedback. Our team will review it.');
        setActiveTab('dashboard');
        setFeedbackCategory('');
        setFeedbackRating(5);
        setFeedbackMessage('');
      }
    } catch (err) {
      console.error('Feedback Error:', err);
      alert(err.response?.data?.message || err.message || 'Failed to submit feedback.');
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  const trendData = useMemo(() => {
    return completedAttempts.map((a, index) => ({
      name: `Quiz ${index + 1}`,
      score: a.score || 0,
      title: a.quiz?.title || `Quiz ${index + 1}`,
    }));
  }, [completedAttempts]);

  return {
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
  };
};
