import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getRoleHomePath, isRoleAllowed } from './roleRoutes.js';
import { getRoleNavigationItems, publicNavigationItems } from './roleNavigation.js';

test('role home paths preserve the customer, collector, admin, and center destinations', () => {
  assert.equal(getRoleHomePath('CUSTOMER'), '/dashboard');
  assert.equal(getRoleHomePath('COLLECTOR'), '/collector/dashboard');
  assert.equal(getRoleHomePath('RECYCLING_CENTER'), '/recycling-center/dashboard');
  assert.equal(getRoleHomePath('ADMIN'), '/admin');
});

test('unsupported roles have no destination and cannot pass role-restricted routes', () => {
  assert.equal(getRoleHomePath('UNSUPPORTED'), null);
  assert.equal(getRoleHomePath('constructor'), null);
  assert.equal(isRoleAllowed('RECYCLING_CENTER', ['RECYCLING_CENTER']), true);
  assert.equal(isRoleAllowed('CUSTOMER', ['RECYCLING_CENTER']), false);
  assert.equal(isRoleAllowed('CUSTOMER'), true);
});

test('role navigation contains only distinct destinations for the signed-in role', () => {
  const expectedRoutes = {
    CUSTOMER: ['/dashboard', '/pickups', '/categories', '/addresses', '/profile'],
    COLLECTOR: ['/collector/dashboard', '/collector/requests', '/collector/active-pickup', '/collector/history', '/collector/earnings', '/collector/profile'],
    RECYCLING_CENTER: ['/recycling-center/dashboard', '/recycling-center/pickups', '/recycling-center/inventory', '/recycling-center/profile'],
    ADMIN: ['/admin', '/admin/collectors', '/admin/matching', '/admin/recycling-centers'],
  };

  for (const [role, routes] of Object.entries(expectedRoutes)) {
    const destinations = getRoleNavigationItems(role).map((item) => item.to);
    assert.deepEqual(destinations, routes);
    assert.equal(new Set(destinations).size, destinations.length);
  }
  assert.deepEqual(getRoleNavigationItems('UNSUPPORTED'), []);
  assert.deepEqual(getRoleNavigationItems('constructor'), []);
  assert.deepEqual(getRoleNavigationItems(undefined), []);
  assert.deepEqual(publicNavigationItems.map((item) => item.to), ['/', '/how-it-works', '/pricing']);
});
