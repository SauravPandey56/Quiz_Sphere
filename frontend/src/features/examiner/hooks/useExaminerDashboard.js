import { useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthContext } from '../../auth/context/AuthContext';
import { useDatasets } from '../../../hooks/useDatasets';
import { useNotices } from '../../../hooks/useNotices';
import { useTabParam } from '../../../hooks/useTabParam';
import { fetchCourses, createCourse } from '../../../services/courseService';
import { fetchSettings } from '../../../services/settingService';
import {
  fetchExaminerAttempts,
  fetchExaminerQuizzes,
  fetchExaminerStats,
  createQuiz,
  submitQuizForReview,
  requestQuizUpdatePermission,
} from '../services/examinerService';
import { EMPTY_QUIZ, WIZARD_STEPS, quizErrors } from '../utils/quizWizard';

const TABS = ['dashboard', 'quizzes', 'create', 'analytics', 'profile', 'support'];
const LOADERS = {
  quizzes: fetchExaminerQuizzes,
  courses: fetchCourses,
  settings: fetchSettings,
  stats: fetchExaminerStats,
  attempts: fetchExaminerAttempts,
};
const NO_DATA = { quizzes: [], courses: [], settings: [], stats: null, attempts: [] };

const serverMessage = (err) => err.response?.data?.message || 'Check your connection and try again.';

export const useExaminerDashboard = () => {
  const { user } = useContext(AuthContext);
  const navigate = useNavigate();
  const notices = useNotices();
  const { notify, requestConfirm, runOnce } = notices;
  const [activeTab, setActiveTab] = useTabParam(TABS);
  const { data, status, load, retry } = useDatasets(LOADERS, NO_DATA);

  useEffect(() => { load(); }, [load]);

  const completedAttempts = useMemo(() => data.attempts.filter((a) => a.status === 'completed'), [data.attempts]);

  const openBuilder = (quiz) => navigate(`/quizzes/${quiz.deploymentId || quiz._id}/builder`, { state: { quiz } });

  const submitForReview = async (quiz) => {
    const ok = await requestConfirm({
      title: 'Submit for review?',
      message: `An administrator checks “${quiz.title}” and approves it. Until then you can view its questions but not change them.`,
      confirmLabel: 'Submit for review',
    });
    if (!ok) return;
    await runOnce(`review:${quiz._id}`, async () => {
      try {
        await submitQuizForReview(quiz._id);
        notify('success', 'Submitted for review', quiz.title);
        await load(['quizzes']);
      } catch (err) {
        notify('error', 'Could not submit the quiz', serverMessage(err));
      }
    });
  };

  /** Asks the admin to unlock a quiz; resolves true when the request was sent. */
  const requestEditAccess = (quiz, message) => runOnce(`request:${quiz._id}`, async () => {
    try {
      await requestQuizUpdatePermission(quiz._id, message);
      notify('success', 'Edit access requested', 'An administrator will answer your request.');
      await load(['quizzes']);
      return true;
    } catch (err) {
      notify('error', 'Could not send the request', serverMessage(err));
      return false;
    }
  });

  /* ----------------------------------------------------------- new quiz form */

  // Kept here, not in the wizard, so a half-filled quiz survives switching tabs.
  const [form, setForm] = useState(EMPTY_QUIZ);
  const [step, setStep] = useState(0);
  const [showErrors, setShowErrors] = useState(false);
  // The first course is preselected until the examiner picks another.
  const quizForm = { ...form, course: form.course || data.courses[0]?._id || '' };
  const errors = quizErrors(quizForm);

  const setField = (name, value) => setForm((prev) => ({ ...prev, [name]: value }));
  const goToStep = (index) => { setShowErrors(false); setStep(index); };
  const nextStep = () => {
    if (WIZARD_STEPS[step].fields.some((field) => errors[field])) setShowErrors(true);
    else goToStep(step + 1);
  };
  const resetQuiz = () => { setForm(EMPTY_QUIZ); goToStep(0); };

  const saveQuiz = ({ addQuestions }) => {
    const firstInvalid = WIZARD_STEPS.findIndex(({ fields }) => fields.some((field) => errors[field]));
    if (firstInvalid !== -1) {
      setStep(firstInvalid);
      setShowErrors(true);
      return undefined;
    }
    return runOnce('quiz:create', async () => {
      try {
        const { isNewCourse, newCourseName, ...payload } = quizForm;
        if (isNewCourse) {
          const course = await createCourse({ name: newCourseName.trim(), description: 'Dynamically added' });
          payload.course = course._id;
          // If saving the quiz fails, a second try must not add the course again.
          setForm((prev) => ({ ...prev, course: course._id, isNewCourse: false, newCourseName: '' }));
          load(['courses']);
        }
        if (!payload.startTime) delete payload.startTime;
        if (!payload.endTime) delete payload.endTime;

        const quiz = await createQuiz(payload);
        resetQuiz();
        if (addQuestions) {
          navigate(`/quizzes/${quiz.deploymentId || quiz._id}/builder`);
          return;
        }
        notify('success', 'Draft saved', 'Add questions, then submit it for review.');
        load(['quizzes']);
        setActiveTab('quizzes');
      } catch (err) {
        notify('error', 'Could not save the quiz', serverMessage(err));
      }
    });
  };

  return {
    user,
    notices,
    isPending: notices.isPending,
    activeTab,
    setActiveTab,
    ...data,
    completedAttempts,
    status,
    retry,
    openBuilder,
    submitForReview,
    requestEditAccess,
    wizard: { form: quizForm, setField, step, goToStep, nextStep, errors: showErrors ? errors : {}, resetQuiz, saveQuiz },
  };
};
