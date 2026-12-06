import { getDb } from '../client';
import { generateId, LocalDbError } from '../types';
import { addDays, addMonths, parseParts, todayString } from '@/utils/date';

export interface LocalProfile {
  name: string;
  currency: string;
  defaultReminderTime: string;
  setupComplete: boolean;
  createdAt: string;
  updatedAt: string;
}

interface ProfileRow {
  name: string;
  currency: string;
  default_reminder_time: string;
  setup_complete: number;
  created_at: string;
  updated_at: string;
}

const mapProfile = (r: ProfileRow): LocalProfile => ({
  name: r.name,
  currency: r.currency,
  defaultReminderTime: r.default_reminder_time,
  setupComplete: r.setup_complete === 1,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export async function getProfile(): Promise<LocalProfile> {
  const db = await getDb();
  const row = await db.getFirstAsync<ProfileRow>('SELECT * FROM profile WHERE id = 1');
  if (!row) throw new LocalDbError('NOT_FOUND', 'Local profile is missing.');
  return mapProfile(row);
}

export async function updateProfile(patch: {
  name?: string;
  currency?: string;
  defaultReminderTime?: string;
  setupComplete?: boolean;
}): Promise<LocalProfile> {
  const db = await getDb();
  const current = await getProfile();
  const name = patch.name !== undefined ? patch.name.trim() : current.name;
  if (!name || name.length > 60) throw new LocalDbError('VALIDATION', 'Enter a name between 1 and 60 characters.');

  const currency = patch.currency ?? current.currency;
  const defaultReminderTime = patch.defaultReminderTime ?? current.defaultReminderTime;
  if (!/^\d{2}:\d{2}$/.test(defaultReminderTime)) {
    throw new LocalDbError('VALIDATION', 'Reminder time must be HH:mm.');
  }
  const setupComplete = patch.setupComplete !== undefined ? patch.setupComplete : current.setupComplete;
  const now = new Date().toISOString();

  await db.runAsync(
    `UPDATE profile
     SET name = ?, currency = ?, default_reminder_time = ?, setup_complete = ?, updated_at = ?
     WHERE id = 1`,
    name,
    currency,
    defaultReminderTime,
    setupComplete ? 1 : 0,
    now,
  );
  return getProfile();
}

export async function wipeAllWorkspaceData(): Promise<void> {
  const db = await getDb();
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
  });
}

