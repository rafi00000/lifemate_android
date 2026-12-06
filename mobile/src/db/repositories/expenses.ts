import { getDb } from '../client';
import { generateId, LocalDbError, type SqlParam } from '../types';
import { getBudgetPlan } from './budgets';
import { computeBudgetStatus, computeCrossedAlerts } from '@/features/money/budget-status';
import {
  type BudgetAlert,
  type Expense,
  type ExpenseCategory,
  type ExpenseInput,
  type MonthSummary,
  type Paged,
} from '@/types/api';
import { monthKey, monthRange, shiftMonth } from '@/utils/date';

interface ExpenseRow {
  id: string;
  amount: number;
  category: ExpenseCategory;
  note: string;
  date: string;
  bill_id: string | null;
  receipt_uri: string | null;
  wallet_id: string | null;
  created_at: string;
}

const mapExpense = (r: ExpenseRow): Expense => ({
  id: r.id,
  amount: r.amount,
  category: r.category,
  note: r.note,
  date: r.date,
  bill: r.bill_id,
  receiptUri: r.receipt_uri ?? null,
  walletId: r.wallet_id ?? null,
  createdAt: r.created_at,
});

export interface ListExpensesOptions {
  month: string;
  category?: ExpenseCategory;
  search?: string;
  limit?: number;
  cursor?: string;
}

export async function listExpenses(opts: ListExpensesOptions): Promise<Paged<Expense>> {
  const db = await getDb();
  const { start, end } = monthRange(opts.month);
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  // Always enforce the month window [start, end), fixing the server cursor-leak bug.
  const where: string[] = ['date >= ?', 'date < ?'];
  const params: SqlParam[] = [start, end];

  if (opts.category) {
    where.push('category = ?');
    params.push(opts.category);
  }
  if (opts.search?.trim()) {
    where.push('lower(note) LIKE ?');
    params.push(`%${opts.search.trim().toLowerCase()}%`);
  }
  if (opts.cursor) {
    const sep = opts.cursor.lastIndexOf('|');
    if (sep <= 0) throw new LocalDbError('VALIDATION', 'Invalid pagination cursor.');
    const sortDate = opts.cursor.slice(0, sep);
    const id = opts.cursor.slice(sep + 1);
    where.push('(date < ? OR (date = ? AND id < ?))');
    params.push(sortDate, sortDate, id);
  }

  const rows = await db.getAllAsync<ExpenseRow>(
    `SELECT * FROM expenses WHERE ${where.join(' AND ')}
     ORDER BY date DESC, id DESC
     LIMIT ?`,
    ...params,
    limit + 1,
  );
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  return {
    data: page.map(mapExpense),
    nextCursor: hasMore && last ? `${last.date}|${last.id}` : null,
  };
}

export async function getExpense(id: string): Promise<Expense> {
  const db = await getDb();
  const row = await db.getFirstAsync<ExpenseRow>('SELECT * FROM expenses WHERE id = ?', id);
  if (!row) throw new LocalDbError('NOT_FOUND', 'Expense not found.');
  return mapExpense(row);
}

export async function listBillPayments(billId: string, limit = 12): Promise<Expense[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ExpenseRow>(
    'SELECT * FROM expenses WHERE bill_id = ? ORDER BY date DESC, id DESC LIMIT ?',
    billId,
    limit,
  );
  return rows.map(mapExpense);
}

export async function getMonthTotals(month: string) {
  const db = await getDb();
  const { start, end } = monthRange(month);
  const rows = await db.getAllAsync<{ category: ExpenseCategory; total: number; count: number }>(
    `SELECT category, SUM(amount) AS total, COUNT(*) AS count
     FROM expenses
     WHERE date >= ? AND date < ?
     GROUP BY category
     ORDER BY total DESC`,
    start,
    end,
  );
  const total = rows.reduce((s, r) => s + r.total, 0);
  const count = rows.reduce((s, r) => s + r.count, 0);
  return { total, count, byCategory: rows };
}

export async function getMonthSummary(month: string): Promise<MonthSummary & { previousMonthTotal: number }> {
  const db = await getDb();
  const { start, end } = monthRange(month);
  const prevRange = monthRange(shiftMonth(month, -1));

  const [totals, daily, plan, prevRow] = await Promise.all([
    getMonthTotals(month),
    db.getAllAsync<{ date: string; total: number }>(
      `SELECT date, SUM(amount) AS total
       FROM expenses
       WHERE date >= ? AND date < ?
       GROUP BY date
       ORDER BY date ASC`,
      start,
      end,
    ),
    getBudgetPlan(month),
    db.getFirstAsync<{ total: number | null }>(
      'SELECT SUM(amount) AS total FROM expenses WHERE date >= ? AND date < ?',
      prevRange.start,
      prevRange.end,
    ),
  ]);

  const spentFor = (cat: ExpenseCategory) => totals.byCategory.find((c) => c.category === cat)?.total ?? 0;

  return {
    month,
    total: totals.total,
    count: totals.count,
    byCategory: totals.byCategory,
    daily,
    previousMonthTotal: prevRow?.total ?? 0,
    budget: {
      plan,
      overall: plan.overall ? computeBudgetStatus(totals.total, plan.overall) : null,
      categories: plan.categories.map((c) => ({
        category: c.category,
        ...computeBudgetStatus(spentFor(c.category), c.limit),
      })),
    },
  };
}

