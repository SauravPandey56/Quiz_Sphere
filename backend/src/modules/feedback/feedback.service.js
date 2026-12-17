import Feedback from './feedback.model.js';
import { ServiceError } from '../../shared/errors/ServiceError.js';

const isText = (value) => typeof value === 'string' && value.trim() !== '';

export const createFeedback = async ({ name, email, subject, message } = {}) => {
  if (!isText(name) || !isText(email) || !isText(message)) {
    throw new ServiceError(400, 'All fields are required.');
  }
  if (subject !== undefined && subject !== null && typeof subject !== 'string') {
    throw new ServiceError(400, 'Subject must be text.');
  }
  return Feedback.create({ name, email, subject, message });
};

export const listFeedbacks = async () => {
  return Feedback.find().sort({ createdAt: -1 });
};

export const markFeedbackAsRead = async (feedbackId) => {
  const feedback = await Feedback.findById(feedbackId);
  if (!feedback) {
    throw new ServiceError(404, 'Feedback not found');
  }

  feedback.isRead = true;
  await feedback.save();
};

export const removeFeedbackById = async (feedbackId) => {
  await Feedback.findByIdAndDelete(feedbackId);
};

export const countUnreadFeedbacks = async () => {
  return Feedback.countDocuments({ isRead: false });
};
