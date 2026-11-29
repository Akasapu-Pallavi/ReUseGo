import mongoose from 'mongoose';
import Inventory from '../models/Inventory.js';
import Notification from '../models/Notification.js';
import PickupRequest from '../models/PickupRequest.js';
import RecyclingCenter from '../models/RecyclingCenter.js';
import User from '../models/User.js';
import WasteCategory from '../models/WasteCategory.js';
import { inspectCoordinatePair } from '../utils/locationValidation.js';
import {
  notifyRecyclingCenterReviewPending,
  notifyRecyclingCenterWasteReceived,
  notifyRecyclingTransactionCompleted,
} from '../services/notificationService.js';

const asyncHandler = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

const validId = (id) => mongoose.isValidObjectId(id);

const getOwnCenter = async (userId) => {
  const existing = await RecyclingCenter.findOne({ user: userId });
  if (existing) return existing;

  const user = await User.findById(userId).select('name role');
  if (!user || user.role !== 'RECYCLING_CENTER') return null;
  try {
    const center = await RecyclingCenter.create({
      user: user._id,
      businessName: user.name,
      verificationStatus: 'PENDING',
    });
    await notifyRecyclingCenterReviewPending(user._id);
    return center;
  } catch (error) {
    if (error.code === 11000) return RecyclingCenter.findOne({ user: userId });
    throw error;
  }
};

const requireApproved = (center, res) => {
  if (center.verificationStatus !== 'APPROVED') {
    res.status(403).json({ success: false, message: 'Recycling center approval is required for this action' });
    return false;
  }
  return true;
};

const profileLocation = (center) => {
  const location = inspectCoordinatePair(center.location?.lat, center.location?.lng);
  return {
    latitude: location.available ? location.coordinates.latitude : null,
    longitude: location.available ? location.coordinates.longitude : null,
    available: location.available,
  };
};

const eligibleCategoryIds = async (center) => {
  if (!center.acceptedMaterials.length) {
    const categories = await WasteCategory.find({ isActive: true }).select('_id').lean();
    return categories.map((category) => category._id);
  }
  const categories = await WasteCategory.find({
    name: { $in: center.acceptedMaterials },
    isActive: true,
  }).select('_id').lean();
  return categories.map((category) => category._id);
};

const availablePickupQuery = async (center) => {
  const receivedPickupIds = await Inventory.distinct('pickup', { pickup: { $exists: true } });
  return {
    status: 'COMPLETED',
    collector: { $ne: null },
    actualWeight: { $gt: 0 },
    category: { $in: await eligibleCategoryIds(center) },
    _id: { $nin: receivedPickupIds },
  };
};

const inventoryPopulate = [
  { path: 'category', select: 'name unit' },
  { path: 'pickup', select: 'status completedAt actualWeight estimatedWeight' },
];

export const getRecyclingCenterDashboard = asyncHandler(async (req, res) => {
  const center = await getOwnCenter(req.user._id);
  if (!center) return res.status(404).json({ success: false, message: 'Recycling center profile not found' });

  const [inventoryStats, breakdown, recentTransactions, notifications, pendingPickupRequests] = await Promise.all([
    Inventory.aggregate([
      { $match: { recyclingCenter: center._id } },
      {
        $group: {
          _id: null,
          acceptedPickupRequests: { $sum: 1 },
          totalIncomingWeight: { $sum: '$receivedWeight' },
          totalRecycledWeight: { $sum: '$recycledWeight' },
          completedRecyclingRecords: {
            $sum: { $cond: [{ $eq: ['$processingStatus', 'PROCESSED'] }, 1, 0] },
          },
        },
      },
    ]),
    Inventory.aggregate([
      { $match: { recyclingCenter: center._id } },
      {
        $group: {
          _id: '$category',
          receivedWeight: { $sum: '$receivedWeight' },
          recycledWeight: { $sum: '$recycledWeight' },
          remainingWeight: { $sum: '$currentStock' },
        },
      },
      { $lookup: { from: 'wastecategories', localField: '_id', foreignField: '_id', as: 'category' } },
      { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          category: { $ifNull: ['$category.name', 'Unknown category'] },
          receivedWeight: 1,
          recycledWeight: 1,
          remainingWeight: 1,
        },
      },
      { $sort: { category: 1 } },
    ]),
    Inventory.find({ recyclingCenter: center._id }).populate(inventoryPopulate).sort({ transactionDate: -1 }).limit(6).lean(),
    Notification.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(5).lean(),
    center.verificationStatus === 'APPROVED' && req.user.status === 'ACTIVE'
      ? PickupRequest.countDocuments(await availablePickupQuery(center))
      : 0,
  ]);
  const stats = inventoryStats[0] || {
    acceptedPickupRequests: 0,
    totalIncomingWeight: 0,
    totalRecycledWeight: 0,
    completedRecyclingRecords: 0,
  };

  res.json({
    success: true,
    data: {
      center: {
        businessName: center.businessName,
        verificationStatus: center.verificationStatus,
      },
      summary: {
        ...stats,
        pendingPickupRequests,
      },
      categoryBreakdown: breakdown,
      recentTransactions,
      notifications,
    },
  });
});

