import { Platform } from 'react-native';
import { getDb } from '@/db/client';
import { getProfile } from '@/db/repositories/profile';
import type {
  BillRecurrence,
  ExpenseCategory,
  ImportantDateType,
  IouDirection,
  Priority,
  TaskRecurrence,
  WalletTransactionType,
  WalletType,
} from '@/types/api';
import { todayString } from '@/utils/date';
import { toMoneyInput } from '@/utils/money';
import {
  buildBackupFile,
  parseBackupJson,
  type BackupData,
  type BackupFile,
  type ParsedBackupResult,
} from './schema';

/** Reads every domain table (v1 + v2) from local SQLite into a checksummed BackupFile. */
export async function exportBackupData(): Promise<BackupFile> {
  const db = await getDb();
  const profile = await getProfile();

  const [
    tasks,
    expenses,
    budgets,
    budgetCats,
    bills,
    lists,
    items,
    notes,
    checklist,
    customCategories,
    habits,
    habitLogs,
    savingsGoals,
    goalTransactions,
    ious,
    iouPayments,
    wallets,
    walletTransactions,
    quickSpends,
    importantDates,
  ] = await Promise.all([
    db.getAllAsync<{
      id: string; title: string; notes: string; priority: Priority;
      due_date: string | null; due_time: string | null; recurrence: TaskRecurrence;
      anchor_day: number | null; reminder_minutes_before: number | null;
      completed: number; completed_at: string | null; completed_on: string | null;
      previous_due_date: string | null; created_at: string; updated_at: string;
    }>('SELECT * FROM tasks ORDER BY created_at ASC'),
    db.getAllAsync<{
      id: string; amount: number; category: ExpenseCategory; note: string;
      date: string; bill_id: string | null; receipt_uri: string | null; wallet_id: string | null;
      created_at: string; updated_at: string;
    }>('SELECT * FROM expenses ORDER BY date DESC, id DESC'),
    db.getAllAsync<{ month: string; overall: number | null; created_at: string; updated_at: string }>(
      'SELECT * FROM budgets ORDER BY month ASC',
    ),
    db.getAllAsync<{ month: string; category: ExpenseCategory; limit_amount: number }>(
      'SELECT * FROM budget_category_limits ORDER BY month ASC, category ASC',
    ),
    db.getAllAsync<{
      id: string; name: string; amount: number; category: ExpenseCategory; due_date: string;
      recurrence: BillRecurrence; anchor_day: number; reminder_days_before: number | null;
      notes: string; is_paid: number; last_payment_due_date: string | null;
      last_payment_paid_on: string | null; last_payment_expense_id: string | null;
      created_at: string; updated_at: string;
    }>('SELECT * FROM bills ORDER BY due_date ASC'),
    db.getAllAsync<{ id: string; name: string; created_at: string; updated_at: string }>(
      'SELECT * FROM grocery_lists ORDER BY updated_at DESC',
    ),
    db.getAllAsync<{
      id: string; list_id: string; name: string; quantity: number; unit: string;
      purchased: number; purchased_at: string | null; created_at: string; updated_at: string;
    }>('SELECT * FROM grocery_items ORDER BY list_id, purchased ASC, created_at ASC'),
    db.getAllAsync<{ id: string; title: string; body: string; pinned: number; created_at: string; updated_at: string }>(
      'SELECT * FROM notes ORDER BY pinned DESC, updated_at DESC',
    ),
    db.getAllAsync<{ id: string; note_id: string; position: number; text: string; done: number }>(
      'SELECT * FROM note_checklist_items ORDER BY note_id, position ASC',
    ),
    db.getAllAsync<{ id: string; name: string; icon: string; color: string; created_at: string }>(
      'SELECT * FROM custom_categories ORDER BY created_at ASC',
    ),
    db.getAllAsync<{
      id: string; name: string; icon: string; color: string; target_per_week: number;
      archived: number; created_at: string; updated_at: string;
    }>('SELECT * FROM habits ORDER BY created_at ASC'),
    db.getAllAsync<{ habit_id: string; date: string }>(
      'SELECT habit_id, date FROM habit_logs ORDER BY habit_id ASC, date ASC',
    ),
    db.getAllAsync<{
      id: string; name: string; icon: string; color: string; target_amount: number;
      saved_amount: number; target_date: string | null; notes: string; completed: number;
      created_at: string; updated_at: string;
    }>('SELECT * FROM savings_goals ORDER BY created_at ASC'),
    db.getAllAsync<{
      id: string; goal_id: string; delta_amount: number; note: string; date: string; created_at: string;
    }>('SELECT * FROM goal_transactions ORDER BY date ASC, created_at ASC'),
    db.getAllAsync<{
      id: string; direction: IouDirection; person_name: string; amount: number;
      paid_amount: number; note: string; date: string; due_date: string | null;
      settled: number; settled_on: string | null; created_at: string; updated_at: string;
    }>('SELECT * FROM ious ORDER BY created_at ASC'),
    db.getAllAsync<{
      id: string; iou_id: string; amount: number; note: string; date: string;
      expense_id: string | null; created_at: string;
    }>('SELECT * FROM iou_payments ORDER BY date ASC, created_at ASC'),
    db.getAllAsync<{
      id: string; name: string; type: WalletType; icon: string; color: string;
      balance: number; created_at: string; updated_at: string;
    }>('SELECT * FROM wallets ORDER BY created_at ASC'),
    db.getAllAsync<{
      id: string; type: WalletTransactionType; wallet_id: string; to_wallet_id: string | null;
      amount: number; source: string; note: string; date: string; created_at: string;
    }>('SELECT * FROM wallet_transactions ORDER BY date ASC, created_at ASC'),
    db.getAllAsync<{
      id: string; label: string; amount: number; category: ExpenseCategory;
      wallet_id: string | null; note: string; created_at: string;
    }>('SELECT * FROM quick_spends ORDER BY created_at ASC'),
    db.getAllAsync<{
      id: string; title: string; date: string; type: ImportantDateType;
      repeats_yearly: number; reminder_days_before: number | null;
      notes: string; created_at: string; updated_at: string;
    }>('SELECT * FROM important_dates ORDER BY date ASC'),
  ]);

  const catsByMonth = new Map<string, { category: ExpenseCategory; limit: number }[]>();
  for (const c of budgetCats) {
    const arr = catsByMonth.get(c.month) ?? [];
    arr.push({ category: c.category, limit: c.limit_amount });
    catsByMonth.set(c.month, arr);
  }

  const itemsByList = new Map<string, BackupData['groceryLists'][number]['items']>();
  for (const i of items) {
    const arr = itemsByList.get(i.list_id) ?? [];
    arr.push({
      id: i.id,
      listId: i.list_id,
      name: i.name,
      quantity: i.quantity,
      unit: i.unit,
      purchased: i.purchased === 1,
      purchasedAt: i.purchased_at,
      createdAt: i.created_at,
      updatedAt: i.updated_at,
    });
    itemsByList.set(i.list_id, arr);
  }

  const checklistByNote = new Map<string, BackupData['notes'][number]['checklist']>();
  for (const c of checklist) {
    const arr = checklistByNote.get(c.note_id) ?? [];
    arr.push({ id: c.id, text: c.text, done: c.done === 1 });
    checklistByNote.set(c.note_id, arr);
  }

  const data: BackupData = {
    profile: {
      name: profile.name,
      currency: profile.currency,
      defaultReminderTime: profile.defaultReminderTime,
      createdAt: profile.createdAt,
      updatedAt: profile.updatedAt,
    },
    tasks: tasks.map((t) => ({
      id: t.id,
      title: t.title,
      notes: t.notes,
      priority: t.priority,
      dueDate: t.due_date,
      dueTime: t.due_time,
      recurrence: t.recurrence,
      anchorDay: t.anchor_day,
      reminderMinutesBefore: t.reminder_minutes_before,
      completed: t.completed === 1,
      completedAt: t.completed_at,
      completedOn: t.completed_on,
      previousDueDate: t.previous_due_date,
      createdAt: t.created_at,
      updatedAt: t.updated_at,
    })),
    expenses: expenses.map((e) => ({
      id: e.id,
      amount: e.amount,
      category: e.category,
      note: e.note,
      date: e.date,
      billId: e.bill_id,
      receiptUri: e.receipt_uri,
      walletId: e.wallet_id,
      createdAt: e.created_at,
      updatedAt: e.updated_at,
    })),
    budgets: budgets.map((b) => ({
      month: b.month,
      overall: b.overall,
      categories: catsByMonth.get(b.month) ?? [],
      createdAt: b.created_at,
      updatedAt: b.updated_at,
    })),
    bills: bills.map((b) => ({
      id: b.id,
      name: b.name,
      amount: b.amount,
      category: b.category,
      dueDate: b.due_date,
      recurrence: b.recurrence,
      anchorDay: b.anchor_day,
      reminderDaysBefore: b.reminder_days_before,
      notes: b.notes,
      isPaid: b.is_paid === 1,
      lastPayment:
        b.last_payment_due_date && b.last_payment_paid_on
          ? {
              dueDate: b.last_payment_due_date,
              paidOn: b.last_payment_paid_on,
              expenseId: b.last_payment_expense_id,
            }
          : null,
      createdAt: b.created_at,
      updatedAt: b.updated_at,
    })),
    groceryLists: lists.map((l) => ({
      id: l.id,
      name: l.name,
      createdAt: l.created_at,
      updatedAt: l.updated_at,
      items: itemsByList.get(l.id) ?? [],
    })),
    notes: notes.map((n) => ({
      id: n.id,
      title: n.title,
      body: n.body,
      checklist: checklistByNote.get(n.id) ?? [],
      pinned: n.pinned === 1,
      createdAt: n.created_at,
      updatedAt: n.updated_at,
    })),
    customCategories: customCategories.map((c) => ({
      id: c.id,
      name: c.name,
      icon: c.icon,
      color: c.color,
      createdAt: c.created_at,
    })),
    habits: habits.map((h) => ({
      id: h.id,
      name: h.name,
      icon: h.icon,
      color: h.color,
      targetPerWeek: h.target_per_week,
      archived: h.archived === 1,
      createdAt: h.created_at,
      updatedAt: h.updated_at,
    })),
    habitLogs: habitLogs.map((l) => ({
      habitId: l.habit_id,
      date: l.date,
    })),
    savingsGoals: savingsGoals.map((g) => ({
      id: g.id,
      name: g.name,
      icon: g.icon,
      color: g.color,
      targetAmount: g.target_amount,
      savedAmount: g.saved_amount,
      targetDate: g.target_date,
      notes: g.notes,
      completed: g.completed === 1,
      createdAt: g.created_at,
      updatedAt: g.updated_at,
    })),
    goalTransactions: goalTransactions.map((tx) => ({
      id: tx.id,
      goalId: tx.goal_id,
      deltaAmount: tx.delta_amount,
      note: tx.note,
      date: tx.date,
      createdAt: tx.created_at,
    })),
    ious: ious.map((i) => ({
      id: i.id,
      direction: i.direction,
      personName: i.person_name,
      amount: i.amount,
      paidAmount: i.paid_amount,
      note: i.note,
      date: i.date,
      dueDate: i.due_date,
      settled: i.settled === 1,
      settledOn: i.settled_on,
      createdAt: i.created_at,
      updatedAt: i.updated_at,
    })),
    iouPayments: iouPayments.map((p) => ({
      id: p.id,
      iouId: p.iou_id,
      amount: p.amount,
      note: p.note,
      date: p.date,
      expenseId: p.expense_id,
      createdAt: p.created_at,
    })),
    wallets: wallets.map((w) => ({
      id: w.id,
      name: w.name,
      type: w.type,
      icon: w.icon,
      color: w.color,
      balance: w.balance,
      createdAt: w.created_at,
      updatedAt: w.updated_at,
    })),
    walletTransactions: walletTransactions.map((tx) => ({
      id: tx.id,
      type: tx.type,
      walletId: tx.wallet_id,
      toWalletId: tx.to_wallet_id,
      amount: tx.amount,
      source: tx.source,
      note: tx.note,
      date: tx.date,
      createdAt: tx.created_at,
    })),
    quickSpends: quickSpends.map((qs) => ({
      id: qs.id,
      label: qs.label,
      amount: qs.amount,
      category: qs.category,
      walletId: qs.wallet_id,
      note: qs.note,
      createdAt: qs.created_at,
    })),
    importantDates: importantDates.map((ev) => ({
      id: ev.id,
      title: ev.title,
      date: ev.date,
      type: ev.type,
      repeatsYearly: ev.repeats_yearly === 1,
      reminderDaysBefore: ev.reminder_days_before,
      notes: ev.notes,
      createdAt: ev.created_at,
      updatedAt: ev.updated_at,
    })),
  };

  return buildBackupFile(data, 'local-sqlite');
}

