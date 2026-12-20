import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSeed, seedPath } from '../scripts/build-seed.js';

test('supabase/seed.sql збігається з data/catalog (запусти npm run build:seed)', async () => {
  assert.equal(readFileSync(seedPath, 'utf8'), await buildSeed());
});
