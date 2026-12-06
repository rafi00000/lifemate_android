import { getDb } from '../client';
import { generateId, LocalDbError } from '../types';
import { alertsForExpenseDelta } from './expenses';
import type { BudgetAlert, Iou, IouDirection, IouPayment } from '@/types/api';
import { monthKey } from '@/utils/date';

interface IouRow {
  id: string;
  direction: IouDirection;
  person_name: string;
  amount: number;
  paid_amount: number;
  note: string;
  date: string;
  due_date: string | null;
  settled: number;
  settled_on: string | null;
  created_at: string;
  updated_at: string;
}

interface IouPaymentRow {
  id: string;
  iou_id: string;
  amount: number;
  note: string;
  date: string;
  expense_id: string | null;
  created_at: string;
}

const mapIou = (r: IouRow): Iou => ({
  id: r.id,
  direction: r.direction,
  personName: r.person_name,
  amount: r.amount,
  paidAmount: r.paid_amount,
  note: r.note,
  date: r.date,
  dueDate: r.due_date,
  settled: r.settled === 1,
  settledOn: r.settled_on,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const mapPayment = (r: IouPaymentRow): IouPayment => ({
  id: r.id,
  iouId: r.iou_id,
  amount: r.amount,
  note: r.note,
  date: r.date,
  expenseId: r.expense_id,
  createdAt: r.created_at,
});

export async function listIous(status: 'open' | 'settled' | 'all' = 'open'): Promise<Iou[]> {
  const db = await getDb();
  const where = status === 'all' ? '' : `WHERE settled = ${status === 'settled' ? 1 : 0}`;
  const rows = await db.getAllAsync<IouRow>(
    `SELECT * FROM ious ${where}
     ORDER BY settled ASC, CASE WHEN due_date IS NULL THEN 1 ELSE 0 END ASC, due_date ASC, date DESC`,
  );
  return rows.map(mapIou);
}

export async function getIou(id: string): Promise<Iou> {
  const db = await getDb();
  const row = await db.getFirstAsync<IouRow>('SELECT * FROM ious WHERE id = ?', id);
  if (!row) throw new LocalDbError('NOT_FOUND', 'Record not found.');
  return mapIou(row);
}

export async function createIou(input: {
  direction: IouDirection;
  personName: string;
  amount: number;
  note?: string;
  date: string;
  dueDate?: string | null;
}): Promise<Iou> {
  const personName = input.personName.trim();
  if (!personName || personName.length > 60) throw new LocalDbError('VALIDATION', 'Enter a person’s name (max 60 characters).');
  if (!Number.isInteger(input.amount) || input.amount <= 0 || input.amount > 100_000_000_000) {
    throw new LocalDbError('VALIDATION', 'Enter a valid amount.');
  }

  const db = await getDb();
  const id = generateId();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO ious (id, direction, person_name, amount, paid_amount, note, date, due_date, settled, settled_on, created_at, updated_at)
     VALUES (?, ?, ?, ?, 0, ?, ?, ?, 0, NULL, ?, ?)`,
    id,
    input.direction,
    personName,
    input.amount,
    (input.note ?? '').trim().slice(0, 200),
    input.date,
    input.dueDate ?? null,
    now,
    now,
  );
  return getIou(id);
}

export async function deleteIou(id: string): Promise<void> {
  const db = await getDb();
  const res = await db.runAsync('DELETE FROM ious WHERE id = ?', id);
  if (res.changes === 0) throw new LocalDbError('NOT_FOUND', 'Record not found.');
}

/**
 * Records a partial or full repayment against an IOU atomically.
 * When repaying borrowed money (`direction === 'borrowed'`) and `logExpense` is true,
 * automatically logs an Expense in the same transaction.
 */
export async function recordIouPayment(input: {
  iouId: string;
  amount: number;
  note?: string;
  date: string;
  logExpense?: boolean;
  walletId?: string | null;
}): Promise<{ data: Iou; alerts: BudgetAlert[] }> {
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new LocalDbError('VALIDATION', 'Enter a valid repayment amount.');
  }
  const db = await getDb();
  const iou = await getIou(input.iouId);
  if (iou.settled) throw new LocalDbError('CONFLICT', 'This record is already settled.');

  const remaining = Math.max(0, iou.amount - iou.paidAmount);
  if (input.amount > remaining) {
    throw new LocalDbError('VALIDATION', 'Repayment cannot exceed the remaining balance.');
  }

  const nextPaid = iou.paidAmount + input.amount;
  const nowSettled = nextPaid >= iou.amount;
  const now = new Date().toISOString();
  const shouldLogExpense = Boolean(input.logExpense && iou.direction === 'borrowed');
  const expenseId = shouldLogExpense ? generateId() : null;

  const walletId = input.walletId ?? null;
  await db.withTransactionAsync(async () => {
    if (expenseId) {
      await db.runAsync(
        `INSERT INTO expenses (id, amount, category, note, date, bill_id, receipt_uri, wallet_id, created_at, updated_at)
         VALUES (?, ?, 'other', ?, ?, NULL, NULL, ?, ?, ?)`,
        expenseId,
        input.amount,
        `Repaid ${iou.personName}${iou.note ? ` (${iou.note})` : ''}`.slice(0, 200),
        input.date,
        walletId,
        now,
        now,
      );
      if (walletId) {
        await db.runAsync(
          'UPDATE wallets SET balance = balance - ?, updated_at = ? WHERE id = ?',
          input.amount,
          now,
          walletId,
        );
      }
    }
    await db.runAsync(
      `INSERT INTO iou_payments (id, iou_id, amount, note, date, expense_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      generateId(),
      iou.id,
      input.amount,
      (input.note ?? '').trim().slice(0, 150),
      input.date,
      expenseId,
      now,
    );
    await db.runAsync(
      `UPDATE ious SET paid_amount = ?, settled = ?, settled_on = ?, updated_at = ? WHERE id = ?`,
      nextPaid,
      nowSettled ? 1 : 0,
      nowSettled ? input.date : null,
      now,
      iou.id,
    );
  });

  const data = await getIou(iou.id);
  const alerts = shouldLogExpense
    ? await alertsForExpenseDelta(monthKey(input.date), 'other', input.amount, input.amount)
    : [];
  return { data, alerts };
}

export async function listIouPayments(iouId: string): Promise<IouPayment[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<IouPaymentRow>(
    'SELECT * FROM iou_payments WHERE iou_id = ? ORDER BY date DESC, created_at DESC',
    iouId,
  );
  return rows.map(mapPayment);
}
