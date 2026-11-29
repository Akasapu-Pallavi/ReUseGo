import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import Collector from '../src/models/Collector.js';
import Notification from '../src/models/Notification.js';
import User from '../src/models/User.js';
import { notifyCollectorReviewPending } from '../src/services/notificationService.js';

const apiOrigin = process.env.API_URL || 'http://127.0.0.1:5000/api';
const browserOrigin = process.env.TEST_CLIENT_ORIGIN || 'http://localhost:5174';
const testUsers = [];

const request = async (path, { method = 'GET', body, origin = browserOrigin, token } = {}) => {
  const headers = { Origin: origin };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${apiOrigin}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return {
    status: response.status,
    allowOrigin: response.headers.get('access-control-allow-origin'),
    data: await response.json(),
  };
};

test('browser-origin authentication registration and login workflows', async () => {
  assert.equal(await connectDB(), true, 'MongoDB must be available for this integration test');
  const suffix = randomUUID();
    const admin = await User.create({
      name: 'Phase 7 Admin', email: `phase7-internal-admin-${suffix}@example.com`, password: 'Phase7Pass123', role: 'ADMIN',
    });
    testUsers.push(admin._id);
    const adminLogin = await request('/auth/login', {
      method: 'POST', body: { email: admin.email, password: 'Phase7Pass123' },
    });
    assert.equal(adminLogin.status, 200);
  const customerEmail = `phase7-customer-${suffix}@example.com`;
  const collectorEmail = `phase7-collector-${suffix}@example.com`;
  const adminEmail = `phase7-public-admin-${suffix}@example.com`;
  const password = 'Phase7Pass123';

  try {
    const customerRegistration = await request('/auth/register', {
      method: 'POST',
      body: { name: 'Phase 7 Customer', email: customerEmail, password, role: 'CUSTOMER' },
    });
    assert.equal(customerRegistration.status, 201);
    assert.equal(customerRegistration.allowOrigin, browserOrigin);
    assert.ok(customerRegistration.data.data.token);
    assert.equal(customerRegistration.data.data.user.role, 'CUSTOMER');
    testUsers.push(customerRegistration.data.data.user._id);

    const collectorRegistration = await request('/auth/register', {
      method: 'POST',
      body: { name: 'Phase 7 Collector', email: collectorEmail, password, role: 'COLLECTOR' },
    });
    assert.equal(collectorRegistration.status, 201);
    assert.equal(collectorRegistration.allowOrigin, browserOrigin);
    assert.equal(collectorRegistration.data.data.user.role, 'COLLECTOR');
    testUsers.push(collectorRegistration.data.data.user._id);
    const collectorProfile = await Collector.findOne({ user: collectorRegistration.data.data.user._id });
    assert.equal(collectorProfile.verificationStatus, 'PENDING');
    assert.equal(collectorProfile.availability, false);
    await notifyCollectorReviewPending(collectorRegistration.data.data.user._id);
    const adminInbox = await request('/notifications?unreadOnly=true', { token: adminLogin.data.data.token });
    assert.equal(adminInbox.status, 200, JSON.stringify(adminInbox.data));
    assert.equal(adminInbox.data.data.notifications.filter((item) => item.relatedCollector === collectorProfile._id.toString()).length, 1);

    const duplicateRegistration = await request('/auth/register', {
      method: 'POST', body: { name: 'Duplicate', email: customerEmail, password, role: 'CUSTOMER' },
    });
    assert.equal(duplicateRegistration.status, 409);
    assert.equal(duplicateRegistration.data.success, false);

    const adminRegistration = await request('/auth/register', {
      method: 'POST', body: { name: 'Public Admin', email: adminEmail, password, role: 'ADMIN' },
    });
    assert.equal(adminRegistration.status, 400);
    assert.equal(await User.exists({ email: adminEmail }), null);

    const login = await request('/auth/login', {
      method: 'POST', body: { email: customerEmail, password },
    });
    assert.equal(login.status, 200);
    assert.equal(login.allowOrigin, browserOrigin);
    assert.equal(login.data.data.user.email, customerEmail);
    assert.ok(login.data.data.token);
    assert.equal(Object.hasOwn(login.data.data.user, 'password'), false);

    const invalidPassword = await request('/auth/login', {
      method: 'POST', body: { email: customerEmail, password: 'WrongPhase7Pass' },
    });
    assert.equal(invalidPassword.status, 401);
    assert.equal(invalidPassword.data.message, 'Invalid email or password');

    const rejectedOrigin = await request('/auth/login', {
      method: 'POST',
      origin: 'https://untrusted.example',
      body: { email: customerEmail, password },
    });
    assert.notEqual(rejectedOrigin.allowOrigin, 'https://untrusted.example');
  } finally {
    if (testUsers.length) {
      await Notification.deleteMany({ user: { $in: testUsers } });
      await Collector.deleteMany({ user: { $in: testUsers } });
      await User.deleteMany({ _id: { $in: testUsers } });
    }
    await mongoose.disconnect();
  }
});

after(async () => {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
});
