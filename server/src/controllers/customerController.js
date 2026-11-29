import mongoose from 'mongoose';
import Address from '../models/Address.js';
import PickupRequest from '../models/PickupRequest.js';
import User from '../models/User.js';
import WasteCategory from '../models/WasteCategory.js';
import { inspectCoordinatePair } from '../utils/locationValidation.js';
import { notifyPickupCreated, notifyPickupStatusChanged } from '../services/notificationService.js';

const asyncHandler = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

const customerId = (req) => req.user._id;
const terminalStatuses = ['COMPLETED', 'CANCELLED'];
const cancellableStatuses = ['PENDING'];
const timeSlots = ['MORNING', 'AFTERNOON', 'EVENING'];

const validObjectId = (id) => mongoose.isValidObjectId(id);

const addressFields = (body) => ({
  fullName: typeof body.fullName === 'string' ? body.fullName.trim() : '',
  phone: typeof body.phone === 'string' ? body.phone.trim() : '',
  label: typeof body.label === 'string' ? body.label.trim() : '',
  street: typeof body.addressLine === 'string' ? body.addressLine.trim() : '',
  city: typeof body.city === 'string' ? body.city.trim() : '',
  state: typeof body.state === 'string' ? body.state.trim() : '',
  pincode: typeof body.postalCode === 'string' ? body.postalCode.trim() : '',
  country: typeof body.country === 'string' && body.country.trim() ? body.country.trim() : 'India',
  coordinates: undefined,
});

const validateAddress = (address) => {
  if (!address.fullName || !address.phone || !address.label || !address.street ||
      !address.city || !address.state || !address.pincode) {
    return 'Full name, phone, label, address line, city, state, and postal code are required';
  }
  if (address.fullName.length > 100 || address.label.length > 40 || address.street.length > 250 ||
      address.city.length > 100 || address.state.length > 100 || address.pincode.length > 20 ||
      address.phone.length > 30) {
    return 'One or more address fields exceed the allowed length';
  }
  return null;
};

const presentAddress = (address) => {
  const location = inspectCoordinatePair(address.coordinates?.lat, address.coordinates?.lng);
  return {
    _id: address._id,
    fullName: address.fullName,
    phone: address.phone,
    label: address.label,
    addressLine: address.street,
    city: address.city,
    state: address.state,
    postalCode: address.pincode,
    country: address.country,
    latitude: location.available ? location.coordinates.latitude : null,
    longitude: location.available ? location.coordinates.longitude : null,
    locationAvailable: location.available,
    locationStatus: location.available ? 'Location saved' : 'Location unavailable',
    isDefault: address.isPrimary,
    createdAt: address.createdAt,
    updatedAt: address.updatedAt,
  };
};

const applyOptionalAddressCoordinates = (fields, latitude, longitude) => {
  const location = inspectCoordinatePair(latitude, longitude);
  if (!location.valid) return location.message;
  fields.coordinates = location.available
    ? { lat: location.coordinates.latitude, lng: location.coordinates.longitude }
    : undefined;
  return null;
};

export const getProfile = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: req.user } });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const fields = ['name', 'phone'];
  const keys = Object.keys(req.body);
  if (keys.some((key) => !fields.includes(key))) {
    return res.status(400).json({ success: false, message: 'Only name and phone may be updated' });
  }

  const user = await User.findById(customerId(req));
  if (typeof req.body.name === 'string') {
    const name = req.body.name.trim();
    if (!name || name.length > 100) {
      return res.status(400).json({ success: false, message: 'Name must be between 1 and 100 characters' });
    }
    user.name = name;
  }
  if (typeof req.body.phone === 'string') {
    const phone = req.body.phone.trim();
    if (phone.length > 30) {
      return res.status(400).json({ success: false, message: 'Phone must be 30 characters or fewer' });
    }
    user.phone = phone;
  }

  await user.save();
  res.json({ success: true, data: { user } });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
    return res.status(400).json({ success: false, message: 'Current and new passwords are required' });
  }
  if (newPassword.length < 8 || newPassword.length > 128) {
    return res.status(400).json({ success: false, message: 'New password must be between 8 and 128 characters' });
  }

  const user = await User.findById(customerId(req));
  if (!(await user.comparePassword(currentPassword))) {
    return res.status(400).json({ success: false, message: 'Current password is incorrect' });
  }
  user.password = newPassword;
  await user.save();
  res.json({ success: true, message: 'Password updated successfully' });
});

