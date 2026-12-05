import { getDb } from '../client';
import { LocalDbError } from '../types';
import { EXPENSE_CATEGORIES, type BudgetPlan, type ExpenseCategory } from '@/types/api';

const VALID_CATEGORIES = new Set<string>(EXPENSE_CATEGORIES);

export async function getBudgetPlan(month: string): Promise<BudgetPlan> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ month: string; overall: number | null }>(
    'SELECT month, overall FROM budgets WHERE month <= ? ORDER BY month DESC LIMIT 1',
    month,
  );
  if (!row) {
    return { month, overall: null, categories: [], inherited: false, sourceMonth: null };
  }
  const cats = await db.getAllAsync<{ category: ExpenseCategory; limit_amount: number }>(
    'SELECT category, limit_amount FROM budget_category_limits WHERE month = ? ORDER BY category ASC',
    row.month,
  );
  return {
    month,
    overall: row.overall,
    categories: cats.map((c) => ({ category: c.category, limit: c.limit_amount })),
    inherited: row.month !== month,
    sourceMonth: row.month,
  };
}

export async function saveBudgetPlan(
  month: string,
  input: { overall: number | null; categories: { category: ExpenseCategory; limit: number }[] },
): Promise<BudgetPlan> {
  if (!/^\d{4}-\d{2}$/.test(month)) throw new LocalDbError('VALIDATION', 'Invalid budget month.');
  if (input.overall !== null && (!Number.isInteger(input.overall) || input.overall <= 0)) {
    throw new LocalDbError('VALIDATION', 'Overall budget must be a positive amount.');
  }
  const seen = new Set<string>();
  for (const c of input.categories) {
    if (!VALID_CATEGORIES.has(c.category)) throw new LocalDbError('VALIDATION', `Invalid category "${c.category}".`);
    if (seen.has(c.category)) throw new LocalDbError('VALIDATION', `Duplicate budget category "${c.category}".`);
    if (!Number.isInteger(c.limit) || c.limit <= 0) throw new LocalDbError('VALIDATION', 'Category limit must be positive.');
    seen.add(c.category);
  }

  const db = await getDb();
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO budgets (month, overall, created_at, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(month) DO UPDATE SET overall = excluded.overall, updated_at = excluded.updated_at`,
      month,
      input.overall,
      now,
      now,
    );
    await db.runAsync('DELETE FROM budget_category_limits WHERE month = ?', month);
    for (const c of input.categories) {
      await db.runAsync(
        'INSERT INTO budget_category_limits (month, category, limit_amount) VALUES (?, ?, ?)',
        month,
        c.category,
        c.limit,
      );
    }
  });
  return getBudgetPlan(month);
}
