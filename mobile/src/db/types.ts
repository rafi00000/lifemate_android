export type SqlParam = string | number | null | Uint8Array;

export interface SqlRunResult {
  changes: number;
  lastInsertRowId: number;
}

/**
 * Minimal async SQLite interface matching `expo-sqlite`'s `SQLiteDatabase`.
 * Keeps the repository layer cleanly testable against Node's native `node:sqlite`
 * in Jest without mocking SQL queries.
 */
export interface SqliteDatabase {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, ...params: SqlParam[]): Promise<SqlRunResult>;
  getFirstAsync<T>(source: string, ...params: SqlParam[]): Promise<T | null>;
  getAllAsync<T>(source: string, ...params: SqlParam[]): Promise<T[]>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
  closeAsync?: () => Promise<void>;
}

/** Generates a collision-resistant local record ID (24 lowercase hex chars). */
export function generateId(): string {
  const bytes = new Uint8Array(12);
  const cryptoObj = globalThis.crypto as { getRandomValues?: (arr: Uint8Array) => Uint8Array } | undefined;
  if (cryptoObj?.getRandomValues) {
    cryptoObj.getRandomValues(bytes);
  } else {
    const now = Date.now();
    bytes[0] = (now >>> 24) & 0xff;
    bytes[1] = (now >>> 16) & 0xff;
    bytes[2] = (now >>> 8) & 0xff;
    bytes[3] = now & 0xff;
    for (let i = 4; i < 12; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export class LocalDbError extends Error {
  constructor(
    public readonly code: 'VALIDATION' | 'NOT_FOUND' | 'CONFLICT' | 'INTEGRITY',
    message: string,
  ) {
    super(message);
    this.name = 'LocalDbError';
  }
}
