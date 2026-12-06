import { getDb } from '../client';
import { getBudgetPlan } from './budgets';
import { getMonthTotals } from './expenses';
import { listGroceryLists } from './groceries';
import { listNotes } from './notes';
import { listTasks } from './tasks';
import type { Bill, Expense, GlobalSearchResults, Habit, ImportantDate, Iou, MonthlyDigest, SavingsGoal } from '@/types/api';
import { daysInMonth, monthKey, monthRange, parseParts, shiftMonth, weekday, WEEKDAYS } from '@/utils/date';

/**
 * 100% offline local SQLite Monthly Digest: turns raw tasks, spending, bills,
 * habits, goals, and IOUs into concise, actionable personal insights in <5ms.
 */
export async function getMonthlyDigest(month: string, today: string): Promise<MonthlyDigest> {
  const db = await getDb();
  const { start, end } = monthRange(month);
  const prev = monthRange(shiftMonth(month, -1));
  const isCurrentMonth = month === monthKey(today);

  const [
    totals,
    prevSpendRow,
    plan,
    completedDates,
    openDueInMonthRow,
    upcomingBillsRow,
    habitCountRow,
    habitLogsRow,
    goalsRow,
    iouRows,
    incomeRow,
    walletBalanceRow,
  ] = await Promise.all([
    getMonthTotals(month),
    db.getFirstAsync<{ total: number | null }>(
      'SELECT SUM(amount) AS total FROM expenses WHERE date >= ? AND date < ?',
      prev.start,
      prev.end,
    ),
    getBudgetPlan(month),
    db.getAllAsync<{ completed_on: string }>(
      'SELECT completed_on FROM tasks WHERE completed_on IS NOT NULL AND completed_on >= ? AND completed_on < ?',
      start,
      end,
    ),
    db.getFirstAsync<{ c: number }>(
      'SELECT COUNT(*) AS c FROM tasks WHERE completed = 0 AND due_date IS NOT NULL AND due_date >= ? AND due_date < ?',
      start,
      end,
    ),
    db.getFirstAsync<{ total: number | null }>(
      'SELECT SUM(amount) AS total FROM bills WHERE is_paid = 0 AND due_date >= ? AND due_date < ?',
      start,
      end,
    ),
    db.getFirstAsync<{ c: number }>('SELECT COUNT(*) AS c FROM habits WHERE archived = 0'),
    db.getFirstAsync<{ c: number }>(
      'SELECT COUNT(*) AS c FROM habit_logs WHERE date >= ? AND date < ?',
      start,
      end,
    ),
    db.getFirstAsync<{ saved: number | null; target: number | null }>(
      'SELECT SUM(saved_amount) AS saved, SUM(target_amount) AS target FROM savings_goals WHERE completed = 0',
    ),
    db.getAllAsync<{ direction: 'lent' | 'borrowed'; remaining: number }>(
      'SELECT direction, SUM(amount - paid_amount) AS remaining FROM ious WHERE settled = 0 GROUP BY direction',
    ),
    db.getFirstAsync<{ total: number | null }>(
      `SELECT SUM(amount) AS total FROM wallet_transactions WHERE type = 'income' AND date >= ? AND date < ?`,
      start,
      end,
    ),
    db.getFirstAsync<{ total: number | null }>('SELECT SUM(balance) AS total FROM wallets'),
  ]);

  const previousSpendingTotal = prevSpendRow?.total ?? 0;
  const spendingDeltaPct =
    previousSpendingTotal > 0 ? Math.round(((totals.total - previousSpendingTotal) / previousSpendingTotal) * 100) : null;

  const tasksCompleted = completedDates.length;
  const tasksTotalRelevant = tasksCompleted + (openDueInMonthRow?.c ?? 0);
  const taskCompletionRate = tasksTotalRelevant > 0 ? Math.round((tasksCompleted / tasksTotalRelevant) * 100) : null;

  // Find most productive weekday from completed tasks this month.
  let bestTaskWeekday: string | null = null;
  if (completedDates.length > 0) {
    const counts = new Map<number, number>();
    for (const r of completedDates) {
      const wd = weekday(r.completed_on);
      counts.set(wd, (counts.get(wd) ?? 0) + 1);
    }
    let bestDay = 0;
    let bestCount = 0;
    for (const [d, c] of counts) {
      if (c > bestCount) {
        bestCount = c;
        bestDay = d;
      }
    }
    bestTaskWeekday = WEEKDAYS[bestDay] ?? null;
  }

  const committedUpcomingBills = upcomingBillsRow?.total ?? 0;

  // Safe daily spend = (monthly budget - spent - remaining unpaid bills this month) / days left
  let safeDailySpend: number | null = null;
  if (isCurrentMonth && plan.overall && plan.overall > 0) {
    const { y, m, d } = parseParts(today);
    const daysLeft = Math.max(1, daysInMonth(y, m) - d + 1);
    const discretionaryLeft = Math.max(0, plan.overall - totals.total - committedUpcomingBills);
    safeDailySpend = Math.floor(discretionaryLeft / daysLeft);
  }

  const activeHabits = habitCountRow?.c ?? 0;
  const habitCheckInsThisMonth = habitLogsRow?.c ?? 0;
  const { y, m } = parseParts(start);
  const elapsedDays = isCurrentMonth ? parseParts(today).d : daysInMonth(y, m);
  const possibleCheckIns = activeHabits * Math.max(1, elapsedDays);
  const habitConsistencyPct =
    activeHabits > 0 ? Math.min(100, Math.round((habitCheckInsThisMonth / possibleCheckIns) * 100)) : null;

  const netOwedToMe = iouRows.find((r) => r.direction === 'lent')?.remaining ?? 0;
  const netIOwe = iouRows.find((r) => r.direction === 'borrowed')?.remaining ?? 0;

  return {
    month,
    spendingTotal: totals.total,
    previousSpendingTotal,
    spendingDeltaPct,
    incomeTotal: incomeRow?.total ?? 0,
    netWalletBalance: walletBalanceRow?.total ?? 0,
    tasksCompleted,
    tasksTotalRelevant,
    taskCompletionRate,
    bestTaskWeekday,
    committedUpcomingBills,
    safeDailySpend,
    habitCheckInsThisMonth,
    habitConsistencyPct,
    goalsTotalSaved: goalsRow?.saved ?? 0,
    goalsTotalTarget: goalsRow?.target ?? 0,
    netOwedToMe,
    netIOwe,
  };
}

