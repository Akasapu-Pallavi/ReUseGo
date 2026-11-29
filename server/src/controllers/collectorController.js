import mongoose from 'mongoose';
import Collector from '../models/Collector.js';
import PickupRequest from '../models/PickupRequest.js';
import Rating from '../models/Rating.js';
import User from '../models/User.js';
import WasteCategory from '../models/WasteCategory.js';
import { inspectCoordinatePair, validateServiceRadiusKm } from '../utils/locationValidation.js';
import {
  notifyPickupAccepted,
  notifyPickupStatusChanged,
  notifyRecyclingCentersPickupAvailable,
} from '../services/notificationService.js';

const asyncHandler = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

const activeStatuses = ['ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'COLLECTING'];
const statusTransitions = {
  ON_THE_WAY: { from: 'ACCEPTED', note: 'Collector is on the way' },
  ARRIVED: { from: 'ON_THE_WAY', note: 'Collector has arrived' },
  COLLECTING: { from: 'ARRIVED', note: 'Collection has started' },
  COMPLETED: { from: 'COLLECTING', note: 'Pickup completed' },
};

const validId = (id) => mongoose.isValidObjectId(id);

const findCollector = (userId) => Collector.findOneAndUpdate(
  { user: userId },
  { $setOnInsert: { user: userId, verificationStatus: 'PENDING', availability: false } },
  { upsert: true, new: true, setDefaultsOnInsert: true }
);

const pickupPopulate = [
  { path: 'category', select: 'name description unit basePrice recyclingInstructions' },
  { path: 'customer', select: 'name phone' },
];

const historySummary = (pickup) => ({
  _id: pickup._id,
  displayId: pickup._id.toString().slice(-8).toUpperCase(),
  category: pickup.category,
  estimatedWeight: pickup.estimatedWeight,
  actualWeight: pickup.actualWeight,
  estimatedValue: pickup.estimatedValue,
  finalValue: pickup.finalValue,
  status: pickup.status,
  preferredDateTime: pickup.preferredDateTime,
  preferredTimeSlot: pickup.preferredTimeSlot,
  assignedAt: pickup.assignedAt,
  completedAt: pickup.completedAt,
  createdAt: pickup.createdAt,
  customer: pickup.customer,
  addressSnapshot: pickup.addressSnapshot,
  statusHistory: pickup.statusHistory,
  notes: pickup.notes,
});

const verificationRequired = (collector, res) => {
  if (collector.verificationStatus !== 'APPROVED') {
    res.status(403).json({ success: false, message: 'Collector approval is required for this action' });
    return true;
  }
  return false;
};

const presentCollectorProfile = (collector) => {
  const location = inspectCoordinatePair(collector.currentLocation?.lat, collector.currentLocation?.lng);
  return {
    verificationStatus: collector.verificationStatus,
    serviceArea: collector.serviceArea,
    availability: collector.availability ? 'AVAILABLE' : 'UNAVAILABLE',
    acceptedMaterials: collector.acceptedMaterials,
    location: {
      latitude: location.available ? location.coordinates.latitude : null,
      longitude: location.available ? location.coordinates.longitude : null,
      city: collector.currentLocation?.city || '',
      state: collector.currentLocation?.state || '',
      available: location.available,
      status: location.available ? 'Location available' : 'Location unavailable',
    },
    serviceRadiusKm: collector.radiusKm,
    createdAt: collector.createdAt,
  };
};

export const getCollectorProfile = asyncHandler(async (req, res) => {
  const [collector, user] = await Promise.all([
    findCollector(req.user._id),
    User.findById(req.user._id).select('name email phone role createdAt'),
  ]);
  res.json({
    success: true,
    data: {
      user,
      collector: presentCollectorProfile(collector),
    },
  });
});

export const updateCollectorLocation = asyncHandler(async (req, res) => {
  const allowedFields = ['latitude', 'longitude', 'city', 'state', 'serviceRadiusKm'];
  if (Object.keys(req.body).some((key) => !allowedFields.includes(key))) {
    return res.status(400).json({ success: false, message: 'Only operational location and service radius may be updated' });
  }

  const collector = await findCollector(req.user._id);
  if (verificationRequired(collector, res)) return;

  const hasLatitude = Object.hasOwn(req.body, 'latitude');
  const hasLongitude = Object.hasOwn(req.body, 'longitude');
  if (hasLatitude !== hasLongitude) {
    return res.status(400).json({ success: false, message: 'Latitude and longitude must be updated together' });
  }

  const nextLocation = {
    latitude: hasLatitude ? req.body.latitude : collector.currentLocation?.lat,
    longitude: hasLongitude ? req.body.longitude : collector.currentLocation?.lng,
  };
  const location = inspectCoordinatePair(nextLocation.latitude, nextLocation.longitude);
  if (!location.valid) return res.status(400).json({ success: false, message: location.message });

  let serviceRadiusKm = collector.radiusKm;
  if (Object.hasOwn(req.body, 'serviceRadiusKm')) {
    const radius = validateServiceRadiusKm(req.body.serviceRadiusKm);
    if (!radius.valid) return res.status(400).json({ success: false, message: radius.message });
    serviceRadiusKm = radius.value;
  }
  for (const field of ['city', 'state']) {
    if (req.body[field] !== undefined && (typeof req.body[field] !== 'string' || req.body[field].trim().length > 100)) {
      return res.status(400).json({ success: false, message: `${field} must be a string no longer than 100 characters` });
    }
  }

  collector.currentLocation = {
    lat: location.available ? location.coordinates.latitude : undefined,
    lng: location.available ? location.coordinates.longitude : undefined,
    city: req.body.city === undefined ? collector.currentLocation?.city || '' : req.body.city.trim(),
    state: req.body.state === undefined ? collector.currentLocation?.state || '' : req.body.state.trim(),
  };
  collector.radiusKm = serviceRadiusKm;
  await collector.save();

  res.json({
    success: true,
    data: {
      location: {
        latitude: location.available ? location.coordinates.latitude : null,
        longitude: location.available ? location.coordinates.longitude : null,
        city: collector.currentLocation.city,
        state: collector.currentLocation.state,
        available: location.available,
        status: location.available ? 'Location available' : 'Location unavailable',
      },
      serviceRadiusKm: collector.radiusKm,
    },
  });
});

export const updateCollectorProfile = asyncHandler(async (req, res) => {
  const allowedFields = ['name', 'phone', 'serviceArea', 'acceptedMaterials'];
  if (Object.keys(req.body).some((key) => !allowedFields.includes(key))) {
    return res.status(400).json({ success: false, message: 'Verification, availability, and role cannot be changed through profile updates' });
  }

  const [collector, user] = await Promise.all([
    findCollector(req.user._id),
    User.findById(req.user._id),
  ]);

  if (req.body.name !== undefined) {
    if (typeof req.body.name !== 'string' || !req.body.name.trim() || req.body.name.trim().length > 100) {
      return res.status(400).json({ success: false, message: 'Name must be between 1 and 100 characters' });
    }
    user.name = req.body.name.trim();
  }
  if (req.body.phone !== undefined) {
    if (typeof req.body.phone !== 'string' || req.body.phone.trim().length > 30) {
      return res.status(400).json({ success: false, message: 'Phone must be 30 characters or fewer' });
    }
    user.phone = req.body.phone.trim();
  }
  if (req.body.serviceArea !== undefined) {
    if (typeof req.body.serviceArea !== 'string' || req.body.serviceArea.trim().length > 150) {
      return res.status(400).json({ success: false, message: 'Service area must be 150 characters or fewer' });
    }
    collector.serviceArea = req.body.serviceArea.trim();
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
    collector.acceptedMaterials = categories.map((category) => category.name);
  }

  await Promise.all([user.save(), collector.save()]);
  res.json({
    success: true,
    data: {
      user: { _id: user._id, name: user.name, email: user.email, phone: user.phone, role: user.role, createdAt: user.createdAt },
      collector: presentCollectorProfile(collector),
    },
  });
});

export const listCollectorCategories = asyncHandler(async (req, res) => {
  const categories = await WasteCategory.find({ isActive: true }).select('name unit').sort({ name: 1 });
  res.json({ success: true, data: { categories } });
});

export const setAvailability = asyncHandler(async (req, res) => {
  const requestedAvailability = req.body.availability;
  if (!['AVAILABLE', 'UNAVAILABLE'].includes(requestedAvailability)) {
    return res.status(400).json({ success: false, message: 'Availability must be AVAILABLE or UNAVAILABLE' });
  }
  const collector = await findCollector(req.user._id);
  if (requestedAvailability === 'AVAILABLE' && verificationRequired(collector, res)) return;
  collector.availability = requestedAvailability === 'AVAILABLE';
  await collector.save();
  res.json({ success: true, data: { availability: requestedAvailability } });
});

export const listAvailablePickups = asyncHandler(async (req, res) => {
  const collector = await findCollector(req.user._id);
  if (verificationRequired(collector, res)) return;
  if (!collector.availability) {
    return res.status(409).json({ success: false, message: 'Set your availability to AVAILABLE to view requests' });
  }

  const pickups = await PickupRequest.find({ status: 'PENDING', collector: null })
    .populate('category', 'name unit')
    .sort({ createdAt: 1 })
    .limit(100);
  const eligible = collector.acceptedMaterials.length
    ? pickups.filter((pickup) => collector.acceptedMaterials.includes(pickup.category?.name))
    : pickups;

  res.json({
    success: true,
    data: {
      pickups: eligible.map((pickup) => ({
        _id: pickup._id,
        displayId: pickup._id.toString().slice(-8).toUpperCase(),
        category: pickup.category,
        estimatedWeight: pickup.estimatedWeight,
        estimatedValue: pickup.estimatedValue,
        preferredDateTime: pickup.preferredDateTime,
        preferredTimeSlot: pickup.preferredTimeSlot,
        pickupArea: {
          label: pickup.addressSnapshot?.label || 'Pickup area',
          city: pickup.addressSnapshot?.city || '',
          state: pickup.addressSnapshot?.state || '',
        },
      })),
    },
  });
});

export const acceptPickup = asyncHandler(async (req, res) => {
  const collector = await findCollector(req.user._id);
  if (verificationRequired(collector, res)) return;
  if (!collector.availability) {
    return res.status(409).json({ success: false, message: 'Set your availability to AVAILABLE before accepting a pickup' });
  }
  if (!validId(req.params.id)) return res.status(404).json({ success: false, message: 'Pickup not found' });

  const candidate = await PickupRequest.findById(req.params.id).select('status collector category');
  if (!candidate) return res.status(404).json({ success: false, message: 'Pickup not found' });
  if (candidate.status !== 'PENDING' || candidate.collector) {
    return res.status(409).json({ success: false, message: 'Pickup is no longer available' });
  }
  if (collector.acceptedMaterials.length) {
    const category = await WasteCategory.findById(candidate.category).select('name');
    if (!category || !collector.acceptedMaterials.includes(category.name)) {
      return res.status(403).json({ success: false, message: 'This pickup category is not in your accepted materials' });
    }
  }

  const assignedAt = new Date();
  const pickup = await PickupRequest.findOneAndUpdate(
    { _id: req.params.id, status: 'PENDING', collector: null },
    {
      $set: { collector: req.user._id, status: 'ACCEPTED', assignedAt },
      $push: { statusHistory: { status: 'ACCEPTED', note: 'Collector accepted pickup', changedAt: assignedAt } },
    },
    { new: true }
  ).populate(pickupPopulate);

  if (!pickup) {
    return res.status(409).json({ success: false, message: 'Pickup was accepted by another collector' });
  }
  await notifyPickupAccepted({ pickupId: pickup._id, customerId: pickup.customer._id, collectorId: req.user._id });
  res.json({ success: true, data: { pickup: historySummary(pickup) } });
});

export const listActivePickups = asyncHandler(async (req, res) => {
  const pickups = await PickupRequest.find({ collector: req.user._id, status: { $in: activeStatuses } })
    .populate(pickupPopulate)
    .sort({ assignedAt: -1 });
  res.json({ success: true, data: { pickups: pickups.map(historySummary) } });
});

export const updatePickupStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  const transition = statusTransitions[status];
  if (!transition) {
    return res.status(400).json({ success: false, message: 'Requested pickup status is not a valid next step' });
  }
  const allowedBodyFields = status === 'COMPLETED' ? ['status', 'actualWeight', 'categoryId'] : ['status'];
  if (Object.keys(req.body).some((key) => !allowedBodyFields.includes(key))) {
    return res.status(400).json({ success: false, message: 'Unsupported pickup update field' });
  }
  if (!validId(req.params.id)) return res.status(404).json({ success: false, message: 'Pickup not found' });
  const collector = await findCollector(req.user._id);
  if (verificationRequired(collector, res)) return;

  const ownedPickup = await PickupRequest.findOne({ _id: req.params.id, collector: req.user._id });
  if (!ownedPickup) return res.status(404).json({ success: false, message: 'Pickup not found' });
  if (ownedPickup.status !== transition.from) {
    return res.status(409).json({ success: false, message: `Pickup must be ${transition.from} before it can become ${status}` });
  }

  const changedAt = new Date();
  const update = {
    $set: { status },
    $push: { statusHistory: { status, note: transition.note, changedAt } },
  };
  if (status === 'COMPLETED') {
    if (typeof req.body.actualWeight !== 'number' || !Number.isFinite(req.body.actualWeight) || req.body.actualWeight <= 0) {
      return res.status(400).json({ success: false, message: 'A valid actual collected weight is required' });
    }
    if (req.body.categoryId !== undefined && !validId(req.body.categoryId)) {
      return res.status(400).json({ success: false, message: 'Final waste category is invalid' });
    }
    const finalCategoryId = req.body.categoryId || ownedPickup.category;
    const finalCategory = await WasteCategory.findById(finalCategoryId);
    if (!finalCategory) return res.status(400).json({ success: false, message: 'Final waste category was not found' });
    if (req.body.actualWeight < finalCategory.minQuantity || req.body.actualWeight > finalCategory.maxQuantity) {
      return res.status(400).json({ success: false, message: `Actual weight must be between ${finalCategory.minQuantity} and ${finalCategory.maxQuantity} ${finalCategory.unit}` });
    }
    update.$set = {
      ...update.$set,
      category: finalCategory._id,
      actualWeight: req.body.actualWeight,
      finalValue: Math.round(req.body.actualWeight * finalCategory.basePrice * 100) / 100,
      completedAt: changedAt,
    };
  }

  const pickup = await PickupRequest.findOneAndUpdate(
    { _id: req.params.id, collector: req.user._id, status: transition.from },
    update,
    { new: true }
  ).populate(pickupPopulate);
  if (!pickup) return res.status(409).json({ success: false, message: 'Pickup status changed; reload and try again' });
  await notifyPickupStatusChanged({
    pickupId: pickup._id,
    customerId: pickup.customer._id,
    collectorId: req.user._id,
    status: pickup.status,
  });
  if (pickup.status === 'COMPLETED') {
    await notifyRecyclingCentersPickupAvailable({ pickupId: pickup._id });
  }
  res.json({ success: true, data: { pickup: historySummary(pickup) } });
});

