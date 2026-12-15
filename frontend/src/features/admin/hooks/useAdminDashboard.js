import { useState, useEffect, useContext } from 'react';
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

export const useAdminDashboard = () => {
  const { user } = useContext(AuthContext);

  const [activeTab, setActiveTab] = useState('dashboard');

  const [courses, setCourses] = useState([]);
  const [users, setUsers] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [performance, setPerformance] = useState([]);
  const [settings, setSettings] = useState([]);
  const [feedbacks, setFeedbacks] = useState([]);
  const [unreadFeedbackCount, setUnreadFeedbackCount] = useState(0);

  const [newCourse, setNewCourse] = useState('');
  const [newSetting, setNewSetting] = useState({ type: 'campus', value: '' });
  const [newUser, setNewUser] = useState({
    name: '',
    email: '',
    password: '',
    role: 'candidate',
  });
  const [editingQuiz, setEditingQuiz] = useState(null);
  const [postponeQuiz, setPostponeQuiz] = useState(null);
  const [newStartTime, setNewStartTime] = useState('');
  const [newEndTime, setNewEndTime] = useState('');
  const [broadcastQuizId, setBroadcastQuizId] = useState(null);
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [extendQuizId, setExtendQuizId] = useState(null);
  const [extendMinutes, setExtendMinutes] = useState(15);

  const fetchData = () => {
    fetchCourses().then(setCourses).catch(console.error);
    fetchUsers().then(setUsers).catch(console.error);
    fetchUserPerformance().then(setPerformance).catch(console.error);
    fetchAdminQuizzes().then(setQuizzes).catch(console.error);
    fetchSettings().then(setSettings).catch(console.error);
    fetchFeedbacks().then(setFeedbacks).catch(console.error);
  };

  useEffect(() => {
    fetchData();
  }, [activeTab]);

  useEffect(() => {
    const fetchUnreadCount = async () => {
      try {
        const data = await fetchUnreadFeedbackCount();
        setUnreadFeedbackCount(data.unreadCount);
      } catch (err) {
        console.error('Error fetching unread count', err);
      }
    };
    fetchUnreadCount();
    const intervalId = setInterval(fetchUnreadCount, 15000);
    return () => clearInterval(intervalId);
  }, []);

  const handleCreateCourse = async (e) => {
    e.preventDefault();
    try {
      await createCourse({ name: newCourse, description: 'Added by Administrator' });
      setNewCourse('');
      fetchData();
    } catch {
      alert('Error creating course');
    }
  };

  const deleteCourse = async (id) => {
    if (!window.confirm('Delete course?')) return;
    try {
      await deleteCourseById(id);
      fetchData();
    } catch {
      alert('Error');
    }
  };

  const handleCreateSetting = async (e) => {
    e.preventDefault();
    try {
      await createSetting(newSetting);
      setNewSetting({ type: 'campus', value: '' });
      fetchData();
    } catch (err) {
      alert(err.response?.data?.message || 'Error adding setting');
    }
  };

  const deleteSetting = async (id) => {
    try {
      await deleteSettingById(id);
      fetchData();
    } catch {
      alert('Error');
    }
  };

  const toggleBlockUser = async (id) => {
    try {
      await toggleUserBlockById(id);
      fetchData();
    } catch {
      alert('Error');
    }
  };

  const removeUser = async (id) => {
    if (!window.confirm('Delete user strictly?')) return;
    try {
      await deleteUserById(id);
      fetchData();
    } catch {
      alert('Error');
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    try {
      await createUserByAdmin(newUser);
      setNewUser({ name: '', email: '', password: '', role: 'candidate' });
      fetchData();
      alert('User created successfully');
    } catch (err) {
      alert(err.response?.data?.message || 'Error creating user');
    }
  };

  const updateQuizPermission = async (quizId, status) => {
    try {
      await handleQuizPermission(quizId, status);
      fetchData();
    } catch {
      alert('Error answering request');
    }
  };

  const markFeedbackRead = async (id) => {
    try {
      await markFeedbackReadById(id);
      setUnreadFeedbackCount((prev) => Math.max(0, prev - 1));
      fetchData();
    } catch {
      alert('Error');
    }
  };

  const deleteFeedback = async (id) => {
    try {
      await deleteFeedbackById(id);
      fetchData();
    } catch {
      alert('Error');
    }
  };

  const handleApproveQuiz = async (id) => {
    try {
      await approveQuizById(id);
      fetchData();
    } catch {
      alert('Error approving quiz');
    }
  };

  const handlePostponeQuiz = async (e) => {
    e.preventDefault();
    try {
      await scheduleQuizById(postponeQuiz._id, {
        startTime: newStartTime,
        endTime: newEndTime,
      });
      setPostponeQuiz(null);
      fetchData();
    } catch {
      alert('Error scheduling quiz');
    }
  };

  const executeControl = async (id, action, payload = {}) => {
    try {
      await executeQuizControl(id, action, payload);
      fetchData();
      setBroadcastQuizId(null);
      setExtendQuizId(null);
      setBroadcastMessage('');
      alert(`Emergency Action: ${action} executed.`);
    } catch {
      alert(`Failed to execute ${action}`);
    }
  };

  const handleDeleteQuiz = async (id) => {
    if (!window.confirm('Are you sure you want to delete this quiz?')) return;
    try {
      await deleteQuizById(id);
      fetchData();
    } catch {
      alert('Error deleting quiz');
    }
  };

  const getLineData = () => {
    if (!performance || performance.length === 0) return [{ name: 'Attempt 1', score: 0 }];
    const last10 = performance.slice(-10);
    return last10.map((p, i) => ({ name: `Attempt ${i + 1}`, score: p.score || 0 }));
  };

  const getPieData = () => {
    if (!courses || courses.length === 0) return [{ name: 'Empty', value: 1 }];
    return courses.map((c) => ({
      name: c.name,
      value: quizzes.filter((q) => q.course?._id === c._id || q.course === c._id).length || 1,
    }));
  };

  return {
    user,
    activeTab,
    setActiveTab,
    courses,
    users,
    quizzes,
    performance,
    settings,
    feedbacks,
    unreadFeedbackCount,
    newCourse,
    setNewCourse,
    newSetting,
    setNewSetting,
    newUser,
    setNewUser,
    editingQuiz,
    setEditingQuiz,
    postponeQuiz,
    setPostponeQuiz,
    newStartTime,
    setNewStartTime,
    newEndTime,
    setNewEndTime,
    broadcastQuizId,
    setBroadcastQuizId,
    broadcastMessage,
    setBroadcastMessage,
    extendQuizId,
    setExtendQuizId,
    extendMinutes,
    setExtendMinutes,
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
    handlePostponeQuiz,
    executeControl,
    handleDeleteQuiz,
    getLineData,
    getPieData,
  };
};
