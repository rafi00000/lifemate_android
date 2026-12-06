import { getDb } from '../client';
import { generateId, LocalDbError } from '../types';
import { createExpense } from './expenses';
import type {
  BudgetAlert,
  Expense,
  ExpenseCategory,
  QuickSpend,
  Wallet,
  WalletTransaction,
  WalletTransactionType,
  WalletType,
} from '@/types/api';
import { monthRange } from '@/utils/date';

interface WalletRow {
  id: string;
  name: string;
  type: WalletType;
  icon: string;
  color: string;
  balance: number;
  created_at: string;
  updated_at: string;
}

interface WalletTxRow {
  id: string;
  type: WalletTransactionType;
  wallet_id: string;
  to_wallet_id: string | null;
  amount: number;
  source: string;
  note: string;
  date: string;
  created_at: string;
}

interface QuickSpendRow {
  id: string;
  label: string;
  amount: number;
  category: ExpenseCategory;
  wallet_id: string | null;
  note: string;
  created_at: string;
}

const mapWallet = (r: WalletRow): Wallet => ({
  id: r.id,
  name: r.name,
  type: r.type,
  icon: r.icon,
  color: r.color,
  balance: r.balance,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const mapTx = (r: WalletTxRow): WalletTransaction => ({
  id: r.id,
  type: r.type,
  walletId: r.wallet_id,
  toWalletId: r.to_wallet_id,
  amount: r.amount,
  source: r.source,
  note: r.note,
  date: r.date,
  createdAt: r.created_at,
});

const mapQuickSpend = (r: QuickSpendRow): QuickSpend => ({
  id: r.id,
  label: r.label,
  amount: r.amount,
  category: r.category,
  walletId: r.wallet_id,
  note: r.note,
  createdAt: r.created_at,
});

export const WALLET_PRESETS: { name: string; type: WalletType; icon: string; color: string }[] = [
  { name: 'Cash', type: 'cash', icon: 'dollar-sign', color: '#4F7A6F' },
  { name: 'bKash', type: 'bkash', icon: 'smartphone', color: '#D12053' },
  { name: 'Nagad', type: 'nagad', icon: 'zap', color: '#E07A2F' },
  { name: 'Bank', type: 'bank', icon: 'briefcase', color: '#5D80B6' },
];

export async function listWallets(): Promise<Wallet[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<WalletRow>('SELECT * FROM wallets ORDER BY created_at ASC');
  return rows.map(mapWallet);
}

export async function getWallet(id: string): Promise<Wallet> {
  const db = await getDb();
  const row = await db.getFirstAsync<WalletRow>('SELECT * FROM wallets WHERE id = ?', id);
  if (!row) throw new LocalDbError('NOT_FOUND', 'Wallet not found.');
  return mapWallet(row);
}

export async function createWallet(input: {
  name: string;
  type: WalletType;
  icon?: string;
  color?: string;
  balance?: number;
}): Promise<Wallet> {
  const name = input.name.trim();
  if (!name || name.length > 40) throw new LocalDbError('VALIDATION', 'Enter a wallet name (max 40 characters).');
  const balance = input.balance ?? 0;
  if (!Number.isInteger(balance) || balance < -100_000_000_000 || balance > 100_000_000_000) {
    throw new LocalDbError('VALIDATION', 'Enter a valid balance.');
  }

  const db = await getDb();
  const id = generateId();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO wallets (id, name, type, icon, color, balance, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    name,
    input.type,
    input.icon || 'credit-card',
    input.color || '#4F7A6F',
    balance,
    now,
    now,
  );
  return getWallet(id);
}

export async function updateWallet(
  id: string,
  patch: Partial<{ name: string; type: WalletType; icon: string; color: string; balance: number }>,
): Promise<Wallet> {
  const db = await getDb();
  const existing = await getWallet(id);
  const name = patch.name !== undefined ? patch.name.trim() : existing.name;
  if (!name || name.length > 40) throw new LocalDbError('VALIDATION', 'Enter a wallet name (max 40 characters).');
  const balance = patch.balance !== undefined ? patch.balance : existing.balance;
  if (!Number.isInteger(balance) || balance < -100_000_000_000 || balance > 100_000_000_000) {
    throw new LocalDbError('VALIDATION', 'Enter a valid balance.');
  }

  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE wallets SET name = ?, type = ?, icon = ?, color = ?, balance = ?, updated_at = ? WHERE id = ?`,
    name,
    patch.type ?? existing.type,
    patch.icon ?? existing.icon,
    patch.color ?? existing.color,
    balance,
    now,
    id,
  );
  return getWallet(id);
}

export async function deleteWallet(id: string): Promise<void> {
  const db = await getDb();
  const res = await db.runAsync('DELETE FROM wallets WHERE id = ?', id);
  if (res.changes === 0) throw new LocalDbError('NOT_FOUND', 'Wallet not found.');
}

export async function seedStarterWallets(): Promise<Wallet[]> {
  const existing = await listWallets();
  if (existing.length > 0) return existing;
  for (const p of WALLET_PRESETS) {
    await createWallet({ name: p.name, type: p.type, icon: p.icon, color: p.color, balance: 0 });
  }
  return listWallets();
}

/** Logs income and atomically credits the chosen wallet. */
export async function recordIncome(input: {
  walletId: string;
  amount: number;
  source: string;
  note?: string;
  date: string;
}): Promise<WalletTransaction> {
  if (!Number.isInteger(input.amount) || input.amount <= 0 || input.amount > 100_000_000_000) {
    throw new LocalDbError('VALIDATION', 'Enter a valid income amount.');
  }
  const db = await getDb();
  await getWallet(input.walletId);
  const id = generateId();
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO wallet_transactions (id, type, wallet_id, to_wallet_id, amount, source, note, date, created_at)
       VALUES (?, 'income', ?, NULL, ?, ?, ?, ?, ?)`,
      id,
      input.walletId,
      input.amount,
      input.source.trim().slice(0, 60) || 'Income',
      (input.note ?? '').trim().slice(0, 200),
      input.date,
      now,
    );
    await db.runAsync('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE id = ?', input.amount, now, input.walletId);
  });
  const row = await db.getFirstAsync<WalletTxRow>('SELECT * FROM wallet_transactions WHERE id = ?', id);
  return mapTx(row!);
}

