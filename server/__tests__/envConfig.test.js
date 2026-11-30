import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMongoConnectionHint } from '../src/config/db.js';
import { assertProductionConfiguration, getServerPort } from '../src/config/env.js';

const validProductionConfig = {
  isProduction: true,
  mongoUri: 'mongodb+srv://example.invalid/reusego',
  jwtSecret: 'a-production-secret-with-at-least-32-characters',
  clientOrigins: ['https://reusego.example.com'],
  port: 5000,
};

test('production configuration rejects missing required settings without printing values', () => {
  assert.throws(
    () => assertProductionConfiguration({ ...validProductionConfig, jwtSecret: 'short' }),
    /JWT_SECRET/
  );
  assert.throws(
    () => assertProductionConfiguration({ ...validProductionConfig, clientOrigins: [] }),
    /CLIENT_ORIGIN/
  );
});

test('production HTTP startup configuration can be valid while the database is unavailable', () => {
  assert.doesNotThrow(() => assertProductionConfiguration({ ...validProductionConfig, mongoUri: '' }));
});

test('MongoDB startup diagnostics give actionable hints without including error messages', () => {
  assert.match(
    getMongoConnectionHint({ code: 18, message: 'mongodb://user:password@host' }),
    /database username and password/
  );
  assert.match(
    getMongoConnectionHint({ name: 'MongooseServerSelectionError', message: 'mongodb://user:password@host' }),
    /network access IP allowlist/
  );
  assert.match(getMongoConnectionHint({ code: 'ENOTFOUND' }), /cluster hostname/);
  assert.doesNotMatch(getMongoConnectionHint({ message: 'mongodb://user:password@host' }), /password@host/);
});

test('production CORS origins must be exact HTTPS origins', () => {
  for (const origin of [
    'http://reusego.example.com',
    'https://reusego.example.com/path',
    'https://*.vercel.app',
  ]) {
    assert.throws(
      () => assertProductionConfiguration({ ...validProductionConfig, clientOrigins: [origin] }),
      /HTTPS origins only/
    );
  }
});

test('production configuration accepts required values and development mode keeps local defaults', () => {
  assert.doesNotThrow(() => assertProductionConfiguration(validProductionConfig));
  assert.doesNotThrow(() => assertProductionConfiguration({ isProduction: false }));
});

test('Render PORT takes precedence over the local SERVER_PORT setting', () => {
  assert.equal(getServerPort({ PORT: '10000', SERVER_PORT: '5000' }), 10000);
  assert.equal(getServerPort({ SERVER_PORT: '5170' }), 5170);
});