/** Instant offline global search across all 8 LifeMate modules. */
export async function globalSearch(rawQuery: string): Promise<GlobalSearchResults> {
  const q = rawQuery.trim();
  if (!q) {
    return { tasks: [], expenses: [], bills: [], groceryLists: [], notes: [], habits: [], goals: [], ious: [], importantDates: [] };
  }
  const db = await getDb();
  const like = `%${q.toLowerCase()}%`;

  const [tasksPage, expenseRows, billRows, allLists, notes, habitRows, goalRows, iouRows, matchingListIds, eventRows] =
    await Promise.all([
      listTasks({ status: 'all', search: q, limit: 15 }),
      db.getAllAsync<{
        id: string; amount: number; category: string; note: string; date: string;
        bill_id: string | null; receipt_uri: string | null; wallet_id: string | null; created_at: string;
      }>(
        `SELECT * FROM expenses WHERE lower(note) LIKE ? OR lower(category) LIKE ? ORDER BY date DESC LIMIT 15`,
        like,
        like,
      ),
      db.getAllAsync<{
        id: string; name: string; amount: number; category: string; due_date: string;
        recurrence: Bill['recurrence']; anchor_day: number; reminder_days_before: number | null;
        notes: string; is_paid: number; last_payment_due_date: string | null;
        last_payment_paid_on: string | null; last_payment_expense_id: string | null;
        created_at: string; updated_at: string;
      }>(
        `SELECT * FROM bills WHERE lower(name) LIKE ? OR lower(notes) LIKE ? ORDER BY due_date ASC LIMIT 10`,
        like,
        like,
      ),
      listGroceryLists(),
      listNotes(q),
      db.getAllAsync<{
        id: string; name: string; icon: string; color: string; target_per_week: number;
        archived: number; created_at: string; updated_at: string;
      }>('SELECT * FROM habits WHERE archived = 0 AND lower(name) LIKE ? LIMIT 10', like),
      db.getAllAsync<{
        id: string; name: string; icon: string; color: string; target_amount: number;
        saved_amount: number; target_date: string | null; notes: string; completed: number;
        created_at: string; updated_at: string;
      }>('SELECT * FROM savings_goals WHERE lower(name) LIKE ? OR lower(notes) LIKE ? LIMIT 10', like, like),
      db.getAllAsync<{
        id: string; direction: Iou['direction']; person_name: string; amount: number;
        paid_amount: number; note: string; date: string; due_date: string | null;
        settled: number; settled_on: string | null; created_at: string; updated_at: string;
      }>('SELECT * FROM ious WHERE lower(person_name) LIKE ? OR lower(note) LIKE ? LIMIT 10', like, like),
      db.getAllAsync<{ list_id: string }>(
        'SELECT DISTINCT list_id FROM grocery_items WHERE lower(name) LIKE ?',
        like,
      ),
      db.getAllAsync<{
        id: string; title: string; date: string; type: ImportantDate['type']; repeats_yearly: number;
        reminder_days_before: number | null; notes: string; created_at: string; updated_at: string;
      }>('SELECT * FROM important_dates WHERE lower(title) LIKE ? OR lower(notes) LIKE ? ORDER BY date ASC LIMIT 10', like, like),
    ]);

  const matchedItemListSet = new Set(matchingListIds.map((r) => r.list_id));
  const groceryLists = allLists.filter(
    (l) => l.name.toLowerCase().includes(q.toLowerCase()) || matchedItemListSet.has(l.id),
  );

  const expenses: Expense[] = expenseRows.map((r) => ({
    id: r.id,
    amount: r.amount,
    category: r.category,
    note: r.note,
    date: r.date,
    bill: r.bill_id,
    receiptUri: r.receipt_uri,
    walletId: r.wallet_id ?? null,
    createdAt: r.created_at,
  }));

  const bills: Bill[] = billRows.map((r) => ({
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
        ? { dueDate: r.last_payment_due_date, paidOn: r.last_payment_paid_on, expense: r.last_payment_expense_id }
        : null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  const habits: Habit[] = habitRows.map((r) => ({
    id: r.id,
    name: r.name,
    icon: r.icon,
    color: r.color,
    targetPerWeek: r.target_per_week,
    archived: r.archived === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  const goals: SavingsGoal[] = goalRows.map((r) => ({
    id: r.id,
    name: r.name,
    icon: r.icon,
    color: r.color,
    targetAmount: r.target_amount,
    savedAmount: r.saved_amount,
    targetDate: r.target_date,
    notes: r.notes,
    completed: r.completed === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  const ious: Iou[] = iouRows.map((r) => ({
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
  }));

  const importantDates: ImportantDate[] = eventRows.map((r) => ({
    id: r.id,
    title: r.title,
    date: r.date,
    type: r.type,
    repeatsYearly: r.repeats_yearly === 1,
    reminderDaysBefore: r.reminder_days_before,
    notes: r.notes,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  return { tasks: tasksPage.data, expenses, bills, groceryLists, notes: notes.slice(0, 10), habits, goals, ious, importantDates };
}
