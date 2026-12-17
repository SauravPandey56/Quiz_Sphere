import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  fetchAttemptById,
  fetchQuizQuestions,
  fetchQuizStatus,
  saveAttemptProgress,
  submitAttempt,
} from '../services/examService';
import { getStoredUserInfo } from '../../../services/apiClient';
import { computeRemainingSeconds } from '../utils/attemptTimer';

export const useExamAttempt = (attemptId) => {
  const navigate = useNavigate();

  const [quiz, setQuiz] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [responses, setResponses] = useState({});
  const [reviewMarks, setReviewMarks] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [timeLeft, setTimeLeft] = useState(0);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [isStarted, setIsStarted] = useState(false);
  const [warnings, setWarnings] = useState(0);

  const responsesRef = useRef({});
  const savedResponsesRef = useRef({});
  const saveTimeoutRef = useRef(null);
  const saveSeqRef = useRef(0);
  const retryTimeoutRef = useRef(null);
  const retryCountRef = useRef(0);
  const isSubmittingRef = useRef(false);
  const handlingViolationRef = useRef(false);
  const quizRef = useRef(null);

  useEffect(() => {
    if (quiz) quizRef.current = quiz;
  }, [quiz]);

  useEffect(() => {
    const fetchAttemptData = async () => {
      try {
        const currentAttempt = await fetchAttemptById(attemptId);

        if (!currentAttempt) throw new Error('Attempt not found');
        if (
          currentAttempt.status === 'completed' ||
          currentAttempt.sessionStatus === 'submitted' ||
          currentAttempt.sessionStatus === 'auto_submitted'
        ) {
          // E-09: an attempt the server auto-submitted (time ran out, scored from
          // the answers saved in time) opens on its result; a manually submitted
          // one keeps the existing redirect home.
          if (currentAttempt.sessionStatus === 'auto_submitted') {
            navigate(`/attempt/${attemptId}/result`, {
              replace: true,
              state: { result: currentAttempt, quiz: currentAttempt.quiz },
            });
          } else {
            navigate('/');
          }
          return;
        }

        const currentQuiz = currentAttempt.quiz;
        if (!currentQuiz) throw new Error('Quiz details missing from attempt');
        setQuiz(currentQuiz);

        const targetQuizId = currentAttempt.quizId || currentQuiz.quizId || currentQuiz._id;
        const qData = await fetchQuizQuestions(targetQuizId);
        setQuestions(qData);

        if (typeof currentAttempt.autoSaveSeq === 'number' && currentAttempt.autoSaveSeq > saveSeqRef.current) {
          saveSeqRef.current = currentAttempt.autoSaveSeq;
        }

        if (Array.isArray(currentAttempt.responses) && currentAttempt.responses.length > 0) {
          const restored = {};
          currentAttempt.responses.forEach((r) => {
            const qId = (r.question?._id || r.question || '').toString();
            if (qId && r.selectedOption !== undefined && r.selectedOption !== '') {
              restored[qId] = r.selectedOption;
            }
          });
          setResponses(restored);
          responsesRef.current = restored;
          savedResponsesRef.current = { ...restored };
        }

        // Server deadline vs. server time, so a wrong device clock cannot shift it.
        setTimeLeft(computeRemainingSeconds(currentAttempt, currentQuiz.duration));
        setLoading(false);
      } catch {
        setError('Failed to load quiz attempt.');
        setLoading(false);
      }
    };

    fetchAttemptData();
  }, [attemptId, navigate]);

  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      if (retryTimeoutRef.current) clearTimeout(retryTimeoutRef.current);
    };
  }, []);

  const saveResponsesToServer = async (payloadToSave, seq) => {
    if (isSubmittingRef.current) return;
    try {
      const formattedResponses = Object.keys(payloadToSave).map((qId) => ({
        questionId: qId,
        selectedOption: payloadToSave[qId],
      }));

      await saveAttemptProgress(attemptId, formattedResponses, seq);

      if (seq >= saveSeqRef.current) {
        savedResponsesRef.current = { ...payloadToSave };
        retryCountRef.current = 0;
      }
    } catch (err) {
      if (isSubmittingRef.current) return;

      const statusCode = err.response?.status;
      if (statusCode === 400 || statusCode === 403 || statusCode === 404 || statusCode === 409) {
        console.warn('Autosave rejected by server:', err.response?.data?.message);
        return;
      }

      if (retryCountRef.current < 3) {
        retryCountRef.current += 1;
        const delay = retryCountRef.current * 1500;
        clearTimeout(retryTimeoutRef.current);
        retryTimeoutRef.current = setTimeout(() => {
          if (!isSubmittingRef.current) {
            triggerSave(true);
          }
        }, delay);
      }
    }
  };

  const triggerSave = (immediate = false) => {
    if (isSubmittingRef.current) return;

    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = null;
    }

    const doSave = () => {
      if (isSubmittingRef.current) return;
      const currentResponses = { ...responsesRef.current };

      const currentKeys = Object.keys(currentResponses);
      const savedKeys = Object.keys(savedResponsesRef.current);
      const hasChanges =
        currentKeys.length !== savedKeys.length ||
        currentKeys.some((k) => currentResponses[k] !== savedResponsesRef.current[k]);

      if (!hasChanges) return;

      saveSeqRef.current += 1;
      const seq = saveSeqRef.current;
      saveResponsesToServer(currentResponses, seq);
    };

    if (immediate) {
      doSave();
    } else {
      saveTimeoutRef.current = setTimeout(doSave, 600);
    }
  };

  // Page-exit save via fetch+keepalive. Browsers do not deliver pending XHR requests
  // after beforeunload unless keepalive:true is set. Fire-and-forget; best-effort only.
  const fireKeepaliveSave = () => {
    if (isSubmittingRef.current) return;
    const currentResponses = { ...responsesRef.current };
    const currentKeys = Object.keys(currentResponses);
    if (currentKeys.length === 0) return;
    const savedKeys = Object.keys(savedResponsesRef.current);
    const hasChanges =
      currentKeys.length !== savedKeys.length ||
      currentKeys.some((k) => currentResponses[k] !== savedResponsesRef.current[k]);
    if (!hasChanges) return;
    try {
      const userInfo = getStoredUserInfo();
      const token = userInfo && userInfo.token;
      if (!token) return;
      saveSeqRef.current += 1;
      const seq = saveSeqRef.current;
      const formattedResponses = currentKeys.map((qId) => ({
        questionId: qId,
        selectedOption: currentResponses[qId],
      }));
      fetch('/api/attempts/' + attemptId + '/save', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + token,
        },
        body: JSON.stringify({ responses: formattedResponses, clientSeq: seq }),
        keepalive: true,
      });
    } catch {
      // best-effort only on page exit
    }
  };

  const handleSubmit = async (autoSubmit = false) => {
    if (
      !autoSubmit &&
      !window.confirm('Are you absolutely sure you want to submit your quiz payload for grading?')
    ) {
      return;
    }

    try {
      isSubmittingRef.current = true;
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
        saveTimeoutRef.current = null;
      }
      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current);
        retryTimeoutRef.current = null;
      }

      const currentResponses = responsesRef.current;
      const formattedResponses = Object.keys(currentResponses).map((qId) => ({
        questionId: qId,
        selectedOption: currentResponses[qId],
      }));

      const data = await submitAttempt(attemptId, formattedResponses);

      if (document.fullscreenElement) {
        document.exitFullscreen().catch((err) => console.log(err));
      }

      navigate(`/attempt/${attemptId}/result`, { state: { result: data, quiz } });
    } catch {
      isSubmittingRef.current = false;
      alert('Network Error submitting quiz validation payload.');
    }
  };

  useEffect(() => {
    if (!isStarted || loading || !quiz) return;

    const pollInterval = setInterval(async () => {
      try {
        const data = await fetchQuizStatus(quiz.deploymentId || quiz._id);

        if (data.status === 'COMPLETED' || data.status === 'ARCHIVED') {
          alert('ADMIN COMMAND: EXAM HAS BEEN FORCEFULLY TERMINATED.');
          handleSubmit(true);
        }

        if (data.broadcastMessage && data.broadcastMessage !== quizRef.current?.broadcastMessage) {
          alert(`ADMIN BROADCAST MESSAGE:\n${data.broadcastMessage}`);
        }

        if (data.duration > (quizRef.current?.duration || quiz.duration)) {
          const addedMins = data.duration - (quizRef.current?.duration || quiz.duration);
          setTimeLeft((prev) => prev + addedMins * 60);
          alert(`ADMIN NOTIFICATION: Your exam time has been extended by ${addedMins} minutes.`);
        }

        quizRef.current = data;
        setQuiz(data);
      } catch (e) {
        console.warn('Polling check failed', e);
      }
    }, 30000);

    return () => clearInterval(pollInterval);
    // The interval is recreated only when the exam identity or loading state changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStarted, loading, quiz?.deploymentId, quiz?._id]);

  // E-09: an attempt that loads with no time left is submitted at once (no
  // confirmation). The countdown below only fires while counting down, so it
  // would otherwise sit at 00:00. The server decides what is scored.
  const loadedExpired = !loading && Boolean(quiz) && timeLeft <= 0;
  useEffect(() => {
    if (loadedExpired && !isSubmittingRef.current) handleSubmit(true);
    // handleSubmit is recreated each render; firing once on the transition is intended.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedExpired]);

  useEffect(() => {
    if (!isStarted || loading || timeLeft <= 0) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleSubmit(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    const handleViolation = () => {
      if (handlingViolationRef.current) return;
      handlingViolationRef.current = true;

      setWarnings((prev) => {
        const newWarnings = prev + 1;

        if (newWarnings === 1) {
          setTimeout(() => {
            alert(
              'WARNING (1/3): You must not switch tabs, minimize the window, or open other apps. The next violation will be your final warning.'
            );
            handlingViolationRef.current = false;
          }, 100);
        } else if (newWarnings === 2) {
          setTimeout(() => {
            alert(
              'WARNING (2/3): This is your final warning! Do not leave the test environment. One more violation will automatically submit your quiz.'
            );
            handlingViolationRef.current = false;
          }, 100);
        } else {
          setTimeout(() => {
            alert(
              'VIOLATION (3/3): You have repeatedly left the test environment. Your test is now automatically submitted.'
            );
            handleSubmit(true);
          }, 100);
        }
        return newWarnings;
      });
    };

    const handleVisibilityChange = () => {
      if (document.hidden) handleViolation();
    };

    const handleBlur = () => {
      handleViolation();
    };

    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        handleViolation();
      }
    };

    const handleContextMenu = (e) => e.preventDefault();
    const handleCopyPaste = (e) => e.preventDefault();

    const handleKeyDown = (e) => {
      if (
        e.key === 'F5' ||
        (e.ctrlKey && e.key.toLowerCase() === 'r') ||
        (e.metaKey && e.key.toLowerCase() === 'r') ||
        e.key === 'F12' ||
        (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'i') ||
        (e.ctrlKey && e.key.toLowerCase() === 'c') ||
        (e.ctrlKey && e.key.toLowerCase() === 'v') ||
        (e.metaKey && e.key.toLowerCase() === 'c') ||
        (e.metaKey && e.key.toLowerCase() === 'v')
      ) {
        e.preventDefault();
      }
    };
    const handleBeforeUnload = (e) => {
      fireKeepaliveSave();
      e.preventDefault();
      e.returnValue = '';
    };
    const handlePageHide = () => {
      fireKeepaliveSave();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('copy', handleCopyPaste);
    document.addEventListener('cut', handleCopyPaste);
    document.addEventListener('paste', handleCopyPaste);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('copy', handleCopyPaste);
      document.removeEventListener('cut', handleCopyPaste);
      document.removeEventListener('paste', handleCopyPaste);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handlePageHide);
    };
    // eslint-disable-next-line
  }, [isStarted, loading, timeLeft]);

  const handleOptionSelect = (questionId, optionId) => {
    const updated = { ...responsesRef.current, [questionId]: optionId };
    setResponses(updated);
    responsesRef.current = updated;
    triggerSave(false);
  };

  const handlePrevQuestion = () => {
    triggerSave(true);
    setCurrentQuestionIndex((prev) => Math.max(0, prev - 1));
  };

  const handleNextQuestion = () => {
    triggerSave(true);
    setCurrentQuestionIndex((prev) => Math.min(questions.length - 1, prev + 1));
  };

  const handleSelectQuestionIndex = (index) => {
    triggerSave(true);
    setCurrentQuestionIndex(index);
  };

  const toggleReviewMark = (questionId) => {
    setReviewMarks((prev) => ({
      ...prev,
      [questionId]: !prev[questionId],
    }));
  };

  const startTest = async () => {
    try {
      if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
      setIsStarted(true);
    } catch {
      alert(
        'Please allow fullscreen to start the test safely. Your browser might require you to interact directly to enable it.'
      );
    }
  };

  return {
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
  };
};
