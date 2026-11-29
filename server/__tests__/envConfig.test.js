import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assertProductionConfiguration } from '../src/config/env.js';

const validProductionConfig = {
  isProduction: true,
  mongoUri: 'mongodb+srv://example.invalid/reusego',
  jwtSecret: 'a-production-secret-with-at-least-32-characters',
  clientOrigins: ['https://reusego.example.com'],
  port: 5000,
};

test('production configuration rejects missing required settings without printing values', () => {
  assert.throws(
    () => assertProductionConfiguration({ ...validProductionConfig, mongoUri: '' }),
    /MONGODB_URI/
  );
  assert.throws(
    () => assertProductionConfiguration({ ...validProductionConfig, jwtSecret: 'short' }),
    /JWT_SECRET/
  );
  assert.throws(
    () => assertProductionConfiguration({ ...validProductionConfig, clientOrigins: [] }),
    /CLIENT_ORIGIN/
  );
});

test('production configuration accepts required values and development mode keeps local defaults', () => {
  assert.doesNotThrow(() => assertProductionConfiguration(validProductionConfig));
  assert.doesNotThrow(() => assertProductionConfiguration({ isProduction: false }));
});
