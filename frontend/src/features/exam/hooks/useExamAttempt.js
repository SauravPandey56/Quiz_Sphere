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

const MAX_WARNINGS = 3;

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
  const [saveState, setSaveState] = useState('saved'); // saved | saving | failed
  const [submitState, setSubmitState] = useState('idle'); // idle | submitting | failed
  // In-app notices. Native alert() blurs the window and leaves full screen,
  // which the proctoring rules below would count as a violation.
  const [showViolation, setShowViolation] = useState(false);
  const [announcement, setAnnouncement] = useState(null);
  const [startError, setStartError] = useState('');

  const responsesRef = useRef({});
  const savedResponsesRef = useRef({});
  const saveTimeoutRef = useRef(null);
  const saveSeqRef = useRef(0);
  const retryTimeoutRef = useRef(null);
  const retryCountRef = useRef(0);
  const isSubmittingRef = useRef(false);
  const handlingViolationRef = useRef(false);
  const quizRef = useRef(null);
  const warningsRef = useRef(0);
  const endsAtRef = useRef(0);
  const submitRef = useRef(null);

  useEffect(() => {
    if (quiz) quizRef.current = quiz;
  }, [quiz]);

  // The server deadline as a time on this device. Counting down to a fixed
  // moment keeps the clock right when timers are throttled or the page sleeps.
  const syncClock = (attempt, duration) => {
    const remaining = computeRemainingSeconds(attempt, duration);
    endsAtRef.current = Date.now() + remaining * 1000;
    setTimeLeft(remaining);
  };

  useEffect(() => {
    const fetchAttemptData = async () => {
      let paused = false;
      try {
        const currentAttempt = await fetchAttemptById(attemptId);

        if (!currentAttempt) throw new Error('Attempt not found');
        if (
          currentAttempt.status === 'completed' ||
          currentAttempt.sessionStatus === 'submitted' ||
          currentAttempt.sessionStatus === 'auto_submitted'
        ) {
          // Finished attempts (E-09: including those the server submitted when
          // time ran out) open on their result.
          navigate(`/attempt/${attemptId}/result`, { replace: true, state: { result: currentAttempt, quiz: currentAttempt.quiz } });
          return;
        }

        const currentQuiz = currentAttempt.quiz;
        if (!currentQuiz) throw new Error('Quiz details missing from attempt');
        setQuiz(currentQuiz);
        paused = Boolean(currentQuiz.isPaused);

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
        syncClock(currentAttempt, currentQuiz.duration);
        setLoading(false);
      } catch {
        setError(paused
          ? 'An administrator has paused this quiz. Try again once it has been resumed; your saved answers are kept.'
          : 'This quiz could not be loaded. Check your connection and try again.');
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
    setSaveState('saving');
    try {
      const formattedResponses = Object.keys(payloadToSave).map((qId) => ({
        questionId: qId,
        selectedOption: payloadToSave[qId],
      }));

      await saveAttemptProgress(attemptId, formattedResponses, seq);

      if (seq >= saveSeqRef.current) {
        savedResponsesRef.current = { ...payloadToSave };
        retryCountRef.current = 0;
        setSaveState('saved');
      }
    } catch (err) {
      if (isSubmittingRef.current) return;
      setSaveState('failed');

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

  const goToResult = (result, reason) => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch((err) => console.log(err));
    }
    navigate(`/attempt/${attemptId}/result`, { replace: true, state: result ? { result, quiz, questions, reason } : { questions, reason } });
  };

  /** Submits for grading. `reason` ('time' | 'violations') is set when the exam ends by itself. */
  const handleSubmit = async (reason) => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setSubmitState('submitting');
    setShowViolation(false);

    try {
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
      goToResult(data, reason);
    } catch (err) {
      // 400: the server already closed this attempt, so show what it recorded.
      if (err.response?.status === 400) {
        goToResult(null, reason);
        return;
      }
      isSubmittingRef.current = false;
      setSubmitState('failed');
    }
  };

  // Timers and listeners outlive a render; they always submit the latest answers.
  useEffect(() => {
    submitRef.current = handleSubmit;
  });

  useEffect(() => {
    if (!isStarted || loading || !quiz) return;

    const pollInterval = setInterval(async () => {
      try {
        const data = await fetchQuizStatus(quiz.deploymentId || quiz._id);

        if (data.status === 'COMPLETED' || data.status === 'ARCHIVED') {
          submitRef.current('ended');
          return;
        }

        if (data.broadcastMessage && data.broadcastMessage !== quizRef.current?.broadcastMessage) {
          setAnnouncement({ title: 'Message from the administrator', text: data.broadcastMessage });
        }

        if (data.duration > (quizRef.current?.duration || quiz.duration)) {
          const addedMins = data.duration - (quizRef.current?.duration || quiz.duration);
          syncClock(await fetchAttemptById(attemptId), data.duration);
          setAnnouncement({ title: 'You have more time', text: `The administrator added ${addedMins} ${addedMins === 1 ? 'minute' : 'minutes'} to this quiz.` });
        }

        quizRef.current = data;
        setQuiz(data);
      } catch (e) {
        console.warn('Polling check failed', e);
        // 403: the quiz was paused or ended. The attempt itself says which.
        if (e.response?.status !== 403 || isSubmittingRef.current) return;
        const attempt = await fetchAttemptById(attemptId).catch(() => null);
        if (!attempt) return;
        if (attempt.status === 'completed') {
          isSubmittingRef.current = true;
          goToResult(attempt, 'ended');
        } else if (attempt.quiz?.isPaused) {
          setQuiz((prev) => ({ ...prev, isPaused: true }));
        }
      }
    }, 30000);

    return () => clearInterval(pollInterval);
    // The interval is recreated only when the exam identity or loading state changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStarted, loading, quiz?.deploymentId, quiz?._id]);

  // The clock runs from the moment the attempt is loaded, as it does on the server.
  const running = !loading && Boolean(quiz) && !error;
  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => {
      setTimeLeft(Math.max(0, Math.ceil((endsAtRef.current - Date.now()) / 1000)));
    }, 1000);
    return () => clearInterval(timer);
  }, [running]);

  // E-09: out of time, whether counting down or already on load, submits at
  // once without confirmation. The server decides what is scored.
  const expired = running && timeLeft <= 0;
  useEffect(() => {
    if (expired) submitRef.current('time');
  }, [expired]);

  useEffect(() => {
    if (!isStarted || !running || expired) return;

    // Leaving the test environment: two warnings, then the attempt is submitted.
    // Further events are ignored until the candidate acknowledges the warning.
    const handleViolation = () => {
      if (handlingViolationRef.current || isSubmittingRef.current) return;
      handlingViolationRef.current = true;
      warningsRef.current += 1;
      setWarnings(warningsRef.current);
      if (warningsRef.current >= MAX_WARNINGS) submitRef.current('violations');
      else setShowViolation(true);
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
    // Handlers read refs, so the listeners stay attached for the whole attempt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStarted, running, expired]);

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

  const enterFullscreen = async () => {
    if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    }
  };

  const startTest = async () => {
    setStartError('');
    try {
      await enterFullscreen();
      setIsStarted(true);
    } catch {
      setStartError('Your browser did not allow full screen. Allow it for this site, then press the button again.');
    }
  };

  /** Closes a warning and puts the candidate back in full screen. */
  const acknowledgeViolation = async () => {
    try {
      await enterFullscreen();
    } catch {
      // Refused by the browser: carry on, as leaving again still counts.
    }
    setShowViolation(false);
    handlingViolationRef.current = false;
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
    maxWarnings: MAX_WARNINGS,
    showViolation,
    acknowledgeViolation,
    announcement,
    dismissAnnouncement: () => setAnnouncement(null),
    saveState,
    submitState,
    startError,
    handleOptionSelect,
    handlePrevQuestion,
    handleNextQuestion,
    handleSelectQuestionIndex,
    toggleReviewMark,
    handleSubmit,
    startTest,
  };
};