export const listAddresses = asyncHandler(async (req, res) => {
  const addresses = await Address.find({ user: customerId(req) }).sort({ isPrimary: -1, createdAt: -1 });
  res.json({ success: true, data: { addresses: addresses.map(presentAddress) } });
});

export const createAddress = asyncHandler(async (req, res) => {
  const fields = addressFields(req.body);
  const coordinateError = applyOptionalAddressCoordinates(fields, req.body.latitude, req.body.longitude);
  if (coordinateError) return res.status(400).json({ success: false, message: coordinateError });
  const validationError = validateAddress(fields);
  if (validationError) return res.status(400).json({ success: false, message: validationError });

  const isFirstAddress = !(await Address.exists({ user: customerId(req) }));
  const address = await Address.create({
    ...fields,
    user: customerId(req),
    isPrimary: isFirstAddress || req.body.isDefault === true,
  });
  if (address.isPrimary) {
    await Address.updateMany({ user: customerId(req), _id: { $ne: address._id } }, { isPrimary: false });
  }
  res.status(201).json({ success: true, data: { address: presentAddress(address) } });
});

export const updateAddress = asyncHandler(async (req, res) => {
  if (!validObjectId(req.params.id)) return res.status(404).json({ success: false, message: 'Address not found' });
  const address = await Address.findOne({ _id: req.params.id, user: customerId(req) });
  if (!address) return res.status(404).json({ success: false, message: 'Address not found' });

  const allowed = ['fullName', 'phone', 'label', 'addressLine', 'city', 'state', 'postalCode', 'country', 'latitude', 'longitude'];
  if (Object.keys(req.body).some((key) => !allowed.includes(key))) {
    return res.status(400).json({ success: false, message: 'Unsupported address field' });
  }
  const fields = addressFields({
    fullName: req.body.fullName ?? address.fullName,
    phone: req.body.phone ?? address.phone,
    label: req.body.label ?? address.label,
    addressLine: req.body.addressLine ?? address.street,
    city: req.body.city ?? address.city,
    state: req.body.state ?? address.state,
    postalCode: req.body.postalCode ?? address.pincode,
    country: req.body.country ?? address.country,
    latitude: req.body.latitude !== undefined ? req.body.latitude : address.coordinates?.lat,
    longitude: req.body.longitude !== undefined ? req.body.longitude : address.coordinates?.lng,
  });
  const coordinateError = applyOptionalAddressCoordinates(
    fields,
    req.body.latitude !== undefined ? req.body.latitude : address.coordinates?.lat,
    req.body.longitude !== undefined ? req.body.longitude : address.coordinates?.lng
  );
  if (coordinateError) return res.status(400).json({ success: false, message: coordinateError });
  const validationError = validateAddress(fields);
  if (validationError) return res.status(400).json({ success: false, message: validationError });

  Object.assign(address, fields);
  await address.save();
  res.json({ success: true, data: { address: presentAddress(address) } });
});

export const deleteAddress = asyncHandler(async (req, res) => {
  if (!validObjectId(req.params.id)) return res.status(404).json({ success: false, message: 'Address not found' });
  const address = await Address.findOne({ _id: req.params.id, user: customerId(req) });
  if (!address) return res.status(404).json({ success: false, message: 'Address not found' });
  if (await PickupRequest.exists({ address: address._id, status: { $nin: terminalStatuses } })) {
    return res.status(409).json({ success: false, message: 'Address is used by an active pickup and cannot be deleted' });
  }
  await address.deleteOne();
  if (address.isPrimary) {
    const replacement = await Address.findOne({ user: customerId(req) }).sort({ createdAt: 1 });
    if (replacement) {
      replacement.isPrimary = true;
      await replacement.save();
    }
  }
  res.json({ success: true, message: 'Address deleted successfully' });
});

