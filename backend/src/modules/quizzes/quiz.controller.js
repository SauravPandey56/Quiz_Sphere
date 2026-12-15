import {
  getDeploymentState,
  listQuizzesForUser,
  getQuizDetailsById,
  createQuizWithDeployment,
  updateQuizAndDeployment,
  requestQuizUpdatePermission,
  handleQuizUpdatePermission,
  submitQuizForReview,
  approveQuizDeployment,
  scheduleQuizDeployment,
  postponeQuizDeployment,
  toggleExamPause,
  extendExamDuration,
  sendExamBroadcast,
  forceSubmitExamDeployment,
  deleteQuizCascade,
  computeExaminerStats
} from './quiz.service.js';

export { getDeploymentState };

export const getQuizzes = async (req, res) => {
  try {
    const result = await listQuizzesForUser(req.user, req.query);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const getQuizById = async (req, res) => {
  try {
    const quiz = await getQuizDetailsById(req.params.id, req.user);
    res.json(quiz);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const createQuiz = async (req, res) => {
  try {
    const quiz = await createQuizWithDeployment(req.user._id, req.body);
    res.status(201).json(quiz);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const updateQuiz = async (req, res) => {
  try {
    const quiz = await updateQuizAndDeployment(req.params.id, req.user, req.body);
    res.json(quiz);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const requestUpdatePermission = async (req, res) => {
  try {
    const quiz = await requestQuizUpdatePermission(req.params.id, req.user._id, req.body.message);
    res.json({ message: 'Update permission requested', quiz });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const handleUpdatePermission = async (req, res) => {
  try {
    const { status } = req.body;
    const quiz = await handleQuizUpdatePermission(req.params.id, req.user, status);
    res.json({ message: `Update permission ${status}`, quiz });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const submitForReview = async (req, res) => {
  try {
    const quiz = await submitQuizForReview(req.params.id, req.user._id);
    res.json({ message: 'Submitted for review', quiz });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const approveQuiz = async (req, res) => {
  try {
    const quiz = await approveQuizDeployment(req.params.id, req.user);
    res.json({ message: 'Quiz approved successfully', quiz });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const scheduleQuiz = async (req, res) => {
  try {
    const quiz = await scheduleQuizDeployment(req.params.id, req.user, req.body);
    res.json({ message: 'Quiz scheduled successfully', quiz });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const postponeQuiz = async (req, res) => {
  try {
    const quiz = await postponeQuizDeployment(req.params.id, req.body);
    res.json({ message: 'Quiz postponed successfully', quiz });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const pauseExam = async (req, res) => {
  try {
    const result = await toggleExamPause(req.params.id, req.user);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const extendTime = async (req, res) => {
  try {
    const { extensionMinutes } = req.body;
    const quiz = await extendExamDuration(req.params.id, req.user, extensionMinutes);
    res.json({ message: `Quiz extended by ${extensionMinutes} minutes.`, quiz });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const sendBroadcast = async (req, res) => {
  try {
    const { message } = req.body;
    const quiz = await sendExamBroadcast(req.params.id, req.user, message);
    res.json({ message: `Broadcast sent successfully: ${message}`, quiz });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const forceSubmit = async (req, res) => {
  try {
    const quiz = await forceSubmitExamDeployment(req.params.id, req.user);
    res.json({ message: 'Exam forcefully completed.', quiz });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const deleteQuiz = async (req, res) => {
  try {
    await deleteQuizCascade(req.params.id, req.user);
    res.json({ message: 'Quiz deleted successfully' });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const getExaminerStats = async (req, res) => {
  try {
    const stats = await computeExaminerStats(req.user);
    res.json(stats);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};
