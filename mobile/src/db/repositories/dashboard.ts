import { getDb } from '../client';
import { getBudgetPlan } from './budgets';
import { getMonthTotals } from './expenses';
import { computeBudgetStatus } from '@/features/money/budget-status';
import type { Bill, BillRecurrence, Dashboard, ExpenseCategory, Priority, Task, TaskRecurrence } from '@/types/api';
import { addDays, monthKey } from '@/utils/date';

const BILL_HORIZON_DAYS = 14;

/**
 * Computes the complete Today dashboard directly from local SQLite.
 * Fixes all 4 server truncation bugs by running exact SQL aggregates for counts
 * and totals independently of preview LIMITs.
 */
export async function getDashboard(today: string): Promise<Dashboard> {
  const db = await getDb();
  const month = monthKey(today);
  const billHorizon = addDays(today, BILL_HORIZON_DAYS);

  const [
    taskCounts,
    doneTodayRow,
    topTaskRows,
    totals,
    plan,
    billAgg,
    upcomingBillRows,
    groceryCountRow,
    groceryListRows,
    groceryPreviewRows,
  ] = await Promise.all([
    db.getFirstAsync<{ overdue: number; due_today: number }>(
      `SELECT
         COALESCE(SUM(CASE WHEN due_date < ? THEN 1 ELSE 0 END), 0) AS overdue,
         COALESCE(SUM(CASE WHEN due_date = ? THEN 1 ELSE 0 END), 0) AS due_today
       FROM tasks
       WHERE completed = 0 AND due_date IS NOT NULL AND due_date <= ?`,
      today,
      today,
      today,
    ),
    db.getFirstAsync<{ c: number }>('SELECT COUNT(*) AS c FROM tasks WHERE completed_on = ?', today),
    db.getAllAsync<{
      id: string;
      title: string;
      notes: string;
      priority: Priority;
      due_date: string | null;
      due_time: string | null;
      recurrence: TaskRecurrence;
      anchor_day: number | null;
      reminder_minutes_before: number | null;
      completed: number;
      completed_at: string | null;
      completed_on: string | null;
      previous_due_date: string | null;
      created_at: string;
      updated_at: string;
    }>(
      `SELECT * FROM tasks
       WHERE completed = 0 AND due_date IS NOT NULL AND due_date <= ?
       ORDER BY due_date ASC, CASE WHEN due_time IS NULL THEN 1 ELSE 0 END ASC, due_time ASC, created_at ASC
       LIMIT 6`,
      today,
    ),
    getMonthTotals(month),
    getBudgetPlan(month),
    db.getFirstAsync<{ overdue: number; total_due: number }>(
      `SELECT
         COALESCE(SUM(CASE WHEN due_date < ? THEN 1 ELSE 0 END), 0) AS overdue,
         COALESCE(SUM(amount), 0) AS total_due
       FROM bills
       WHERE is_paid = 0 AND due_date <= ?`,
      today,
      billHorizon,
    ),
    db.getAllAsync<{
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
    }>(
      `SELECT * FROM bills
       WHERE is_paid = 0 AND due_date <= ?
       ORDER BY due_date ASC, name ASC
       LIMIT 4`,
      billHorizon,
    ),
    db.getFirstAsync<{ c: number }>('SELECT COUNT(*) AS c FROM grocery_items WHERE purchased = 0'),
    db.getAllAsync<{ id: string; name: string; pending_items: number }>(
      `SELECT l.id, l.name, COUNT(i.id) AS pending_items
       FROM grocery_lists l
       INNER JOIN grocery_items i ON i.list_id = l.id AND i.purchased = 0
       GROUP BY l.id
       ORDER BY l.updated_at DESC
       LIMIT 3`,
    ),
    db.getAllAsync<{ id: string; name: string; quantity: number; unit: string; list_id: string }>(
      `SELECT id, name, quantity, unit, list_id
       FROM grocery_items
       WHERE purchased = 0
       ORDER BY created_at ASC
       LIMIT 6`,
    ),
  ]);

  const tasks: Task[] = topTaskRows.map((r) => ({
    id: r.id,
    title: r.title,
    notes: r.notes,
    priority: r.priority,
    dueDate: r.due_date,
    dueTime: r.due_time,
    recurrence: r.recurrence,
    anchorDay: r.anchor_day,
    reminderMinutesBefore: r.reminder_minutes_before,
    completed: r.completed === 1,
    completedAt: r.completed_at,
    completedOn: r.completed_on,
    previousDueDate: r.previous_due_date,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  const upcomingBills: Bill[] = upcomingBillRows.map((r) => ({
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

  return {
    today,
    tasks: {
      overdueCount: taskCounts?.overdue ?? 0,
      dueTodayCount: taskCounts?.due_today ?? 0,
      completedTodayCount: doneTodayRow?.c ?? 0,
      items: tasks,
    },
    spending: {
      month,
      total: totals.total,
      topCategories: totals.byCategory.slice(0, 3),
      overallBudget: plan.overall ? computeBudgetStatus(totals.total, plan.overall) : null,
      categoryWarnings: plan.categories
        .map((c) => ({
          category: c.category,
          ...computeBudgetStatus(totals.byCategory.find((t) => t.category === c.category)?.total ?? 0, c.limit),
        }))
        .filter((c) => c.state !== 'ok'),
    },
    bills: {
      overdueCount: billAgg?.overdue ?? 0,
      upcoming: upcomingBills,
      totalDueSoon: billAgg?.total_due ?? 0,
    },
    groceries: {
      pendingCount: groceryCountRow?.c ?? 0,
      lists: groceryListRows.map((l) => ({ id: l.id, name: l.name, pendingItems: l.pending_items })),
      preview: groceryPreviewRows.map((i) => ({
        id: i.id,
        name: i.name,
        quantity: i.quantity,
        unit: i.unit,
        list: i.list_id,
      })),
    },
  };
}
