import mongoose from 'mongoose';
import Notification from '../models/Notification.js';

const asyncHandler = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

export const listMyNotifications = asyncHandler(async (req, res) => {
  const filter = { user: req.user._id };
  if (req.query.unreadOnly !== undefined) {
    if (!['true', 'false'].includes(req.query.unreadOnly)) {
      return res.status(400).json({ success: false, code: 'INVALID_UNREAD_FILTER', message: 'unreadOnly must be true or false' });
    }
    if (req.query.unreadOnly === 'true') filter.isRead = false;
  }
  const notifications = await Notification.find(filter).sort({ createdAt: -1 }).limit(100).lean();
  res.json({ success: true, data: { notifications } });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.notificationId)) {
    return res.status(404).json({ success: false, code: 'NOTIFICATION_NOT_FOUND', message: 'Notification not found' });
  }
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.notificationId, user: req.user._id },
    { $set: { isRead: true } },
    { new: true }
  ).lean();
  if (!notification) return res.status(404).json({ success: false, code: 'NOTIFICATION_NOT_FOUND', message: 'Notification not found' });
  res.json({ success: true, data: { notification } });
});

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  const result = await Notification.updateMany({ user: req.user._id, isRead: false }, { $set: { isRead: true } });
  res.json({ success: true, data: { modifiedCount: result.modifiedCount } });
});
