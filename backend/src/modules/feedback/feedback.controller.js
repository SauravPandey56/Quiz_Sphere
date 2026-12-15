import {
  createFeedback,
  listFeedbacks,
  markFeedbackAsRead,
  removeFeedbackById,
  countUnreadFeedbacks
} from './feedback.service.js';

export const submitFeedback = async (req, res) => {
  console.log('Feedback API hit:', req.body);
  try {
    const feedback = await createFeedback(req.body);
    res.status(201).json({
      message: 'Thank you! Your feedback has been sent to the admin.',
      feedback
    });
  } catch (error) {
    if (!error.statusCode) {
      console.error('Feedback creation error:', error);
    }
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const getFeedbacks = async (req, res) => {
  try {
    const feedbacks = await listFeedbacks();
    res.json(feedbacks);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const markAsRead = async (req, res) => {
  try {
    await markFeedbackAsRead(req.params.id);
    res.json({ message: 'Feedback marked as read' });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const deleteFeedback = async (req, res) => {
  try {
    await removeFeedbackById(req.params.id);
    res.json({ message: 'Feedback deleted successfully' });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const getUnreadFeedbackCount = async (req, res) => {
  try {
    const count = await countUnreadFeedbacks();
    res.json({ unreadCount: count });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};
