import assert from 'node:assert/strict';
import { test } from 'node:test';
import app from '../src/app.js';

test('API rate limiting accepts forwarded client IP through one trusted proxy hop', async () => {
  assert.equal(app.get('trust proxy'), 1);

  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  const originalConsoleError = console.error;
  const errors = [];
  console.error = (...args) => errors.push(args.join(' '));

  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/health`, {
      headers: { 'X-Forwarded-For': '198.51.100.42' },
    });

    assert.equal(response.status, 200);
    assert.equal(errors.some((message) => message.includes('ERR_ERL_UNEXPECTED_X_FORWARDED_FOR')), false);
  } finally {
    console.error = originalConsoleError;
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});
