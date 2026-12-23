import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { z } from 'zod';
import { openJsonTables, createJsonKvBackend, defaultStorageDir } from '../lib/store.js';

const SCHEMAS = { items: z.object({ v: z.string() }).passthrough() };

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'cf-store-test-'));
}

test('records survive close/reopen and unit version is stamped', async () => {
  const dir = tmpDir();
  const store = await openJsonTables({ dir, name: 'demo', version: 1, tables: SCHEMAS });
  await store.tables.items.put('a', { v: 'x' });
  await store.close();
  const medium = JSON.parse(fs.readFileSync(path.join(dir, 'demo.json'), 'utf8'));
  assert.equal(medium.unit.name, 'demo');
  assert.equal(medium.unit.version, 1);
  const reopened = await openJsonTables({ dir, name: 'demo', version: 1, tables: SCHEMAS });
  assert.equal(reopened.tables.items.get('a')?.v, 'x');
  assert.equal(reopened.tables.items.size, 1);
  await reopened.close();
});

test('version mismatch fails loudly', async () => {
  const dir = tmpDir();
  const store = await openJsonTables({ dir, name: 'demo', version: 1, tables: SCHEMAS });
  await store.tables.items.put('a', { v: 'x' });
  await store.close();
  await assert.rejects(
    () => openJsonTables({ dir, name: 'demo', version: 2, tables: SCHEMAS }),
    (err) => err.code === 'version-mismatch',
  );
});

test('invalid records are backed up and skipped, writes are schema-validated', async () => {
  const dir = tmpDir();
  const store = await openJsonTables({ dir, name: 'demo', version: 1, tables: SCHEMAS });
  await store.tables.items.put('a', { v: 'x' });
  await store.close();
  // Corrupt the medium after close to simulate an old/invalid record.
  const file = path.join(dir, 'demo.json');
  const medium = JSON.parse(fs.readFileSync(file, 'utf8'));
  medium.tables.items.bad = { nonsense: true };
  fs.writeFileSync(file, JSON.stringify(medium));

  const seen = [];
  const reopened = await openJsonTables({
    dir, name: 'demo', version: 1, tables: SCHEMAS,
    onInvalidRecord: (table, key) => seen.push(`${table}/${key}`),
  });
  assert.deepEqual(seen, ['items/bad']);
  assert.equal(reopened.tables.items.get('bad'), undefined);
  assert.equal(reopened.tables.items.get('a')?.v, 'x');
  await assert.rejects(() => reopened.tables.items.put('b', { v: 42 }));
  await reopened.close();
});

test('deleteMany reports removed count; backend rejects version mismatch', async () => {
  const dir = tmpDir();
  const store = await openJsonTables({ dir, name: 'demo', version: 1, tables: SCHEMAS });
  await store.tables.items.put('a', { v: '1' });
  await store.tables.items.put('b', { v: '2' });
  assert.equal(await store.tables.items.deleteMany(['a', 'zzz']), 1);
  assert.equal(store.tables.items.size, 1);
  await store.close();
  const backend = createJsonKvBackend(dir);
  await assert.rejects(() => backend.kv.open({ name: 'demo', version: 3, tables: ['items'], hasGlobal: false }),
    (err) => err.code === 'version-mismatch');
  await backend.close();
});

test('defaultStorageDir resolves DSH_HOME with homedir fallback', () => {
  assert.equal(defaultStorageDir({ DSH_HOME: '/data/dsh' }), path.join('/data/dsh', 'storages'));
  assert.equal(defaultStorageDir({}), path.join(os.homedir(), '.dsh', 'storages'));
});
