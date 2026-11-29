import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import Address from '../src/models/Address.js';
import Collector from '../src/models/Collector.js';
import Inventory from '../src/models/Inventory.js';
import Notification from '../src/models/Notification.js';
import PickupRequest from '../src/models/PickupRequest.js';
import RecyclingCenter from '../src/models/RecyclingCenter.js';
import User from '../src/models/User.js';
import WasteCategory from '../src/models/WasteCategory.js';

const apiUrl = process.env.API_URL || 'http://127.0.0.1:5000/api';
const testUserIds = [];

const request = async (path, { method = 'GET', body, token } = {}) => {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${apiUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
};

test('recycling center registration, verification, collector handoff, inventory, and ownership', async () => {
  assert.equal(await connectDB(), true, 'MongoDB must be available for this integration test');
  const suffix = randomUUID();
  const password = 'Phase7CenterPass123';
  const registered = [];

  const register = async (role, label, extra = {}) => {
    const result = await request('/auth/register', {
      method: 'POST',
      body: {
        name: `Phase 7 ${label}`,
        email: `phase7-${label.toLowerCase().replaceAll(' ', '-')}-${suffix}@example.com`,
        password,
        role,
        ...extra,
      },
    });
    assert.equal(result.status, 201, JSON.stringify(result.data));
    testUserIds.push(result.data.data.user._id);
    registered.push(result.data.data);
    return result.data.data;
  };

  try {
    const adminUser = await User.create({
      name: 'Phase 7 Admin',
      email: `phase7-admin-${suffix}@example.com`,
      password,
      role: 'ADMIN',
    });
    testUserIds.push(adminUser._id.toString());
    const adminLogin = await request('/auth/login', { method: 'POST', body: { email: adminUser.email, password } });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.data.data.token;

    const center = await register('RECYCLING_CENTER', 'Center Owner', { businessName: 'Phase 7 Recycling Hub' });
    const otherCenter = await register('RECYCLING_CENTER', 'Other Center', { businessName: 'Other Recycling Hub' });
    const customer = await register('CUSTOMER', 'Customer');
    const collector = await register('COLLECTOR', 'Collector');

    assert.equal(center.user.role, 'RECYCLING_CENTER');
    assert.equal((await RecyclingCenter.findOne({ user: center.user._id })).verificationStatus, 'PENDING');
    const centerLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: center.user.email, password },
    });
    assert.equal(centerLogin.status, 200);
    assert.equal(centerLogin.data.data.user.role, 'RECYCLING_CENTER');
    const centerToken = centerLogin.data.data.token;
    const otherCenterToken = otherCenter.token;

    assert.equal((await request('/recycling-center/dashboard')).status, 401);
    assert.equal((await request('/recycling-center/dashboard', { token: customer.token })).status, 403);
    assert.equal((await request('/recycling-center/dashboard', { token: centerToken })).status, 200);
    await RecyclingCenter.deleteOne({ user: center.user._id });
    assert.equal((await request('/recycling-center/dashboard', { token: centerToken })).status, 200);
    assert.equal((await RecyclingCenter.findOne({ user: center.user._id })).verificationStatus, 'PENDING');
    const invalidRole = await request('/auth/register', {
      method: 'POST',
      body: { name: 'Unsupported', email: `phase7-unsupported-${suffix}@example.com`, password, role: 'UNKNOWN' },
    });
    assert.equal(invalidRole.status, 400);

    const centerDocument = await RecyclingCenter.findOne({ user: center.user._id });
    const otherCenterDocument = await RecyclingCenter.findOne({ user: otherCenter.user._id });
    const pendingProfileUpdate = await request('/recycling-center/profile', {
      method: 'PATCH',
      token: otherCenterToken,
      body: { businessName: 'Other Recycling Hub Updated', city: 'Pune' },
    });
    assert.equal(pendingProfileUpdate.status, 200);
    assert.equal(pendingProfileUpdate.data.data.center.verificationStatus, 'PENDING');
    const refreshedPendingProfile = await request('/recycling-center/profile', { token: otherCenterToken });
    assert.equal(refreshedPendingProfile.status, 200);
    assert.equal(refreshedPendingProfile.data.data.center.businessName, 'Other Recycling Hub Updated');
    assert.equal(refreshedPendingProfile.data.data.center.verificationStatus, 'PENDING');
    const verified = await request(`/admin/recycling-centers/${centerDocument._id}/verification`, {
      method: 'PATCH', token: adminToken, body: { verificationStatus: 'APPROVED' },
    });
    assert.equal(verified.status, 200);
    assert.equal(verified.data.data.center.verificationStatus, 'APPROVED');
    const rejected = await request(`/admin/recycling-centers/${otherCenterDocument._id}/verification`, {
      method: 'PATCH', token: adminToken, body: { verificationStatus: 'REJECTED' },
    });
    assert.equal(rejected.status, 200);
    const refreshedRejectedProfile = await request('/recycling-center/profile', { token: otherCenterToken });
    assert.equal(refreshedRejectedProfile.data.data.center.verificationStatus, 'REJECTED');
    const suspended = await request(`/admin/recycling-centers/${otherCenterDocument._id}/account-status`, {
      method: 'PATCH', token: adminToken, body: { status: 'SUSPENDED' },
    });
    assert.equal(suspended.status, 200);
    assert.equal(suspended.data.data.user.status, 'SUSPENDED');
    const inactiveCenterLogin = await request('/auth/login', {
      method: 'POST', body: { email: otherCenter.user.email, password },
    });
    assert.equal(inactiveCenterLogin.status, 403);
    const reactivatedAccount = await request(`/admin/recycling-centers/${otherCenterDocument._id}/account-status`, {
      method: 'PATCH', token: adminToken, body: { status: 'ACTIVE' },
    });
    assert.equal(reactivatedAccount.status, 200);
    assert.equal((await request('/admin/recycling-centers', { token: centerToken })).status, 403);
    assert.equal((await request('/admin/recycling-centers', { token: adminToken })).status, 200);
    const centerNotifications = await request('/notifications', { token: centerToken });
    assert.ok(centerNotifications.data.data.notifications.some((item) => item.type === 'RECYCLING_CENTER_APPROVED'));

    const categories = await WasteCategory.find({ isActive: true }).limit(1);
    assert.ok(categories.length);
    const category = categories[0];
    const profileUpdate = await request('/recycling-center/profile', {
      method: 'PATCH',
      token: centerToken,
      body: {
        businessName: 'Phase 7 Recycling Hub Updated',
        name: 'Center Contact Updated',
        phone: '+919999999999',
        address: '10 Recycling Road',
        city: 'Pune',
        state: 'Maharashtra',
        acceptedMaterials: [category.name],
        operatingHours: 'Mon-Sat, 9 AM-6 PM',
        processingCapacity: 500,
      },
    });
    assert.equal(profileUpdate.status, 200);
    assert.equal(profileUpdate.data.data.center.businessName, 'Phase 7 Recycling Hub Updated');
    assert.equal(profileUpdate.data.data.center.verificationStatus, 'APPROVED');
    const invalidProfileUpdate = await request('/recycling-center/profile', {
      method: 'PATCH', token: centerToken, body: { processingCapacity: -5 },
    });
    assert.equal(invalidProfileUpdate.status, 400);
    const foreignProfileField = await request('/recycling-center/profile', {
      method: 'PATCH', token: centerToken, body: { centerId: otherCenterDocument._id.toString() },
    });
    assert.equal(foreignProfileField.status, 400);

    const collectorProfile = await Collector.findOne({ user: collector.user._id });
    const collectorApproval = await request(`/admin/collectors/${collectorProfile._id}/verification`, {
      method: 'PATCH', token: adminToken, body: { verificationStatus: 'APPROVED' },
    });
    assert.equal(collectorApproval.status, 200);
    const collectorToken = collector.token;
    assert.equal((await request('/collector/availability', {
      method: 'PATCH', token: collectorToken, body: { availability: 'AVAILABLE' },
    })).status, 200);

    const address = await request('/customer/addresses', {
      method: 'POST',
      token: customer.token,
      body: {
        fullName: 'Phase 7 Customer',
        phone: '+918888888888',
        label: 'Home',
        addressLine: '22 Private Pickup Street',
        city: 'Pune',
        state: 'Maharashtra',
        postalCode: '411001',
      },
    });
    assert.equal(address.status, 201);
    const pickupCreate = await request('/customer/pickups', {
      method: 'POST',
      token: customer.token,
      body: {
        addressId: address.data.data.address._id,
        categoryId: category._id.toString(),
        estimatedWeight: Math.max(category.minQuantity, 1),
        pickupDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
        timeSlot: 'MORNING',
      },
    });
    assert.equal(pickupCreate.status, 201, JSON.stringify(pickupCreate.data));
    const pickupId = pickupCreate.data.data.pickup._id;
    const accepted = await request(`/collector/pickups/${pickupId}/accept`, {
      method: 'POST', token: collectorToken, body: {},
    });
    assert.equal(accepted.status, 200, JSON.stringify(accepted.data));
    for (const status of ['ON_THE_WAY', 'ARRIVED', 'COLLECTING']) {
      assert.equal((await request(`/collector/pickups/${pickupId}/status`, {
        method: 'PATCH', token: collectorToken, body: { status },
      })).status, 200);
    }
    const actualWeight = Math.max(category.minQuantity, 1);
    const completed = await request(`/collector/pickups/${pickupId}/status`, {
      method: 'PATCH', token: collectorToken, body: { status: 'COMPLETED', actualWeight },
    });
    assert.equal(completed.status, 200, JSON.stringify(completed.data));

    const available = await request('/recycling-center/pickups/available', { token: centerToken });
    assert.equal(available.status, 200);
    const availablePickup = available.data.data.pickups.find((pickup) => pickup._id === pickupId);
    assert.ok(availablePickup);
    assert.equal(availablePickup.pickupArea.city, 'Pune');
    assert.equal(Object.hasOwn(availablePickup, 'customer'), false);
    assert.equal(Object.hasOwn(availablePickup, 'addressSnapshot'), false);
    const rejectedCenterAvailable = await request('/recycling-center/pickups/available', { token: otherCenterToken });
    assert.equal(rejectedCenterAvailable.status, 403);
    const reactivatedCenter = await request(`/admin/recycling-centers/${otherCenterDocument._id}/verification`, {
      method: 'PATCH', token: adminToken, body: { verificationStatus: 'APPROVED' },
    });
    assert.equal(reactivatedCenter.status, 200);

    const received = await request(`/recycling-center/pickups/${pickupId}/receive`, {
      method: 'POST', token: centerToken, body: {},
    });
    assert.equal(received.status, 201, JSON.stringify(received.data));
    const inventoryId = received.data.data.inventory._id;
    assert.equal(received.data.data.inventory.receivedWeight, actualWeight);
    const duplicateReceive = await request(`/recycling-center/pickups/${pickupId}/receive`, {
      method: 'POST', token: centerToken, body: {},
    });
    assert.equal(duplicateReceive.status, 409);

    const foreignInventory = await request(`/recycling-center/inventory/${inventoryId}/process`, {
      method: 'PATCH', token: otherCenterToken, body: { recycledWeight: 0.5 },
    });
    assert.equal(foreignInventory.status, 404);
    const invalidProcess = await request(`/recycling-center/inventory/${inventoryId}/process`, {
      method: 'PATCH', token: centerToken, body: { recycledWeight: actualWeight + 1 },
    });
    assert.equal(invalidProcess.status, 400);
    const recycledWeight = Math.min(0.5, actualWeight);
    const processed = await request(`/recycling-center/inventory/${inventoryId}/process`, {
      method: 'PATCH', token: centerToken, body: { recycledWeight },
    });
    assert.equal(processed.status, 200, JSON.stringify(processed.data));
    assert.equal(processed.data.data.inventory.processingStatus, 'PROCESSED');
    assert.equal(processed.data.data.inventory.currentStock, actualWeight - recycledWeight);
    assert.equal(processed.data.data.inventory.category.name, category.name);
    const duplicateProcess = await request(`/recycling-center/inventory/${inventoryId}/process`, {
      method: 'PATCH', token: centerToken, body: { recycledWeight },
    });
    assert.equal(duplicateProcess.status, 409);

    const dashboard = await request('/recycling-center/dashboard', { token: centerToken });
    assert.equal(dashboard.status, 200);
    assert.equal(dashboard.data.data.summary.pendingPickupRequests, 0);
    assert.equal(dashboard.data.data.summary.acceptedPickupRequests, 1);
    assert.equal(dashboard.data.data.summary.completedRecyclingRecords, 1);
    assert.equal(dashboard.data.data.summary.totalIncomingWeight, actualWeight);
    assert.equal(dashboard.data.data.summary.totalRecycledWeight, recycledWeight);
    const inventoryList = await request('/recycling-center/inventory', { token: centerToken });
    assert.equal(inventoryList.data.data.inventory.length, 1);
    const notifications = await request('/notifications', { token: centerToken });
    assert.ok(notifications.data.data.notifications.some((item) => item.type === 'RECYCLABLE_WASTE_AVAILABLE'));
    assert.ok(notifications.data.data.notifications.some((item) => item.type === 'WASTE_RECEIVED'));
    assert.ok(notifications.data.data.notifications.some((item) => item.type === 'RECYCLING_COMPLETED'));
    const otherNotifications = await request('/notifications', { token: otherCenterToken });
    assert.equal(otherNotifications.data.data.notifications.some((item) => item.type === 'WASTE_RECEIVED'), false);
  } finally {
    const userIds = testUserIds.map((id) => new mongoose.Types.ObjectId(id));
    await Promise.all([
      Notification.deleteMany({ user: { $in: userIds } }),
      Inventory.deleteMany({ recyclingCenter: { $in: await RecyclingCenter.distinct('_id', { user: { $in: userIds } }) } }),
      PickupRequest.deleteMany({ $or: [{ customer: { $in: userIds } }, { collector: { $in: userIds } }] }),
      Address.deleteMany({ user: { $in: userIds } }),
      Collector.deleteMany({ user: { $in: userIds } }),
      RecyclingCenter.deleteMany({ user: { $in: userIds } }),
      User.deleteMany({ _id: { $in: userIds } }),
    ]);
    await mongoose.disconnect();
  }
});

after(async () => {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
});
