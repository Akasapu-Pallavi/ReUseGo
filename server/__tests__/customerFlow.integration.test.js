import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import Address from '../src/models/Address.js';
import Collector from '../src/models/Collector.js';
import PickupRequest from '../src/models/PickupRequest.js';
import User from '../src/models/User.js';

const baseUrl = process.env.API_URL || 'http://localhost:5000/api';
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

const addressBody = (label, addressLine) => ({
  fullName: 'Integration Test Customer',
  phone: '+919876543210',
  label,
  addressLine,
  city: 'Pune',
  state: 'Maharashtra',
  postalCode: '411001',
  latitude: 18.52,
  longitude: 73.85,
});

test('customer profile, address, category, and pickup workflows enforce ownership', async () => {
  assert.equal(await connectDB(), true, 'MongoDB must be available for this integration test');

  const suffix = randomUUID();
  const register = async (role, name) => {
    const result = await request('/auth/register', {
      method: 'POST',
      body: {
        name,
        email: `phase3-${name.toLowerCase()}-${suffix}@example.com`,
        password: 'Phase3Pass123',
        role,
      },
    });
    assert.equal(result.status, 201, `register ${role}`);
    testUsers.push(result.data.data.user._id);
    return result.data.data;
  };

  try {
    const customer = await register('CUSTOMER', 'Customer');
    const otherCustomer = await register('CUSTOMER', 'Other');
    const collector = await register('COLLECTOR', 'Collector');
    const collectorProfile = await Collector.findOne({ user: collector.user._id });
    assert.equal(collectorProfile.verificationStatus, 'PENDING');
    assert.equal(collectorProfile.availability, false);

    const profile = await request('/customer/profile', { token: customer.token });
    assert.equal(profile.status, 200);
    assert.equal(profile.data.data.user.email, customer.user.email);
    assert.equal(Object.hasOwn(profile.data.data.user, 'password'), false);

    const profileUpdated = await request('/customer/profile', {
      method: 'PATCH',
      token: customer.token,
      body: { name: 'Updated Integration Customer', phone: '+919999999999' },
    });
    assert.equal(profileUpdated.status, 200);
    assert.equal(profileUpdated.data.data.user.name, 'Updated Integration Customer');
    assert.equal(profileUpdated.data.data.user.role, 'CUSTOMER');
    assert.equal(profileUpdated.data.data.user.status, 'ACTIVE');
    assert.equal(Object.hasOwn(profileUpdated.data.data.user, 'verificationStatus'), false);
    const refreshedProfile = await request('/customer/profile', { token: customer.token });
    assert.equal(refreshedProfile.status, 200);
    assert.equal(refreshedProfile.data.data.user.name, 'Updated Integration Customer');
    assert.equal(refreshedProfile.data.data.user.phone, '+919999999999');
    const roleTampering = await request('/customer/profile', {
      method: 'PATCH',
      token: customer.token,
      body: { role: 'ADMIN' },
    });
    assert.equal(roleTampering.status, 400);
    const wrongCurrentPassword = await request('/customer/profile/password', {
      method: 'PATCH', token: customer.token,
      body: { currentPassword: 'WrongPhase3Pass', newPassword: 'NewPhase3Pass456' },
    });
    assert.equal(wrongCurrentPassword.status, 400);
    const passwordChanged = await request('/customer/profile/password', {
      method: 'PATCH', token: customer.token,
      body: { currentPassword: 'Phase3Pass123', newPassword: 'NewPhase3Pass456' },
    });
    assert.equal(passwordChanged.status, 200);
    const oldPasswordLogin = await request('/auth/login', {
      method: 'POST', body: { email: customer.user.email, password: 'Phase3Pass123' },
    });
    assert.equal(oldPasswordLogin.status, 401);
    const updatedPasswordLogin = await request('/auth/login', {
      method: 'POST', body: { email: customer.user.email, password: 'NewPhase3Pass456' },
    });
    assert.equal(updatedPasswordLogin.status, 200);

    const firstAddress = await request('/customer/addresses', {
      method: 'POST', token: customer.token, body: addressBody('Home', '10 Phase Street'),
    });
    assert.equal(firstAddress.status, 201);
    assert.equal(firstAddress.data.data.address.isDefault, true);
    const firstAddressId = firstAddress.data.data.address._id;

    const secondAddress = await request('/customer/addresses', {
      method: 'POST', token: customer.token, body: addressBody('Work', '20 Phase Street'),
    });
    assert.equal(secondAddress.status, 201);
    const secondAddressId = secondAddress.data.data.address._id;

    const addressEdited = await request(`/customer/addresses/${secondAddressId}`, {
      method: 'PATCH', token: customer.token,
      body: { addressLine: '21 Updated Street', city: 'Mumbai' },
    });
    assert.equal(addressEdited.status, 200);
    assert.equal(addressEdited.data.data.address.addressLine, '21 Updated Street');
    const addressDefault = await request(`/customer/addresses/${secondAddressId}/default`, {
      method: 'PATCH', token: customer.token, body: {},
    });
    assert.equal(addressDefault.status, 200);
    assert.equal(addressDefault.data.data.address.isDefault, true);

    const addressList = await request('/customer/addresses', { token: customer.token });
    assert.equal(addressList.status, 200);
    assert.equal(addressList.data.data.addresses.length, 2);
    assert.equal(addressList.data.data.addresses.filter((address) => address.isDefault).length, 1);
    assert.equal(addressList.data.data.addresses.some((address) => address._id === firstAddressId), true);
    const foreignAddressUpdate = await request(`/customer/addresses/${firstAddressId}`, {
      method: 'PATCH', token: otherCustomer.token, body: { city: 'Unauthorized' },
    });
    assert.equal(foreignAddressUpdate.status, 404);
    const addressDeleted = await request(`/customer/addresses/${secondAddressId}`, {
      method: 'DELETE', token: customer.token,
    });
    assert.equal(addressDeleted.status, 200);
    const remainingAddresses = await request('/customer/addresses', { token: customer.token });
    assert.equal(remainingAddresses.data.data.addresses.length, 1);
    assert.equal(remainingAddresses.data.data.addresses[0].isDefault, true);

    const categories = await request('/customer/categories', { token: customer.token });
    assert.equal(categories.status, 200);
    assert.ok(categories.data.data.categories.length > 0);
    const category = categories.data.data.categories[0];
    assert.equal(typeof category.basePrice, 'number');

    const pickupDate = new Date().toISOString().slice(0, 10);
    const weight = Math.max(category.minQuantity, 1);
    const invalidWeight = await request('/customer/pickups', {
      method: 'POST', token: customer.token,
      body: { addressId: firstAddressId, categoryId: category._id, estimatedWeight: category.maxQuantity + 1, pickupDate, timeSlot: 'MORNING' },
    });
    assert.equal(invalidWeight.status, 400);
    const pickupBody = {
      addressId: firstAddressId,
      categoryId: category._id,
      estimatedWeight: weight,
      pickupDate,
      timeSlot: 'AFTERNOON',
      notes: 'Use side entrance',
    };
    const pickupCreated = await request('/customer/pickups', {
      method: 'POST', token: customer.token, body: pickupBody,
    });
    assert.equal(pickupCreated.status, 201);
    const pickup = pickupCreated.data.data.pickup;
    assert.equal(pickup.estimatedValue, Math.round(weight * category.basePrice * 100) / 100);
    assert.equal(pickup.statusHistory[0].status, 'PENDING');
    assert.equal(pickup.addressSnapshot.addressLine, '10 Phase Street');
    const savedAddressEditedAfterPickup = await request(`/customer/addresses/${firstAddressId}`, {
      method: 'PATCH', token: customer.token, body: { addressLine: '99 Later Street' },
    });
    assert.equal(savedAddressEditedAfterPickup.status, 200);

    const ownPickups = await request('/customer/pickups/my', { token: customer.token });
    assert.equal(ownPickups.status, 200);
    assert.ok(ownPickups.data.data.pickups.some((item) => item._id === pickup._id));
    const pickupDetail = await request(`/customer/pickups/${pickup._id}`, { token: customer.token });
    assert.equal(pickupDetail.status, 200);
    assert.equal(pickupDetail.data.data.pickup.addressSnapshot.addressLine, '10 Phase Street');
    const foreignPickupDetail = await request(`/customer/pickups/${pickup._id}`, { token: otherCustomer.token });
    assert.equal(foreignPickupDetail.status, 404);
    const foreignPickupUpdate = await request(`/customer/pickups/${pickup._id}/cancel`, {
      method: 'PATCH', token: otherCustomer.token, body: {},
    });
    assert.equal(foreignPickupUpdate.status, 404);

    const categoriesAsCollector = await request('/customer/categories', { token: collector.token });
    assert.equal(categoriesAsCollector.status, 403);
    const dashboardUnauthenticated = await request('/customer/dashboard');
    assert.equal(dashboardUnauthenticated.status, 401);
    const dashboard = await request('/customer/dashboard', { token: customer.token });
    assert.equal(dashboard.status, 200);
    assert.ok(dashboard.data.data.summary.totalPickups >= 1);

    const pickupCancelled = await request(`/customer/pickups/${pickup._id}/cancel`, {
      method: 'PATCH', token: customer.token, body: {},
    });
    assert.equal(pickupCancelled.status, 200);
    assert.equal(pickupCancelled.data.data.pickup.status, 'CANCELLED');
    assert.ok(pickupCancelled.data.data.pickup.statusHistory.some((entry) => entry.status === 'CANCELLED'));

    const secondPickup = await request('/customer/pickups', {
      method: 'POST', token: customer.token, body: pickupBody,
    });
    assert.equal(secondPickup.status, 201);
    await PickupRequest.updateOne(
      { _id: secondPickup.data.data.pickup._id, customer: customer.user._id },
      {
        $set: { status: 'COMPLETED', actualWeight: weight, finalValue: 12 },
        $push: { statusHistory: { status: 'COMPLETED', note: 'Integration test fixture' } },
      }
    );
    const completedCancellation = await request(`/customer/pickups/${secondPickup.data.data.pickup._id}/cancel`, {
      method: 'PATCH', token: customer.token, body: {},
    });
    assert.equal(completedCancellation.status, 409);
  } finally {
    if (testUsers.length) {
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
