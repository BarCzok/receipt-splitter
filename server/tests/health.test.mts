import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildApp } from '../src/app.mts';
import { readConfig } from '../src/config.mts';

test('Health works without AI or credentials', async t => {
  const app = buildApp(readConfig({}));
  t.after(() => app.close());
  const response = await app.inject('/health');
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { status: 'ok' });
});
