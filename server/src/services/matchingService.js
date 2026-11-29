import mongoose from 'mongoose';
import Address from '../models/Address.js';
import Collector from '../models/Collector.js';
import PickupRequest from '../models/PickupRequest.js';
import Rating from '../models/Rating.js';
import WasteCategory from '../models/WasteCategory.js';
import { MATCHING_CONFIG } from '../config/matching.js';
import { calculateDistanceKm } from './geoService.js';
import { inspectCoordinatePair, validateServiceRadiusKm } from '../utils/locationValidation.js';

const activeStatuses = ['ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'COLLECTING'];
const dayInMs = 24 * 60 * 60 * 1000;

const normalizeArea = (value) => (value || '')
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

const includesArea = (text, area) => ` ${text} `.includes(` ${area} `);

const matchServiceArea = (serviceArea, city, state) => {
  const area = normalizeArea(serviceArea);
  const normalizedCity = normalizeArea(city);
  const normalizedState = normalizeArea(state);
  if (!area || (!normalizedCity && !normalizedState)) return null;

  if (normalizedCity && (area === normalizedCity || includesArea(area, normalizedCity) || includesArea(normalizedCity, area))) {
    return { score: area === normalizedCity ? 100 : 90, match: `city (${city})` };
  }
  if (normalizedState && (area === normalizedState || includesArea(area, normalizedState) || includesArea(normalizedState, area))) {
    return { score: area === normalizedState ? 70 : 60, match: `state (${state})` };
  }
  return null;
};

const sameDate = (first, second) => first && second &&
  new Date(first).toISOString().slice(0, 10) === new Date(second).toISOString().slice(0, 10);

const rounded = (value) => Math.round(value * 100) / 100;

const fairnessScoreFor = (lastAssignedAt, now) => {
  if (!lastAssignedAt) return 100;
  const elapsedDays = Math.max(0, (now.getTime() - new Date(lastAssignedAt).getTime()) / dayInMs);
  return Math.min(100, (elapsedDays / MATCHING_CONFIG.fairnessWindowDays) * 100);
};

const makeBreakdown = (componentScores, distanceApplied) => {
  const appliedWeights = Object.entries(MATCHING_CONFIG.weights)
    .filter(([key]) => key !== 'distance' || distanceApplied)
    .reduce((total, [, weight]) => total + weight, 0);
  const breakdown = Object.fromEntries(Object.entries(MATCHING_CONFIG.weights).map(([key, weight]) => {
    const applied = key !== 'distance' || distanceApplied;
    return [key, {
      score: applied ? rounded(componentScores[key]) : null,
      weight,
      points: applied ? rounded((componentScores[key] * weight) / appliedWeights) : 0,
      applied,
    }];
  }));
  const score = rounded(Object.values(breakdown).reduce((total, component) => total + component.points, 0));
  const lastAppliedKey = Object.keys(breakdown).filter((key) => breakdown[key].applied).at(-1);
  const pointsTotal = rounded(Object.values(breakdown).reduce((total, component) => total + component.points, 0));
  breakdown[lastAppliedKey].points = rounded(breakdown[lastAppliedKey].points + score - pointsTotal);
  return { breakdown, score };
};

const compareCandidates = (first, second) => {
  if (second.score !== first.score) return second.score - first.score;
  if (first.activeWorkload !== second.activeWorkload) return first.activeWorkload - second.activeWorkload;
  if (!first.lastAssignedAt && second.lastAssignedAt) return -1;
  if (first.lastAssignedAt && !second.lastAssignedAt) return 1;
  if (first.lastAssignedAt && second.lastAssignedAt) {
    const assignmentOrder = new Date(first.lastAssignedAt) - new Date(second.lastAssignedAt);
    if (assignmentOrder) return assignmentOrder;
  }
  return first.collectorId.localeCompare(second.collectorId);
};

const noCandidates = (pickup, reason) => ({
  pickup,
  candidates: [],
  message: reason,
  scoringWeights: MATCHING_CONFIG.weights,
  matchingBasis: 'Valid coordinates use straight-line Haversine distance; otherwise service-area text compatibility is used.',
});

export const rankCollectorsForPickup = async (pickupId, { now = new Date() } = {}) => {
  if (!mongoose.isValidObjectId(pickupId)) {
    return { error: { status: 400, message: 'Pickup ID is invalid' } };
  }

  const pickup = await PickupRequest.findById(pickupId)
    .select('_id status collector category address addressSnapshot preferredDateTime preferredTimeSlot')
    .lean();
  if (!pickup) return { error: { status: 404, message: 'Pickup not found' } };
  if (pickup.status !== 'PENDING' || pickup.collector) {
    return { error: { status: 409, message: 'Matching candidates are available only for unassigned pending pickups' } };
  }

  const [category, collectors] = await Promise.all([
    WasteCategory.findOne({ _id: pickup.category, isActive: true }).select('name unit').lean(),
    Collector.find({ verificationStatus: 'APPROVED', availability: true })
      .populate({ path: 'user', match: { role: 'COLLECTOR', status: 'ACTIVE' }, select: 'name' })
      .lean(),
  ]);
  if (!category) return { result: noCandidates(null, 'Pickup category is unavailable') };

  let location = pickup.addressSnapshot;
  if (!location || (!location.city && !location.state && !location.addressLine)) {
    const address = await Address.findById(pickup.address).select('city state coordinates').lean();
    location = address ? {
      city: address.city,
      state: address.state,
      latitude: address.coordinates?.lat,
      longitude: address.coordinates?.lng,
    } : null;
  }
  const pickupCoordinates = inspectCoordinatePair(location?.latitude, location?.longitude);
  const pickupHasCoordinates = pickupCoordinates.valid && pickupCoordinates.available;
  const pickupSummary = {
    _id: pickup._id,
    displayId: pickup._id.toString().slice(-8).toUpperCase(),
    status: pickup.status,
    category: { name: category.name, unit: category.unit },
    pickupArea: { city: location?.city || '', state: location?.state || '' },
    pickupLocation: {
      latitude: pickupHasCoordinates ? pickupCoordinates.coordinates.latitude : null,
      longitude: pickupHasCoordinates ? pickupCoordinates.coordinates.longitude : null,
      available: pickupHasCoordinates,
    },
    preferredDateTime: pickup.preferredDateTime,
    preferredTimeSlot: pickup.preferredTimeSlot,
  };
  if (!pickupHasCoordinates && (!location?.city || !location?.state)) {
    return { result: noCandidates(pickupSummary, 'Pickup has no usable coordinates or saved city/state for service-area matching') };
  }

  const usableCollectors = collectors.filter((collector) => collector.user);
  if (!usableCollectors.length) {
    return { result: noCandidates(pickupSummary, 'No approved, available collectors are registered') };
  }

  const collectorIds = usableCollectors.map((collector) => collector.user._id);
  const [activePickups, assignmentStats, ratingStats] = await Promise.all([
    PickupRequest.find({ collector: { $in: collectorIds }, status: { $in: activeStatuses } })
      .select('collector status preferredDateTime preferredTimeSlot')
      .lean(),
    PickupRequest.aggregate([
      { $match: { collector: { $in: collectorIds }, assignedAt: { $ne: null } } },
      { $group: { _id: '$collector', lastAssignedAt: { $max: '$assignedAt' } } },
    ]),
    Rating.aggregate([
      { $match: { collector: { $in: collectorIds } } },
      { $group: { _id: '$collector', averageRating: { $avg: '$stars' }, ratingCount: { $sum: 1 } } },
    ]),
  ]);

  const activeByCollector = new Map();
  for (const activePickup of activePickups) {
    const key = activePickup.collector.toString();
    const items = activeByCollector.get(key) || [];
    items.push(activePickup);
    activeByCollector.set(key, items);
  }
  const lastAssignmentByCollector = new Map(assignmentStats.map((item) => [item._id.toString(), item.lastAssignedAt]));
  const ratingByCollector = new Map(ratingStats.map((item) => [item._id.toString(), item]));

  const candidates = [];
  for (const collector of usableCollectors) {
    const collectorId = collector.user._id.toString();
    const acceptedMaterials = collector.acceptedMaterials || [];
    const acceptsCategory = acceptedMaterials.length === 0 || acceptedMaterials.some(
      (material) => normalizeArea(material) === normalizeArea(category.name)
    );
    if (!acceptsCategory) continue;

    const fallbackArea = collector.serviceArea || [collector.currentLocation?.city, collector.currentLocation?.state].filter(Boolean).join(', ');
    const areaMatch = matchServiceArea(fallbackArea, location?.city, location?.state);
    const collectorCoordinates = inspectCoordinatePair(collector.currentLocation?.lat, collector.currentLocation?.lng);
    const radius = validateServiceRadiusKm(collector.radiusKm);
    const geographicDataAvailable = pickupHasCoordinates && collectorCoordinates.valid &&
      collectorCoordinates.available && radius.valid;
    let distanceKm = null;
    let distanceScore = null;
    if (geographicDataAvailable) {
      distanceKm = calculateDistanceKm(
        pickupCoordinates.coordinates.latitude,
        pickupCoordinates.coordinates.longitude,
        collectorCoordinates.coordinates.latitude,
        collectorCoordinates.coordinates.longitude
      );
      if (distanceKm > radius.value) continue;
      distanceScore = Math.max(0, (1 - (distanceKm / radius.value)) * 100);
    } else if (!areaMatch) {
      continue;
    }

    const active = activeByCollector.get(collectorId) || [];
    const activeWorkload = active.length;
    if (activeWorkload >= MATCHING_CONFIG.maxActivePickups) continue;
    const hasTimeConflict = active.some((activePickup) =>
      sameDate(activePickup.preferredDateTime, pickup.preferredDateTime) &&
      activePickup.preferredTimeSlot === pickup.preferredTimeSlot
    );
    if (hasTimeConflict) continue;

    const lastAssignedAt = lastAssignmentByCollector.get(collectorId) || null;
    const rating = ratingByCollector.get(collectorId);
    const ratingScore = rating
      ? Math.max(0, Math.min(100, (rating.averageRating / 5) * 100))
      : MATCHING_CONFIG.unratedCollectorScore;
    const workloadScore = Math.max(
      0,
      ((MATCHING_CONFIG.maxActivePickups - activeWorkload) / MATCHING_CONFIG.maxActivePickups) * 100
    );
    const fairnessScore = fairnessScoreFor(lastAssignedAt, now);
    const componentScores = {
      distance: distanceScore,
      serviceArea: areaMatch?.score ?? 0,
      availability: 100,
      acceptedMaterial: 100,
      activeWorkload: workloadScore,
      rating: ratingScore,
      fairness: fairnessScore,
    };
    const { breakdown, score } = makeBreakdown(componentScores, geographicDataAvailable);
    const reasons = [
      'Approved and available',
      acceptedMaterials.length ? `Accepts ${category.name}` : 'No category restriction; accepts all active categories',
      ...(geographicDataAvailable
        ? [`${distanceKm.toFixed(1)} km from pickup`, `Within ${radius.value} km service radius`, ...(areaMatch ? [`Service area match: ${areaMatch.match}`] : [])]
        : ['Location unavailable — service-area matching used', `Service area match: ${areaMatch.match}`]),
      `Active workload: ${activeWorkload}/${MATCHING_CONFIG.maxActivePickups}`,
      rating ? `Rating ${rating.averageRating.toFixed(1)}/5 from ${rating.ratingCount} review(s)` : 'No ratings yet; neutral rating score applied',
      lastAssignedAt ? `Last assigned ${new Date(lastAssignedAt).toISOString()}` : 'No prior assignments; fairness priority applied',
    ];

    candidates.push({
      collectorId,
      collectorName: collector.user.name,
      name: collector.user.name,
      serviceArea: collector.serviceArea,
      acceptedMaterials,
      availability: 'AVAILABLE',
      distanceKm,
      serviceRadiusKm: radius.valid ? radius.value : collector.radiusKm,
      locationAvailable: geographicDataAvailable,
      locationMethod: geographicDataAvailable ? 'GEOGRAPHIC' : 'SERVICE_AREA',
      collectorLocation: geographicDataAvailable ? collectorCoordinates.coordinates : null,
      averageRating: rating ? rounded(rating.averageRating) : null,
      ratingCount: rating?.ratingCount || 0,
      activeWorkload,
      lastAssignedAt,
      score,
      scoreBreakdown: breakdown,
      reasons,
    });
  }

  candidates.sort(compareCandidates);
  return {
    result: {
      pickup: pickupSummary,
      candidates,
      message: candidates.length ? undefined : 'No eligible collectors match this pickup right now',
      scoringWeights: MATCHING_CONFIG.weights,
      matchingBasis: 'Valid coordinates use straight-line Haversine distance with collector radius; missing coordinates use service-area text compatibility.',
    },
  };
};
