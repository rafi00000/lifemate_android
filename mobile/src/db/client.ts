import { Platform } from 'react-native';
import { runMigrations } from './migrations';
import { LocalDbError, type SqliteDatabase } from './types';

export const DB_NAME = 'lifemate.db';

let dbPromise: Promise<SqliteDatabase> | null = null;
let overrideDb: SqliteDatabase | null = null;

async function configureDatabase(db: SqliteDatabase): Promise<void> {
  // WAL provides crash-safe atomic commits and non-blocking reads on Android.
  if (Platform.OS !== 'web') {
    await db.execAsync('PRAGMA journal_mode = WAL;');
    await db.execAsync('PRAGMA synchronous = NORMAL;');
  }
  await db.execAsync('PRAGMA busy_timeout = 5000;');
  await db.execAsync('PRAGMA foreign_keys = ON;');

  const integrity = await db.getFirstAsync<{ quick_check: string }>('PRAGMA quick_check;');
  if (integrity && integrity.quick_check !== 'ok') {
    throw new LocalDbError(
      'INTEGRITY',
      'Local database integrity check failed. Restore from a backup in Settings.',
    );
  }

  await runMigrations(db);

  // Ensure the singleton local owner profile row always exists.
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT OR IGNORE INTO profile (id, name, currency, default_reminder_time, setup_complete, created_at, updated_at)
     VALUES (1, 'Friend', 'BDT', '09:00', 0, ?, ?)`,
    now,
    now,
  );
}

async function openNativeDatabase(): Promise<SqliteDatabase> {
  // Lazy require so Jest (Node) can inject a real `node:sqlite` test database
  // without loading React Native native modules.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const SQLite = require('expo-sqlite') as typeof import('expo-sqlite');
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  await configureDatabase(db as unknown as SqliteDatabase);
  return db as unknown as SqliteDatabase;
}

export async function getDb(): Promise<SqliteDatabase> {
  if (overrideDb) return overrideDb;
  dbPromise ??= openNativeDatabase().catch((err) => {
    dbPromise = null;
    throw err;
  });
  return dbPromise;
}

/**
 * Injects an already-created database (e.g., in-memory `node:sqlite` in Jest)
 * and runs pragmas + migrations against it.
 */
export async function initDbForTesting(db: SqliteDatabase): Promise<SqliteDatabase> {
  overrideDb = db;
  dbPromise = null;
  await configureDatabase(db);
  return db;
}

export async function closeDb(): Promise<void> {
  if (overrideDb) {
    await overrideDb.closeAsync?.();
    overrideDb = null;
  }
  if (dbPromise) {
    const db = await dbPromise.catch(() => null);
    dbPromise = null;
    await db?.closeAsync?.();
  }
}

export async function checkDbIntegrity(): Promise<{ ok: boolean; detail: string }> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ integrity_check: string }>('PRAGMA integrity_check;');
  const detail = row?.integrity_check ?? 'ok';
  return { ok: detail === 'ok', detail };
}
