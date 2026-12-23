/**
 * Self-hosted durable KV storage used when ctx.storageDomain has no routed
 * backend for this plugin's domain. Implements the documented StorageBackend /
 * KvFacet / KvUnit shapes from @deepseek-ai/dsh-storage and wraps the opened
 * unit into synchronous table handles matching the storageDomain KvTable API.
 *
 * Medium: one JSON file (atomic tmp+rename writes), unit version stamped so a
 * future layout change fails loudly instead of misreading old data.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import fsp from 'node:fs/promises';

class VersionMismatch extends Error {
  constructor(detail) {
    super(detail);
    this.code = 'version-mismatch';
  }
}

/** Create a StorageBackend whose kv facet stores units as JSON files under dir. */
export function createJsonKvBackend(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const units = new Map();
  return {
    async close() {
      for (const unit of units.values()) await unit.close();
      units.clear();
    },
    kv: {
      async open(descriptor) {
        const key = `${descriptor.name}.json`;
        const file = path.join(dir, key);
        let medium = null;
        try {
          medium = JSON.parse(await fsp.readFile(file, 'utf8'));
        } catch { /* fresh medium */ }
        if (medium) {
          const unit = medium.unit ?? {};
          if (unit.name !== descriptor.name || Number(unit.version) !== descriptor.version) {
            throw new VersionMismatch(
              `medium ${file} holds ${unit.name}@${unit.version}, expected ${descriptor.name}@${descriptor.version}`,
            );
          }
        }
        const state = medium ?? {
          unit: { name: descriptor.name, version: descriptor.version },
          tables: Object.fromEntries(descriptor.tables.map((t) => [t, {}])),
          global: null,
        };
        for (const table of descriptor.tables) {
          if (!state.tables[table] || typeof state.tables[table] !== 'object') state.tables[table] = {};
        }
        let writing = Promise.resolve();
        let closed = false;
        const flush = () => {
          writing = writing.then(async () => {
            const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
            await fsp.writeFile(tmp, JSON.stringify(state), 'utf8');
            await fsp.rename(tmp, file);
          });
          return writing;
        };
        const unit = {
          async loadAll() {
            return {
              tables: JSON.parse(JSON.stringify(state.tables)),
              global: state.global === undefined ? null : state.global,
            };
          },
          async putRecord(table, key, value) {
            if (closed) throw new Error('closed');
            state.tables[table][key] = value;
            await flush();
          },
          async deleteRecord(table, key) {
            if (closed) throw new Error('closed');
            const existed = key in state.tables[table];
            delete state.tables[table][key];
            if (existed) await flush();
          },
          async deleteRecords(table, keys) {
            if (closed) throw new Error('closed');
            let changed = false;
            for (const key of keys) {
              if (key in state.tables[table]) { delete state.tables[table][key]; changed = true; }
            }
            if (changed) await flush();
          },
          async setGlobal(value) {
            if (closed) throw new Error('closed');
            state.global = value;
            await flush();
          },
          async backupRecord(table, key) {
            const dir2 = path.join(dir, 'backup');
            fs.mkdirSync(dir2, { recursive: true });
            const target = path.join(dir2, `${descriptor.name}.${table}.${key}.${Date.now()}.json`);
            await fsp.writeFile(target, JSON.stringify(state.tables[table][key] ?? null), 'utf8');
            return target;
          },
          async close() {
            if (closed) return;
            closed = true;
            try { await flush(); } catch { /* best effort on close */ }
          },
        };
        units.set(descriptor.name, unit);
        return unit;
      },
    },
  };
}

/**
 * Open one unit and wrap it into synchronous table handles validated by the
 * provided zod schemas. Returns { tables, close, kind }.
 */
export async function openJsonTables({ dir, name, version, tables: schemas, onInvalidRecord }) {
  const backend = createJsonKvBackend(dir);
  let unit;
  try {
    unit = await backend.kv.open({ name, version, tables: Object.keys(schemas), hasGlobal: false });
  } catch (err) {
    await backend.close().catch(() => {});
    throw err;
  }
  const loaded = await unit.loadAll();
  const tables = {};
  for (const [tableName, schema] of Object.entries(schemas)) {
    const records = new Map();
    for (const [key, raw] of Object.entries(loaded.tables[tableName] ?? {})) {
      const parsed = schema.safeParse(raw);
      if (parsed.success) records.set(key, parsed.data);
      else {
        try { await unit.backupRecord(tableName, key); } catch { /* optional facet */ }
        onInvalidRecord?.(tableName, key);
      }
    }
    tables[tableName] = {
      get(key) { return records.get(key); },
      entries() { return records.entries(); },
      keys() { return records.keys(); },
      get size() { return records.size; },
      async put(key, value) {
        const parsed = schema.safeParse(value);
        if (!parsed.success) throw new Error(`invalid record for ${tableName}/${key}`);
        records.set(key, parsed.data);
        await unit.putRecord(tableName, key, parsed.data);
      },
      async delete(key) {
        const existed = records.delete(key);
        if (existed) await unit.deleteRecord(tableName, key);
        return existed;
      },
      async deleteMany(keys) {
        let n = 0;
        for (const key of keys) {
          if (records.delete(key)) { await unit.deleteRecord(tableName, key); n += 1; }
        }
        return n;
      },
      async update(key, fn) {
        const current = records.get(key);
        if (current === undefined) throw new Error(`missing record ${tableName}/${key}`);
        await tables[tableName].put(key, fn(current));
        return records.get(key);
      },
    };
  }
  return {
    kind: 'file',
    tables,
    async close() {
      await unit.close();
      await backend.close();
    },
  };
}

export function defaultStorageDir(env = process.env) {
  const home = String(env.DSH_HOME ?? '').trim() || path.join(os.homedir(), '.dsh');
  return path.join(home, 'storages');
}
