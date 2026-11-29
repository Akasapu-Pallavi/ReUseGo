import mongoose from 'mongoose';
import Notification from '../models/Notification.js';
import User from '../models/User.js';
import RecyclingCenter from '../models/RecyclingCenter.js';
import PickupRequest from '../models/PickupRequest.js';
import WasteCategory from '../models/WasteCategory.js';
import { rankCollectorsForPickup } from './matchingService.js';
import { logger } from '../utils/logger.js';

const safeCreateMany = async (recipients, notification) => {
  const recipientIds = [...new Set(recipients.map((recipient) => recipient?.toString()).filter(Boolean))];
  if (!recipientIds.length) return;
  try {
    await Notification.bulkWrite(recipientIds.map((user) => {
      const eventKey = notification.eventKey || `${notification.type}:${new mongoose.Types.ObjectId()}`;
      const { eventKey: baseEventKey, ...fields } = notification;
      return {
        updateOne: {
          filter: { user, eventKey: `${baseEventKey || eventKey}:${user}` },
          update: { $setOnInsert: { user, ...fields, eventKey: `${baseEventKey || eventKey}:${user}` } },
          upsert: true,
        },
      };
    }), { ordered: false });
  } catch (error) {
    logger.warn('notification_create_failed', { notificationType: notification.type, errorType: error.name || 'Error' });
  }
};

export const notifyAdmins = async ({
  type = 'OPERATIONAL_EXCEPTION',
  title,
  message,
  relatedPickup = null,
  relatedCollector = null,
  relatedCenter = null,
  eventKey,
}) => {
  try {
    const admins = await User.find({ role: 'ADMIN', status: 'ACTIVE' }).select('_id').lean();
    const relatedId = relatedCollector || relatedCenter || relatedPickup || 'general';
    await safeCreateMany(admins.map((admin) => admin._id), {
      type, title, message, relatedPickup, relatedCollector, relatedCenter, eventKey: eventKey || `${type}:${relatedId}`,
    });
  } catch (error) {
    logger.warn('admin_notification_lookup_failed', { notificationType: type, errorType: error.name || 'Error' });
  }
};

export const notifyRecyclingCenterReviewPending = async (centerUserId) => {
  try {
    const center = await RecyclingCenter.findOne({ user: centerUserId }).select('_id').lean();
    if (!center) return;
    await notifyAdmins({
      type: 'RECYCLING_CENTER_REVIEW_REQUIRED',
      title: 'Recycling center awaiting verification',
      message: 'A new recycling center profile is awaiting review.',
      relatedCenter: center._id,
    });
  } catch (error) {
    logger.warn('recycling_center_review_notification_failed', { errorType: error.name || 'Error' });
  }
};

export const notifyRecyclingCenterVerification = async ({ centerUserId, centerId, status }) => {
  const approved = status === 'APPROVED';
  await safeCreateMany([centerUserId], {
    type: approved ? 'RECYCLING_CENTER_APPROVED' : 'RECYCLING_CENTER_REJECTED',
    eventKey: `recycling-center:${centerId}:${status}`,
    relatedCenter: centerId,
    title: approved ? 'Recycling center verified' : 'Recycling center verification rejected',
    message: approved
      ? 'Your recycling center is verified and can receive completed collections.'
      : 'Your recycling center registration was not approved. Contact support for next steps.',
  });
};

export const notifyCollectorReviewPending = async (collectorUserId) => {
  try {
    const collector = await mongoose.model('Collector').findOne({ user: collectorUserId }).select('_id').lean();
    if (!collector) return;
    await notifyAdmins({
      type: 'COLLECTOR_REVIEW_REQUIRED',
      title: 'Collector awaiting verification',
      message: 'A new collector profile is awaiting review.',
      relatedCollector: collector._id,
    });
  } catch (error) {
    logger.warn('collector_review_notification_failed', { errorType: error.name || 'Error' });
  }
};

export const notifyPickupCreated = async ({ pickupId, customerId }) => {
  const pickupObjectId = new mongoose.Types.ObjectId(pickupId);
  await safeCreateMany([customerId], {
    type: 'PICKUP_CREATED',
    eventKey: `pickup:${pickupObjectId}:created`,
    title: 'Pickup request submitted',
    message: 'Your pickup request was submitted and is awaiting assignment.',
    relatedPickup: pickupObjectId,
  });

  try {
    const ranked = await rankCollectorsForPickup(pickupId);
    const eligibleIds = ranked.result?.candidates.map((candidate) => candidate.collectorId) || [];
    await safeCreateMany(eligibleIds, {
      type: 'PICKUP_AVAILABLE',
      eventKey: `pickup:${pickupObjectId}:available`,
      title: 'Pickup request available',
      message: 'A pickup matching your service area and accepted materials is available.',
      relatedPickup: pickupObjectId,
    });
  } catch (error) {
    logger.warn('eligible_collector_notification_failed', { pickupId: pickupObjectId.toString(), errorType: error.name || 'Error' });
  }
};