export const setDefaultAddress = asyncHandler(async (req, res) => {
  if (!validObjectId(req.params.id)) return res.status(404).json({ success: false, message: 'Address not found' });
  const address = await Address.findOne({ _id: req.params.id, user: customerId(req) });
  if (!address) return res.status(404).json({ success: false, message: 'Address not found' });
  await Address.updateMany({ user: customerId(req), isPrimary: true }, { isPrimary: false });
  address.isPrimary = true;
  await address.save();
  res.json({ success: true, data: { address: presentAddress(address) } });
});

export const listWasteCategories = asyncHandler(async (req, res) => {
  const categories = await WasteCategory.find({ isActive: true })
    .select('name description unit basePrice minQuantity maxQuantity recyclingInstructions')
    .sort({ name: 1 });
  res.json({ success: true, data: { categories } });
});

const pickupPopulate = [
  { path: 'category', select: 'name description unit basePrice recyclingInstructions' },
  { path: 'collector', select: 'name phone' },
];

export const createPickup = asyncHandler(async (req, res) => {
  const { addressId, categoryId, estimatedWeight, pickupDate, timeSlot, notes = '' } = req.body;
  if (!validObjectId(addressId) || !validObjectId(categoryId)) {
    return res.status(400).json({ success: false, message: 'A valid saved address and waste category are required' });
  }
  const weight = Number(estimatedWeight);
  if (!Number.isFinite(weight) || weight <= 0) {
    return res.status(400).json({ success: false, message: 'Estimated weight must be greater than zero' });
  }
  const requestedDate = typeof pickupDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(pickupDate)
    ? new Date(`${pickupDate}T00:00:00.000Z`)
    : null;
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  if (!requestedDate || Number.isNaN(requestedDate.getTime()) || requestedDate.toISOString().slice(0, 10) !== pickupDate || requestedDate < today) {
    return res.status(400).json({ success: false, message: 'Pickup date must be today or a future date' });
  }
  if (!timeSlots.includes(timeSlot)) {
    return res.status(400).json({ success: false, message: 'Choose a valid preferred time slot' });
  }
  if (typeof notes !== 'string' || notes.length > 1000) {
    return res.status(400).json({ success: false, message: 'Notes must be 1000 characters or fewer' });
  }

  const [address, category] = await Promise.all([
    Address.findOne({ _id: addressId, user: customerId(req) }),
    WasteCategory.findOne({ _id: categoryId, isActive: true }),
  ]);
  if (!address) return res.status(400).json({ success: false, message: 'Choose one of your saved addresses' });
  if (!category) return res.status(400).json({ success: false, message: 'Choose an active waste category' });
  if (weight < category.minQuantity || weight > category.maxQuantity) {
    return res.status(400).json({ success: false, message: `Weight must be between ${category.minQuantity} and ${category.maxQuantity} ${category.unit}` });
  }

  const pickup = await PickupRequest.create({
    customer: customerId(req),
    address: address._id,
    addressSnapshot: {
      fullName: address.fullName,
      phone: address.phone,
      label: address.label,
      addressLine: address.street,
      city: address.city,
      state: address.state,
      postalCode: address.pincode,
      country: address.country,
      ...(inspectCoordinatePair(address.coordinates?.lat, address.coordinates?.lng).available ? {
        latitude: address.coordinates.lat,
        longitude: address.coordinates.lng,
      } : {}),
    },
    category: category._id,
    estimatedWeight: weight,
    estimatedValue: Math.round(weight * category.basePrice * 100) / 100,
    preferredDateTime: requestedDate,
    preferredTimeSlot: timeSlot,
    notes: notes.trim(),
    status: 'PENDING',
    statusHistory: [{ status: 'PENDING', note: 'Pickup request submitted' }],
  });
  const result = await PickupRequest.findOne({ _id: pickup._id, customer: customerId(req) }).populate(pickupPopulate);
  await notifyPickupCreated({ pickupId: pickup._id, customerId: customerId(req) });
  res.status(201).json({ success: true, data: { pickup: result } });
});

