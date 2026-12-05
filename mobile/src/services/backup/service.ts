import { Platform } from 'react-native';
import { getDb } from '@/db/client';
import { getProfile } from '@/db/repositories/profile';
import type { BillRecurrence, ExpenseCategory, Priority, TaskRecurrence } from '@/types/api';
import { todayString } from '@/utils/date';
import { toMoneyInput } from '@/utils/money';
import {
  buildBackupFile,
  parseBackupJson,
  type BackupData,
  type BackupFile,
  type ParsedBackupResult,
} from './schema';

/** Reads every domain table from local SQLite into a checksummed BackupFile. */
export async function exportBackupData(): Promise<BackupFile> {
  const db = await getDb();
  const profile = await getProfile();

  const [tasks, expenses, budgets, budgetCats, bills, lists, items, notes, checklist] = await Promise.all([
    db.getAllAsync<{
      id: string; title: string; notes: string; priority: Priority;
      due_date: string | null; due_time: string | null; recurrence: TaskRecurrence;
      anchor_day: number | null; reminder_minutes_before: number | null;
      completed: number; completed_at: string | null; completed_on: string | null;
      previous_due_date: string | null; created_at: string; updated_at: string;
    }>('SELECT * FROM tasks ORDER BY created_at ASC'),
    db.getAllAsync<{
      id: string; amount: number; category: ExpenseCategory; note: string;
      date: string; bill_id: string | null; created_at: string; updated_at: string;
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
  };

  return buildBackupFile(data, 'local-sqlite');
}

/**
 * Atomically restores a validated backup into local SQLite. If any insert or
 * foreign-key check fails, the SQLite transaction rolls back completely,
 * leaving existing user data 100% intact.
 */
export async function restoreBackupData(backup: BackupFile): Promise<void> {
  const db = await getDb();
  const { data } = backup;

  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      DELETE FROM note_checklist_items;
      DELETE FROM notes;
      DELETE FROM grocery_items;
      DELETE FROM grocery_lists;
      DELETE FROM budget_category_limits;
      DELETE FROM budgets;
      DELETE FROM expenses;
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
        `INSERT INTO expenses (id, amount, category, note, date, bill_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        e.id, e.amount, e.category, e.note, e.date, e.billId, e.createdAt, e.updatedAt,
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
