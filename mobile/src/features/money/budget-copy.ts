import { resolveCategoryMeta, type CategoryMeta } from '@/constants/categories';
import type { BudgetAlert, BudgetStatus, ExpenseCategory } from '@/types/api';
import { formatMoney, percentOf } from '@/utils/money';

const scopeLabel = (scope: BudgetAlert['scope'], customMap?: Map<string, CategoryMeta>) =>
  scope === 'overall' ? 'monthly budget' : `${resolveCategoryMeta(scope, customMap).label.toLowerCase()} budget`;

/** Whole taka, rounded down: a daily allowance never needs poisha. */
const wholeTaka = (minor: number) => formatMoney(Math.floor(minor / 100) * 100);

/**
 * Budget messages are factual and calm: they say what happened and what is
 * left, without alarm language.
 */
export function alertMessage(alert: BudgetAlert): string {
  const { status } = alert;
  if (alert.state === 'over') {
    return `You’re ${formatMoney(-status.remaining)} over your ${scopeLabel(alert.scope)}.`;
  }
  return `${percentOf(status.spent, status.limit)}% of your ${scopeLabel(alert.scope)} used · ${formatMoney(status.remaining)} left.`;
}

export function alertToast(alerts: BudgetAlert[]): string | null {
  const worst = alerts.find((a) => a.state === 'over') ?? alerts[0];
  return worst ? alertMessage(worst) : null;
}

export function budgetHeadline(status: BudgetStatus, daysLeft: number): string {
  if (status.state === 'over') return `Over budget by ${formatMoney(-status.remaining)}`;
  const perDay = daysLeft > 0 ? Math.floor(status.remaining / daysLeft) : status.remaining;
  return `${wholeTaka(status.remaining)} left · ${wholeTaka(perDay)}/day`;
}

export function categoryWarning(category: ExpenseCategory, status: BudgetStatus, customMap?: Map<string, CategoryMeta>): string {
  const label = resolveCategoryMeta(category, customMap).label;
  return status.state === 'over'
    ? `${label} is ${formatMoney(-status.remaining)} over budget`
    : `${label} budget ${percentOf(status.spent, status.limit)}% used`;
}
