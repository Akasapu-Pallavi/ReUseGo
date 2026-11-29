import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import Address from '../src/models/Address.js';
import Collector from '../src/models/Collector.js';
import PickupRequest from '../src/models/PickupRequest.js';
import User from '../src/models/User.js';
import WasteCategory from '../src/models/WasteCategory.js';

const baseUrl = process.env.API_URL || 'http://127.0.0.1:5000/api';
const serverRoot = fileURLToPath(new URL('../', import.meta.url));
const approvalScript = fileURLToPath(new URL('../src/scripts/approveCollector.js', import.meta.url));
const testUsers = [];

const approveCollector = (email) => execFileSync(
  process.execPath,
  [approvalScript, '--email', email],
  { cwd: serverRoot, env: { ...process.env, NODE_ENV: 'test' }, encoding: 'utf8' }
);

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

test('collector approval, assignment, status progression, completion, and ownership', async () => {
  assert.equal(await connectDB(), true, 'MongoDB must be available for this integration test');
  const suffix = randomUUID();

  const register = async (role, label) => {
    const result = await request('/auth/register', {
      method: 'POST',
      body: {
        name: `Phase 4 ${label}`,
        email: `phase4-${label.toLowerCase().replaceAll(' ', '-')}-${suffix}@example.com`,
        password: 'Phase4Pass123',
        role,
      },
    });
    assert.equal(result.status, 201, `register ${role}`);
    testUsers.push(result.data.data.user._id);
    return result.data.data;
  };

  try {
    const collectorOne = await register('COLLECTOR', 'Collector One');
    const collectorTwo = await register('COLLECTOR', 'Collector Two');
    const customer = await register('CUSTOMER', 'Customer');
    const collectorOneProfile = await Collector.findOne({ user: collectorOne.user._id });
    const collectorTwoProfile = await Collector.findOne({ user: collectorTwo.user._id });
    assert.equal(collectorOneProfile.verificationStatus, 'PENDING');
    assert.equal(collectorOneProfile.availability, false);

    const collectorOneLogin = await request('/auth/login', {
      method: 'POST', body: { email: collectorOne.user.email, password: 'Phase4Pass123' },
    });
    const collectorTwoLogin = await request('/auth/login', {
      method: 'POST', body: { email: collectorTwo.user.email, password: 'Phase4Pass123' },
    });
    const customerLogin = await request('/auth/login', {
      method: 'POST', body: { email: customer.user.email, password: 'Phase4Pass123' },
    });
    assert.equal(collectorOneLogin.status, 200);
    assert.equal(collectorTwoLogin.status, 200);
    assert.equal(customerLogin.status, 200);
    const tokenOne = collectorOneLogin.data.data.token;
    const tokenTwo = collectorTwoLogin.data.data.token;
    const customerToken = customerLogin.data.data.token;

    const blockedUnverifiedRequests = await request('/collector/requests', { token: tokenOne });
    assert.equal(blockedUnverifiedRequests.status, 403);
    const blockedAvailability = await request('/collector/availability', {
      method: 'PATCH', token: tokenOne, body: { availability: 'AVAILABLE' },
    });
    assert.equal(blockedAvailability.status, 403);
    const roleTampering = await request('/collector/profile', {
      method: 'PATCH', token: tokenOne, body: { role: 'ADMIN' },
    });
    assert.equal(roleTampering.status, 400);

    const categoriesResponse = await request('/collector/categories', { token: tokenOne });
    assert.equal(categoriesResponse.status, 200);
    const category = categoriesResponse.data.data.categories[0];
    assert.ok(category);
    const pricedCategory = await WasteCategory.findById(category._id);
    const updatedProfile = await request('/collector/profile', {
      method: 'PATCH', token: tokenOne,
      body: { name: 'Collector One Updated', serviceArea: 'Central Pune', acceptedMaterials: [category.name] },
    });
    assert.equal(updatedProfile.status, 200);
    assert.equal(updatedProfile.data.data.collector.verificationStatus, 'PENDING');
    assert.deepEqual(updatedProfile.data.data.collector.acceptedMaterials, [category.name]);
    assert.equal(updatedProfile.data.data.collector.location.available, false);
    assert.equal(updatedProfile.data.data.collector.serviceRadiusKm, collectorOneProfile.radiusKm);
    const refreshedCollectorProfile = await request('/collector/profile', { token: tokenOne });
    assert.equal(refreshedCollectorProfile.status, 200);
    assert.equal(refreshedCollectorProfile.data.data.user.name, 'Collector One Updated');
    assert.equal(refreshedCollectorProfile.data.data.collector.verificationStatus, 'PENDING');
    assert.deepEqual(refreshedCollectorProfile.data.data.collector.acceptedMaterials, [category.name]);
    assert.equal(refreshedCollectorProfile.data.data.collector.location.available, false);

    assert.match(approveCollector(collectorOne.user.email), /approved/i);
    assert.match(approveCollector(collectorTwo.user.email), /approved/i);
    const collectorOneAvailable = await request('/collector/availability', {
      method: 'PATCH', token: tokenOne, body: { availability: 'AVAILABLE' },
    });
    assert.equal(collectorOneAvailable.status, 200);
    const collectorTwoAvailable = await request('/collector/availability', {
      method: 'PATCH', token: tokenTwo, body: { availability: 'AVAILABLE' },
    });
    assert.equal(collectorTwoAvailable.status, 200);

    const addressCreated = await request('/customer/addresses', {
      method: 'POST', token: customerToken,
      body: {
        fullName: 'Pickup Customer', phone: '+919876543210', label: 'Home',
        addressLine: '10 Collector Test Road', city: 'Pune', state: 'Maharashtra', postalCode: '411001',
      },
    });
    assert.equal(addressCreated.status, 201);
    const addressId = addressCreated.data.data.address._id;
    const date = new Date().toISOString().slice(0, 10);
    const weight = 1;
    const createCustomerPickup = async () => request('/customer/pickups', {
      method: 'POST', token: customerToken,
      body: {
        addressId, categoryId: category._id, estimatedWeight: weight,
        pickupDate: date, timeSlot: 'AFTERNOON', notes: 'Collector integration fixture',
      },
    });
    const pickupCreated = await createCustomerPickup();
    assert.equal(pickupCreated.status, 201, JSON.stringify(pickupCreated.data));
    const pickupId = pickupCreated.data.data.pickup._id;
    await Collector.updateOne({ user: collectorOne.user._id }, { $set: { verificationStatus: 'PENDING' } });
    const blockedUnverifiedAccept = await request(`/collector/pickups/${pickupId}/accept`, {
      method: 'POST', token: tokenOne, body: {},
    });
    assert.equal(blockedUnverifiedAccept.status, 403);
    await Collector.updateOne({ user: collectorOne.user._id }, { $set: { verificationStatus: 'APPROVED' } });

    const customerCollectorAccess = await request('/collector/dashboard', { token: customerToken });
    assert.equal(customerCollectorAccess.status, 403);
    const collectorCustomerProfileAccess = await request('/customer/profile', {
      method: 'PATCH', token: tokenOne, body: { name: 'Unauthorized update' },
    });
    assert.equal(collectorCustomerProfileAccess.status, 403);
    const unauthenticatedAccess = await request('/collector/dashboard');
    assert.equal(unauthenticatedAccess.status, 401);
    const adminAccess = await request('/auth/admin/test', { token: tokenOne });
    assert.equal(adminAccess.status, 403);

    const collectorDashboard = await request('/collector/dashboard', { token: tokenOne });
    assert.equal(collectorDashboard.status, 200);
    assert.equal(collectorDashboard.data.data.verificationStatus, 'APPROVED');
    assert.equal(collectorDashboard.data.data.availability, 'AVAILABLE');

    const availableOne = await request('/collector/requests', { token: tokenOne });
    assert.equal(availableOne.status, 200);
    assert.ok(availableOne.data.data.pickups.some((pickup) => pickup._id === pickupId));
    const availablePickup = availableOne.data.data.pickups.find((pickup) => pickup._id === pickupId);
    assert.equal(availablePickup.pickupArea.city, 'Pune');
    assert.equal(Object.hasOwn(availablePickup, 'customer'), false);
    assert.equal(Object.hasOwn(availablePickup.pickupArea, 'phone'), false);

    const unavailable = await request('/collector/availability', {
      method: 'PATCH', token: tokenTwo, body: { availability: 'UNAVAILABLE' },
    });
    assert.equal(unavailable.status, 200);
    const unavailableList = await request('/collector/requests', { token: tokenTwo });
    assert.equal(unavailableList.status, 409);
    await request('/collector/availability', {
      method: 'PATCH', token: tokenTwo, body: { availability: 'AVAILABLE' },
    });

    const acceptResults = await Promise.all([
      request(`/collector/pickups/${pickupId}/accept`, { method: 'POST', token: tokenOne, body: {} }),
      request(`/collector/pickups/${pickupId}/accept`, { method: 'POST', token: tokenTwo, body: {} }),
    ]);
    assert.deepEqual(acceptResults.map((result) => result.status).sort(), [200, 409]);
    const winnerIndex = acceptResults.findIndex((result) => result.status === 200);
    const winnerToken = winnerIndex === 0 ? tokenOne : tokenTwo;
    const loserToken = winnerIndex === 0 ? tokenTwo : tokenOne;
    const winnerUserId = winnerIndex === 0 ? collectorOne.user._id : collectorTwo.user._id;
    const acceptedPickup = acceptResults[winnerIndex].data.data.pickup;
    assert.equal(acceptedPickup.status, 'ACCEPTED');
    assert.ok(acceptedPickup.assignedAt);
    assert.equal(acceptedPickup.statusHistory.at(-1).status, 'ACCEPTED');

    const activeForWinner = await request('/collector/pickups/active', { token: winnerToken });
    assert.equal(activeForWinner.status, 200);
    assert.ok(activeForWinner.data.data.pickups.some((pickup) => pickup._id === pickupId));
    const otherCollectorModify = await request(`/collector/pickups/${pickupId}/status`, {
      method: 'PATCH', token: loserToken, body: { status: 'ON_THE_WAY' },
    });
    assert.equal(otherCollectorModify.status, 404);

    const skippedTransition = await request(`/collector/pickups/${pickupId}/status`, {
      method: 'PATCH', token: winnerToken, body: { status: 'ARRIVED' },
    });
    assert.equal(skippedTransition.status, 409);
    for (const status of ['ON_THE_WAY', 'ARRIVED', 'COLLECTING']) {
      const transition = await request(`/collector/pickups/${pickupId}/status`, {
        method: 'PATCH', token: winnerToken, body: { status },
      });
      assert.equal(transition.status, 200, `transition to ${status}`);
    }

    const missingWeight = await request(`/collector/pickups/${pickupId}/status`, {
      method: 'PATCH', token: winnerToken, body: { status: 'COMPLETED' },
    });
    assert.equal(missingWeight.status, 400);
    const invalidWeight = await request(`/collector/pickups/${pickupId}/status`, {
      method: 'PATCH', token: winnerToken,
      body: { status: 'COMPLETED', actualWeight: category.maxQuantity + 1 },
    });
    assert.equal(invalidWeight.status, 400);
    const invalidCategory = await request(`/collector/pickups/${pickupId}/status`, {
      method: 'PATCH', token: winnerToken,
      body: { status: 'COMPLETED', actualWeight: weight, categoryId: 'not-a-category' },
    });
    assert.equal(invalidCategory.status, 400);
    const attemptedFinalValue = await request(`/collector/pickups/${pickupId}/status`, {
      method: 'PATCH', token: winnerToken,
      body: { status: 'COMPLETED', actualWeight: weight, finalValue: 0.01 },
    });
    assert.equal(attemptedFinalValue.status, 400);

    const completed = await request(`/collector/pickups/${pickupId}/status`, {
      method: 'PATCH', token: winnerToken,
      body: { status: 'COMPLETED', actualWeight: weight },
    });
    assert.equal(completed.status, 200);
    assert.equal(completed.data.data.pickup.status, 'COMPLETED');
    assert.equal(completed.data.data.pickup.actualWeight, weight);
    assert.equal(completed.data.data.pickup.finalValue, Math.round(weight * pricedCategory.basePrice * 100) / 100);
    assert.ok(completed.data.data.pickup.completedAt);
    const secondCompletion = await request(`/collector/pickups/${pickupId}/status`, {
      method: 'PATCH', token: winnerToken,
      body: { status: 'COMPLETED', actualWeight: weight },
    });
    assert.equal(secondCompletion.status, 409);

    const secondPickup = await createCustomerPickup();
    assert.equal(secondPickup.status, 201);
    const secondPickupId = secondPickup.data.data.pickup._id;
    const loserAcceptsSecond = await request(`/collector/pickups/${secondPickupId}/accept`, {
      method: 'POST', token: loserToken, body: {},
    });
    assert.equal(loserAcceptsSecond.status, 200);
    const loserUserId = winnerIndex === 0 ? collectorTwo.user._id : collectorOne.user._id;
    await PickupRequest.updateOne(
      { _id: secondPickupId, collector: loserUserId },
      { $set: { status: 'CANCELLED' }, $push: { statusHistory: { status: 'CANCELLED', note: 'Integration fixture' } } }
    );
    const cancelledCompletion = await request(`/collector/pickups/${secondPickupId}/status`, {
      method: 'PATCH', token: loserToken,
      body: { status: 'COMPLETED', actualWeight: weight },
    });
    assert.equal(cancelledCompletion.status, 409);

    const winnerHistory = await request('/collector/pickups/history', { token: winnerToken });
    const loserHistory = await request('/collector/pickups/history', { token: loserToken });
    assert.ok(winnerHistory.data.data.pickups.some((pickup) => pickup._id === pickupId));
    assert.equal(winnerHistory.data.data.pickups.some((pickup) => pickup._id === secondPickupId), false);
    assert.ok(loserHistory.data.data.pickups.some((pickup) => pickup._id === secondPickupId));

    const earnings = await request('/collector/earnings', { token: winnerToken });
    assert.equal(earnings.status, 200);
    assert.equal(earnings.data.data.completedPickupCount, 1);
    assert.equal(earnings.data.data.totalEarnings, completed.data.data.pickup.finalValue);
    assert.match(earnings.data.data.settlementNote, /not a payment settlement/i);
    const dashboardAfterCompletion = await request('/collector/dashboard', { token: winnerToken });
    assert.equal(dashboardAfterCompletion.status, 200);
    assert.equal(dashboardAfterCompletion.data.data.summary.completedPickups, 1);
    assert.equal(dashboardAfterCompletion.data.data.summary.totalCollectedWeight, weight);
    assert.ok(winnerUserId);
  } finally {
    if (testUsers.length) {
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
