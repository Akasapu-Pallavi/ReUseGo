import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { connectDB } from '../src/config/db.js';
import Address from '../src/models/Address.js';
import Collector from '../src/models/Collector.js';
import Notification from '../src/models/Notification.js';
import PickupRequest from '../src/models/PickupRequest.js';
import User from '../src/models/User.js';
import WasteCategory from '../src/models/WasteCategory.js';
import { notifyPickupCreated } from '../src/services/notificationService.js';

const testUsers = [];

const listen = (server) => new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', () => {
    server.removeListener('error', reject);
    resolve(server.address().port);
  });
});

const close = (server) => new Promise((resolve, reject) => {
  server.close((error) => error ? reject(error) : resolve());
});

test('in-app notifications are lifecycle driven, idempotent, recipient-scoped, and non-fatal', async () => {
  assert.equal(await connectDB(), true, 'MongoDB must be available for this integration test');
  await Notification.init();
  const server = app.listen(0, '127.0.0.1');
  const port = await listen(server);
  const api = `http://127.0.0.1:${port}/api`;
  const suffix = randomUUID();

  const request = async (path, { method = 'GET', body, token } = {}) => {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`${api}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, data: await response.json() };
  };

  const register = async (role, label) => {
    const response = await request('/auth/register', {
      method: 'POST',
      body: {
        name: `Notify ${label}`,
        email: `notify-${label.toLowerCase().replaceAll(' ', '-')}-${suffix}@example.com`,
        password: 'NotifyPhase7Pass123',
        role,
      },
    });
    assert.equal(response.status, 201, `register ${role}`);
    testUsers.push(response.data.data.user._id);
    return response.data.data;
  };

  try {
    const admin = await User.create({
      name: 'Notification Admin',
      email: `notify-admin-${suffix}@example.com`,
      password: 'NotifyPhase7Pass123',
      role: 'ADMIN',
    });
    testUsers.push(admin._id);
    const adminLogin = await request('/auth/login', {
      method: 'POST', body: { email: admin.email, password: 'NotifyPhase7Pass123' },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.data.data.token;

    const customer = await register('CUSTOMER', 'Customer');
    const collector = await register('COLLECTOR', 'Collector');
    const customerLogin = await request('/auth/login', {
      method: 'POST', body: { email: customer.user.email, password: 'NotifyPhase7Pass123' },
    });
    const collectorLogin = await request('/auth/login', {
      method: 'POST', body: { email: collector.user.email, password: 'NotifyPhase7Pass123' },
    });
    assert.equal(customerLogin.status, 200);
    assert.equal(collectorLogin.status, 200);
    const customerToken = customerLogin.data.data.token;
    const collectorToken = collectorLogin.data.data.token;

    const adminInboxAfterRegistration = await request('/notifications?unreadOnly=true', { token: adminToken });
    const reviewNotice = adminInboxAfterRegistration.data.data.notifications.find((item) => item.type === 'COLLECTOR_REVIEW_REQUIRED');
    assert.ok(reviewNotice, 'Collector registration notifies active admins');
    assert.equal(reviewNotice.relatedCollector, (await Collector.findOne({ user: collector.user._id }))._id.toString());

    const customerInboxBeforePickup = await request('/notifications', { token: customerToken });
    const customerNotificationIds = customerInboxBeforePickup.data.data.notifications.map((item) => item._id);
    assert.equal(customerNotificationIds.includes(reviewNotice._id), false, 'Customer cannot see admin notifications');

    const categories = await WasteCategory.find({ isActive: true }).sort({ name: 1 }).limit(1);
    assert.ok(categories.length);
    await Collector.updateOne({ user: collector.user._id }, {
      $set: { verificationStatus: 'APPROVED', availability: true, serviceArea: 'Pune', acceptedMaterials: [categories[0].name] },
    });
    const address = await request('/customer/addresses', {
      method: 'POST', token: customerToken,
      body: {
        fullName: 'Notification Customer', phone: '+919876543210', label: 'Home',
        addressLine: '1 Notification Road', city: 'Pune', state: 'Maharashtra', postalCode: '411001',
      },
    });
    assert.equal(address.status, 201);
    const pickupDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const pickup = await request('/customer/pickups', {
      method: 'POST', token: customerToken,
      body: {
        addressId: address.data.data.address._id,
        categoryId: categories[0]._id,
        estimatedWeight: Math.max(categories[0].minQuantity, 1),
        pickupDate,
        timeSlot: 'AFTERNOON',
      },
    });
    assert.equal(pickup.status, 201, 'Pickup creation succeeds while notifications are enabled');
    const pickupId = pickup.data.data.pickup._id;
    await notifyPickupCreated({ pickupId, customerId: customer.user._id });
    await notifyPickupCreated({ pickupId, customerId: customer.user._id });

    const customerInbox = await request('/notifications', { token: customerToken });
    const customerPickupNotices = customerInbox.data.data.notifications.filter((item) => item.relatedPickup === pickupId);
    assert.equal(customerPickupNotices.filter((item) => item.type === 'PICKUP_CREATED').length, 1);
    const collectorInbox = await request('/notifications', { token: collectorToken });
    assert.equal(collectorInbox.data.data.notifications.filter((item) => item.relatedPickup === pickupId && item.type === 'PICKUP_AVAILABLE').length, 1);
    assert.equal(customerInbox.data.data.notifications.some((item) => item.user === collector.user._id), false);
    assert.equal(collectorInbox.data.data.notifications.some((item) => item.user === customer.user._id), false);

    const accept = await request(`/collector/pickups/${pickupId}/accept`, {
      method: 'POST', token: collectorToken, body: {},
    });
    assert.equal(accept.status, 200);
    const assignedCustomerNotices = await Notification.find({ user: customer.user._id, relatedPickup: pickupId, type: 'PICKUP_ACCEPTED' });
    const assignedCollectorNotices = await Notification.find({ user: collector.user._id, relatedPickup: pickupId, type: 'PICKUP_ASSIGNED' });
    assert.equal(assignedCustomerNotices.length, 1);
    assert.equal(assignedCollectorNotices.length, 1);

    for (const status of ['ON_THE_WAY', 'ARRIVED', 'COLLECTING']) {
      const transitioned = await request(`/collector/pickups/${pickupId}/status`, {
        method: 'PATCH', token: collectorToken, body: { status },
      });
      assert.equal(transitioned.status, 200);
    }
    const completed = await request(`/collector/pickups/${pickupId}/status`, {
      method: 'PATCH', token: collectorToken,
      body: { status: 'COMPLETED', actualWeight: Math.max(categories[0].minQuantity, 1) },
    });
    assert.equal(completed.status, 200);
    assert.equal(await Notification.countDocuments({ user: customer.user._id, relatedPickup: pickupId, type: 'PICKUP_COMPLETED' }), 1);
    assert.equal(await Notification.countDocuments({ user: collector.user._id, relatedPickup: pickupId, type: 'PICKUP_COMPLETED' }), 1);

    const unreadCustomer = await request('/notifications?unreadOnly=true', { token: customerToken });
    assert.ok(unreadCustomer.data.data.notifications.length > 0);
    const toRead = unreadCustomer.data.data.notifications[0];
    const marked = await request(`/notifications/${toRead._id}/read`, { method: 'PATCH', token: customerToken, body: {} });
    assert.equal(marked.status, 200);
    assert.equal(marked.data.data.notification.isRead, true);
    const foreignRead = await request(`/notifications/${toRead._id}/read`, { method: 'PATCH', token: collectorToken, body: {} });
    assert.equal(foreignRead.status, 404);
    const markedAll = await request('/notifications/read-all', { method: 'PATCH', token: customerToken, body: {} });
    assert.equal(markedAll.status, 200);
    const noUnread = await request('/notifications?unreadOnly=true', { token: customerToken });
    assert.equal(noUnread.status, 200);
    assert.equal(noUnread.data.data.notifications.length, 0);
    const unauthenticated = await request('/notifications');
    assert.equal(unauthenticated.status, 401);

    const pendingPickup = await request('/customer/pickups', {
      method: 'POST', token: customerToken,
      body: {
        addressId: address.data.data.address._id,
        categoryId: categories[0]._id,
        estimatedWeight: Math.max(categories[0].minQuantity, 1),
        pickupDate,
        timeSlot: 'EVENING',
      },
    });
    assert.equal(pendingPickup.status, 201);
    const originalBulkWrite = Notification.bulkWrite;
    Notification.bulkWrite = async () => { throw new Error('Injected notification persistence failure'); };
    try {
      const collectorRegistrationDuringFailure = await register('COLLECTOR', 'Failure Test Collector');
      assert.ok(collectorRegistrationDuringFailure.user._id);
      const pickupDuringFailure = await request('/customer/pickups', {
        method: 'POST', token: customerToken,
        body: {
          addressId: address.data.data.address._id,
          categoryId: categories[0]._id,
          estimatedWeight: Math.max(categories[0].minQuantity, 1),
          pickupDate,
          timeSlot: 'MORNING',
        },
      });
      assert.equal(pickupDuringFailure.status, 201, 'Notification persistence failure must not fail pickup creation');
    } finally {
      Notification.bulkWrite = originalBulkWrite;
    }
  } finally {
    await close(server);
    if (testUsers.length) {
      await Notification.deleteMany({ user: { $in: testUsers } });
      await PickupRequest.deleteMany({ customer: { $in: testUsers } });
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