export const getRecyclingCenterProfile = asyncHandler(async (req, res) => {
  const [center, user] = await Promise.all([
    getOwnCenter(req.user._id),
    User.findById(req.user._id).select('name email phone role createdAt'),
  ]);
  if (!center) return res.status(404).json({ success: false, message: 'Recycling center profile not found' });

  res.json({
    success: true,
    data: {
      user,
      center: {
        businessName: center.businessName,
        address: center.address,
        city: center.city,
        state: center.state,
        location: profileLocation(center),
        acceptedMaterials: center.acceptedMaterials,
        operatingHours: center.operatingHours,
        processingCapacity: center.capacity,
        verificationStatus: center.verificationStatus,
      },
    },
  });
});

export const listRecyclingCenterCategories = asyncHandler(async (req, res) => {
  const categories = await WasteCategory.find({ isActive: true }).select('name unit').sort({ name: 1 }).lean();
  res.json({ success: true, data: { categories } });
});

export const updateRecyclingCenterProfile = asyncHandler(async (req, res) => {
  const allowedFields = [
    'businessName', 'name', 'phone', 'address', 'city', 'state', 'latitude', 'longitude',
    'acceptedMaterials', 'operatingHours', 'processingCapacity',
  ];
  if (Object.keys(req.body).some((key) => !allowedFields.includes(key))) {
    return res.status(400).json({ success: false, message: 'Unsupported recycling center profile field' });
  }

  const [center, user] = await Promise.all([
    getOwnCenter(req.user._id),
    User.findById(req.user._id),
  ]);
  if (!center) return res.status(404).json({ success: false, message: 'Recycling center profile not found' });

  const stringFields = [
    ['businessName', 120],
    ['name', 100],
    ['phone', 30],
    ['address', 300],
    ['city', 100],
    ['state', 100],
    ['operatingHours', 200],
  ];
  for (const [field, maxLength] of stringFields) {
    if (req.body[field] === undefined) continue;
    if (typeof req.body[field] !== 'string' || req.body[field].trim().length > maxLength ||
        (field === 'businessName' && !req.body[field].trim())) {
      return res.status(400).json({ success: false, message: `${field} must be a non-empty string of at most ${maxLength} characters` });
    }
    const value = req.body[field].trim();
    if (field === 'businessName') center.businessName = value;
    else if (field === 'name') user.name = value;
    else if (field === 'phone') user.phone = value;
    else if (field === 'address') center.address = value;
    else if (field === 'city') center.city = value;
    else if (field === 'state') center.state = value;
    else if (field === 'operatingHours') center.operatingHours = value;
  }

  if (req.body.latitude !== undefined || req.body.longitude !== undefined) {
    const latitude = req.body.latitude !== undefined ? req.body.latitude : center.location?.lat;
    const longitude = req.body.longitude !== undefined ? req.body.longitude : center.location?.lng;
    const location = inspectCoordinatePair(latitude, longitude);
    if (!location.valid) return res.status(400).json({ success: false, message: location.message });
    center.location = location.available
      ? { lat: location.coordinates.latitude, lng: location.coordinates.longitude }
      : { lat: undefined, lng: undefined };
  }

  if (req.body.acceptedMaterials !== undefined) {
    if (!Array.isArray(req.body.acceptedMaterials) || req.body.acceptedMaterials.length > 50 ||
        req.body.acceptedMaterials.some((name) => typeof name !== 'string' || !name.trim())) {
      return res.status(400).json({ success: false, message: 'Accepted categories must be a list of category names' });
    }
    const requestedNames = [...new Set(req.body.acceptedMaterials.map((name) => name.trim()))];
    const categories = await WasteCategory.find({ name: { $in: requestedNames }, isActive: true }).select('name');
    if (categories.length !== requestedNames.length) {
      return res.status(400).json({ success: false, message: 'One or more accepted categories are unavailable' });
    }
    center.acceptedMaterials = categories.map((category) => category.name);
  }

  if (req.body.processingCapacity !== undefined) {
    if (typeof req.body.processingCapacity !== 'number' || !Number.isFinite(req.body.processingCapacity) ||
        req.body.processingCapacity < 0 || req.body.processingCapacity > 100000000) {
      return res.status(400).json({ success: false, message: 'Processing capacity must be a non-negative number' });
    }
    center.capacity = req.body.processingCapacity;
  }

  await Promise.all([center.save(), user.save()]);
  res.json({
    success: true,
    data: {
      user: { _id: user._id, name: user.name, email: user.email, phone: user.phone, role: user.role },
      center: {
        businessName: center.businessName,
        address: center.address,
        city: center.city,
        state: center.state,
        location: profileLocation(center),
        acceptedMaterials: center.acceptedMaterials,
        operatingHours: center.operatingHours,
        processingCapacity: center.capacity,
        verificationStatus: center.verificationStatus,
      },
    },
  });
});

