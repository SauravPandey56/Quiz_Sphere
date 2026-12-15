import {
  listUserNotifications,
  markAllUserNotificationsAsRead
} from './notification.service.js';

export const getNotifications = async (req, res) => {
  try {
    const notifications = await listUserNotifications(req.user._id);
    res.json(notifications);
  } catch {
    res.status(500).json({ message: 'Error fetching notifications' });
  }
};

export const markAllAsRead = async (req, res) => {
  try {
    await markAllUserNotificationsAsRead(req.user._id);
    res.json({ message: 'All notifications marked as read' });
  } catch {
    res.status(500).json({ message: 'Error marking notifications as read' });
  }
};
