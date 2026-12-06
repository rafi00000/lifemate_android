import { getDb } from '../client';
import { generateId, LocalDbError } from '../types';
import type { Habit, HabitWithStats } from '@/types/api';
import { addDays, diffDays } from '@/utils/date';

interface HabitRow {
  id: string;
  name: string;
  icon: string;
  color: string;
  target_per_week: number;
  archived: number;
  created_at: string;
  updated_at: string;
}

const mapHabit = (r: HabitRow): Habit => ({
  id: r.id,
  name: r.name,
  icon: r.icon,
  color: r.color,
  targetPerWeek: r.target_per_week,
  archived: r.archived === 1,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

/** Pure streak math: current streak counts today or yesterday if today isn't logged yet. */
export function computeHabitStreaks(sortedDatesAsc: string[], today: string): {
  completedToday: boolean;
  currentStreak: number;
  longestStreak: number;
  weekCount: number;
} {
  const unique = Array.from(new Set(sortedDatesAsc)).filter((d) => d <= today).sort();
  const dateSet = new Set(unique);
  const completedToday = dateSet.has(today);

  // Current streak: walk backwards from today (or yesterday if today not yet done).
  let currentStreak = 0;
  let cursor = completedToday ? today : addDays(today, -1);
  while (dateSet.has(cursor)) {
    currentStreak++;
    cursor = addDays(cursor, -1);
  }

  // Longest consecutive-day run across full history.
  let longestStreak = 0;
  let run = 0;
  for (let i = 0; i < unique.length; i++) {
    if (i === 0 || diffDays(unique[i - 1]!, unique[i]!) === 1) {
      run++;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
  }

  const weekStart = addDays(today, -6);
  const weekCount = unique.filter((d) => d >= weekStart && d <= today).length;

  return { completedToday, currentStreak, longestStreak, weekCount };
}

export async function listHabitsWithStats(today: string): Promise<HabitWithStats[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<HabitRow>('SELECT * FROM habits WHERE archived = 0 ORDER BY created_at ASC');
  if (rows.length === 0) return [];

  const logs = await db.getAllAsync<{ habit_id: string; date: string }>(
    'SELECT habit_id, date FROM habit_logs ORDER BY date ASC',
  );
  const byHabit = new Map<string, string[]>();
  for (const log of logs) {
    const arr = byHabit.get(log.habit_id) ?? [];
    arr.push(log.date);
    byHabit.set(log.habit_id, arr);
  }

  const recentCutoff = addDays(today, -34);
  return rows.map((r) => {
    const dates = byHabit.get(r.id) ?? [];
    const stats = computeHabitStreaks(dates, today);
    return {
      ...mapHabit(r),
      ...stats,
      recentDates: dates.filter((d) => d >= recentCutoff && d <= today),
    };
  });
}

export async function createHabit(input: {
  name: string;
  icon?: string;
  color?: string;
  targetPerWeek?: number;
}): Promise<Habit> {
  const name = input.name.trim();
  if (!name || name.length > 60) throw new LocalDbError('VALIDATION', 'Enter a habit name (max 60 characters).');
  const target = input.targetPerWeek ?? 7;
  if (!Number.isInteger(target) || target < 1 || target > 7) {
    throw new LocalDbError('VALIDATION', 'Weekly target must be between 1 and 7 days.');
  }

  const db = await getDb();
  const id = generateId();
  const now = new Date().toISOString();
  const icon = input.icon?.trim() || 'check-circle';
  const color = input.color || '#4F7A6F';

  await db.runAsync(
    `INSERT INTO habits (id, name, icon, color, target_per_week, archived, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
    id,
    name,
    icon,
    color,
    target,
    now,
    now,
  );
  return { id, name, icon, color, targetPerWeek: target, archived: false, createdAt: now, updatedAt: now };
}

export async function updateHabit(
  id: string,
  patch: Partial<{ name: string; icon: string; color: string; targetPerWeek: number; archived: boolean }>,
): Promise<Habit> {
  const db = await getDb();
  const row = await db.getFirstAsync<HabitRow>('SELECT * FROM habits WHERE id = ?', id);
  if (!row) throw new LocalDbError('NOT_FOUND', 'Habit not found.');

  const name = patch.name !== undefined ? patch.name.trim() : row.name;
  if (!name || name.length > 60) throw new LocalDbError('VALIDATION', 'Enter a habit name (max 60 characters).');
  const icon = patch.icon !== undefined ? patch.icon.trim() : row.icon;
  const color = patch.color ?? row.color;
  const target = patch.targetPerWeek ?? row.target_per_week;
  if (!Number.isInteger(target) || target < 1 || target > 7) {
    throw new LocalDbError('VALIDATION', 'Weekly target must be between 1 and 7 days.');
  }
  const archived = patch.archived !== undefined ? (patch.archived ? 1 : 0) : row.archived;
  const now = new Date().toISOString();

  await db.runAsync(
    `UPDATE habits SET name = ?, icon = ?, color = ?, target_per_week = ?, archived = ?, updated_at = ? WHERE id = ?`,
    name,
    icon,
    color,
    target,
    archived,
    now,
    id,
  );
  const updated = await db.getFirstAsync<HabitRow>('SELECT * FROM habits WHERE id = ?', id);
  if (!updated) throw new LocalDbError('NOT_FOUND', 'Habit not found.');
  return mapHabit(updated);
}

export async function deleteHabit(id: string): Promise<void> {
  const db = await getDb();
  const res = await db.runAsync('DELETE FROM habits WHERE id = ?', id);
  if (res.changes === 0) throw new LocalDbError('NOT_FOUND', 'Habit not found.');
}

/** Toggles a daily check-in for a habit on `date` ("YYYY-MM-DD"). Returns the new completed state. */
export async function toggleHabitLog(habitId: string, date: string): Promise<boolean> {
  const db = await getDb();
  const existing = await db.getFirstAsync<{ date: string }>(
    'SELECT date FROM habit_logs WHERE habit_id = ? AND date = ?',
    habitId,
    date,
  );
  if (existing) {
    await db.runAsync('DELETE FROM habit_logs WHERE habit_id = ? AND date = ?', habitId, date);
    return false;
  }
  await db.runAsync('INSERT INTO habit_logs (habit_id, date) VALUES (?, ?)', habitId, date);
  return true;
}