export const notifyPickupAccepted = async ({ pickupId, customerId, collectorId }) => {
  await safeCreateMany([customerId], {
    type: 'PICKUP_ACCEPTED',
    eventKey: `pickup:${pickupId}:accepted`,
    title: 'Collector assigned',
    message: 'A collector accepted your pickup request.',
    relatedPickup: pickupId,
  });
  await safeCreateMany([collectorId], {
    type: 'PICKUP_ASSIGNED',
    eventKey: `pickup:${pickupId}:assigned`,
    title: 'Pickup assigned to you',
    message: 'You accepted a pickup request. Open active pickups for its details.',
    relatedPickup: pickupId,
  });
};

export const notifyPickupStatusChanged = async ({ pickupId, customerId, collectorId, status }) => {
  const completed = status === 'COMPLETED';
  const cancelled = status === 'CANCELLED';
  const type = completed ? 'PICKUP_COMPLETED' : cancelled ? 'PICKUP_CANCELLED' : 'PICKUP_STATUS_CHANGED';
  const title = completed ? 'Pickup completed' : cancelled ? 'Pickup cancelled' : 'Pickup status updated';
  const message = completed
    ? 'Your recyclable materials were collected. Final value is available in pickup details.'
    : cancelled ? 'Your pickup request was cancelled.' : `Your pickup request moved to ${status.replaceAll('_', ' ')}.`;
  const recipients = (cancelled || completed) && collectorId ? [customerId, collectorId] : [customerId];
  await safeCreateMany(recipients, { type, title, message, relatedPickup: pickupId, eventKey: `pickup:${pickupId}:${status}` });
};

export const notifyRecyclingCentersPickupAvailable = async ({ pickupId }) => {
  try {
    const pickup = await PickupRequest.findById(pickupId).select('category status').lean();
    if (!pickup || pickup.status !== 'COMPLETED') return;
    const category = await WasteCategory.findById(pickup.category).select('name').lean();
    if (!category) return;
    const centers = await RecyclingCenter.find({
      verificationStatus: 'APPROVED',
      $or: [{ acceptedMaterials: category.name }, { acceptedMaterials: { $size: 0 } }],
    }).populate({
      path: 'user',
      match: { role: 'RECYCLING_CENTER', status: 'ACTIVE' },
      select: '_id',
    }).select('_id user').lean();
    const eligibleCenters = centers.filter((center) => center.user);
    await Promise.all(eligibleCenters.map((center) => safeCreateMany([center.user._id], {
      type: 'RECYCLABLE_WASTE_AVAILABLE',
      eventKey: `pickup:${pickupId}:center-available:${center._id}`,
      relatedPickup: pickupId,
      relatedCenter: center._id,
      title: 'Collected recyclable waste available',
      message: `A completed ${category.name} collection is available for center intake.`,
    })));
  } catch (error) {
    logger.warn('recycling_center_pickup_notification_failed', { pickupId: pickupId.toString(), errorType: error.name || 'Error' });
  }
};

export const notifyRecyclingCenterWasteReceived = async ({ centerUserId, centerId, pickupId }) => {
  await safeCreateMany([centerUserId], {
    type: 'WASTE_RECEIVED',
    eventKey: `pickup:${pickupId}:received:${centerId}`,
    relatedPickup: pickupId,
    relatedCenter: centerId,
    title: 'Waste intake recorded',
    message: 'A completed collector delivery has been added to your inventory.',
  });
};

export const notifyRecyclingTransactionCompleted = async ({ centerUserId, centerId, inventoryId }) => {
  await safeCreateMany([centerUserId], {
    type: 'RECYCLING_COMPLETED',
    eventKey: `inventory:${inventoryId}:processed:${centerId}`,
    relatedCenter: centerId,
    title: 'Recycling transaction completed',
    message: 'Your recycling record has been processed and inventory totals updated.',
  });
};

export const notifyCollectorVerification = async ({ collectorUserId, status }) => {
  const approved = status === 'APPROVED';
  await safeCreateMany([collectorUserId], {
    type: approved ? 'COLLECTOR_APPROVED' : 'COLLECTOR_REJECTED',
    eventKey: `collector:${collectorUserId}:${status}`,
    title: approved ? 'Collector profile approved' : 'Collector profile not approved',
    message: approved
      ? 'Your collector profile is approved. Set availability when you are ready to receive requests.'
      : 'Your collector profile was not approved. Contact support for next steps.',
  });
};
