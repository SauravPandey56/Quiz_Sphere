import Feedback from './feedback.model.js';
import { ServiceError } from '../../shared/errors/ServiceError.js';

export const createFeedback = async ({ name, email, subject, message }) => {
  if (!name || !email || !message) {
    throw new ServiceError(400, 'All fields are required.');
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
