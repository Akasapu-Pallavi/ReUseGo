import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String,
      required: true,
    },
    message: {
      type: String,
      required: true,
    },
    type: {
      type: String,
      enum: [
        'INFO',
        'PICKUP_CREATED',
        'PICKUP_AVAILABLE',
        'PICKUP_ASSIGNED',
        'PICKUP_ACCEPTED',
        'PICKUP_STATUS_CHANGED',
        'PICKUP_COMPLETED',
        'PICKUP_CANCELLED',
        'COLLECTOR_REVIEW_REQUIRED',
        'COLLECTOR_APPROVED',
        'COLLECTOR_REJECTED',
        'RECYCLING_CENTER_REVIEW_REQUIRED',
        'RECYCLING_CENTER_APPROVED',
        'RECYCLING_CENTER_REJECTED',
        'RECYCLABLE_WASTE_AVAILABLE',
        'WASTE_RECEIVED',
        'RECYCLING_COMPLETED',
        'OPERATIONAL_EXCEPTION',
      ],
      default: 'INFO',
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    eventKey: {
      type: String,
      default: undefined,
    },
    relatedPickup: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PickupRequest',
      default: null,
    },
    relatedCollector: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Collector',
      default: null,
    },
    relatedCenter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RecyclingCenter',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index({ user: 1, isRead: 1, createdAt: -1 });
notificationSchema.index(
  { user: 1, eventKey: 1 },
  { unique: true, partialFilterExpression: { eventKey: { $type: 'string' } } }
);

const Notification = mongoose.model('Notification', notificationSchema);

export default Notification;
