import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import Address from '../src/models/Address.js';
import Collector from '../src/models/Collector.js';
import PickupRequest from '../src/models/PickupRequest.js';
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

test('admin collector verification, account controls, and pickup operations are role protected', async () => {
  assert.equal(await connectDB(), true, 'MongoDB must be available for this integration test');
  const suffix = randomUUID();

  const register = async (role, label) => {
    const response = await request('/auth/register', {
      method: 'POST',
      body: { name: `Admin Ops ${label}`, email: `admin-ops-${label.toLowerCase()}-${suffix}@example.com`, password: 'AdminOpsPass123', role },
    });
    assert.equal(response.status, 201);
    testUsers.push(response.data.data.user._id);
    return response.data.data;
  };

  try {
    const adminUser = await User.create({
      name: 'Operations Admin', email: `ops-admin-${suffix}@example.com`, password: 'AdminOpsPass123', role: 'ADMIN',
    });
    testUsers.push(adminUser._id);
    const adminLogin = await request('/auth/login', {
      method: 'POST', body: { email: adminUser.email, password: 'AdminOpsPass123' },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.data.data.token;

    const pendingCollector = await register('COLLECTOR', 'Pending');
    const rejectedCollector = await register('COLLECTOR', 'Rejected');
    const customer = await register('CUSTOMER', 'Customer');

    const pendingList = await request('/admin/collectors?verificationStatus=PENDING', { token: adminToken });
    assert.equal(pendingList.status, 200);
    const pendingRecord = pendingList.data.data.collectors.find((item) => item.user._id === pendingCollector.user._id);
    assert.ok(pendingRecord);
    assert.equal(pendingRecord.verificationStatus, 'PENDING');
    assert.equal(pendingRecord.availability, 'UNAVAILABLE');
    assert.equal(pendingRecord.locationAvailable, false);

    const approved = await request(`/admin/collectors/${pendingRecord.collectorId}/verification`, {
      method: 'PATCH', token: adminToken, body: { verificationStatus: 'APPROVED' },
    });
    assert.equal(approved.status, 200);
    assert.equal(approved.data.data.collector.verificationStatus, 'APPROVED');
    assert.equal(approved.data.data.collector.availability, false, 'Approval does not silently enable availability');
    const approvalInbox = await request('/notifications', { token: pendingCollector.token });
    assert.ok(approvalInbox.data.data.notifications.some((item) => item.type === 'COLLECTOR_APPROVED'));

    const rejectedProfile = await Collector.findOne({ user: rejectedCollector.user._id });
    const rejected = await request(`/admin/collectors/${rejectedProfile._id}/verification`, {
      method: 'PATCH', token: adminToken, body: { verificationStatus: 'REJECTED' },
    });
    assert.equal(rejected.status, 200);
    assert.equal(rejected.data.data.collector.verificationStatus, 'REJECTED');

    const suspended = await request(`/admin/collectors/${pendingRecord.collectorId}/account-status`, {
      method: 'PATCH', token: adminToken, body: { status: 'SUSPENDED' },
    });
    assert.equal(suspended.status, 200);
    assert.equal(suspended.data.data.user.status, 'SUSPENDED');
    assert.equal(suspended.data.data.availability, 'UNAVAILABLE');
    const inactiveLogin = await request('/auth/login', {
      method: 'POST', body: { email: pendingCollector.user.email, password: 'AdminOpsPass123' },
    });
    assert.equal(inactiveLogin.status, 403);
    const reactivated = await request(`/admin/collectors/${pendingRecord.collectorId}/account-status`, {
      method: 'PATCH', token: adminToken, body: { status: 'ACTIVE' },
    });
    assert.equal(reactivated.status, 200);
    assert.equal(reactivated.data.data.user.status, 'ACTIVE');
    assert.equal(reactivated.data.data.availability, 'UNAVAILABLE');

    const categories = await WasteCategory.find({ isActive: true }).limit(1);
    const addressResponse = await request('/customer/addresses', {
      method: 'POST', token: customer.token,
      body: {
        fullName: 'Admin Ops Customer', phone: '+919876543210', label: 'Home', addressLine: '1 Operations Road',
        city: 'Pune', state: 'Maharashtra', postalCode: '411001',
      },
    });
    assert.equal(addressResponse.status, 201);
    const pickupResponse = await request('/customer/pickups', {
      method: 'POST', token: customer.token,
      body: {
        addressId: addressResponse.data.data.address._id,
        categoryId: categories[0]._id,
        estimatedWeight: Math.max(categories[0].minQuantity, 1),
        pickupDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
        timeSlot: 'MORNING',
      },
    });
    assert.equal(pickupResponse.status, 201);

    const pendingPickups = await request('/admin/pickups?status=PENDING', { token: adminToken });
    assert.equal(pendingPickups.status, 200);
    assert.ok(pendingPickups.data.data.pickups.some((pickup) => pickup._id === pickupResponse.data.data.pickup._id));
    const invalidFilter = await request('/admin/pickups?status=NOT_A_STATUS', { token: adminToken });
    assert.equal(invalidFilter.status, 400);

    const customerAdminAccess = await request('/admin/collectors', { token: customer.token });
    assert.equal(customerAdminAccess.status, 403);
    const collectorAdminAccess = await request('/admin/pickups', { token: pendingCollector.token });
    assert.equal(collectorAdminAccess.status, 403);
    const anonymousAdminAccess = await request('/admin/collectors');
    assert.equal(anonymousAdminAccess.status, 401);
    const invalidVerification = await request(`/admin/collectors/${pendingRecord.collectorId}/verification`, {
      method: 'PATCH', token: adminToken, body: { verificationStatus: 'SUPERADMIN' },
    });
    assert.equal(invalidVerification.status, 400);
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
