import type { SqliteDatabase } from './types';

export interface Migration {
  version: number;
  name: string;
  disableForeignKeys?: boolean;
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
  {
    version: 2,
    name: 'v2_companion_upgrade',
    disableForeignKeys: true,
    sql: `
      -- 1. Custom categories table
      CREATE TABLE IF NOT EXISTS custom_categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL CHECK (length(trim(name)) > 0 AND length(name) <= 30),
        icon TEXT NOT NULL CHECK (length(trim(icon)) > 0 AND length(icon) <= 40),
        color TEXT NOT NULL CHECK (length(color) = 7),
        created_at TEXT NOT NULL
      );

      -- 2. Recreate bills with open category CHECK to support custom categories
      CREATE TABLE bills_v2 (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL CHECK (length(trim(name)) > 0 AND length(name) <= 100),
        amount INTEGER NOT NULL CHECK (amount > 0 AND amount <= 100000000000),
        category TEXT NOT NULL DEFAULT 'bills' CHECK (length(trim(category)) > 0 AND length(category) <= 40),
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
      INSERT INTO bills_v2 SELECT * FROM bills;
      DROP TABLE bills;
      ALTER TABLE bills_v2 RENAME TO bills;
      CREATE INDEX IF NOT EXISTS idx_bills_paid_due ON bills (is_paid, due_date, name);

      -- 3. Recreate expenses with open category CHECK + receipt_uri column
      CREATE TABLE expenses_v2 (
        id TEXT PRIMARY KEY,
        amount INTEGER NOT NULL CHECK (amount > 0 AND amount <= 100000000000),
        category TEXT NOT NULL CHECK (length(trim(category)) > 0 AND length(category) <= 40),
        note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 200),
        date TEXT NOT NULL,
        bill_id TEXT NULL REFERENCES bills(id) ON DELETE SET NULL,
        receipt_uri TEXT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      INSERT INTO expenses_v2 (id, amount, category, note, date, bill_id, receipt_uri, created_at, updated_at)
        SELECT id, amount, category, note, date, bill_id, NULL, created_at, updated_at FROM expenses;
      DROP TABLE expenses;
      ALTER TABLE expenses_v2 RENAME TO expenses;
      CREATE INDEX IF NOT EXISTS idx_expenses_date_id ON expenses (date DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_expenses_category_date ON expenses (category, date DESC);
      CREATE INDEX IF NOT EXISTS idx_expenses_bill_id ON expenses (bill_id);

      -- 4. Recreate budget_category_limits with open category CHECK
      CREATE TABLE budget_category_limits_v2 (
        month TEXT NOT NULL REFERENCES budgets(month) ON DELETE CASCADE,
        category TEXT NOT NULL CHECK (length(trim(category)) > 0 AND length(category) <= 40),
        limit_amount INTEGER NOT NULL CHECK (limit_amount > 0 AND limit_amount <= 100000000000),
        PRIMARY KEY (month, category)
      );
      INSERT INTO budget_category_limits_v2 SELECT * FROM budget_category_limits;
      DROP TABLE budget_category_limits;
      ALTER TABLE budget_category_limits_v2 RENAME TO budget_category_limits;

      -- 5. Daily Habits & Logs
      CREATE TABLE IF NOT EXISTS habits (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL CHECK (length(trim(name)) > 0 AND length(name) <= 60),
        icon TEXT NOT NULL DEFAULT 'check-circle',
        color TEXT NOT NULL DEFAULT '#4F7A6F',
        target_per_week INTEGER NOT NULL DEFAULT 7 CHECK (target_per_week >= 1 AND target_per_week <= 7),
        archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS habit_logs (
        habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
        date TEXT NOT NULL,
        PRIMARY KEY (habit_id, date)
      );
      CREATE INDEX IF NOT EXISTS idx_habit_logs_date ON habit_logs (date DESC);

      -- 6. Savings Goals & Contributions
      CREATE TABLE IF NOT EXISTS savings_goals (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL CHECK (length(trim(name)) > 0 AND length(name) <= 60),
        icon TEXT NOT NULL DEFAULT 'target',
        color TEXT NOT NULL DEFAULT '#4F7A6F',
        target_amount INTEGER NOT NULL CHECK (target_amount > 0 AND target_amount <= 100000000000),
        saved_amount INTEGER NOT NULL DEFAULT 0 CHECK (saved_amount >= 0 AND saved_amount <= 100000000000),
        target_date TEXT NULL,
        notes TEXT NOT NULL DEFAULT '' CHECK (length(notes) <= 400),
        completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS goal_transactions (
        id TEXT PRIMARY KEY,
        goal_id TEXT NOT NULL REFERENCES savings_goals(id) ON DELETE CASCADE,
        delta_amount INTEGER NOT NULL CHECK (delta_amount != 0),
        note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 150),
        date TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_goal_tx_goal_date ON goal_transactions (goal_id, date DESC, created_at DESC);

      -- 7. Lend / Borrow (IOU / ধার) & Partial Repayments
      CREATE TABLE IF NOT EXISTS ious (
        id TEXT PRIMARY KEY,
        direction TEXT NOT NULL CHECK (direction IN ('lent', 'borrowed')),
        person_name TEXT NOT NULL CHECK (length(trim(person_name)) > 0 AND length(person_name) <= 60),
        amount INTEGER NOT NULL CHECK (amount > 0 AND amount <= 100000000000),
        paid_amount INTEGER NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
        note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 200),
        date TEXT NOT NULL,
        due_date TEXT NULL,
        settled INTEGER NOT NULL DEFAULT 0 CHECK (settled IN (0, 1)),
        settled_on TEXT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_ious_settled_dir ON ious (settled, direction, due_date);

      CREATE TABLE IF NOT EXISTS iou_payments (
        id TEXT PRIMARY KEY,
        iou_id TEXT NOT NULL REFERENCES ious(id) ON DELETE CASCADE,
        amount INTEGER NOT NULL CHECK (amount > 0 AND amount <= 100000000000),
        note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 150),
        date TEXT NOT NULL,
        expense_id TEXT NULL REFERENCES expenses(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_iou_payments_iou ON iou_payments (iou_id, date DESC, created_at DESC);
    `,
  },
  {
    version: 3,
    name: 'v3_wallets_calendar',
    sql: `
      -- 1. Offline Wallets (Cash, bKash, Nagad, Bank, Card)
      CREATE TABLE IF NOT EXISTS wallets (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL CHECK (length(trim(name)) > 0 AND length(name) <= 40),
        type TEXT NOT NULL CHECK (type IN ('cash', 'bkash', 'nagad', 'bank', 'card', 'other')),
        icon TEXT NOT NULL DEFAULT 'credit-card',
        color TEXT NOT NULL DEFAULT '#4F7A6F',
        balance INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      -- 2. Income, Transfers & Balance Adjustments
      CREATE TABLE IF NOT EXISTS wallet_transactions (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL CHECK (type IN ('income', 'transfer', 'adjustment')),
        wallet_id TEXT NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
        to_wallet_id TEXT NULL REFERENCES wallets(id) ON DELETE SET NULL,
        amount INTEGER NOT NULL CHECK (amount > 0 AND amount <= 100000000000),
        source TEXT NOT NULL DEFAULT '' CHECK (length(source) <= 60),
        note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 200),
        date TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_wallet_tx_date ON wallet_transactions (date DESC, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_wallet_tx_wallet ON wallet_transactions (wallet_id, date DESC);

      -- 3. 1-Tap Quick-Spend Shortcuts
      CREATE TABLE IF NOT EXISTS quick_spends (
        id TEXT PRIMARY KEY,
        label TEXT NOT NULL CHECK (length(trim(label)) > 0 AND length(label) <= 40),
        amount INTEGER NOT NULL CHECK (amount > 0 AND amount <= 100000000000),
        category TEXT NOT NULL CHECK (length(trim(category)) > 0 AND length(category) <= 40),
        wallet_id TEXT NULL REFERENCES wallets(id) ON DELETE SET NULL,
        note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 150),
        created_at TEXT NOT NULL
      );

      -- 4. Important Dates & Countdowns
      CREATE TABLE IF NOT EXISTS important_dates (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL CHECK (length(trim(title)) > 0 AND length(title) <= 80),
        date TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('birthday', 'anniversary', 'exam', 'renewal', 'event')),
        repeats_yearly INTEGER NOT NULL DEFAULT 0 CHECK (repeats_yearly IN (0, 1)),
        reminder_days_before INTEGER NULL,
        notes TEXT NOT NULL DEFAULT '' CHECK (length(notes) <= 300),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_important_dates_date ON important_dates (date ASC);

      -- 5. Optional wallet link on expenses (automatically updates wallet balances)
      ALTER TABLE expenses ADD COLUMN wallet_id TEXT NULL REFERENCES wallets(id) ON DELETE SET NULL;
      CREATE INDEX IF NOT EXISTS idx_expenses_wallet ON expenses (wallet_id);
    `,
  },
];

export async function runMigrations(db: SqliteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;

  for (const m of MIGRATIONS) {
    if (m.version <= current) continue;
    if (m.disableForeignKeys) await db.execAsync('PRAGMA foreign_keys = OFF;');
    try {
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
      if (m.disableForeignKeys) {
        const fkErrors = await db.getAllAsync<Record<string, unknown>>('PRAGMA foreign_key_check;');
        if (fkErrors.length > 0) {
          throw new Error(`Migration v${m.version} failed foreign key verification.`);
        }
      }
    } finally {
      if (m.disableForeignKeys) await db.execAsync('PRAGMA foreign_keys = ON;');
    }
  }
}
