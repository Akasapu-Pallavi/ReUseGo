import mongoose from 'mongoose';
import Collector from '../models/Collector.js';
import Inventory from '../models/Inventory.js';
import PickupRequest from '../models/PickupRequest.js';
import RecyclingCenter from '../models/RecyclingCenter.js';
import Rating from '../models/Rating.js';
import User from '../models/User.js';
import { logger } from '../utils/logger.js';
import { inspectCoordinatePair } from '../utils/locationValidation.js';
import {
  notifyCollectorVerification,
  notifyRecyclingCenterVerification,
} from '../services/notificationService.js';

const asyncHandler = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

const activePickupStatuses = ['ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'COLLECTING'];
const pickupStatuses = ['PENDING', 'MATCHING', 'ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'COLLECTING', 'COMPLETED', 'CANCELLED'];

const validId = (id) => mongoose.isValidObjectId(id);

export const listCollectors = asyncHandler(async (req, res) => {
  const { verificationStatus } = req.query;
  const filter = {};
  if (verificationStatus) {
    if (!['PENDING', 'APPROVED', 'REJECTED'].includes(verificationStatus)) {
      return res.status(400).json({ success: false, code: 'INVALID_VERIFICATION_FILTER', message: 'Verification status filter is invalid' });
    }
    filter.verificationStatus = verificationStatus;
  }

  const collectors = await Collector.find(filter)
    .populate({ path: 'user', select: 'name email phone status createdAt' })
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();
  const collectorIds = collectors.map((collector) => collector.user?._id).filter(Boolean);
  const [activeCounts, ratingCounts] = await Promise.all([
    PickupRequest.aggregate([
      { $match: { collector: { $in: collectorIds }, status: { $in: activePickupStatuses } } },
      { $group: { _id: '$collector', activeWorkload: { $sum: 1 } } },
    ]),
    Rating.aggregate([
      { $match: { collector: { $in: collectorIds } } },
      { $group: { _id: '$collector', averageRating: { $avg: '$stars' }, ratingCount: { $sum: 1 } } },
    ]),
  ]);
  const countByCollector = new Map(activeCounts.map((entry) => [entry._id.toString(), entry.activeWorkload]));
  const ratingByCollector = new Map(ratingCounts.map((entry) => [entry._id.toString(), entry]));

  res.json({
    success: true,
    data: {
      collectors: collectors.filter((collector) => collector.user).map((collector) => {
        const location = inspectCoordinatePair(collector.currentLocation?.lat, collector.currentLocation?.lng);
        const rating = ratingByCollector.get(collector.user._id.toString());
        return {
          collectorId: collector._id,
          user: collector.user,
          verificationStatus: collector.verificationStatus,
          availability: collector.availability ? 'AVAILABLE' : 'UNAVAILABLE',
          serviceArea: collector.serviceArea,
          acceptedMaterials: collector.acceptedMaterials,
          locationAvailable: location.available,
          location: {
            latitude: location.available ? location.coordinates.latitude : null,
            longitude: location.available ? location.coordinates.longitude : null,
            city: collector.currentLocation?.city || '',
            state: collector.currentLocation?.state || '',
          },
          serviceRadiusKm: collector.radiusKm,
          averageRating: rating?.averageRating ?? null,
          ratingCount: rating?.ratingCount ?? 0,
          activeWorkload: countByCollector.get(collector.user._id.toString()) || 0,
          createdAt: collector.createdAt,
        };
      }),
    },
  });
});

export const updateCollectorVerification = asyncHandler(async (req, res) => {
  if (!validId(req.params.collectorId)) {
    return res.status(400).json({ success: false, code: 'INVALID_COLLECTOR_ID', message: 'Collector ID is invalid' });
  }
  const { verificationStatus } = req.body;
  if (!['APPROVED', 'REJECTED'].includes(verificationStatus)) {
    return res.status(400).json({ success: false, code: 'INVALID_VERIFICATION_STATUS', message: 'Verification status must be APPROVED or REJECTED' });
  }

  const collector = await Collector.findByIdAndUpdate(
    req.params.collectorId,
    { $set: { verificationStatus, availability: false } },
    { new: true, runValidators: true }
  ).populate({ path: 'user', select: 'name email phone status createdAt' });
  if (!collector) return res.status(404).json({ success: false, code: 'COLLECTOR_NOT_FOUND', message: 'Collector not found' });

  logger.info('collector_verification_updated', {
    requestId: req.id,
    collectorId: collector._id.toString(),
    verificationStatus,
    adminId: req.user._id.toString(),
  });
  await notifyCollectorVerification({ collectorUserId: collector.user._id, status: verificationStatus });
  res.json({ success: true, data: { collector } });
});

export const updateCollectorAccountStatus = asyncHandler(async (req, res) => {
  if (!validId(req.params.collectorId)) {
    return res.status(400).json({ success: false, code: 'INVALID_COLLECTOR_ID', message: 'Collector ID is invalid' });
  }
  const { status } = req.body;
  if (!['ACTIVE', 'SUSPENDED'].includes(status)) {
    return res.status(400).json({ success: false, code: 'INVALID_ACCOUNT_STATUS', message: 'Status must be ACTIVE or SUSPENDED' });
  }
  const collector = await Collector.findById(req.params.collectorId);
  if (!collector) return res.status(404).json({ success: false, code: 'COLLECTOR_NOT_FOUND', message: 'Collector not found' });
  const user = await User.findByIdAndUpdate(collector.user, { $set: { status } }, { new: true }).select('name email phone status');
  if (!user) return res.status(404).json({ success: false, code: 'COLLECTOR_USER_NOT_FOUND', message: 'Collector account not found' });
  if (status === 'SUSPENDED') {
    collector.availability = false;
    await collector.save();
  }
  logger.info('collector_account_status_updated', {
    requestId: req.id,
    collectorId: collector._id.toString(),
    accountStatus: status,
    adminId: req.user._id.toString(),
  });
  res.json({ success: true, data: { collectorId: collector._id, user, availability: collector.availability ? 'AVAILABLE' : 'UNAVAILABLE' } });
});

export const listOperationalPickups = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const filter = {};
  if (status) {
    if (!pickupStatuses.includes(status)) {
      return res.status(400).json({ success: false, code: 'INVALID_PICKUP_STATUS', message: 'Pickup status filter is invalid' });
    }
    filter.status = status;
  }
  const pickups = await PickupRequest.find(filter)
    .populate({ path: 'customer', select: 'name email phone' })
    .populate({ path: 'collector', select: 'name email phone' })
    .populate({ path: 'category', select: 'name unit' })
    .sort({ updatedAt: -1 })
    .limit(200)
    .lean();
  res.json({ success: true, data: { pickups } });
});

