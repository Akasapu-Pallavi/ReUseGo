import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateDistanceKm } from '../src/services/geoService.js';
import { inspectCoordinatePair, validateServiceRadiusKm } from '../src/utils/locationValidation.js';

test('Haversine returns kilometers for known coordinates', () => {
  const distance = calculateDistanceKm(17.6868, 83.2185, 17.71, 83.3);
  assert.ok(distance > 8.5 && distance < 9.5, `Expected roughly 9 km, got ${distance}`);
});

test('distance between identical coordinates is zero', () => {
  assert.equal(calculateDistanceKm(17.6868, 83.2185, 17.6868, 83.2185), 0);
});

test('invalid latitude and longitude are rejected', () => {
  assert.throws(() => calculateDistanceKm(91, 83, 17, 83), /Latitude/);
  assert.throws(() => calculateDistanceKm(17, 181, 17, 83), /Longitude/);
});

test('zero origin and missing coordinates are unavailable', () => {
  assert.equal(inspectCoordinatePair(0, 0).available, false);
  assert.equal(inspectCoordinatePair(undefined, undefined).available, false);
  assert.throws(() => calculateDistanceKm(0, 0, 17, 83), /unavailable/);
});

test('service radius must be positive and capped', () => {
  assert.equal(validateServiceRadiusKm(10).valid, true);
  assert.equal(validateServiceRadiusKm(0).valid, false);
  assert.equal(validateServiceRadiusKm(251).valid, false);
});