/** Atomically transfers money between two local wallets (e.g., Bank -> bKash, Cash -> Bank). */
export async function recordTransfer(input: {
  fromWalletId: string;
  toWalletId: string;
  amount: number;
  note?: string;
  date: string;
}): Promise<WalletTransaction> {
  if (input.fromWalletId === input.toWalletId) {
    throw new LocalDbError('VALIDATION', 'Pick two different wallets to transfer between.');
  }
  if (!Number.isInteger(input.amount) || input.amount <= 0 || input.amount > 100_000_000_000) {
    throw new LocalDbError('VALIDATION', 'Enter a valid transfer amount.');
  }
  const db = await getDb();
  await getWallet(input.fromWalletId);
  await getWallet(input.toWalletId);
  const id = generateId();
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO wallet_transactions (id, type, wallet_id, to_wallet_id, amount, source, note, date, created_at)
       VALUES (?, 'transfer', ?, ?, ?, 'Transfer', ?, ?, ?)`,
      id,
      input.fromWalletId,
      input.toWalletId,
      input.amount,
      (input.note ?? '').trim().slice(0, 200),
      input.date,
      now,
    );
    await db.runAsync('UPDATE wallets SET balance = balance - ?, updated_at = ? WHERE id = ?', input.amount, now, input.fromWalletId);
    await db.runAsync('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE id = ?', input.amount, now, input.toWalletId);
  });
  const row = await db.getFirstAsync<WalletTxRow>('SELECT * FROM wallet_transactions WHERE id = ?', id);
  return mapTx(row!);
}

/** Deletes an income or transfer transaction and reverses its wallet balance impact atomically. */
export async function deleteWalletTransaction(id: string): Promise<void> {
  const db = await getDb();
  const tx = await db.getFirstAsync<WalletTxRow>('SELECT * FROM wallet_transactions WHERE id = ?', id);
  if (!tx) throw new LocalDbError('NOT_FOUND', 'Transaction not found.');
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    if (tx.type === 'income') {
      await db.runAsync('UPDATE wallets SET balance = balance - ?, updated_at = ? WHERE id = ?', tx.amount, now, tx.wallet_id);
    } else if (tx.type === 'transfer') {
      await db.runAsync('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE id = ?', tx.amount, now, tx.wallet_id);
      if (tx.to_wallet_id) {
        await db.runAsync('UPDATE wallets SET balance = balance - ?, updated_at = ? WHERE id = ?', tx.amount, now, tx.to_wallet_id);
      }
    }
    await db.runAsync('DELETE FROM wallet_transactions WHERE id = ?', id);
  });
}

export async function listWalletTransactions(limit = 30): Promise<WalletTransaction[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<WalletTxRow>(
    'SELECT * FROM wallet_transactions ORDER BY date DESC, created_at DESC LIMIT ?',
    limit,
  );
  return rows.map(mapTx);
}

export async function getMonthIncomeTotal(month: string): Promise<number> {
  const db = await getDb();
  const { start, end } = monthRange(month);
  const row = await db.getFirstAsync<{ total: number | null }>(
    `SELECT SUM(amount) AS total FROM wallet_transactions WHERE type = 'income' AND date >= ? AND date < ?`,
    start,
    end,
  );
  return row?.total ?? 0;
}

// --- 1-Tap Quick-Spend Shortcuts ---

export async function listQuickSpends(): Promise<QuickSpend[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<QuickSpendRow>('SELECT * FROM quick_spends ORDER BY created_at ASC');
  return rows.map(mapQuickSpend);
}

export async function createQuickSpend(input: {
  label: string;
  amount: number;
  category: ExpenseCategory;
  walletId?: string | null;
  note?: string;
}): Promise<QuickSpend> {
  const label = input.label.trim();
  if (!label || label.length > 40) throw new LocalDbError('VALIDATION', 'Enter a short label (max 40 characters).');
  if (!Number.isInteger(input.amount) || input.amount <= 0 || input.amount > 100_000_000_000) {
    throw new LocalDbError('VALIDATION', 'Enter a valid amount.');
  }
  const db = await getDb();
  const id = generateId();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO quick_spends (id, label, amount, category, wallet_id, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    id,
    label,
    input.amount,
    input.category.trim(),
    input.walletId ?? null,
    (input.note ?? '').trim().slice(0, 150),
    now,
  );
  const row = await db.getFirstAsync<QuickSpendRow>('SELECT * FROM quick_spends WHERE id = ?', id);
  return mapQuickSpend(row!);
}

export async function deleteQuickSpend(id: string): Promise<void> {
  const db = await getDb();
  const res = await db.runAsync('DELETE FROM quick_spends WHERE id = ?', id);
  if (res.changes === 0) throw new LocalDbError('NOT_FOUND', 'Shortcut not found.');
}

/** One-tap execution of a Quick-Spend shortcut -> creates Expense + deducts Wallet + computes budget alerts. */
export async function triggerQuickSpend(id: string, date: string): Promise<{ data: Expense; alerts: BudgetAlert[] }> {
  const db = await getDb();
  const row = await db.getFirstAsync<QuickSpendRow>('SELECT * FROM quick_spends WHERE id = ?', id);
  if (!row) throw new LocalDbError('NOT_FOUND', 'Shortcut not found.');
  return createExpense({
    amount: row.amount,
    category: row.category,
    note: row.note || row.label,
    date,
    walletId: row.wallet_id,
  });
}
