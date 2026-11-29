import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import Address from '../src/models/Address.js';
import Collector from '../src/models/Collector.js';
import PickupRequest from '../src/models/PickupRequest.js';
import Rating from '../src/models/Rating.js';
import User from '../src/models/User.js';
import WasteCategory from '../src/models/WasteCategory.js';
import { calculateDistanceKm } from '../src/services/geoService.js';

const baseUrl = process.env.API_URL || 'http://127.0.0.1:5000/api';
const testUsers = [];

const request = async (path, { method = 'GET', body, token } = {}) => {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
};

const pickupPoint = { latitude: 17.6868, longitude: 83.2185 };
const serviceArea = 'Visakhapatnam';
const pickupDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

const createAddressBody = (label, city = serviceArea, point = null) => ({
  fullName: 'Phase 6 Customer',
  phone: '+919876543210',
  label,
  addressLine: `1 ${label} Road`,
  city,
  state: 'Andhra Pradesh',
  postalCode: '530001',
  ...(point ? { latitude: point.latitude, longitude: point.longitude } : {}),
});

test('geographic matching validates locations, enforces radius, and preserves fallback/security', async () => {
  assert.equal(await connectDB(), true, 'MongoDB must be available for this integration test');
  const suffix = randomUUID();

  const register = async (role, label) => {
    const result = await request('/auth/register', {
      method: 'POST',
      body: {
        name: `Phase 6 ${label}`,
        email: `phase6-${label.toLowerCase().replaceAll(' ', '-')}-${suffix}@example.com`,
        password: 'Phase6Pass123',
        role,
      },
    });
    assert.equal(result.status, 201, `register ${role}`);
    testUsers.push(result.data.data.user._id);
    return result.data.data;
  };

  try {
    const categories = await WasteCategory.find({ isActive: true }).sort({ name: 1 });
    assert.ok(categories.length > 0);
    const category = categories[0];
    const customer = await register('CUSTOMER', 'Customer');
    const otherCustomer = await register('CUSTOMER', 'Other Customer');
    const admin = await User.create({
      name: 'Phase 6 Admin', email: `phase6-admin-${suffix}@example.com`,
      password: 'Phase6AdminPass123', role: 'ADMIN',
    });
    testUsers.push(admin._id);
    const adminLogin = await request('/auth/login', {
      method: 'POST', body: { email: admin.email, password: 'Phase6AdminPass123' },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.data.data.token;

    const addressCreated = await request('/customer/addresses', {
      method: 'POST', token: customer.token, body: createAddressBody('Geo pickup', serviceArea, pickupPoint),
    });
    assert.equal(addressCreated.status, 201);
    assert.equal(addressCreated.data.data.address.locationAvailable, true);
    const addressId = addressCreated.data.data.address._id;
    const invalidLatitude = await request('/customer/addresses', {
      method: 'POST', token: customer.token, body: { ...createAddressBody('Invalid latitude'), latitude: 91, longitude: 83 },
    });
    assert.equal(invalidLatitude.status, 400);
    const partialCoordinates = await request('/customer/addresses', {
      method: 'POST', token: customer.token, body: { ...createAddressBody('Partial'), latitude: 17.7 },
    });
    assert.equal(partialCoordinates.status, 400);
    const originAddress = await request('/customer/addresses', {
      method: 'POST', token: customer.token, body: { ...createAddressBody('Origin'), latitude: 0, longitude: 0 },
    });
    assert.equal(originAddress.status, 201);
    assert.equal(originAddress.data.data.address.locationAvailable, false);
    assert.equal(originAddress.data.data.address.latitude, null);

    const foreignAddressUpdate = await request(`/customer/addresses/${addressId}`, {
      method: 'PATCH', token: otherCustomer.token, body: { latitude: 17.7, longitude: 83.3 },
    });
    assert.equal(foreignAddressUpdate.status, 404);
    const addressAfterForeignUpdate = await Address.findById(addressId).lean();
    assert.equal(addressAfterForeignUpdate.coordinates.lat, pickupPoint.latitude);

    const customerPickup = await request('/customer/pickups', {
      method: 'POST', token: customer.token,
      body: {
        addressId, categoryId: category._id, estimatedWeight: Math.max(category.minQuantity, 1),
        pickupDate, timeSlot: 'AFTERNOON', notes: 'Geographic test pickup',
      },
    });
    assert.equal(customerPickup.status, 201);
    const pickupId = customerPickup.data.data.pickup._id;
    assert.equal(customerPickup.data.data.pickup.addressSnapshot.latitude, pickupPoint.latitude);
    assert.equal(customerPickup.data.data.pickup.addressSnapshot.longitude, pickupPoint.longitude);

    const makeCollector = async (label, {
      coordinates = null,
      area = serviceArea,
      radius = 10,
      verificationStatus = 'APPROVED',
      availability = true,
      acceptedMaterials = [category.name],
    } = {}) => {
      const registered = await register('COLLECTOR', label);
      await Collector.updateOne({ user: registered.user._id }, {
        $set: {
          verificationStatus,
          availability,
          acceptedMaterials,
          serviceArea: area,
          radiusKm: radius,
          currentLocation: {
            ...(coordinates ? { lat: coordinates.latitude, lng: coordinates.longitude } : {}),
            city: serviceArea,
            state: 'Andhra Pradesh',
          },
        },
      });
      return registered;
    };

    const pending = await makeCollector('Pending', { verificationStatus: 'PENDING', coordinates: { latitude: 17.687, longitude: 83.219 } });
    const unavailable = await makeCollector('Unavailable', { availability: false, coordinates: { latitude: 17.687, longitude: 83.219 } });
    const wrongMaterial = await makeCollector('Wrong Material', { acceptedMaterials: [categories.at(-1).name], coordinates: { latitude: 17.687, longitude: 83.219 } });
    const outside = await makeCollector('Outside Radius', { coordinates: { latitude: 17.84, longitude: 83.3 } });
    const closest = await makeCollector('Closest', { coordinates: { latitude: 17.6878, longitude: 83.2185 } });
    const farther = await makeCollector('Farther', { coordinates: { latitude: 17.71, longitude: 83.3 } });
    const fallback = await makeCollector('No Coordinates', { area: serviceArea });
    const areaMismatchButClose = await makeCollector('GPS Area Override', { area: 'Mumbai', coordinates: { latitude: 17.688, longitude: 83.219 } });
    const ratingWinner = await makeCollector('Rating Winner', { coordinates: { latitude: 17.70, longitude: 83.24 } });
    const ratingLoser = await makeCollector('Rating Loser', { coordinates: { latitude: 17.70, longitude: 83.24 } });
    const workloadCollector = await makeCollector('Workload Collector', { coordinates: { latitude: 17.70, longitude: 83.24 } });
    const fairnessCollector = await makeCollector('Fairness Collector', { coordinates: { latitude: 17.70, longitude: 83.24 } });

    const oldDate = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000);
    const addCompletedRecord = async (collector, assignedAt) => PickupRequest.create({
      customer: customer.user._id,
      collector: collector.user._id,
      category: category._id,
      address: addressId,
      addressSnapshot: { city: serviceArea, state: 'Andhra Pradesh', latitude: pickupPoint.latitude, longitude: pickupPoint.longitude },
      estimatedWeight: 1,
      actualWeight: 1,
      estimatedValue: category.basePrice,
      finalValue: category.basePrice,
      status: 'COMPLETED',
      assignedAt,
      completedAt: assignedAt,
      preferredDateTime: new Date(`${pickupDate}T00:00:00.000Z`),
      preferredTimeSlot: 'MORNING',
      statusHistory: [{ status: 'COMPLETED', note: 'Geographic fixture', changedAt: assignedAt }],
    });
    const ratedPickup = await addCompletedRecord(ratingWinner, oldDate);
    await Rating.create({ pickup: ratedPickup._id, customer: customer.user._id, collector: ratingWinner.user._id, stars: 5 });
    const lowRatedPickup = await addCompletedRecord(ratingLoser, oldDate);
    await Rating.create({ pickup: lowRatedPickup._id, customer: customer.user._id, collector: ratingLoser.user._id, stars: 1 });
    const fairnessPickup = await addCompletedRecord(fairnessCollector, new Date(Date.now() - 1 * 24 * 60 * 60 * 1000));
    await Rating.create({ pickup: fairnessPickup._id, customer: customer.user._id, collector: fairnessCollector.user._id, stars: 3 });
    await PickupRequest.create({
      customer: customer.user._id,
      collector: workloadCollector.user._id,
      category: category._id,
      address: addressId,
      addressSnapshot: { city: serviceArea, state: 'Andhra Pradesh' },
      estimatedWeight: 1,
      estimatedValue: category.basePrice,
      status: 'ACCEPTED',
      assignedAt: oldDate,
      preferredDateTime: new Date(`${pickupDate}T00:00:00.000Z`),
      preferredTimeSlot: 'MORNING',
    });

    const collectorAddress = await Collector.findOne({ user: fallback.user._id }).lean();
    assert.equal(collectorAddress.currentLocation?.lat, undefined);
    const unverifiedLocationUpdate = await request('/collector/location', {
      method: 'PATCH', token: pending.token,
      body: { latitude: 17.687, longitude: 83.219, serviceRadiusKm: 10 },
    });
    assert.equal(unverifiedLocationUpdate.status, 403);
    const profileBefore = await request('/collector/profile', { token: fallback.token });
    assert.equal(profileBefore.data.data.collector.location.available, false);
    assert.equal(profileBefore.data.data.collector.location.status, 'Location unavailable');
    const invalidRadius = await request('/collector/location', {
      method: 'PATCH', token: closest.token,
      body: { latitude: 17.6878, longitude: 83.2185, serviceRadiusKm: 0 },
    });
    assert.equal(invalidRadius.status, 400);
    const invalidCollectorLongitude = await request('/collector/location', {
      method: 'PATCH', token: closest.token,
      body: { latitude: 17.6878, longitude: 181, serviceRadiusKm: 10 },
    });
    assert.equal(invalidCollectorLongitude.status, 400);
    const clearToOrigin = await request('/collector/location', {
      method: 'PATCH', token: closest.token,
      body: { latitude: 0, longitude: 0, serviceRadiusKm: 10 },
    });
    assert.equal(clearToOrigin.status, 200);
    assert.equal(clearToOrigin.data.data.location.available, false);
    const restoreLocation = await request('/collector/location', {
      method: 'PATCH', token: closest.token,
      body: { latitude: 17.6878, longitude: 83.2185, serviceRadiusKm: 10 },
    });
    assert.equal(restoreLocation.status, 200);
    const profileWithLocation = await request('/collector/profile', { token: closest.token });
    assert.equal(profileWithLocation.data.data.collector.location.available, true);
    assert.equal(profileWithLocation.data.data.collector.serviceRadiusKm, 10);

    const crossCollectorLocation = await request(`/collector/location/${closest.user._id}`, {
      method: 'PATCH', token: farther.token,
      body: { latitude: 17.687, longitude: 83.218, serviceRadiusKm: 20 },
    });
    assert.equal(crossCollectorLocation.status, 404);
    const closestRecordAfterCrossWrite = await Collector.findOne({ user: closest.user._id }).lean();
    assert.equal(closestRecordAfterCrossWrite.currentLocation.lat, 17.6878);

    const matchingPath = `/matching/pickups/${pickupId}/candidates`;
    const ranked = await request(matchingPath, { token: adminToken });
    assert.equal(ranked.status, 200);
    const candidates = ranked.data.data.candidates;
    const byUser = (registered) => candidates.find((candidate) => candidate.collectorId === registered.user._id);
    const ids = new Set(candidates.map((candidate) => candidate.collectorId));
    assert.equal(ids.has(pending.user._id), false);
    assert.equal(ids.has(unavailable.user._id), false);
    assert.equal(ids.has(wrongMaterial.user._id), false);
    assert.equal(ids.has(outside.user._id), false);
    assert.equal(ids.has(closest.user._id), true);
    assert.equal(ids.has(farther.user._id), true);
    assert.equal(ids.has(fallback.user._id), true);
    assert.equal(ids.has(areaMismatchButClose.user._id), true, 'Valid GPS radius match supersedes text area mismatch');

    const closestCandidate = byUser(closest);
    const fartherCandidate = byUser(farther);
    const fallbackCandidate = byUser(fallback);
    assert.ok(closestCandidate.distanceKm < fartherCandidate.distanceKm);
    assert.ok(closestCandidate.score > fartherCandidate.score, 'Closer geographic candidates score higher');
    assert.equal(closestCandidate.locationAvailable, true);
    assert.equal(closestCandidate.locationMethod, 'GEOGRAPHIC');
    assert.equal(closestCandidate.serviceRadiusKm, 10);
    assert.ok(closestCandidate.distanceKm <= closestCandidate.serviceRadiusKm);
    assert.ok(outside.user._id);
    assert.equal(fallbackCandidate.distanceKm, null);
    assert.equal(fallbackCandidate.locationAvailable, false);
    assert.equal(fallbackCandidate.locationMethod, 'SERVICE_AREA');
    assert.ok(fallbackCandidate.reasons.includes('Location unavailable — service-area matching used'));

    const ratingWinnerCandidate = byUser(ratingWinner);
    const ratingLoserCandidate = byUser(ratingLoser);
    const workloadCandidate = byUser(workloadCollector);
    const fairnessCandidate = byUser(fairnessCollector);
    assert.ok(ratingWinnerCandidate.score > ratingLoserCandidate.score, 'Ratings continue to affect geographic scores');
    assert.ok(ratingWinnerCandidate.score > workloadCandidate.score, 'Active workload continues to affect geographic scores');
    assert.ok(ratingWinnerCandidate.score > fairnessCandidate.score, 'Fairness continues to affect geographic scores');
    for (const candidate of candidates) {
      assert.ok(candidate.score >= 0 && candidate.score <= 100);
      const pointTotal = Object.values(candidate.scoreBreakdown).reduce((total, item) => total + item.points, 0);
      assert.ok(Math.abs(pointTotal - candidate.score) < 0.011, `Breakdown ${pointTotal} should sum to score ${candidate.score}`);
    }
    assert.ok(closestCandidate.reasons.some((reason) => reason.includes('km from pickup')));
    assert.ok(closestCandidate.reasons.includes('Within 10 km service radius'));
    assert.equal(Object.hasOwn(closestCandidate, 'customer'), false);
    assert.equal(Object.hasOwn(closestCandidate, 'email'), false);

    const recommendation = await request(`/matching/pickups/${pickupId}/recommendation`, { token: adminToken });
    assert.equal(recommendation.status, 200);
    assert.ok(ids.has(recommendation.data.data.recommendation.collectorId));

    const unauthenticatedMatching = await request(matchingPath);
    assert.equal(unauthenticatedMatching.status, 401);
    const customerMatching = await request(matchingPath, { token: customer.token });
    assert.equal(customerMatching.status, 403);
    const collectorMatching = await request(matchingPath, { token: closest.token });
    assert.equal(collectorMatching.status, 403);
    const anonymousCollectorMatching = await request('/matching/pickups/abc/candidates', { token: closest.token });
    assert.equal(anonymousCollectorMatching.status, 403);

    const missingLocationAddress = await request('/customer/addresses', {
      method: 'POST', token: customer.token, body: createAddressBody('No coordinates'),
    });
    assert.equal(missingLocationAddress.status, 201);
    assert.equal(missingLocationAddress.data.data.address.locationAvailable, false);
    const fallbackPickup = await request('/customer/pickups', {
      method: 'POST', token: customer.token,
      body: {
        addressId: missingLocationAddress.data.data.address._id,
        categoryId: category._id,
        estimatedWeight: Math.max(category.minQuantity, 1),
        pickupDate,
        timeSlot: 'EVENING',
      },
    });
    assert.equal(fallbackPickup.status, 201, 'Customer pickup creation works without GPS coordinates');
    const fallbackRanking = await request(`/matching/pickups/${fallbackPickup.data.data.pickup._id}/candidates`, { token: adminToken });
    assert.equal(fallbackRanking.status, 200);
    assert.ok(fallbackRanking.data.data.candidates.length > 0);
    assert.ok(fallbackRanking.data.data.candidates.every((candidate) => candidate.locationMethod === 'SERVICE_AREA'));

    const remoteAddress = await request('/customer/addresses', {
      method: 'POST', token: customer.token, body: createAddressBody('Remote', 'Atlantis', null),
    });
    assert.equal(remoteAddress.status, 201);
    const noEligiblePickup = await request('/customer/pickups', {
      method: 'POST', token: customer.token,
      body: {
        addressId: remoteAddress.data.data.address._id,
        categoryId: category._id,
        estimatedWeight: Math.max(category.minQuantity, 1),
        pickupDate,
        timeSlot: 'MORNING',
      },
    });
    assert.equal(noEligiblePickup.status, 201);
    const noRecommendation = await request(`/matching/pickups/${noEligiblePickup.data.data.pickup._id}/recommendation`, { token: adminToken });
    assert.equal(noRecommendation.status, 200);
    assert.equal(noRecommendation.data.data.recommendation, null);
    assert.match(noRecommendation.data.data.message, /no eligible collectors/i);

    const acceptRace = await Promise.all([
      request(`/collector/pickups/${pickupId}/accept`, { method: 'POST', token: closest.token, body: {} }),
      request(`/collector/pickups/${pickupId}/accept`, { method: 'POST', token: farther.token, body: {} }),
    ]);
    assert.deepEqual(acceptRace.map((result) => result.status).sort(), [200, 409]);
  } finally {
    if (testUsers.length) {
      await Rating.deleteMany({ $or: [{ collector: { $in: testUsers } }, { customer: { $in: testUsers } }] });
      await PickupRequest.deleteMany({ $or: [{ customer: { $in: testUsers } }, { collector: { $in: testUsers } }] });
      await Address.deleteMany({ user: { $in: testUsers } });
      await Collector.deleteMany({ user: { $in: testUsers } });
      await User.deleteMany({ _id: { $in: testUsers } });
    }
    await mongoose.disconnect();
  }
});

after(async () => {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
});
