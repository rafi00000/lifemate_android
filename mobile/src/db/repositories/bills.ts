import { getDb } from '../client';
import { generateId, LocalDbError } from '../types';
import { alertsForExpenseDelta } from './expenses';
import {
  type Bill,
  type BillInput,
  type BillRecurrence,
  type BudgetAlert,
  type ExpenseCategory,
} from '@/types/api';
import { monthKey, nextOccurrence, parseParts } from '@/utils/date';

interface BillRow {
  id: string;
  name: string;
  amount: number;
  category: ExpenseCategory;
  due_date: string;
  recurrence: BillRecurrence;
  anchor_day: number;
  reminder_days_before: number | null;
  notes: string;
  is_paid: number;
  last_payment_due_date: string | null;
  last_payment_paid_on: string | null;
  last_payment_expense_id: string | null;
  created_at: string;
  updated_at: string;
}

const mapBill = (r: BillRow): Bill => ({
  id: r.id,
  name: r.name,
  amount: r.amount,
  category: r.category,
  dueDate: r.due_date,
  recurrence: r.recurrence,
  anchorDay: r.anchor_day,
  reminderDaysBefore: r.reminder_days_before,
  notes: r.notes,
  isPaid: r.is_paid === 1,
  lastPayment:
    r.last_payment_due_date && r.last_payment_paid_on
      ? {
          dueDate: r.last_payment_due_date,
          paidOn: r.last_payment_paid_on,
          expense: r.last_payment_expense_id,
        }
      : null,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

function validateBillInput(input: BillInput) {
  const name = input.name.trim();
  if (!name || name.length > 100) throw new LocalDbError('VALIDATION', 'Enter a bill name (max 100 characters).');
  if (!Number.isInteger(input.amount) || input.amount <= 0 || input.amount > 100_000_000_000) {
    throw new LocalDbError('VALIDATION', 'Enter a valid bill amount.');
  }
  const cat = input.category.trim();
  if (!cat || cat.length > 40) throw new LocalDbError('VALIDATION', 'Select a valid category.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dueDate)) throw new LocalDbError('VALIDATION', 'Select a valid due date.');
  if (input.reminderDaysBefore !== null && (input.reminderDaysBefore < 0 || input.reminderDaysBefore > 14)) {
    throw new LocalDbError('VALIDATION', 'Reminder lead days must be between 0 and 14.');
  }
  if (input.notes.trim().length > 500) throw new LocalDbError('VALIDATION', 'Notes are too long.');
}

export async function listBills(status: 'unpaid' | 'paid' | 'all' = 'unpaid'): Promise<Bill[]> {
  const db = await getDb();
  const where = status === 'all' ? '' : `WHERE is_paid = ${status === 'paid' ? 1 : 0}`;
  const rows = await db.getAllAsync<BillRow>(`SELECT * FROM bills ${where} ORDER BY due_date ASC, name ASC`);
  return rows.map(mapBill);
}

export async function getBill(id: string): Promise<Bill> {
  const db = await getDb();
  const row = await db.getFirstAsync<BillRow>('SELECT * FROM bills WHERE id = ?', id);
  if (!row) throw new LocalDbError('NOT_FOUND', 'Bill not found.');
  return mapBill(row);
}

export async function createBill(input: BillInput): Promise<Bill> {
  validateBillInput(input);
  const db = await getDb();
  const id = generateId();
  const now = new Date().toISOString();
  const anchorDay = parseParts(input.dueDate).d;

  await db.runAsync(
    `INSERT INTO bills
      (id, name, amount, category, due_date, recurrence, anchor_day, reminder_days_before, notes, is_paid, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    id,
    input.name.trim(),
    input.amount,
    input.category,
    input.dueDate,
    input.recurrence,
    anchorDay,
    input.reminderDaysBefore,
    input.notes.trim(),
    now,
    now,
  );
  return getBill(id);
}

export async function updateBill(id: string, patch: Partial<BillInput>): Promise<Bill> {
  const db = await getDb();
  const existing = await getBill(id);
  const next: BillInput = {
    name: patch.name !== undefined ? patch.name.trim() : existing.name,
    amount: patch.amount ?? existing.amount,
    category: patch.category ?? existing.category,
    dueDate: patch.dueDate ?? existing.dueDate,
    recurrence: patch.recurrence ?? existing.recurrence,
    reminderDaysBefore: patch.reminderDaysBefore !== undefined ? patch.reminderDaysBefore : existing.reminderDaysBefore,
    notes: patch.notes !== undefined ? patch.notes.trim() : existing.notes,
  };
  validateBillInput(next);
  const anchorDay = patch.dueDate ? parseParts(patch.dueDate).d : existing.anchorDay;
  const now = new Date().toISOString();

  await db.runAsync(
    `UPDATE bills
     SET name = ?, amount = ?, category = ?, due_date = ?, recurrence = ?, anchor_day = ?,
         reminder_days_before = ?, notes = ?, updated_at = ?
     WHERE id = ?`,
    next.name,
    next.amount,
    next.category,
    next.dueDate,
    next.recurrence,
    anchorDay,
    next.reminderDaysBefore,
    next.notes,
    now,
    id,
  );
  return getBill(id);
}

export async function deleteBill(id: string): Promise<void> {
  const db = await getDb();
  const res = await db.runAsync('DELETE FROM bills WHERE id = ?', id);
  if (res.changes === 0) throw new LocalDbError('NOT_FOUND', 'Bill not found.');
}

export interface PayBillOptions {
  dueDate: string;
  paidOn: string;
  logExpense: boolean;
  /** Optional override for variable utility bills (electricity, gas, water). */
  amount?: number;
  /** Optional wallet to deduct from when logging an expense. */
  walletId?: string | null;
}

/**
 * Atomically marks a bill paid (or rolls recurring bills to next occurrence)
 * and optionally logs the linked expense in a single SQLite ACID transaction.
 */
export async function payBill(id: string, input: PayBillOptions): Promise<{ data: Bill; alerts: BudgetAlert[] }> {
  const db = await getDb();
  const bill = await getBill(id);
  if (bill.isPaid) throw new LocalDbError('CONFLICT', 'This bill is already paid.');
  if (bill.dueDate !== input.dueDate) throw new LocalDbError('CONFLICT', 'This bill has changed. Refresh and try again.');
  const payAmount = input.amount ?? bill.amount;
  if (!Number.isInteger(payAmount) || payAmount <= 0 || payAmount > 100_000_000_000) {
    throw new LocalDbError('VALIDATION', 'Enter a valid payment amount.');
  }

  const recurring = bill.recurrence !== 'none';
  const nextDue = recurring ? nextOccurrence(bill.dueDate, bill.recurrence, bill.anchorDay) : bill.dueDate;
  const now = new Date().toISOString();
  const expenseId = input.logExpense ? generateId() : null;

  await db.withTransactionAsync(async () => {
    const res = await db.runAsync(
      `UPDATE bills
       SET is_paid = ?, due_date = ?,
           last_payment_due_date = ?, last_payment_paid_on = ?, last_payment_expense_id = ?,
           updated_at = ?
       WHERE id = ? AND is_paid = 0 AND due_date = ?`,
      recurring ? 0 : 1,
      nextDue,
      bill.dueDate,
      input.paidOn,
      expenseId,
      now,
      id,
      input.dueDate,
    );
    if (res.changes === 0) throw new LocalDbError('CONFLICT', 'This bill was already paid.');

    if (expenseId) {
      const walletId = input.walletId ?? null;
      await db.runAsync(
        `INSERT INTO expenses (id, amount, category, note, date, bill_id, wallet_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        expenseId,
        payAmount,
        bill.category,
        bill.name,
        input.paidOn,
        bill.id,
        walletId,
        now,
        now,
      );
      if (walletId) {
        await db.runAsync(
          'UPDATE wallets SET balance = balance - ?, updated_at = ? WHERE id = ?',
          payAmount,
          now,
          walletId,
        );
      }
    }
  });

  const updated = await getBill(id);
  const alerts = input.logExpense
    ? await alertsForExpenseDelta(monthKey(input.paidOn), bill.category, payAmount, payAmount)
    : [];
  return { data: updated, alerts };
}

/** Atomically restores the previous occurrence and removes the linked expense. */
export async function undoBillPayment(id: string): Promise<Bill> {
  const db = await getDb();
  const bill = await getBill(id);
  if (!bill.lastPayment) throw new LocalDbError('VALIDATION', 'There is no payment to undo.');
  const last = bill.lastPayment;
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    if (last.expense) {
      const exp = await db.getFirstAsync<{ amount: number; wallet_id: string | null }>(
        'SELECT amount, wallet_id FROM expenses WHERE id = ?',
        last.expense,
      );
      await db.runAsync('DELETE FROM expenses WHERE id = ?', last.expense);
      if (exp?.wallet_id) {
        await db.runAsync(
          'UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE id = ?',
          exp.amount,
          now,
          exp.wallet_id,
        );
      }
    }
    await db.runAsync(
      `UPDATE bills
       SET due_date = ?, is_paid = 0,
           last_payment_due_date = NULL, last_payment_paid_on = NULL, last_payment_expense_id = NULL,
           updated_at = ?
       WHERE id = ?`,
      last.dueDate,
      now,
      id,
    );
  });
  return getBill(id);
}