export async function alertsForExpenseDelta(
  month: string,
  category: ExpenseCategory,
  overallDelta: number,
  categoryDelta: number,
): Promise<BudgetAlert[]> {
  if (overallDelta <= 0 && categoryDelta <= 0) return [];
  const [plan, totals] = await Promise.all([getBudgetPlan(month), getMonthTotals(month)]);
  const catAfter = totals.byCategory.find((c) => c.category === category)?.total ?? 0;
  const catLimit = plan.categories.find((c) => c.category === category)?.limit ?? null;
  return computeCrossedAlerts(
    totals.total - Math.max(0, overallDelta),
    totals.total,
    plan.overall,
    category,
    catAfter - Math.max(0, categoryDelta),
    catAfter,
    catLimit,
  );
}

function validateExpenseInput(input: ExpenseInput) {
  if (!Number.isInteger(input.amount) || input.amount <= 0 || input.amount > 100_000_000_000) {
    throw new LocalDbError('VALIDATION', 'Enter a valid expense amount.');
  }
  const cat = input.category.trim();
  if (!cat || cat.length > 40) throw new LocalDbError('VALIDATION', 'Select a valid category.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new LocalDbError('VALIDATION', 'Select a valid date.');
  if (input.note.trim().length > 200) throw new LocalDbError('VALIDATION', 'Note is too long.');
}

export async function createExpense(input: ExpenseInput): Promise<{ data: Expense; alerts: BudgetAlert[] }> {
  validateExpenseInput(input);
  const db = await getDb();
  const id = generateId();
  const now = new Date().toISOString();
  const walletId = input.walletId ?? null;

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO expenses (id, amount, category, note, date, bill_id, receipt_uri, wallet_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)`,
      id,
      input.amount,
      input.category.trim(),
      input.note.trim(),
      input.date,
      input.receiptUri ?? null,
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
  });
  const data = await getExpense(id);
  const alerts = await alertsForExpenseDelta(monthKey(data.date), data.category, data.amount, data.amount);
  return { data, alerts };
}

export async function updateExpense(
  id: string,
  patch: Partial<ExpenseInput>,
): Promise<{ data: Expense; alerts: BudgetAlert[] }> {
  const db = await getDb();
  const prev = await getExpense(id);
  const next: ExpenseInput = {
    amount: patch.amount ?? prev.amount,
    category: patch.category ?? prev.category,
    note: patch.note !== undefined ? patch.note.trim() : prev.note,
    date: patch.date ?? prev.date,
    receiptUri: patch.receiptUri !== undefined ? patch.receiptUri : prev.receiptUri,
    walletId: patch.walletId !== undefined ? patch.walletId : prev.walletId,
  };
  validateExpenseInput(next);

  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE expenses SET amount = ?, category = ?, note = ?, date = ?, receipt_uri = ?, wallet_id = ?, updated_at = ? WHERE id = ?`,
      next.amount,
      next.category.trim(),
      next.note,
      next.date,
      next.receiptUri ?? null,
      next.walletId ?? null,
      now,
      id,
    );
    if (prev.walletId && prev.walletId === (next.walletId ?? null)) {
      const diff = next.amount - prev.amount;
      if (diff !== 0) {
        await db.runAsync('UPDATE wallets SET balance = balance - ?, updated_at = ? WHERE id = ?', diff, now, prev.walletId);
      }
    } else {
      if (prev.walletId) {
        await db.runAsync('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE id = ?', prev.amount, now, prev.walletId);
      }
      if (next.walletId) {
        await db.runAsync('UPDATE wallets SET balance = balance - ?, updated_at = ? WHERE id = ?', next.amount, now, next.walletId);
      }
    }
  });
  const data = await getExpense(id);
  const sameMonth = monthKey(prev.date) === monthKey(data.date);
  const overallDelta = sameMonth ? data.amount - prev.amount : data.amount;
  const catDelta = sameMonth && prev.category === data.category ? data.amount - prev.amount : data.amount;
  const alerts = await alertsForExpenseDelta(monthKey(data.date), data.category, overallDelta, catDelta);
  return { data, alerts };
}

export async function deleteExpense(id: string): Promise<void> {
  const db = await getDb();
  const prev = await getExpense(id);
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    // Clear any bill's last_payment pointer so no dangling reference remains.
    await db.runAsync('UPDATE bills SET last_payment_expense_id = NULL WHERE last_payment_expense_id = ?', id);
    const res = await db.runAsync('DELETE FROM expenses WHERE id = ?', id);
    if (res.changes === 0) throw new LocalDbError('NOT_FOUND', 'Expense not found.');
    if (prev.walletId) {
      await db.runAsync('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE id = ?', prev.amount, now, prev.walletId);
    }
  });
}