export const listMyPickups = asyncHandler(async (req, res) => {
  const { status, from, to } = req.query;
  const filter = { customer: customerId(req) };
  if (status) {
    const statuses = status.split(',').map((value) => value.trim().toUpperCase());
    const validStatuses = ['PENDING', 'MATCHING', 'ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'COLLECTING', 'COMPLETED', 'CANCELLED'];
    if (statuses.some((value) => !validStatuses.includes(value))) {
      return res.status(400).json({ success: false, message: 'Invalid pickup status filter' });
    }
    filter.status = statuses.length === 1 ? statuses[0] : { $in: statuses };
  }
  if ((from && Number.isNaN(Date.parse(from))) || (to && Number.isNaN(Date.parse(to)))) {
    return res.status(400).json({ success: false, message: 'Invalid date filter' });
  }
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = new Date(from);
    if (to) filter.createdAt.$lte = new Date(to);
  }
  const pickups = await PickupRequest.find(filter).populate(pickupPopulate).sort({ createdAt: -1 }).limit(100);
  res.json({ success: true, data: { pickups } });
});

export const getMyPickup = asyncHandler(async (req, res) => {
  if (!validObjectId(req.params.id)) return res.status(404).json({ success: false, message: 'Pickup not found' });
  const pickup = await PickupRequest.findOne({ _id: req.params.id, customer: customerId(req) }).populate(pickupPopulate);
  if (!pickup) return res.status(404).json({ success: false, message: 'Pickup not found' });
  if (!pickup.addressSnapshot?.addressLine) {
    await pickup.populate({ path: 'address', select: 'fullName phone label street city state pincode country coordinates isPrimary' });
  }
  res.json({ success: true, data: { pickup } });
});

export const cancelMyPickup = asyncHandler(async (req, res) => {
  if (!validObjectId(req.params.id)) return res.status(404).json({ success: false, message: 'Pickup not found' });
  const pickup = await PickupRequest.findOneAndUpdate(
    { _id: req.params.id, customer: customerId(req), status: { $in: cancellableStatuses } },
    {
      $set: { status: 'CANCELLED' },
      $push: { statusHistory: { status: 'CANCELLED', note: 'Cancelled by customer', changedAt: new Date() } },
    },
    { new: true }
  ).populate(pickupPopulate);
  if (pickup) {
    await notifyPickupStatusChanged({
      pickupId: pickup._id,
      customerId: customerId(req),
      collectorId: pickup.collector,
      status: 'CANCELLED',
    });
    return res.json({ success: true, data: { pickup } });
  }

  const existingPickup = await PickupRequest.exists({ _id: req.params.id, customer: customerId(req) });
  if (!existingPickup) return res.status(404).json({ success: false, message: 'Pickup not found' });
  return res.status(409).json({ success: false, message: 'This pickup can no longer be cancelled' });
});

export const getDashboard = asyncHandler(async (req, res) => {
  const customer = customerId(req);
  const [pickups, totalPickups, completedPickups, activePickupCount] = await Promise.all([
    PickupRequest.find({ customer }).populate(pickupPopulate).sort({ createdAt: -1 }).limit(6),
    PickupRequest.countDocuments({ customer }),
    PickupRequest.find({ customer, status: 'COMPLETED' }).select('actualWeight estimatedWeight finalValue'),
    PickupRequest.countDocuments({ customer, status: { $nin: terminalStatuses } }),
  ]);
  const completedWeight = completedPickups.reduce((sum, pickup) => sum + (pickup.actualWeight ?? pickup.estimatedWeight ?? 0), 0);
  const totalCredits = completedPickups.reduce((sum, pickup) => sum + (pickup.finalValue ?? 0), 0);
  const [activePickup] = await PickupRequest.find({ customer, status: { $nin: terminalStatuses } })
    .populate(pickupPopulate)
    .sort({ createdAt: -1 })
    .limit(1);

  res.json({
    success: true,
    data: {
      summary: {
        totalPickups,
        completedPickups: completedPickups.length,
        totalRecyclableWeight: Math.round(completedWeight * 100) / 100,
        totalCredits: Math.round(totalCredits * 100) / 100,
        estimatedDiversionWeight: Math.round(completedWeight * 100) / 100,
        activePickupCount,
      },
      customerName: req.user.name,
      activePickup: activePickup || null,
      recentPickups: pickups,
    },
  });
});
