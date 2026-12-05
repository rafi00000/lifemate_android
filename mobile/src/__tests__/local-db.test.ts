import { initDbForTesting, closeDb } from '@/db/client';
import type { SqliteDatabase, SqlParam, SqlRunResult } from '@/db/types';
import * as billsRepo from '@/db/repositories/bills';
import * as budgetsRepo from '@/db/repositories/budgets';
import * as dashboardRepo from '@/db/repositories/dashboard';
import * as expensesRepo from '@/db/repositories/expenses';
import * as groceriesRepo from '@/db/repositories/groceries';
import * as notesRepo from '@/db/repositories/notes';
import * as profileRepo from '@/db/repositories/profile';
import * as tasksRepo from '@/db/repositories/tasks';
import { buildExpensesCsv, exportBackupData, restoreBackupData } from '@/services/backup/service';
import { parseBackupJson } from '@/services/backup/schema';

/**
 * Wraps Node 24's built-in `node:sqlite` (`DatabaseSync`) into the exact
 * `SqliteDatabase` interface used by `expo-sqlite`, so tests run against
 * real SQLite (foreign keys, constraints, transactions, indexes) in <1s.
 */
function createInMemorySqlite(): SqliteDatabase {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require('node:sqlite') as {
    DatabaseSync: new (path: string) => {
      exec(sql: string): void;
      prepare(sql: string): {
        run(...params: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
        get(...params: unknown[]): unknown;
        all(...params: unknown[]): unknown[];
      };
      close(): void;
    };
  };
  const raw = new DatabaseSync(':memory:');
  let inTx = false;

  const db: SqliteDatabase = {
    async execAsync(source: string) {
      raw.exec(source);
    },
    async runAsync(source: string, ...params: SqlParam[]): Promise<SqlRunResult> {
      const res = raw.prepare(source).run(...params);
      return { changes: Number(res.changes), lastInsertRowId: Number(res.lastInsertRowid) };
    },
    async getFirstAsync<T>(source: string, ...params: SqlParam[]): Promise<T | null> {
      const row = raw.prepare(source).get(...params);
      return (row as T | undefined) ?? null;
    },
    async getAllAsync<T>(source: string, ...params: SqlParam[]): Promise<T[]> {
      return raw.prepare(source).all(...params) as T[];
    },
    async withTransactionAsync(task: () => Promise<void>) {
      if (inTx) {
        await task();
        return;
      }
      inTx = true;
      raw.exec('BEGIN IMMEDIATE');
      try {
        await task();
        raw.exec('COMMIT');
      } catch (err) {
        raw.exec('ROLLBACK');
        throw err;
      } finally {
        inTx = false;
      }
    },
    async closeAsync() {
      raw.close();
    },
  };
  return db;
}

describe('local SQLite repositories (real SQLite)', () => {
  beforeEach(async () => {
    await initDbForTesting(createInMemorySqlite());
  });

  afterEach(async () => {
    await closeDb();
  });

  it('initializes singleton profile and updates preferences cleanly', async () => {
    const initial = await profileRepo.getProfile();
    expect(initial.currency).toBe('BDT');
    expect(initial.setupComplete).toBe(false);

    const updated = await profileRepo.updateProfile({
      name: 'Nadia',
      defaultReminderTime: '08:30',
      setupComplete: true,
    });
    expect(updated.name).toBe('Nadia');
    expect(updated.defaultReminderTime).toBe('08:30');
    expect(updated.setupComplete).toBe(true);
  });

  it('sorts dated tasks before undated tasks and rolls recurring tasks past today', async () => {
    await tasksRepo.createTask({
      title: 'Someday task',
      notes: '',
      priority: 'low',
      dueDate: null,
      dueTime: null,
      recurrence: 'none',
      reminderMinutesBefore: null,
    });
    const monthly = await tasksRepo.createTask({
      title: 'Pay rent',
      notes: '',
      priority: 'high',
      dueDate: '2026-01-31',
      dueTime: '09:00',
      recurrence: 'monthly',
      reminderMinutesBefore: 30,
    });

    const open = await tasksRepo.listTasks({ status: 'open' });
    expect(open.data.map((t) => t.title)).toEqual(['Pay rent', 'Someday task']);

    // Complete recurring task on 2026-02-01 -> rolls to 2026-02-28 (anchorDay 31 clamped)
    const rolled = await tasksRepo.completeTask(monthly.id, '2026-02-01');
    expect(rolled.completed).toBe(false);
    expect(rolled.dueDate).toBe('2026-02-28');
    expect(rolled.previousDueDate).toBe('2026-01-31');

    // Reopen restores exact previous occurrence
    const undone = await tasksRepo.reopenTask(monthly.id);
    expect(undone.dueDate).toBe('2026-01-31');
    expect(undone.previousDueDate).toBeNull();
  });

  it('enforces month bounds on expense cursor pagination and fires budget alerts on create & edit', async () => {
    await budgetsRepo.saveBudgetPlan('2026-03', {
      overall: 100000, // ৳1,000
      categories: [{ category: 'food', limit: 50000 }],
    });
    // Inherited into 2026-04
    const inherited = await budgetsRepo.getBudgetPlan('2026-04');
    expect(inherited.inherited).toBe(true);
    expect(inherited.sourceMonth).toBe('2026-03');

    await expensesRepo.createExpense({ amount: 20000, category: 'food', note: 'March meal', date: '2026-03-28' });
    const e1 = await expensesRepo.createExpense({ amount: 42000, category: 'food', note: 'Lunch', date: '2026-04-05' });
    expect(e1.alerts.some((a) => a.scope === 'food' && a.state === 'warning')).toBe(true);

    // Updating expense crosses 'over' threshold and returns alert
    const updated = await expensesRepo.updateExpense(e1.data.id, { amount: 60000 });
    expect(updated.alerts.some((a) => a.scope === 'food' && a.state === 'over')).toBe(true);

    // Cursor from future date must NEVER leak other months
    const page = await expensesRepo.listExpenses({ month: '2026-04', cursor: '2026-05-01|zzzz' });
    expect(page.data.every((e) => e.date.startsWith('2026-04'))).toBe(true);
    expect(page.data).toHaveLength(1);
  });

  it('pays variable bills atomically with linked expense, alerts, payment history, and clean undo', async () => {
    await budgetsRepo.saveBudgetPlan('2026-04', { overall: 200000, categories: [] });
    const bill = await billsRepo.createBill({
      name: 'DESCO',
      amount: 150000,
      category: 'bills',
      dueDate: '2026-04-10',
      recurrence: 'monthly',
      reminderDaysBefore: null, // reminders disabled
      notes: '',
    });
    expect(bill.reminderDaysBefore).toBeNull();

    // Pay with overridden utility bill amount ৳1,750 -> crosses 80% warning!
    const paid = await billsRepo.payBill(bill.id, {
      dueDate: '2026-04-10',
      paidOn: '2026-04-09',
      logExpense: true,
      amount: 175000,
    });
    expect(paid.data.dueDate).toBe('2026-05-10');
    expect(paid.data.lastPayment?.expense).toBeTruthy();
    expect(paid.alerts).toHaveLength(1);
    expect(paid.alerts[0]?.state).toBe('warning');

    const history = await expensesRepo.listBillPayments(bill.id);
    expect(history).toHaveLength(1);
    expect(history[0]?.amount).toBe(175000);

    // Undo deletes linked expense and restores dueDate
    const restored = await billsRepo.undoBillPayment(bill.id);
    expect(restored.dueDate).toBe('2026-04-10');
    expect(restored.lastPayment).toBeNull();
    expect(await expensesRepo.listBillPayments(bill.id)).toHaveLength(0);
  });

  it('cascades grocery list deletion and rejects emptying a note on update', async () => {
    const list = await groceriesRepo.createGroceryList('Bazaar');
    await groceriesRepo.addGroceryItemsBatch(list.id, [
      { name: 'Rice', quantity: 5, unit: 'kg' },
      { name: 'Milk', quantity: 1, unit: 'l' },
    ]);
    const lists = await groceriesRepo.listGroceryLists();
    expect(lists[0]?.totalItems).toBe(2);
    expect(lists[0]?.pendingItems).toBe(2);

    await groceriesRepo.deleteGroceryList(list.id);
    expect(await groceriesRepo.listGroceryLists()).toHaveLength(0);

    const note = await notesRepo.createNote({
      title: 'Ideas',
      body: 'Local first',
      checklist: [{ text: 'Ship SQLite', done: false }],
      pinned: true,
    });
    await expect(notesRepo.updateNote(note.id, { title: '', body: '', checklist: [] })).rejects.toThrow(/cannot be empty/i);
  });

  it('computes untruncated dashboard counts even with >55 overdue tasks and >12 bills', async () => {
    for (let i = 0; i < 55; i++) {
      await tasksRepo.createTask({
        title: `Overdue ${i}`,
        notes: '',
        priority: 'medium',
        dueDate: '2026-04-01',
        dueTime: null,
        recurrence: 'none',
        reminderMinutesBefore: null,
      });
    }
    for (let i = 0; i < 12; i++) {
      await billsRepo.createBill({
        name: `Bill ${i}`,
        amount: 10000,
        category: 'bills',
        dueDate: '2026-04-12',
        recurrence: 'none',
        reminderDaysBefore: 1,
        notes: '',
      });
    }
    const dash = await dashboardRepo.getDashboard('2026-04-10');
    expect(dash.tasks.overdueCount).toBe(55);
    expect(dash.tasks.items).toHaveLength(6);
    expect(dash.bills.totalDueSoon).toBe(120000);
    expect(dash.bills.upcoming).toHaveLength(4);
  });

  it('exports, validates, wipes, restores backup round-trip and builds valid CSV', async () => {
    await profileRepo.updateProfile({ name: 'Amina', defaultReminderTime: '08:00', setupComplete: true });
    await profileRepo.seedSampleWorkspace('2026-04-10');

    const exported = await exportBackupData();
    const parsed = parseBackupJson(JSON.stringify(exported));
    expect(parsed.warnings).toEqual([]);
    expect(parsed.backup.manifest.counts.tasks).toBe(4);
    expect(parsed.backup.manifest.counts.expenses).toBe(4);
    expect(parsed.backup.manifest.counts.bills).toBe(3);

    const csv = await buildExpensesCsv();
    expect(csv.split('\n')[0]).toBe('Date,Category,Amount (BDT),Note,From Bill');
    expect(csv.split('\n')).toHaveLength(5);

    await profileRepo.wipeAllWorkspaceData();
    expect((await tasksRepo.listTasks({ status: 'open' })).data).toHaveLength(0);

    await restoreBackupData(parsed.backup);
    expect((await profileRepo.getProfile()).name).toBe('Amina');
    expect((await tasksRepo.listTasks({ status: 'open' })).data).toHaveLength(4);
    expect((await billsRepo.listBills('unpaid'))).toHaveLength(3);
    expect((await groceriesRepo.listGroceryLists())).toHaveLength(1);
    expect((await notesRepo.listNotes())).toHaveLength(1);
  });
});
