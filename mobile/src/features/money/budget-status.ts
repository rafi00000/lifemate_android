import type { BudgetAlert, BudgetState, BudgetStatus, ExpenseCategory } from '@/types/api';

export const WARNING_RATIO = 0.8;

export function budgetState(spent: number, limit: number): BudgetState {
  if (spent > limit) return 'over';
  if (spent >= limit * WARNING_RATIO) return 'warning';
  return 'ok';
}

export function computeBudgetStatus(spent: number, limit: number): BudgetStatus {
  return {
    limit,
    spent,
    remaining: limit - spent,
    ratio: limit > 0 ? spent / limit : 0,
    state: budgetState(spent, limit),
  };
}

/**
 * Returns an alert only when spending moves a budget into a worse state
 * (ok -> warning, or anything -> over), so users are alerted once per threshold.
 */
export function crossedThreshold(before: number, after: number, limit: number): Exclude<BudgetState, 'ok'> | null {
  const rank = { ok: 0, warning: 1, over: 2 } as const;
  const prev = budgetState(before, limit);
  const next = budgetState(after, limit);
  if (rank[next] > rank[prev] && next !== 'ok') return next;
  return null;
}

export function computeCrossedAlerts(
  overallBefore: number,
  overallAfter: number,
  overallLimit: number | null,
  category: ExpenseCategory,
  catBefore: number,
  catAfter: number,
  catLimit: number | null,
): BudgetAlert[] {
  const alerts: BudgetAlert[] = [];
  if (overallLimit != null) {
    const state = crossedThreshold(overallBefore, overallAfter, overallLimit);
    if (state) alerts.push({ scope: 'overall', state, status: computeBudgetStatus(overallAfter, overallLimit) });
  }
  if (catLimit != null) {
    const state = crossedThreshold(catBefore, catAfter, catLimit);
    if (state) alerts.push({ scope: category, state, status: computeBudgetStatus(catAfter, catLimit) });
  }
  return alerts;
}