/** Optional starter sample data for exploring LifeMate locally. */
export async function seedSampleWorkspace(today = todayString()): Promise<void> {
  const db = await getDb();
  const existing = await db.getFirstAsync<{ c: number }>('SELECT COUNT(*) AS c FROM tasks');
  if ((existing?.c ?? 0) > 0) return;

  const now = new Date().toISOString();
  const month = today.slice(0, 7);
  const { d } = parseParts(today);

  await db.withTransactionAsync(async () => {
    const tasks = [
      { title: 'Review monthly expenses', priority: 'medium', due: today, time: '19:00', rec: 'none', rem: 30, notes: 'Check food and transport categories' },
      { title: 'Pick up pharmacy refill', priority: 'high', due: today, time: '17:30', rec: 'none', rem: 60, notes: '' },
      { title: 'Water balcony plants', priority: 'low', due: addDays(today, 1), time: '08:00', rec: 'daily', rem: 0, notes: '' },
      { title: 'Back up LifeMate data', priority: 'medium', due: addDays(today, 5), time: null, rec: 'monthly', rem: 0, notes: 'Settings -> Data & Backup' },
    ];
    for (const t of tasks) {
      await db.runAsync(
        `INSERT INTO tasks (id, title, notes, priority, due_date, due_time, recurrence, anchor_day, reminder_minutes_before, completed, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
        generateId(),
        t.title,
        t.notes,
        t.priority,
        t.due,
        t.time,
        t.rec,
        t.rec === 'monthly' ? parseParts(t.due).d : null,
        t.rem,
        now,
        now,
      );
    }

    const billDue1 = addDays(today, 3);
    const billDue2 = addDays(today, 9);
    const bills = [
      { name: 'Home Broadband', amount: 120000, category: 'bills', due: billDue1, rec: 'monthly', rem: 2 },
      { name: 'Electricity (DESCO)', amount: 240000, category: 'bills', due: billDue2, rec: 'monthly', rem: 3 },
      { name: 'House Rent', amount: 1500000, category: 'housing', due: addMonths(`${month}-05`, 1, 5), rec: 'monthly', rem: 3 },
    ];
    for (const b of bills) {
      await db.runAsync(
        `INSERT INTO bills (id, name, amount, category, due_date, recurrence, anchor_day, reminder_days_before, notes, is_paid, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', 0, ?, ?)`,
        generateId(),
        b.name,
        b.amount,
        b.category,
        b.due,
        b.rec,
        parseParts(b.due).d,
        b.rem,
        now,
        now,
      );
    }

    const expenses = [
      { amount: 45000, category: 'food', note: 'Lunch & tea', date: today },
      { amount: 18000, category: 'transport', note: 'CNG ride', date: today },
      { amount: 135000, category: 'food', note: 'Weekly bazaar', date: addDays(today, -Math.min(2, d - 1)) },
      { amount: 65000, category: 'health', note: 'Pharmacy', date: addDays(today, -Math.min(4, d - 1)) },
    ];
    for (const e of expenses) {
      await db.runAsync(
        `INSERT INTO expenses (id, amount, category, note, date, bill_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`,
        generateId(),
        e.amount,
        e.category,
        e.note,
        e.date,
        now,
        now,
      );
    }

    await db.runAsync(
      `INSERT OR REPLACE INTO budgets (month, overall, created_at, updated_at) VALUES (?, ?, ?, ?)`,
      month,
      2500000,
      now,
      now,
    );
    await db.runAsync(
      `INSERT OR REPLACE INTO budget_category_limits (month, category, limit_amount) VALUES (?, 'food', ?)`,
      month,
      800000,
    );
    await db.runAsync(
      `INSERT OR REPLACE INTO budget_category_limits (month, category, limit_amount) VALUES (?, 'transport', ?)`,
      month,
      300000,
    );

    const listId = generateId();
    await db.runAsync(
      `INSERT INTO grocery_lists (id, name, created_at, updated_at) VALUES (?, 'Weekly Groceries', ?, ?)`,
      listId,
      now,
      now,
    );
    const items = [
      { name: 'Miniket Rice', qty: 5, unit: 'kg', purchased: 0 },
      { name: 'Eggs', qty: 1, unit: 'dozen', purchased: 0 },
      { name: 'Milk', qty: 1, unit: 'l', purchased: 0 },
      { name: 'Green Tea', qty: 1, unit: 'packet', purchased: 1 },
    ];
    for (const item of items) {
      await db.runAsync(
        `INSERT INTO grocery_items (id, list_id, name, quantity, unit, purchased, purchased_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        generateId(),
        listId,
        item.name,
        item.qty,
        item.unit,
        item.purchased,
        item.purchased ? now : null,
        now,
        now,
      );
    }

    const noteId = generateId();
    await db.runAsync(
      `INSERT INTO notes (id, title, body, pinned, created_at, updated_at)
       VALUES (?, 'Welcome to Local-First LifeMate', 'All your data is stored privately on this device. Export a backup anytime from Settings.', 1, ?, ?)`,
      noteId,
      now,
      now,
    );
    await db.runAsync(
      `INSERT INTO note_checklist_items (id, note_id, position, text, done) VALUES (?, ?, 0, 'Set your monthly budget', 0)`,
      generateId(),
      noteId,
    );
    await db.runAsync(
      `INSERT INTO note_checklist_items (id, note_id, position, text, done) VALUES (?, ?, 1, 'Turn on reminders in Settings', 0)`,
      generateId(),
      noteId,
    );
  });
}