export const listCollectorHistory = asyncHandler(async (req, res) => {
  const pickups = await PickupRequest.find({
    collector: req.user._id,
    status: { $in: ['COMPLETED', 'CANCELLED'] },
  }).populate(pickupPopulate).sort({ completedAt: -1, createdAt: -1 }).limit(200);
  res.json({ success: true, data: { pickups: pickups.map(historySummary) } });
});

export const getCollectorEarnings = asyncHandler(async (req, res) => {
  const [totals, pickups] = await Promise.all([
    PickupRequest.aggregate([
      { $match: { collector: req.user._id, status: 'COMPLETED' } },
      { $group: { _id: null, totalEarnings: { $sum: '$finalValue' }, completedPickupCount: { $sum: 1 } } },
    ]),
    PickupRequest.find({ collector: req.user._id, status: 'COMPLETED' })
      .populate('category', 'name unit')
      .sort({ completedAt: -1, createdAt: -1 })
      .limit(200),
  ]);
  const totalEarnings = totals[0]?.totalEarnings ?? 0;
  res.json({
    success: true,
    data: {
      totalEarnings: Math.round(totalEarnings * 100) / 100,
      completedPickupCount: totals[0]?.completedPickupCount ?? 0,
      settlementNote: 'Calculated from completed pickup values; this is not a payment settlement.',
      pickups: pickups.map((pickup) => ({
        _id: pickup._id,
        category: pickup.category,
        actualWeight: pickup.actualWeight,
        finalValue: pickup.finalValue,
        completedAt: pickup.completedAt,
      })),
    },
  });
});