export const listRecyclingCenters = asyncHandler(async (req, res) => {
  const { verificationStatus } = req.query;
  const filter = {};
  if (verificationStatus) {
    if (!['PENDING', 'APPROVED', 'REJECTED'].includes(verificationStatus)) {
      return res.status(400).json({ success: false, code: 'INVALID_VERIFICATION_FILTER', message: 'Verification status filter is invalid' });
    }
    filter.verificationStatus = verificationStatus;
  }

  const centers = await RecyclingCenter.find(filter)
    .populate({ path: 'user', select: 'name email phone status createdAt' })
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();
  const centerIds = centers.map((center) => center._id);
  const stats = await Inventory.aggregate([
    { $match: { recyclingCenter: { $in: centerIds } } },
    {
      $group: {
        _id: '$recyclingCenter',
        receivedWeight: { $sum: '$receivedWeight' },
        recycledWeight: { $sum: '$recycledWeight' },
        receivedRecords: { $sum: 1 },
        processedRecords: { $sum: { $cond: [{ $eq: ['$processingStatus', 'PROCESSED'] }, 1, 0] } },
      },
    },
  ]);
  const statsByCenter = new Map(stats.map((item) => [item._id.toString(), item]));
  res.json({
    success: true,
    data: {
      centers: centers.filter((center) => center.user).map((center) => ({
        ...center,
        activity: statsByCenter.get(center._id.toString()) || {
          receivedWeight: 0,
          recycledWeight: 0,
          receivedRecords: 0,
          processedRecords: 0,
        },
      })),
    },
  });
});

