import { getDb } from '../client';
import { generateId, LocalDbError } from '../types';
import type {
  CalendarAgendaItem,
  CalendarMonthAgenda,
  ImportantDate,
  ImportantDateCountdown,
  ImportantDateType,
} from '@/types/api';
import { daysInMonth, diffDays, monthRange, parseParts } from '@/utils/date';

interface ImportantDateRow {
  id: string;
  title: string;
  date: string;
  type: ImportantDateType;
  repeats_yearly: number;
  reminder_days_before: number | null;
  notes: string;
  created_at: string;
  updated_at: string;
}

const mapDate = (r: ImportantDateRow): ImportantDate => ({
  id: r.id,
  title: r.title,
  date: r.date,
  type: r.type,
  repeatsYearly: r.repeats_yearly === 1,
  reminderDaysBefore: r.reminder_days_before,
  notes: r.notes,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const pad = (n: number) => String(n).padStart(2, '0');

/** Computes the next upcoming date string for a single or yearly-repeating important date. */
export function nextOccurrenceForImportantDate(date: string, repeatsYearly: boolean, today: string): string {
  if (!repeatsYearly) return date;
  const { m, d } = parseParts(date);
  const { y: ty } = parseParts(today);
  const thisYearDay = Math.min(d, daysInMonth(ty, m));
  const candidate = `${ty}-${pad(m)}-${pad(thisYearDay)}`;
  if (candidate >= today) return candidate;
  const ny = ty + 1;
  return `${ny}-${pad(m)}-${pad(Math.min(d, daysInMonth(ny, m)))}`;
}

export async function listImportantDates(): Promise<ImportantDate[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ImportantDateRow>('SELECT * FROM important_dates ORDER BY date ASC');
  return rows.map(mapDate);
}

export async function getImportantDate(id: string): Promise<ImportantDate> {
  const db = await getDb();
  const row = await db.getFirstAsync<ImportantDateRow>('SELECT * FROM important_dates WHERE id = ?', id);
  if (!row) throw new LocalDbError('NOT_FOUND', 'Important date not found.');
  return mapDate(row);
}

export async function createImportantDate(input: {
  title: string;
  date: string;
  type: ImportantDateType;
  repeatsYearly?: boolean;
  reminderDaysBefore?: number | null;
  notes?: string;
}): Promise<ImportantDate> {
  const title = input.title.trim();
  if (!title || title.length > 80) throw new LocalDbError('VALIDATION', 'Enter a title (max 80 characters).');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new LocalDbError('VALIDATION', 'Select a valid date.');

  const db = await getDb();
  const id = generateId();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO important_dates (id, title, date, type, repeats_yearly, reminder_days_before, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    title,
    input.date,
    input.type,
    input.repeatsYearly ? 1 : 0,
    input.reminderDaysBefore ?? null,
    (input.notes ?? '').trim().slice(0, 300),
    now,
    now,
  );
  return getImportantDate(id);
}

export async function updateImportantDate(
  id: string,
  patch: Partial<{
    title: string;
    date: string;
    type: ImportantDateType;
    repeatsYearly: boolean;
    reminderDaysBefore: number | null;
    notes: string;
  }>,
): Promise<ImportantDate> {
  const db = await getDb();
  const existing = await getImportantDate(id);
  const title = patch.title !== undefined ? patch.title.trim() : existing.title;
  if (!title || title.length > 80) throw new LocalDbError('VALIDATION', 'Enter a title (max 80 characters).');
  const date = patch.date ?? existing.date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new LocalDbError('VALIDATION', 'Select a valid date.');

  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE important_dates
     SET title = ?, date = ?, type = ?, repeats_yearly = ?, reminder_days_before = ?, notes = ?, updated_at = ?
     WHERE id = ?`,
    title,
    date,
    patch.type ?? existing.type,
    (patch.repeatsYearly ?? existing.repeatsYearly) ? 1 : 0,
    patch.reminderDaysBefore !== undefined ? patch.reminderDaysBefore : existing.reminderDaysBefore,
    patch.notes !== undefined ? patch.notes.trim().slice(0, 300) : existing.notes,
    now,
    id,
  );
  return getImportantDate(id);
}

export async function deleteImportantDate(id: string): Promise<void> {
  const db = await getDb();
  const res = await db.runAsync('DELETE FROM important_dates WHERE id = ?', id);
  if (res.changes === 0) throw new LocalDbError('NOT_FOUND', 'Important date not found.');
}

/** Returns upcoming important dates sorted by soonest countdown (past non-repeating dates placed last). */
export async function listUpcomingCountdowns(today: string): Promise<ImportantDateCountdown[]> {
  const dates = await listImportantDates();
  return dates
    .map((item) => {
      const nextDate = nextOccurrenceForImportantDate(item.date, item.repeatsYearly, today);
      const daysUntil = diffDays(today, nextDate);
      return { ...item, nextDate, daysUntil };
    })
    .sort((a, b) => {
      const aPast = a.daysUntil < 0 ? 1 : 0;
      const bPast = b.daysUntil < 0 ? 1 : 0;
      if (aPast !== bPast) return aPast - bPast;
      return a.daysUntil - b.daysUntil;
    });
}

/**
 * Unified Month Calendar Agenda: aggregates Tasks, Bills, IOUs, Savings Goal
 * target dates, and Important Dates (including yearly repeats!) for any month.
 */
export async function getMonthAgenda(month: string): Promise<CalendarMonthAgenda> {
  const db = await getDb();
  const { start, end } = monthRange(month);
  const { y, m } = parseParts(start);

  const [tasks, bills, ious, goals, events] = await Promise.all([
    db.getAllAsync<{ id: string; title: string; due_date: string; due_time: string | null; completed: number; priority: string }>(
      `SELECT id, title, due_date, due_time, completed, priority
       FROM tasks
       WHERE due_date IS NOT NULL AND due_date >= ? AND due_date < ?
       ORDER BY completed ASC, due_date ASC`,
      start,
      end,
    ),
    db.getAllAsync<{ id: string; name: string; amount: number; due_date: string; is_paid: number }>(
      `SELECT id, name, amount, due_date, is_paid
       FROM bills
       WHERE due_date >= ? AND due_date < ?
       ORDER BY is_paid ASC, due_date ASC`,
      start,
      end,
    ),
    db.getAllAsync<{ id: string; direction: 'lent' | 'borrowed'; person_name: string; amount: number; paid_amount: number; due_date: string; settled: number }>(
      `SELECT id, direction, person_name, amount, paid_amount, due_date, settled
       FROM ious
       WHERE due_date IS NOT NULL AND due_date >= ? AND due_date < ?
       ORDER BY settled ASC, due_date ASC`,
      start,
      end,
    ),
    db.getAllAsync<{ id: string; name: string; target_amount: number; saved_amount: number; target_date: string; completed: number; color: string }>(
      `SELECT id, name, target_amount, saved_amount, target_date, completed, color
       FROM savings_goals
       WHERE target_date IS NOT NULL AND target_date >= ? AND target_date < ?`,
      start,
      end,
    ),
    listImportantDates(),
  ]);

  const itemsByDate: Record<string, CalendarAgendaItem[]> = {};
  const push = (item: CalendarAgendaItem) => {
    const arr = itemsByDate[item.date] ?? [];
    arr.push(item);
    itemsByDate[item.date] = arr;
  };

  for (const t of tasks) {
    push({
      id: `task:${t.id}`,
      kind: 'task',
      date: t.due_date,
      title: t.title,
      subtitle: t.due_time ?? undefined,
      done: t.completed === 1,
      targetId: t.id,
    });
  }

  for (const b of bills) {
    push({
      id: `bill:${b.id}`,
      kind: 'bill',
      date: b.due_date,
      title: b.name,
      amount: b.amount,
      done: b.is_paid === 1,
      targetId: b.id,
    });
  }

  for (const iou of ious) {
    push({
      id: `iou:${iou.id}`,
      kind: 'iou',
      date: iou.due_date,
      title: `${iou.direction === 'lent' ? 'Receive from' : 'Repay'} ${iou.person_name}`,
      amount: Math.max(0, iou.amount - iou.paid_amount),
      done: iou.settled === 1,
      targetId: iou.id,
    });
  }

  for (const g of goals) {
    push({
      id: `goal:${g.id}`,
      kind: 'goal',
      date: g.target_date,
      title: g.name,
      amount: g.target_amount,
      done: g.completed === 1,
      color: g.color,
      targetId: g.id,
    });
  }

  for (const ev of events) {
    if (ev.repeatsYearly) {
      const parts = parseParts(ev.date);
      if (parts.m === m) {
        const clamped = Math.min(parts.d, daysInMonth(y, m));
        const dStr = `${y}-${pad(m)}-${pad(clamped)}`;
        push({
          id: `event:${ev.id}`,
          kind: 'event',
          date: dStr,
          title: ev.title,
          subtitle: ev.type,
          targetId: ev.id,
        });
      }
    } else if (ev.date >= start && ev.date < end) {
      push({
        id: `event:${ev.id}`,
        kind: 'event',
        date: ev.date,
        title: ev.title,
        subtitle: ev.type,
        targetId: ev.id,
      });
    }
  }

  return { month, itemsByDate };
}