/**
 * Atomically restores a validated v1 or v2 backup into local SQLite. If any insert or
 * foreign-key check fails, the SQLite transaction rolls back completely,
 * leaving existing user data 100% intact.
 */
export async function restoreBackupData(backup: BackupFile): Promise<void> {
  const db = await getDb();
  const { data } = backup;

  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      DELETE FROM important_dates;
      DELETE FROM quick_spends;
      DELETE FROM wallet_transactions;
      DELETE FROM iou_payments;
      DELETE FROM ious;
      DELETE FROM goal_transactions;
      DELETE FROM savings_goals;
      DELETE FROM habit_logs;
      DELETE FROM habits;
      DELETE FROM custom_categories;
      DELETE FROM note_checklist_items;
      DELETE FROM notes;
      DELETE FROM grocery_items;
      DELETE FROM grocery_lists;
      DELETE FROM budget_category_limits;
      DELETE FROM budgets;
      DELETE FROM expenses;
      DELETE FROM wallets;
      DELETE FROM bills;
      DELETE FROM tasks;
    `);

    await db.runAsync(
      `UPDATE profile
       SET name = ?, currency = ?, default_reminder_time = ?, setup_complete = 1, created_at = ?, updated_at = ?
       WHERE id = 1`,
      data.profile.name,
      data.profile.currency || 'BDT',
      data.profile.defaultReminderTime || '09:00',
      data.profile.createdAt,
      data.profile.updatedAt,
    );

    for (const c of data.customCategories ?? []) {
      await db.runAsync(
        `INSERT INTO custom_categories (id, name, icon, color, created_at) VALUES (?, ?, ?, ?, ?)`,
        c.id, c.name, c.icon, c.color, c.createdAt,
      );
    }

    // Insert wallets before expenses so expenses.wallet_id FK validates cleanly.
    for (const w of data.wallets ?? []) {
      await db.runAsync(
        `INSERT INTO wallets (id, name, type, icon, color, balance, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        w.id, w.name, w.type, w.icon, w.color, w.balance, w.createdAt, w.updatedAt,
      );
    }

    for (const t of data.tasks) {
      await db.runAsync(
        `INSERT INTO tasks
          (id, title, notes, priority, due_date, due_time, recurrence, anchor_day, reminder_minutes_before,
           completed, completed_at, completed_on, previous_due_date, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        t.id, t.title, t.notes, t.priority, t.dueDate, t.dueTime, t.recurrence, t.anchorDay,
        t.reminderMinutesBefore, t.completed ? 1 : 0, t.completedAt, t.completedOn,
        t.previousDueDate, t.createdAt, t.updatedAt,
      );
    }

    // Insert bills before expenses so expenses.bill_id FK validates cleanly.
    for (const b of data.bills) {
      await db.runAsync(
        `INSERT INTO bills
          (id, name, amount, category, due_date, recurrence, anchor_day, reminder_days_before,
           notes, is_paid, last_payment_due_date, last_payment_paid_on, last_payment_expense_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        b.id, b.name, b.amount, b.category, b.dueDate, b.recurrence, b.anchorDay,
        b.reminderDaysBefore, b.notes, b.isPaid ? 1 : 0,
        b.lastPayment?.dueDate ?? null, b.lastPayment?.paidOn ?? null, b.lastPayment?.expenseId ?? null,
        b.createdAt, b.updatedAt,
      );
    }

    for (const e of data.expenses) {
      await db.runAsync(
        `INSERT INTO expenses (id, amount, category, note, date, bill_id, receipt_uri, wallet_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        e.id, e.amount, e.category, e.note, e.date, e.billId, e.receiptUri ?? null, e.walletId ?? null, e.createdAt, e.updatedAt,
      );
    }

    for (const bg of data.budgets) {
      await db.runAsync(
        `INSERT INTO budgets (month, overall, created_at, updated_at) VALUES (?, ?, ?, ?)`,
        bg.month, bg.overall, bg.createdAt, bg.updatedAt,
      );
      for (const c of bg.categories) {
        await db.runAsync(
          `INSERT INTO budget_category_limits (month, category, limit_amount) VALUES (?, ?, ?)`,
          bg.month, c.category, c.limit,
        );
      }
    }

    for (const l of data.groceryLists) {
      await db.runAsync(
        `INSERT INTO grocery_lists (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)`,
        l.id, l.name, l.createdAt, l.updatedAt,
      );
      for (const i of l.items) {
        await db.runAsync(
          `INSERT INTO grocery_items
            (id, list_id, name, quantity, unit, purchased, purchased_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          i.id, l.id, i.name, i.quantity, i.unit, i.purchased ? 1 : 0, i.purchasedAt, i.createdAt, i.updatedAt,
        );
      }
    }

    for (const n of data.notes) {
      await db.runAsync(
        `INSERT INTO notes (id, title, body, pinned, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
        n.id, n.title, n.body, n.pinned ? 1 : 0, n.createdAt, n.updatedAt,
      );
      for (let pos = 0; pos < n.checklist.length; pos++) {
        const c = n.checklist[pos]!;
        await db.runAsync(
          `INSERT INTO note_checklist_items (id, note_id, position, text, done) VALUES (?, ?, ?, ?, ?)`,
          c.id, n.id, pos, c.text, c.done ? 1 : 0,
        );
      }
    }

    for (const h of data.habits ?? []) {
      await db.runAsync(
        `INSERT INTO habits (id, name, icon, color, target_per_week, archived, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        h.id, h.name, h.icon, h.color, h.targetPerWeek, h.archived ? 1 : 0, h.createdAt, h.updatedAt,
      );
    }

    for (const l of data.habitLogs ?? []) {
      await db.runAsync(
        `INSERT INTO habit_logs (habit_id, date) VALUES (?, ?)`,
        l.habitId, l.date,
      );
    }

    for (const g of data.savingsGoals ?? []) {
      await db.runAsync(
        `INSERT INTO savings_goals
          (id, name, icon, color, target_amount, saved_amount, target_date, notes, completed, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        g.id, g.name, g.icon, g.color, g.targetAmount, g.savedAmount, g.targetDate, g.notes, g.completed ? 1 : 0, g.createdAt, g.updatedAt,
      );
    }

    for (const tx of data.goalTransactions ?? []) {
      await db.runAsync(
        `INSERT INTO goal_transactions (id, goal_id, delta_amount, note, date, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        tx.id, tx.goalId, tx.deltaAmount, tx.note, tx.date, tx.createdAt,
      );
    }

    for (const i of data.ious ?? []) {
      await db.runAsync(
        `INSERT INTO ious
          (id, direction, person_name, amount, paid_amount, note, date, due_date, settled, settled_on, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        i.id, i.direction, i.personName, i.amount, i.paidAmount, i.note, i.date, i.dueDate, i.settled ? 1 : 0, i.settledOn, i.createdAt, i.updatedAt,
      );
    }

    for (const p of data.iouPayments ?? []) {
      await db.runAsync(
        `INSERT INTO iou_payments (id, iou_id, amount, note, date, expense_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        p.id, p.iouId, p.amount, p.note, p.date, p.expenseId, p.createdAt,
      );
    }

    for (const tx of data.walletTransactions ?? []) {
      await db.runAsync(
        `INSERT INTO wallet_transactions (id, type, wallet_id, to_wallet_id, amount, source, note, date, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        tx.id, tx.type, tx.walletId, tx.toWalletId, tx.amount, tx.source, tx.note, tx.date, tx.createdAt,
      );
    }

    for (const qs of data.quickSpends ?? []) {
      await db.runAsync(
        `INSERT INTO quick_spends (id, label, amount, category, wallet_id, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        qs.id, qs.label, qs.amount, qs.category, qs.walletId, qs.note, qs.createdAt,
      );
    }

    for (const ev of data.importantDates ?? []) {
      await db.runAsync(
        `INSERT INTO important_dates (id, title, date, type, repeats_yearly, reminder_days_before, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ev.id, ev.title, ev.date, ev.type, ev.repeatsYearly ? 1 : 0, ev.reminderDaysBefore, ev.notes, ev.createdAt, ev.updatedAt,
      );
    }

    const fkErrors = await db.getAllAsync<Record<string, unknown>>('PRAGMA foreign_key_check');
    if (fkErrors.length > 0) {
      throw new Error('Restored data failed foreign-key integrity verification.');
    }
  });
}

function csvEscape(v: string): string {
  if (/[",\n\r]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
  return v;
}

export async function buildExpensesCsv(): Promise<string> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    date: string;
    category: string;
    amount: number;
    note: string;
    bill_id: string | null;
  }>('SELECT date, category, amount, note, bill_id FROM expenses ORDER BY date DESC, id DESC');

  const lines = ['Date,Category,Amount (BDT),Note,From Bill'];
  for (const r of rows) {
    lines.push(
      [
        r.date,
        r.category,
        toMoneyInput(r.amount),
        csvEscape(r.note),
        r.bill_id ? 'Yes' : 'No',
      ].join(','),
    );
  }
  return lines.join('\n');
}

async function shareCacheFile(filename: string, content: string, mimeType: string, dialogTitle: string): Promise<void> {
  if (Platform.OS === 'web') {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }
  const { File, Paths } = await import('expo-file-system');
  const Sharing = await import('expo-sharing');
  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.create({ overwrite: true });
  file.write(content);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType, dialogTitle });
  }
}

export async function exportJsonBackupToDevice(): Promise<BackupFile> {
  const backup = await exportBackupData();
  const filename = `lifemate-backup-${todayString()}.json`;
  await shareCacheFile(filename, JSON.stringify(backup, null, 2), 'application/json', 'Save LifeMate backup');
  return backup;
}

/** Creates a consistent live SQLite snapshot via `VACUUM INTO` and opens Android Share Sheet. */
export async function exportSqliteSnapshotToDevice(): Promise<void> {
  if (Platform.OS === 'web') {
    throw new Error('SQLite file snapshots are available on Android devices. Use JSON backup on web.');
  }
  const { File, Paths } = await import('expo-file-system');
  const Sharing = await import('expo-sharing');
  const filename = `lifemate-snapshot-${todayString()}.db`;
  const target = new File(Paths.cache, filename);
  if (target.exists) target.delete();
  const fsPath = target.uri.replace(/^file:\/\//, '');
  const db = await getDb();
  await db.runAsync('VACUUM INTO ?', fsPath);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(target.uri, {
      mimeType: 'application/vnd.sqlite3',
      dialogTitle: 'Save SQLite database snapshot',
    });
  }
}

export async function exportExpensesCsvToDevice(): Promise<void> {
  const csv = await buildExpensesCsv();
  const filename = `lifemate-expenses-${todayString()}.csv`;
  await shareCacheFile(filename, csv, 'text/csv', 'Export LifeMate expenses (CSV)');
}

/** Opens the OS file picker and parses/validates the chosen LifeMate JSON backup. */
export async function pickAndValidateBackupFile(): Promise<ParsedBackupResult | null> {
  const DocumentPicker = await import('expo-document-picker');
  const res = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (res.canceled || !res.assets?.[0]) return null;
  const asset = res.assets[0];
  let raw: string;
  if (Platform.OS === 'web') {
    const resp = await fetch(asset.uri);
    raw = await resp.text();
  } else {
    const { File } = await import('expo-file-system');
    raw = await new File(asset.uri).text();
  }
  return parseBackupJson(raw);
}
