import { initDbForTesting, closeDb } from '@/db/client';
import { MIGRATIONS, runMigrations } from '@/db/migrations';
import type { SqliteDatabase, SqlParam, SqlRunResult } from '@/db/types';
import * as billsRepo from '@/db/repositories/bills';
import * as budgetsRepo from '@/db/repositories/budgets';
import * as calendarRepo from '@/db/repositories/calendar';
import * as categoriesRepo from '@/db/repositories/categories';
import * as dashboardRepo from '@/db/repositories/dashboard';
import * as expensesRepo from '@/db/repositories/expenses';
import * as goalsRepo from '@/db/repositories/goals';
import * as groceriesRepo from '@/db/repositories/groceries';
import * as habitsRepo from '@/db/repositories/habits';
import * as insightsRepo from '@/db/repositories/insights';
import * as iousRepo from '@/db/repositories/ious';
import * as notesRepo from '@/db/repositories/notes';
import * as profileRepo from '@/db/repositories/profile';
import * as tasksRepo from '@/db/repositories/tasks';
import * as walletsRepo from '@/db/repositories/wallets';
import { localizedGreeting, localizeDigits, translate } from '@/i18n/translations';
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

  it('migrates an existing v1 SQLite database to v2 with zero data loss and clean foreign keys', async () => {
    const db = createInMemorySqlite();
    await db.execAsync('PRAGMA foreign_keys = ON;');
    // Apply ONLY migration v1 first
    const v1 = MIGRATIONS[0]!;
    await db.execAsync(v1.sql);
    await db.runAsync('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)', 1, v1.name, '2026-01-01T00:00:00.000Z');
    await db.runAsync(
      `INSERT INTO bills (id, name, amount, category, due_date, recurrence, anchor_day, notes, is_paid, created_at, updated_at)
       VALUES ('b1', 'Internet', 120000, 'bills', '2026-04-10', 'monthly', 10, '', 0, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`,
    );
    await db.runAsync(
      `INSERT INTO expenses (id, amount, category, note, date, bill_id, created_at, updated_at)
       VALUES ('e1', 120000, 'bills', 'Internet', '2026-03-10', 'b1', '2026-03-10T00:00:00.000Z', '2026-03-10T00:00:00.000Z')`,
    );

    // Now run full migrations (v1 -> v2)
    await runMigrations(db);
    const exp = await db.getFirstAsync<{ id: string; bill_id: string | null; receipt_uri: string | null }>('SELECT id, bill_id, receipt_uri FROM expenses WHERE id = ?', 'e1');
    expect(exp).toEqual({ id: 'e1', bill_id: 'b1', receipt_uri: null });
    const fk = await db.getAllAsync<Record<string, unknown>>('PRAGMA foreign_key_check');
    expect(fk).toEqual([]);
    await db.closeAsync?.();
  });

  it('supports custom categories, receipt photos, and safe category deletion reassignment', async () => {
    const pet = await categoriesRepo.createCustomCategory({ name: 'Pets', icon: 'heart', color: '#D47B6A' });
    const exp = await expensesRepo.createExpense({
      amount: 85000,
      category: pet.id,
      note: 'Cat food',
      date: '2026-04-10',
      receiptUri: 'file:///receipts/cat.jpg',
    });
    expect(exp.data.category).toBe(pet.id);
    expect(exp.data.receiptUri).toBe('file:///receipts/cat.jpg');

    // Deleting custom category safely reassigns its expense to 'other'
    await categoriesRepo.deleteCustomCategory(pet.id);
    const after = await expensesRepo.getExpense(exp.data.id);
    expect(after.category).toBe('other');
  });

  it('checks out bought grocery items to an expense atomically with budget alerts', async () => {
    await budgetsRepo.saveBudgetPlan('2026-04', { overall: 100000, categories: [{ category: 'food', limit: 90000 }] });
    const list = await groceriesRepo.createGroceryList('Friday Bazaar');
    await groceriesRepo.addGroceryItemsBatch(list.id, [
      { name: 'Eggs', quantity: 12, unit: 'pcs' },
      { name: 'Fish', quantity: 1, unit: 'kg' },
      { name: 'Tea', quantity: 1, unit: 'pack' },
    ]);
    const initialList = await groceriesRepo.getGroceryList(list.id);
    await groceriesRepo.updateGroceryItem(list.id, initialList.items[0]!.id, { purchased: true });
    await groceriesRepo.updateGroceryItem(list.id, initialList.items[1]!.id, { purchased: true });

    const res = await groceriesRepo.checkoutCartToExpense(list.id, {
      amount: 82000,
      category: 'food',
      date: '2026-04-10',
      note: 'Friday Bazaar (2 items)',
      clearCart: true,
    });
    expect(res.removed).toBe(2);
    expect(res.expense.amount).toBe(82000);
    expect(res.alerts.some((a) => a.scope === 'food' && a.state === 'warning')).toBe(true);

    const detail = await groceriesRepo.getGroceryList(list.id);
    expect(detail.items).toHaveLength(1);
    expect(detail.items[0]?.name).toBe('Tea');
  });

  it('tracks habit streaks accurately including grace yesterday and longest streak', async () => {
    const stats = habitsRepo.computeHabitStreaks(['2026-04-01', '2026-04-02', '2026-04-03', '2026-04-08', '2026-04-09'], '2026-04-10');
    expect(stats.completedToday).toBe(false);
    expect(stats.currentStreak).toBe(2); // Apr 8 + Apr 9 (yesterday grace)
    expect(stats.longestStreak).toBe(3); // Apr 1-3

    const habit = await habitsRepo.createHabit({ name: 'Drink water', icon: 'droplet', color: '#6C8EB8', targetPerWeek: 7 });
    await habitsRepo.toggleHabitLog(habit.id, '2026-04-09');
    await habitsRepo.toggleHabitLog(habit.id, '2026-04-10');
    const list = await habitsRepo.listHabitsWithStats('2026-04-10');
    expect(list[0]?.completedToday).toBe(true);
    expect(list[0]?.currentStreak).toBe(2);
    expect(list[0]?.longestStreak).toBe(2);
  });

  it('manages savings goals deposits, withdrawals, overdraft guard, and auto-completion', async () => {
    const goal = await goalsRepo.createGoal({ name: 'Emergency Fund', targetAmount: 500000, savedAmount: 100000, targetDate: '2026-10-01' });
    expect(goal.completed).toBe(false);
    await expect(goalsRepo.recordGoalTransaction(goal.id, -200000, 'Too much', '2026-04-10')).rejects.toThrow(/cannot withdraw/i);

    const reached = await goalsRepo.recordGoalTransaction(goal.id, 400000, 'Bonus', '2026-04-10');
    expect(reached.savedAmount).toBe(500000);
    expect(reached.completed).toBe(true);
    const txs = await goalsRepo.listGoalTransactions(goal.id);
    expect(txs).toHaveLength(2);
  });

  it('records IOU partial repayments, settlement, optional expense logging, digest, search, and v2 backup round-trip', async () => {
    await budgetsRepo.saveBudgetPlan('2026-04', { overall: 500000, categories: [] });
    const lent = await iousRepo.createIou({ direction: 'lent', personName: 'Rahim', amount: 150000, note: 'Dinner', date: '2026-04-02' });
    const borrowed = await iousRepo.createIou({ direction: 'borrowed', personName: 'Karim', amount: 100000, note: 'Cab', date: '2026-04-03' });

    const partial = await iousRepo.recordIouPayment({ iouId: borrowed.id, amount: 40000, note: 'bKash', date: '2026-04-08', logExpense: true });
    expect(partial.data.paidAmount).toBe(40000);
    expect(partial.data.settled).toBe(false);

    const settled = await iousRepo.recordIouPayment({ iouId: borrowed.id, amount: 60000, date: '2026-04-10', logExpense: true });
    expect(settled.data.settled).toBe(true);
    expect((await iousRepo.listIouPayments(borrowed.id))).toHaveLength(2);

    const goal = await goalsRepo.createGoal({ name: 'Laptop', targetAmount: 800000, savedAmount: 200000 });
    const habit = await habitsRepo.createHabit({ name: 'Read books', targetPerWeek: 7 });
    await habitsRepo.toggleHabitLog(habit.id, '2026-04-10');
    const customCat = await categoriesRepo.createCustomCategory({ name: 'Coffee', icon: 'coffee', color: '#8A7E75' });

    const digest = await insightsRepo.getMonthlyDigest('2026-04', '2026-04-10');
    expect(digest.spendingTotal).toBe(100000);
    expect(digest.netOwedToMe).toBe(150000);
    expect(digest.netIOwe).toBe(0);
    expect(digest.goalsTotalSaved).toBe(200000);
    expect(digest.habitCheckInsThisMonth).toBe(1);
    expect(digest.safeDailySpend).toBeGreaterThan(0);

    const searchRes = await insightsRepo.globalSearch('Rahim');
    expect(searchRes.ious.map((i) => i.id)).toEqual([lent.id]);

    // Full v2 Backup Export -> Wipe -> Restore round-trip
    const exported = await exportBackupData();
    const parsed = parseBackupJson(JSON.stringify(exported));
    expect(parsed.warnings).toEqual([]);
    expect(parsed.backup.manifest.counts.customCategories).toBe(1);
    expect(parsed.backup.manifest.counts.habits).toBe(1);
    expect(parsed.backup.manifest.counts.savingsGoals).toBe(1);
    expect(parsed.backup.manifest.counts.ious).toBe(2);

    await profileRepo.wipeAllWorkspaceData();
    expect(await goalsRepo.listGoals()).toHaveLength(0);
    expect(await iousRepo.listIous('all')).toHaveLength(0);

    await restoreBackupData(parsed.backup);
    expect((await categoriesRepo.listCustomCategories())[0]?.id).toBe(customCat.id);
    expect((await goalsRepo.listGoals())[0]?.id).toBe(goal.id);
    expect((await habitsRepo.listHabitsWithStats('2026-04-10'))[0]?.completedToday).toBe(true);
    expect(await iousRepo.listIous('open')).toHaveLength(1);
    expect(await iousRepo.listIous('settled')).toHaveLength(1);
  });

  it('tracks wallets, income, transfers, automatic expense balance updates, and 1-tap quick spends', async () => {
    const cash = await walletsRepo.createWallet({ name: 'Cash', type: 'cash', balance: 100000 });
    const bkash = await walletsRepo.createWallet({ name: 'bKash', type: 'bkash', balance: 50000 });

    const inc = await walletsRepo.recordIncome({ walletId: bkash.id, amount: 200000, source: 'Freelance', date: '2026-04-05' });
    expect((await walletsRepo.getWallet(bkash.id)).balance).toBe(250000);
    expect(await walletsRepo.getMonthIncomeTotal('2026-04')).toBe(200000);

    await walletsRepo.recordTransfer({ fromWalletId: bkash.id, toWalletId: cash.id, amount: 100000, date: '2026-04-06' });
    expect((await walletsRepo.getWallet(bkash.id)).balance).toBe(150000);
    expect((await walletsRepo.getWallet(cash.id)).balance).toBe(200000);

    // Expense linked to cash deducts automatically, edit adjusts diff, delete refunds
    const exp = await expensesRepo.createExpense({ amount: 30000, category: 'food', note: 'Lunch', date: '2026-04-08', walletId: cash.id });
    expect((await walletsRepo.getWallet(cash.id)).balance).toBe(170000);

    await expensesRepo.updateExpense(exp.data.id, { amount: 45000 });
    expect((await walletsRepo.getWallet(cash.id)).balance).toBe(155000);

    await expensesRepo.deleteExpense(exp.data.id);
    expect((await walletsRepo.getWallet(cash.id)).balance).toBe(200000);

    // 1-Tap Quick Spend logs expense and deducts from wallet
    const qs = await walletsRepo.createQuickSpend({ label: 'Rickshaw', amount: 5000, category: 'transport', walletId: cash.id });
    const triggered = await walletsRepo.triggerQuickSpend(qs.id, '2026-04-10');
    expect(triggered.data.amount).toBe(5000);
    expect((await walletsRepo.getWallet(cash.id)).balance).toBe(195000);

    // Deleting income transaction reverses wallet balance
    await walletsRepo.deleteWalletTransaction(inc.id);
    expect((await walletsRepo.getWallet(bkash.id)).balance).toBe(-50000);

    // Wallet-aware bill payment deducts balance & undo refunds it atomically
    const bill = await billsRepo.createBill({
      name: 'Gas',
      amount: 108000,
      category: 'bills',
      dueDate: '2026-04-12',
      recurrence: 'monthly',
      reminderDaysBefore: 1,
      notes: '',
    });
    await billsRepo.payBill(bill.id, { dueDate: '2026-04-12', paidOn: '2026-04-10', logExpense: true, walletId: cash.id });
    expect((await walletsRepo.getWallet(cash.id)).balance).toBe(87000);
    await billsRepo.undoBillPayment(bill.id);
    expect((await walletsRepo.getWallet(cash.id)).balance).toBe(195000);
  });

  it('builds unified month calendar agenda, handles leap-year yearly countdowns, i18n, and v3 backup round-trip', async () => {
    // Leap-day birthday on Feb 29 clamps safely to Feb 28 in non-leap year 2026
    expect(calendarRepo.nextOccurrenceForImportantDate('2000-02-29', true, '2026-02-01')).toBe('2026-02-28');
    expect(calendarRepo.nextOccurrenceForImportantDate('2000-02-29', true, '2026-03-01')).toBe('2027-02-28');

    const bday = await calendarRepo.createImportantDate({
      title: 'Mom Birthday',
      date: '1970-04-15',
      type: 'birthday',
      repeatsYearly: true,
    });
    await tasksRepo.createTask({
      title: 'Buy cake',
      notes: '',
      priority: 'high',
      dueDate: '2026-04-15',
      dueTime: '17:00',
      recurrence: 'none',
      reminderMinutesBefore: null,
    });
    await billsRepo.createBill({
      name: 'Broadband',
      amount: 120000,
      category: 'bills',
      dueDate: '2026-04-15',
      recurrence: 'monthly',
      reminderDaysBefore: 1,
      notes: '',
    });

    const agenda = await calendarRepo.getMonthAgenda('2026-04');
    const apr15 = agenda.itemsByDate['2026-04-15'] ?? [];
    expect(apr15.map((i) => i.kind).sort()).toEqual(['bill', 'event', 'task']);

    const countdowns = await calendarRepo.listUpcomingCountdowns('2026-04-10');
    expect(countdowns[0]?.id).toBe(bday.id);
    expect(countdowns[0]?.daysUntil).toBe(5);

    const searchRes = await insightsRepo.globalSearch('Mom');
    expect(searchRes.importantDates.map((e) => e.id)).toEqual([bday.id]);

    // Bangla / English i18n checks
    expect(translate('bn', 'tabToday')).toBe('আজ');
    expect(translate('en', 'tabMoney')).toBe('Money');
    expect(localizedGreeting('bn', new Date(2026, 3, 10, 9, 0))).toBe('শুভ সকাল');
    expect(localizeDigits('৳1,250', 'bn')).toBe('৳১,২৫০');

    // Full v3 Backup Export -> Wipe -> Restore round-trip
    await walletsRepo.createWallet({ name: 'Nagad', type: 'nagad', balance: 75000 });
    await walletsRepo.createQuickSpend({ label: 'Tea', amount: 4000, category: 'food' });
    const exported = await exportBackupData();
    const parsed = parseBackupJson(JSON.stringify(exported));
    expect(parsed.warnings).toEqual([]);
    expect(parsed.backup.schemaVersion).toBe(3);
    expect(parsed.backup.manifest.counts.wallets).toBe(1);
    expect(parsed.backup.manifest.counts.importantDates).toBe(1);

    await profileRepo.wipeAllWorkspaceData();
    expect(await walletsRepo.listWallets()).toHaveLength(0);
    expect(await calendarRepo.listImportantDates()).toHaveLength(0);

    await restoreBackupData(parsed.backup);
    expect((await walletsRepo.listWallets())[0]?.name).toBe('Nagad');
    expect((await walletsRepo.listQuickSpends())[0]?.label).toBe('Tea');
    expect((await calendarRepo.listImportantDates())[0]?.title).toBe('Mom Birthday');
  });
});