export const getRecyclingCenterDetails = asyncHandler(async (req, res) => {
  if (!validId(req.params.centerId)) {
    return res.status(400).json({ success: false, code: 'INVALID_CENTER_ID', message: 'Recycling center ID is invalid' });
  }
  const center = await RecyclingCenter.findById(req.params.centerId)
    .populate({ path: 'user', select: 'name email phone status createdAt' })
    .lean();
  if (!center || !center.user) {
    return res.status(404).json({ success: false, code: 'CENTER_NOT_FOUND', message: 'Recycling center not found' });
  }
  const [inventory, totals] = await Promise.all([
    Inventory.find({ recyclingCenter: center._id })
      .populate('category', 'name unit')
      .populate('pickup', 'status actualWeight completedAt')
      .sort({ transactionDate: -1 })
      .limit(100)
      .lean(),
    Inventory.aggregate([
      { $match: { recyclingCenter: center._id } },
      {
        $group: {
          _id: null,
          receivedRecords: { $sum: 1 },
          processedRecords: { $sum: { $cond: [{ $eq: ['$processingStatus', 'PROCESSED'] }, 1, 0] } },
          receivedWeight: { $sum: '$receivedWeight' },
          recycledWeight: { $sum: '$recycledWeight' },
        },
      },
    ]),
  ]);
  res.json({
    success: true,
    data: {
      center,
      activity: totals[0] || { receivedRecords: 0, processedRecords: 0, receivedWeight: 0, recycledWeight: 0 },
      inventory,
    },
  });
});

export const updateRecyclingCenterVerification = asyncHandler(async (req, res) => {
  if (!validId(req.params.centerId)) {
    return res.status(400).json({ success: false, code: 'INVALID_CENTER_ID', message: 'Recycling center ID is invalid' });
  }
  const { verificationStatus } = req.body;
  if (!['APPROVED', 'REJECTED'].includes(verificationStatus)) {
    return res.status(400).json({ success: false, code: 'INVALID_VERIFICATION_STATUS', message: 'Verification status must be APPROVED or REJECTED' });
  }

  const center = await RecyclingCenter.findByIdAndUpdate(
    req.params.centerId,
    { $set: { verificationStatus } },
    { new: true, runValidators: true }
  ).populate({ path: 'user', select: 'name email phone status createdAt' });
  if (!center) return res.status(404).json({ success: false, code: 'CENTER_NOT_FOUND', message: 'Recycling center not found' });
  const user = await User.findByIdAndUpdate(
    center.user._id,
    { $set: { isVerified: verificationStatus === 'APPROVED' } },
    { new: true, runValidators: true }
  ).select('name email phone status isVerified');
  if (!user) return res.status(404).json({ success: false, code: 'CENTER_USER_NOT_FOUND', message: 'Recycling center account not found' });

  logger.info('recycling_center_verification_updated', {
    requestId: req.id,
    centerId: center._id.toString(),
    verificationStatus,
    adminId: req.user._id.toString(),
  });
  await notifyRecyclingCenterVerification({ centerUserId: user._id, centerId: center._id, status: verificationStatus });
  res.json({ success: true, data: { center, user } });
});

export const updateRecyclingCenterAccountStatus = asyncHandler(async (req, res) => {
  if (!validId(req.params.centerId)) {
    return res.status(400).json({ success: false, code: 'INVALID_CENTER_ID', message: 'Recycling center ID is invalid' });
  }
  const { status } = req.body;
  if (!['ACTIVE', 'SUSPENDED'].includes(status)) {
    return res.status(400).json({ success: false, code: 'INVALID_ACCOUNT_STATUS', message: 'Status must be ACTIVE or SUSPENDED' });
  }
  const center = await RecyclingCenter.findById(req.params.centerId).select('user');
  if (!center) return res.status(404).json({ success: false, code: 'CENTER_NOT_FOUND', message: 'Recycling center not found' });
  const user = await User.findByIdAndUpdate(center.user, { $set: { status } }, { new: true, runValidators: true })
    .select('name email phone status isVerified');
  if (!user) return res.status(404).json({ success: false, code: 'CENTER_USER_NOT_FOUND', message: 'Recycling center account not found' });

  logger.info('recycling_center_account_status_updated', {
    requestId: req.id,
    centerId: center._id.toString(),
    accountStatus: status,
    adminId: req.user._id.toString(),
  });
  res.json({ success: true, data: { centerId: center._id, user } });
});
