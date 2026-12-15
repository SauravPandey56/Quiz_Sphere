import { useState, useEffect, useContext } from 'react';
import { AuthContext } from '../../auth/context/AuthContext';
import { isQuizActive } from '../../../utils/quizStatus';
import { fetchCourses, createCourse } from '../../../services/courseService';
import { fetchSettings } from '../../../services/settingService';
import { submitFeedback as submitFeedbackApi } from '../../../services/feedbackService';
import {
  fetchExaminerQuizzes,
  fetchExaminerStats,
  createQuiz,
  submitQuizForReview,
  requestQuizUpdatePermission,
} from '../services/examinerService';

export const useExaminerDashboard = () => {
  const { user } = useContext(AuthContext);

  const [activeTab, setActiveTab] = useState('dashboard');
  const [quizzes, setQuizzes] = useState([]);
  const [courses, setCourses] = useState([]);
  const [settings, setSettings] = useState([]);

  const [feedbackCategory, setFeedbackCategory] = useState('');
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);

  const [editingQuiz, setEditingQuiz] = useState(null);

  const [stats, setStats] = useState({
    totalActive: 0,
    totalStudents: 0,
    avgScore: '0%',
  });

  const [wizardStep, setWizardStep] = useState(1);
  const [isNewCourse, setIsNewCourse] = useState(false);
  const [newCourseName, setNewCourseName] = useState('');
  const [isSubmittingQuiz, setIsSubmittingQuiz] = useState(false);

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    course: '',
    duration: 30,
    totalMarks: 100,
    markDistributionType: 'equal',
    allowRetake: false,
    startTime: '',
    endTime: '',
    branch: '',
    semester: '1',
    section: '',
    universityCampus: '',
  });

  const loadQuizzes = () => {
    fetchExaminerQuizzes().then(setQuizzes).catch(console.error);
  };

  const loadCourses = () => {
    fetchCourses()
      .then((data) => {
        setCourses(data);
        if (data.length > 0 && !formData.course) {
          setFormData((p) => ({ ...p, course: data[0]._id }));
        }
      })
      .catch(console.error);
  };

  const loadSettings = () => {
    fetchSettings().then(setSettings).catch(console.error);
  };

  const loadExaminerStats = () => {
    fetchExaminerStats()
      .then((data) => {
        setStats((prev) => ({
          ...prev,
          totalStudents: data?.totalStudents ?? 0,
          avgScore: data?.avgScore ?? '0%',
        }));
      })
      .catch(console.error);
  };

  useEffect(() => {
    loadQuizzes();
    loadCourses();
    loadSettings();
    loadExaminerStats();
    // These bootstrap loaders intentionally run once when the workspace mounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const active = quizzes.filter(isQuizActive).length;
    setStats((prev) => ({ ...prev, totalActive: active }));
  }, [quizzes]);

  const campuses = settings.filter((s) => s.type === 'campus').map((s) => s.value);
  const branches = settings.filter((s) => s.type === 'branch').map((s) => s.value);
  const sections = settings.filter((s) => s.type === 'section').map((s) => s.value);

  const submitForReview = async (quizId) => {
    if (!window.confirm('Submit this quiz for admin approval?')) return;
    try {
      await submitQuizForReview(quizId);
      loadQuizzes();
      alert('Quiz submitted for review.');
    } catch (err) {
      alert(err.response?.data?.message || 'Error submitting for review');
    }
  };

  const handleRequestPermission = async (quizId) => {
    const message = window.prompt('Reason for update request:');
    if (message === null) return;
    try {
      await requestQuizUpdatePermission(quizId, message);
      alert('Update permission requested.');
      loadQuizzes();
    } catch (err) {
      alert(err.response?.data?.message || 'Error requesting permission');
    }
  };

  const handleChange = (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setFormData({ ...formData, [e.target.name]: value });
  };

  const submitQuizCreation = async (shouldSubmitForReview = false) => {
    if (isSubmittingQuiz) return;

    if (!formData.title || !formData.title.trim()) {
      alert('Quiz title is required.');
      return;
    }
    if (Number(formData.duration) <= 0 || Number(formData.totalMarks) <= 0) {
      alert('Duration and total marks must be greater than 0.');
      return;
    }
    if (
      formData.startTime &&
      formData.endTime &&
      new Date(formData.startTime) >= new Date(formData.endTime)
    ) {
      alert('End time must be after start time.');
      return;
    }

    setIsSubmittingQuiz(true);
    try {
      let allocatedCourseId = formData.course;
      if (isNewCourse && newCourseName.trim()) {
        const courseData = await createCourse({
          name: newCourseName,
          description: 'Dynamically added',
        });
        allocatedCourseId = courseData._id;
      }

      const payload = { ...formData, course: allocatedCourseId };
      if (!payload.startTime) delete payload.startTime;
      if (!payload.endTime) delete payload.endTime;

      const createdQuiz = await createQuiz(payload);

      if (shouldSubmitForReview && createdQuiz?._id) {
        await submitQuizForReview(createdQuiz._id);
      }

      setWizardStep(1);
      setNewCourseName('');
      setIsNewCourse(false);
      setFormData({
        title: '',
        description: '',
        course: courses[0]?._id || '',
        duration: 30,
        totalMarks: 100,
        markDistributionType: 'equal',
        allowRetake: false,
        startTime: '',
        endTime: '',
        branch: '',
        semester: '1',
        section: '',
        universityCampus: '',
      });

      loadQuizzes();
      loadCourses();
      setActiveTab('quizzes');
      alert(
        shouldSubmitForReview
          ? 'Quiz saved and submitted for review!'
          : 'Quiz saved as draft!'
      );
    } catch (err) {
      alert(err.response?.data?.message || 'Error creating quiz');
    } finally {
      setIsSubmittingQuiz(false);
    }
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

  return {
    user,
    activeTab,
    setActiveTab,
    quizzes,
    courses,
    campuses,
    branches,
    sections,
    feedbackCategory,
    setFeedbackCategory,
    feedbackRating,
    setFeedbackRating,
    feedbackMessage,
    setFeedbackMessage,
    isSubmittingFeedback,
    editingQuiz,
    setEditingQuiz,
    stats,
    wizardStep,
    setWizardStep,
    isNewCourse,
    setIsNewCourse,
    newCourseName,
    setNewCourseName,
    isSubmittingQuiz,
    formData,
    setFormData,
    submitForReview,
    handleRequestPermission,
    handleChange,
    submitQuizCreation,
    submitFeedback,
  };
};