export const listAvailableRecyclingPickups = asyncHandler(async (req, res) => {
  const center = await getOwnCenter(req.user._id);
  if (!center) return res.status(404).json({ success: false, message: 'Recycling center profile not found' });
  if (!requireApproved(center, res)) return;

  const pickups = await PickupRequest.find(await availablePickupQuery(center))
    .populate('category', 'name unit')
    .sort({ completedAt: 1 })
    .limit(200)
    .lean();
  res.json({
    success: true,
    data: {
      pickups: pickups.map((pickup) => ({
        _id: pickup._id,
        displayId: pickup._id.toString().slice(-8).toUpperCase(),
        category: pickup.category,
        estimatedWeight: pickup.estimatedWeight,
        actualWeight: pickup.actualWeight,
        completedAt: pickup.completedAt,
        pickupArea: {
          city: pickup.addressSnapshot?.city || '',
          state: pickup.addressSnapshot?.state || '',
        },
      })),
    },
  });
});

export const receiveRecyclingPickup = asyncHandler(async (req, res) => {
  const center = await getOwnCenter(req.user._id);
  if (!center) return res.status(404).json({ success: false, message: 'Recycling center profile not found' });
  if (!requireApproved(center, res)) return;
  if (!validId(req.params.pickupId)) return res.status(404).json({ success: false, message: 'Completed pickup not found' });

  const pickup = await PickupRequest.findOne({
    _id: req.params.pickupId,
    status: 'COMPLETED',
    collector: { $ne: null },
    actualWeight: { $gt: 0 },
    category: { $in: await eligibleCategoryIds(center) },
  }).populate('category', 'name unit');
  if (!pickup) return res.status(404).json({ success: false, message: 'Eligible completed pickup not found' });

  let inventory;
  try {
    inventory = await Inventory.create({
      recyclingCenter: center._id,
      pickup: pickup._id,
      category: pickup.category._id,
      totalWeight: pickup.actualWeight,
      receivedWeight: pickup.actualWeight,
      currentStock: pickup.actualWeight,
      processingStatus: 'RECEIVED',
      transactionDate: new Date(),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: 'This completed pickup has already been received by a recycling center' });
    }
    throw error;
  }
  await notifyRecyclingCenterWasteReceived({
    centerUserId: req.user._id,
    centerId: center._id,
    pickupId: pickup._id,
  });

  res.status(201).json({
    success: true,
    data: {
      inventory: {
        ...inventory.toObject(),
        category: pickup.category,
      },
    },
  });
});

export const listRecyclingCenterInventory = asyncHandler(async (req, res) => {
  const center = await getOwnCenter(req.user._id);
  if (!center) return res.status(404).json({ success: false, message: 'Recycling center profile not found' });
  const inventory = await Inventory.find({ recyclingCenter: center._id })
    .populate(inventoryPopulate)
    .sort({ transactionDate: -1 })
    .limit(500)
    .lean();
  res.json({ success: true, data: { inventory } });
});

export const processRecyclingInventory = asyncHandler(async (req, res) => {
  const center = await getOwnCenter(req.user._id);
  if (!center) return res.status(404).json({ success: false, message: 'Recycling center profile not found' });
  if (!requireApproved(center, res)) return;
  if (!validId(req.params.inventoryId)) return res.status(404).json({ success: false, message: 'Inventory record not found' });
  if (Object.keys(req.body).some((key) => key !== 'recycledWeight')) {
    return res.status(400).json({ success: false, message: 'Only recycledWeight may be submitted' });
  }
  if (typeof req.body.recycledWeight !== 'number' || !Number.isFinite(req.body.recycledWeight) ||
      req.body.recycledWeight <= 0) {
    return res.status(400).json({ success: false, message: 'Recycled weight must be a positive number' });
  }

  const record = await Inventory.findOne({
    _id: req.params.inventoryId,
    recyclingCenter: center._id,
  });
  if (!record) return res.status(404).json({ success: false, message: 'Inventory record not found' });
  if (record.processingStatus === 'PROCESSED') {
    return res.status(409).json({ success: false, message: 'This inventory record has already been processed' });
  }
  if (req.body.recycledWeight > record.receivedWeight) {
    return res.status(400).json({ success: false, message: 'Recycled weight cannot exceed the received quantity' });
  }

  const updated = await Inventory.findOneAndUpdate(
    { _id: record._id, recyclingCenter: center._id, processingStatus: { $ne: 'PROCESSED' } },
    {
      $set: {
        recycledWeight: req.body.recycledWeight,
        currentStock: record.receivedWeight - req.body.recycledWeight,
        processingStatus: 'PROCESSED',
        processedAt: new Date(),
      },
    },
    { new: true, runValidators: true }
  );
  if (!updated) {
    return res.status(409).json({ success: false, message: 'Inventory record was processed concurrently; reload and try again' });
  }
  await updated.populate(inventoryPopulate);

  await notifyRecyclingTransactionCompleted({
    centerUserId: req.user._id,
    centerId: center._id,
    inventoryId: updated._id,
  });
  res.json({ success: true, data: { inventory: updated } });
});