export const getCollectorDashboard = asyncHandler(async (req, res) => {
  const collector = await findCollector(req.user._id);
  const [completedStats, activePickups, recentPickups, rating] = await Promise.all([
    PickupRequest.aggregate([
      { $match: { collector: req.user._id, status: 'COMPLETED' } },
      {
        $group: {
          _id: null,
          completedPickups: { $sum: 1 },
          totalCollectedWeight: { $sum: { $ifNull: ['$actualWeight', '$estimatedWeight'] } },
          totalEarnings: { $sum: '$finalValue' },
        },
      },
    ]),
    PickupRequest.find({ collector: req.user._id, status: { $in: activeStatuses } })
      .populate(pickupPopulate).sort({ assignedAt: -1 }),
    PickupRequest.find({ collector: req.user._id }).populate(pickupPopulate).sort({ updatedAt: -1 }).limit(5),
    Rating.aggregate([
      { $match: { collector: req.user._id } },
      { $group: { _id: null, average: { $avg: '$stars' }, count: { $sum: 1 } } },
    ]),
  ]);
  let availableCount = 0;
  if (collector.verificationStatus === 'APPROVED' && collector.availability) {
    if (collector.acceptedMaterials.length) {
      const categories = await WasteCategory.find({ name: { $in: collector.acceptedMaterials }, isActive: true }).select('_id');
      availableCount = await PickupRequest.countDocuments({ status: 'PENDING', collector: null, category: { $in: categories.map((category) => category._id) } });
    } else {
      availableCount = await PickupRequest.countDocuments({ status: 'PENDING', collector: null });
    }
  }
  const completed = completedStats[0] || { completedPickups: 0, totalCollectedWeight: 0, totalEarnings: 0 };

  res.json({
    success: true,
    data: {
      verificationStatus: collector.verificationStatus,
      availability: collector.availability ? 'AVAILABLE' : 'UNAVAILABLE',
      summary: {
        availablePickups: availableCount,
        activePickups: activePickups.length,
        completedPickups: completed.completedPickups,
        totalCollectedWeight: Math.round(completed.totalCollectedWeight * 100) / 100,
        totalEarnings: Math.round(completed.totalEarnings * 100) / 100,
        averageRating: rating[0]?.average ?? null,
        ratingCount: rating[0]?.count ?? 0,
      },
      activePickup: activePickups[0] ? historySummary(activePickups[0]) : null,
      recentPickups: recentPickups.map(historySummary),
    },
  });
});
