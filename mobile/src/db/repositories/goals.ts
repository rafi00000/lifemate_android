import { getDb } from '../client';
import { generateId, LocalDbError } from '../types';
import type { GoalTransaction, SavingsGoal } from '@/types/api';

interface GoalRow {
  id: string;
  name: string;
  icon: string;
  color: string;
  target_amount: number;
  saved_amount: number;
  target_date: string | null;
  notes: string;
  completed: number;
  created_at: string;
  updated_at: string;
}

interface GoalTxRow {
  id: string;
  goal_id: string;
  delta_amount: number;
  note: string;
  date: string;
  created_at: string;
}

const mapGoal = (r: GoalRow): SavingsGoal => ({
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
});

const mapTx = (r: GoalTxRow): GoalTransaction => ({
  id: r.id,
  goalId: r.goal_id,
  deltaAmount: r.delta_amount,
  note: r.note,
  date: r.date,
  createdAt: r.created_at,
});

export async function listGoals(): Promise<SavingsGoal[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<GoalRow>(
    'SELECT * FROM savings_goals ORDER BY completed ASC, CASE WHEN target_date IS NULL THEN 1 ELSE 0 END ASC, target_date ASC, created_at DESC',
  );
  return rows.map(mapGoal);
}

export async function getGoal(id: string): Promise<SavingsGoal> {
  const db = await getDb();
  const row = await db.getFirstAsync<GoalRow>('SELECT * FROM savings_goals WHERE id = ?', id);
  if (!row) throw new LocalDbError('NOT_FOUND', 'Savings goal not found.');
  return mapGoal(row);
}

export async function createGoal(input: {
  name: string;
  icon?: string;
  color?: string;
  targetAmount: number;
  savedAmount?: number;
  targetDate?: string | null;
  notes?: string;
}): Promise<SavingsGoal> {
  const name = input.name.trim();
  if (!name || name.length > 60) throw new LocalDbError('VALIDATION', 'Enter a goal name (max 60 characters).');
  if (!Number.isInteger(input.targetAmount) || input.targetAmount <= 0 || input.targetAmount > 100_000_000_000) {
    throw new LocalDbError('VALIDATION', 'Enter a valid target amount.');
  }
  const saved = input.savedAmount ?? 0;
  if (!Number.isInteger(saved) || saved < 0 || saved > 100_000_000_000) {
    throw new LocalDbError('VALIDATION', 'Enter a valid starting amount.');
  }

  const db = await getDb();
  const id = generateId();
  const now = new Date().toISOString();
  const completed = saved >= input.targetAmount ? 1 : 0;

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO savings_goals
        (id, name, icon, color, target_amount, saved_amount, target_date, notes, completed, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      name,
      input.icon?.trim() || 'target',
      input.color || '#4F7A6F',
      input.targetAmount,
      saved,
      input.targetDate ?? null,
      (input.notes ?? '').trim(),
      completed,
      now,
      now,
    );
    if (saved > 0) {
      await db.runAsync(
        `INSERT INTO goal_transactions (id, goal_id, delta_amount, note, date, created_at)
         VALUES (?, ?, ?, 'Initial savings', ?, ?)`,
        generateId(),
        id,
        saved,
        now.slice(0, 10),
        now,
      );
    }
  });
  return getGoal(id);
}

export async function updateGoal(
  id: string,
  patch: Partial<{ name: string; icon: string; color: string; targetAmount: number; targetDate: string | null; notes: string }>,
): Promise<SavingsGoal> {
  const db = await getDb();
  const existing = await getGoal(id);
  const name = patch.name !== undefined ? patch.name.trim() : existing.name;
  if (!name || name.length > 60) throw new LocalDbError('VALIDATION', 'Enter a goal name (max 60 characters).');
  const targetAmount = patch.targetAmount ?? existing.targetAmount;
  if (!Number.isInteger(targetAmount) || targetAmount <= 0 || targetAmount > 100_000_000_000) {
    throw new LocalDbError('VALIDATION', 'Enter a valid target amount.');
  }
  const completed = existing.savedAmount >= targetAmount ? 1 : 0;
  const now = new Date().toISOString();

  await db.runAsync(
    `UPDATE savings_goals
     SET name = ?, icon = ?, color = ?, target_amount = ?, target_date = ?, notes = ?, completed = ?, updated_at = ?
     WHERE id = ?`,
    name,
    patch.icon ?? existing.icon,
    patch.color ?? existing.color,
    targetAmount,
    patch.targetDate !== undefined ? patch.targetDate : existing.targetDate,
    patch.notes !== undefined ? patch.notes.trim() : existing.notes,
    completed,
    now,
    id,
  );
  return getGoal(id);
}

export async function deleteGoal(id: string): Promise<void> {
  const db = await getDb();
  const res = await db.runAsync('DELETE FROM savings_goals WHERE id = ?', id);
  if (res.changes === 0) throw new LocalDbError('NOT_FOUND', 'Savings goal not found.');
}

/** Atomically adds (+deposit) or subtracts (-withdrawal) funds from a savings goal. */
export async function recordGoalTransaction(
  goalId: string,
  deltaAmount: number,
  note: string,
  date: string,
): Promise<SavingsGoal> {
  if (!Number.isInteger(deltaAmount) || deltaAmount === 0) {
    throw new LocalDbError('VALIDATION', 'Enter a non-zero amount.');
  }
  const db = await getDb();
  const goal = await getGoal(goalId);
  const nextSaved = goal.savedAmount + deltaAmount;
  if (nextSaved < 0) throw new LocalDbError('VALIDATION', 'Cannot withdraw more than what is saved.');
  if (nextSaved > 100_000_000_000) throw new LocalDbError('VALIDATION', 'Amount exceeds maximum limit.');

  const now = new Date().toISOString();
  const completed = nextSaved >= goal.targetAmount ? 1 : 0;

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO goal_transactions (id, goal_id, delta_amount, note, date, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      generateId(),
      goalId,
      deltaAmount,
      note.trim().slice(0, 150),
      date,
      now,
    );
    await db.runAsync(
      'UPDATE savings_goals SET saved_amount = ?, completed = ?, updated_at = ? WHERE id = ?',
      nextSaved,
      completed,
      now,
      goalId,
    );
  });
  return getGoal(goalId);
}

export async function listGoalTransactions(goalId: string, limit = 20): Promise<GoalTransaction[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<GoalTxRow>(
    'SELECT * FROM goal_transactions WHERE goal_id = ? ORDER BY date DESC, created_at DESC LIMIT ?',
    goalId,
    limit,
  );
  return rows.map(mapTx);
}
