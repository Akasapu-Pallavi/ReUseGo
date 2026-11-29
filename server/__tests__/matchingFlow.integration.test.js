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

const dayFromNow = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

test('matching ranks eligible collectors transparently and preserves atomic acceptance', async () => {
  assert.equal(await connectDB(), true, 'MongoDB must be available for this integration test');
  const suffix = randomUUID();

  const register = async (role, label) => {
    const result = await request('/auth/register', {
      method: 'POST',
      body: {
        name: `Phase 5 ${label}`,
        email: `phase5-${label.toLowerCase().replaceAll(' ', '-')}-${suffix}@example.com`,
        password: 'Phase5Pass123',
        role,
      },
    });
    assert.equal(result.status, 201, `register ${role}`);
    testUsers.push(result.data.data.user._id);
    return result.data.data;
  };

  try {
    const categories = await WasteCategory.find({ isActive: true }).sort({ name: 1 });
    assert.ok(categories.length > 1, 'Seed at least two active categories');
    const targetCategory = categories[0];
    const otherCategory = categories.find((category) => category._id.toString() !== targetCategory._id.toString());
    const customer = await register('CUSTOMER', 'customer');
    const adminUser = await User.create({
      name: 'Phase 5 Matching Admin',
      email: `phase5-admin-${suffix}@example.com`,
      password: 'Phase5AdminPass123',
      role: 'ADMIN',
    });
    testUsers.push(adminUser._id);
    const adminLogin = await request('/auth/login', {
      method: 'POST', body: { email: adminUser.email, password: 'Phase5AdminPass123' },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.data.data.token;

    const addressResult = await request('/customer/addresses', {
      method: 'POST', token: customer.token,
      body: {
        fullName: 'Matching Test Customer', phone: '+919876543210', label: 'Home',
        addressLine: '10 Matching Road', city: 'Pune', state: 'Maharashtra', postalCode: '411001',
      },
    });
    assert.equal(addressResult.status, 201);
    const addressId = addressResult.data.data.address._id;

    const pickupDate = dayFromNow(3);
    const pickupBody = {
      addressId,
      categoryId: targetCategory._id.toString(),
      estimatedWeight: Math.max(targetCategory.minQuantity, 1),
      pickupDate,
      timeSlot: 'AFTERNOON',
      notes: 'Matching integration fixture',
    };
    const pickupCreated = await request('/customer/pickups', {
      method: 'POST', token: customer.token, body: pickupBody,
    });
    assert.equal(pickupCreated.status, 201);
    const pickupId = pickupCreated.data.data.pickup._id;
    assert.equal(pickupCreated.data.data.pickup.status, 'PENDING');

    const makeCollector = async (label, profile = {}) => {
      const registered = await register('COLLECTOR', label);
      const defaults = {
        verificationStatus: 'APPROVED',
        availability: true,
        serviceArea: 'Pune',
        acceptedMaterials: [targetCategory.name],
      };
      await Collector.updateOne({ user: registered.user._id }, { $set: { ...defaults, ...profile } });
      return registered;
    };

    const unverified = await makeCollector('unverified', { verificationStatus: 'PENDING' });
    const unavailable = await makeCollector('unavailable', { availability: false });
    const wrongMaterial = await makeCollector('wrong-material', { acceptedMaterials: [otherCategory.name] });
    const wrongArea = await makeCollector('wrong-area', { serviceArea: 'Mumbai' });
    const timeConflict = await makeCollector('time-conflict');
    const highRating = await makeCollector('high-rating');
    const lowRating = await makeCollector('low-rating');
    const higherWorkload = await makeCollector('higher-workload');
    const recentAssignment = await makeCollector('recent-assignment');
    const unrated = await makeCollector('unrated', { serviceArea: 'Central Pune' });

    const sharedOldAssignment = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000);
    const createAssignedRecord = async (collector, {
      status = 'COMPLETED', assignedAt = sharedOldAssignment,
      preferredDateTime = new Date(`${pickupDate}T00:00:00.000Z`), preferredTimeSlot = 'MORNING',
    } = {}) => PickupRequest.create({
      customer: customer.user._id,
      collector: collector.user._id,
      category: targetCategory._id,
      address: addressId,
      addressSnapshot: { city: 'Pune', state: 'Maharashtra', label: 'Home' },
      estimatedWeight: 1,
      actualWeight: status === 'COMPLETED' ? 1 : null,
      estimatedValue: targetCategory.basePrice,
      finalValue: status === 'COMPLETED' ? targetCategory.basePrice : 0,
      status,
      assignedAt,
      completedAt: status === 'COMPLETED' ? new Date(assignedAt.getTime() + 60 * 60 * 1000) : null,
      preferredDateTime,
      preferredTimeSlot,
      statusHistory: [{ status, note: 'Matching test fixture', changedAt: assignedAt }],
    });

    const highRatingRecord = await createAssignedRecord(highRating);
    await createAssignedRecord(lowRating);
    await Rating.create({ pickup: highRatingRecord._id, customer: customer.user._id, collector: highRating.user._id, stars: 5 });
    const lowRatingRecord = await PickupRequest.findOne({ collector: lowRating.user._id, status: 'COMPLETED' });
    await Rating.create({ pickup: lowRatingRecord._id, customer: customer.user._id, collector: lowRating.user._id, stars: 2 });

    const workloadHistory = await createAssignedRecord(higherWorkload);
    await Rating.create({ pickup: workloadHistory._id, customer: customer.user._id, collector: higherWorkload.user._id, stars: 5 });
    await createAssignedRecord(higherWorkload, {
      status: 'ACCEPTED',
      assignedAt: sharedOldAssignment,
      preferredDateTime: new Date(`${pickupDate}T00:00:00.000Z`),
      preferredTimeSlot: 'MORNING',
    });

    const recentRecord = await createAssignedRecord(recentAssignment, {
      assignedAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
    });
    await Rating.create({ pickup: recentRecord._id, customer: customer.user._id, collector: recentAssignment.user._id, stars: 5 });

    await createAssignedRecord(timeConflict, {
      status: 'ACCEPTED',
      assignedAt: new Date(),
      preferredDateTime: new Date(`${pickupDate}T00:00:00.000Z`),
      preferredTimeSlot: 'AFTERNOON',
    });

    const matchingPath = `/matching/pickups/${pickupId}/candidates`;
    const ranked = await request(matchingPath, { token: adminToken });
    assert.equal(ranked.status, 200);
    const candidates = ranked.data.data.candidates;
    const ids = new Set(candidates.map((candidate) => candidate.collectorId));
    assert.equal(ids.has(unverified.user._id), false, 'Unverified collector is excluded');
    assert.equal(ids.has(unavailable.user._id), false, 'Unavailable collector is excluded');
    assert.equal(ids.has(wrongMaterial.user._id), false, 'Wrong-material collector is excluded');
    assert.equal(ids.has(wrongArea.user._id), false, 'Incompatible service area is excluded');
    assert.equal(ids.has(timeConflict.user._id), false, 'Same-date/time active pickup is excluded');
    assert.equal(ids.has(highRating.user._id), true, 'Eligible collector is included');
    assert.equal(ids.has(lowRating.user._id), true);
    assert.equal(ids.has(higherWorkload.user._id), true, 'Different-slot workload remains eligible');
    assert.equal(ids.has(recentAssignment.user._id), true);
    assert.equal(ids.has(unrated.user._id), true);

    const candidateFor = (collector) => candidates.find((candidate) => candidate.collectorId === collector.user._id);
    const bestRated = candidateFor(highRating);
    const lowerRated = candidateFor(lowRating);
    const higherLoad = candidateFor(higherWorkload);
    const recent = candidateFor(recentAssignment);
    const noRating = candidateFor(unrated);
    assert.equal(Object.hasOwn(bestRated, 'customer'), false);
    assert.equal(Object.hasOwn(bestRated, 'phone'), false);
    assert.equal(Object.hasOwn(bestRated, 'email'), false);
    assert.ok(bestRated.score > lowerRated.score, 'Rating contributes to score when ratings exist');
    assert.ok(bestRated.score > higherLoad.score, 'Lower active workload increases score');
    assert.ok(bestRated.score > recent.score, 'Older assignment history improves rank when other factors match');
    assert.ok(bestRated.scoreBreakdown.fairness.score > recent.scoreBreakdown.fairness.score, 'Older assignment history receives fairness priority');
    assert.equal(bestRated.scoreBreakdown.serviceArea.weight, 25);
    assert.equal(bestRated.scoreBreakdown.serviceArea.score, 100);
    assert.equal(noRating.scoreBreakdown.serviceArea.score, 90, 'Text overlap matches a named service area without distance calculations');
    assert.equal(noRating.scoreBreakdown.rating.score, 50, 'Unrated collectors receive the configured neutral rating score');
    assert.equal(Object.values(ranked.data.data.scoringWeights).reduce((sum, weight) => sum + weight, 0), 120);
    assert.equal(bestRated.scoreBreakdown.distance.applied, false);
    assert.ok(bestRated.reasons.some((reason) => reason.includes('Service area match')));
    assert.ok(bestRated.reasons.some((reason) => reason.includes('Active workload')));
    assert.ok(noRating.reasons.some((reason) => reason.includes('neutral rating score')));
    assert.equal(ranked.data.data.matchingBasis.includes('missing coordinates use service-area text compatibility'), true);

    const repeatedRanking = await request(matchingPath, { token: adminToken });
    assert.deepEqual(
      repeatedRanking.data.data.candidates.map(({ collectorId, score }) => [collectorId, score]),
      candidates.map(({ collectorId, score }) => [collectorId, score]),
      'Ranking and rounded scores are deterministic for unchanged data',
    );
    const scoreTamperingQuery = await request(`${matchingPath}?score=100000`, { token: adminToken });
    assert.deepEqual(scoreTamperingQuery.data.data.candidates.map(({ collectorId, score }) => [collectorId, score]), candidates.map(({ collectorId, score }) => [collectorId, score]));

    const recommendation = await request(`/matching/pickups/${pickupId}/recommendation`, { token: adminToken });
    assert.equal(recommendation.status, 200);
    assert.equal(recommendation.data.data.recommendation.collectorId, candidates[0].collectorId);
    assert.equal(ids.has(recommendation.data.data.recommendation.collectorId), true, 'Recommendation is selected from eligible candidates');

    const customerCannotMatch = await request(matchingPath, { token: customer.token });
    assert.equal(customerCannotMatch.status, 403);
    const unauthenticatedCannotMatch = await request(matchingPath);
    assert.equal(unauthenticatedCannotMatch.status, 401);
    const collectorCannotMatch = await request(matchingPath, { token: highRating.token });
    assert.equal(collectorCannotMatch.status, 403);
    const collectorCannotWriteScore = await request('/collector/profile', {
      method: 'PATCH', token: highRating.token, body: { matchingScore: 100 },
    });
    assert.equal(collectorCannotWriteScore.status, 400);

    const atlantisAddress = await request('/customer/addresses', {
      method: 'POST', token: customer.token,
      body: {
        fullName: 'Matching Test Customer', phone: '+919876543210', label: 'Remote',
        addressLine: '1 Unknown Way', city: 'Atlantis', state: 'Ocean', postalCode: '00000',
      },
    });
    assert.equal(atlantisAddress.status, 201);
    const noMatchPickup = await request('/customer/pickups', {
      method: 'POST', token: customer.token,
      body: { ...pickupBody, addressId: atlantisAddress.data.data.address._id },
    });
    assert.equal(noMatchPickup.status, 201, 'Customer pickup flow remains independent of matching');
    const noCandidates = await request(`/matching/pickups/${noMatchPickup.data.data.pickup._id}/candidates`, { token: adminToken });
    assert.equal(noCandidates.status, 200);
    assert.deepEqual(noCandidates.data.data.candidates, []);
    assert.match(noCandidates.data.data.message, /no eligible collectors/i);
    const noRecommendation = await request(`/matching/pickups/${noMatchPickup.data.data.pickup._id}/recommendation`, { token: adminToken });
    assert.equal(noRecommendation.status, 200);
    assert.equal(noRecommendation.data.data.recommendation, null);

    const acceptance = await Promise.all([
      request(`/collector/pickups/${pickupId}/accept`, { method: 'POST', token: highRating.token, body: {} }),
      request(`/collector/pickups/${pickupId}/accept`, { method: 'POST', token: lowRating.token, body: {} }),
    ]);
    assert.deepEqual(acceptance.map((result) => result.status).sort(), [200, 409]);
    assert.equal(acceptance.find((result) => result.status === 200).data.data.pickup.status, 'ACCEPTED');
    const candidatesAfterAccept = await request(matchingPath, { token: adminToken });
    assert.equal(candidatesAfterAccept.status, 409, 'Matching will not recommend collectors for an assigned pickup');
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
