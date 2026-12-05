import type { SqliteDatabase } from './types';

export interface Migration {
  version: number;
  name: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial_local_schema',
    sql: `
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS profile (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        name TEXT NOT NULL CHECK (length(trim(name)) > 0 AND length(name) <= 60),
        currency TEXT NOT NULL DEFAULT 'BDT',
        default_reminder_time TEXT NOT NULL DEFAULT '09:00',
        setup_complete INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL CHECK (length(trim(title)) > 0 AND length(title) <= 200),
        notes TEXT NOT NULL DEFAULT '' CHECK (length(notes) <= 2000),
        priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
        due_date TEXT NULL,
        due_time TEXT NULL,
        recurrence TEXT NOT NULL DEFAULT 'none' CHECK (recurrence IN ('none', 'daily', 'weekly', 'monthly')),
        anchor_day INTEGER NULL CHECK (anchor_day IS NULL OR (anchor_day >= 1 AND anchor_day <= 31)),
        reminder_minutes_before INTEGER NULL CHECK (reminder_minutes_before IS NULL OR (reminder_minutes_before >= 0 AND reminder_minutes_before <= 10080)),
        completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
        completed_at TEXT NULL,
        completed_on TEXT NULL,
        previous_due_date TEXT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_tasks_open_due ON tasks (completed, due_date, due_time, created_at);
      CREATE INDEX IF NOT EXISTS idx_tasks_completed_updated ON tasks (completed, updated_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_tasks_completed_on ON tasks (completed_on);

      CREATE TABLE IF NOT EXISTS bills (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL CHECK (length(trim(name)) > 0 AND length(name) <= 100),
        amount INTEGER NOT NULL CHECK (amount > 0 AND amount <= 100000000000),
        category TEXT NOT NULL DEFAULT 'bills' CHECK (category IN ('food','transport','shopping','bills','health','education','entertainment','housing','other')),
        due_date TEXT NOT NULL,
        recurrence TEXT NOT NULL DEFAULT 'monthly' CHECK (recurrence IN ('none', 'weekly', 'monthly', 'yearly')),
        anchor_day INTEGER NOT NULL CHECK (anchor_day >= 1 AND anchor_day <= 31),
        reminder_days_before INTEGER NULL CHECK (reminder_days_before IS NULL OR (reminder_days_before >= 0 AND reminder_days_before <= 14)),
        notes TEXT NOT NULL DEFAULT '' CHECK (length(notes) <= 500),
        is_paid INTEGER NOT NULL DEFAULT 0 CHECK (is_paid IN (0, 1)),
        last_payment_due_date TEXT NULL,
        last_payment_paid_on TEXT NULL,
        last_payment_expense_id TEXT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_bills_paid_due ON bills (is_paid, due_date, name);

      CREATE TABLE IF NOT EXISTS expenses (
        id TEXT PRIMARY KEY,
        amount INTEGER NOT NULL CHECK (amount > 0 AND amount <= 100000000000),
        category TEXT NOT NULL CHECK (category IN ('food','transport','shopping','bills','health','education','entertainment','housing','other')),
        note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 200),
        date TEXT NOT NULL,
        bill_id TEXT NULL REFERENCES bills(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_expenses_date_id ON expenses (date DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_expenses_category_date ON expenses (category, date DESC);
      CREATE INDEX IF NOT EXISTS idx_expenses_bill_id ON expenses (bill_id);

      CREATE TABLE IF NOT EXISTS budgets (
        month TEXT PRIMARY KEY,
        overall INTEGER NULL CHECK (overall IS NULL OR (overall > 0 AND overall <= 100000000000)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS budget_category_limits (
        month TEXT NOT NULL REFERENCES budgets(month) ON DELETE CASCADE,
        category TEXT NOT NULL CHECK (category IN ('food','transport','shopping','bills','health','education','entertainment','housing','other')),
        limit_amount INTEGER NOT NULL CHECK (limit_amount > 0 AND limit_amount <= 100000000000),
        PRIMARY KEY (month, category)
      );

      CREATE TABLE IF NOT EXISTS grocery_lists (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL CHECK (length(trim(name)) > 0 AND length(name) <= 60),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_grocery_lists_updated ON grocery_lists (updated_at DESC);

      CREATE TABLE IF NOT EXISTS grocery_items (
        id TEXT PRIMARY KEY,
        list_id TEXT NOT NULL REFERENCES grocery_lists(id) ON DELETE CASCADE,
        name TEXT NOT NULL CHECK (length(trim(name)) > 0 AND length(name) <= 100),
        quantity REAL NOT NULL DEFAULT 1 CHECK (quantity >= 0.01 AND quantity <= 9999),
        unit TEXT NOT NULL DEFAULT '' CHECK (length(unit) <= 12),
        purchased INTEGER NOT NULL DEFAULT 0 CHECK (purchased IN (0, 1)),
        purchased_at TEXT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_grocery_items_list ON grocery_items (list_id, purchased, created_at);

      CREATE TABLE IF NOT EXISTS notes (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL DEFAULT '' CHECK (length(title) <= 120),
        body TEXT NOT NULL DEFAULT '' CHECK (length(body) <= 10000),
        pinned INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_notes_pinned_updated ON notes (pinned DESC, updated_at DESC);

      CREATE TABLE IF NOT EXISTS note_checklist_items (
        id TEXT PRIMARY KEY,
        note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        text TEXT NOT NULL CHECK (length(trim(text)) > 0 AND length(text) <= 200),
        done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1))
      );

      CREATE INDEX IF NOT EXISTS idx_note_checklist_note_pos ON note_checklist_items (note_id, position);
    `,
  },
];

export async function runMigrations(db: SqliteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;

  for (const m of MIGRATIONS) {
    if (m.version <= current) continue;
    await db.withTransactionAsync(async () => {
      await db.execAsync(m.sql);
      await db.runAsync(
        'INSERT OR REPLACE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
        m.version,
        m.name,
        new Date().toISOString(),
      );
      await db.execAsync(`PRAGMA user_version = ${m.version}`);
    });
  }
}
