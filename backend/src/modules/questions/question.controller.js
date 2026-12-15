import {
  createQuestionForQuiz,
  listQuestionsForQuiz,
  updateQuestionForQuiz,
  deleteQuestionForQuiz
} from './question.service.js';

export const addQuestion = async (req, res) => {
  try {
    const question = await createQuestionForQuiz(req.params.quizId, req.user, req.body);
    res.status(201).json(question);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const getQuestionsForQuiz = async (req, res) => {
  try {
    const questions = await listQuestionsForQuiz(req.params.quizId, req.user);
    res.json(questions);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const updateQuestion = async (req, res) => {
  try {
    const question = await updateQuestionForQuiz(
      req.params.quizId,
      req.params.questionId,
      req.user,
      req.body
    );
    res.json(question);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const deleteQuestion = async (req, res) => {
  try {
    const result = await deleteQuestionForQuiz(req.params.quizId, req.params.questionId, req.user);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};
