import { getDb } from '../client';
import { generateId, LocalDbError, type SqlParam } from '../types';
import type { Paged, Priority, Task, TaskInput, TaskRecurrence } from '@/types/api';
import { advancePast, parseParts } from '@/utils/date';

interface TaskRow {
  id: string;
  title: string;
  notes: string;
  priority: Priority;
  due_date: string | null;
  due_time: string | null;
  recurrence: TaskRecurrence;
  anchor_day: number | null;
  reminder_minutes_before: number | null;
  completed: number;
  completed_at: string | null;
  completed_on: string | null;
  previous_due_date: string | null;
  created_at: string;
  updated_at: string;
}

const mapTask = (r: TaskRow): Task => ({
  id: r.id,
  title: r.title,
  notes: r.notes,
  priority: r.priority,
  dueDate: r.due_date,
  dueTime: r.due_time,
  recurrence: r.recurrence,
  anchorDay: r.anchor_day,
  reminderMinutesBefore: r.reminder_minutes_before,
  completed: r.completed === 1,
  completedAt: r.completed_at,
  completedOn: r.completed_on,
  previousDueDate: r.previous_due_date,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

function validateSchedule(input: {
  dueDate: string | null;
  dueTime: string | null;
  recurrence: TaskRecurrence;
  reminderMinutesBefore: number | null;
}) {
  if (!input.dueDate) {
    if (input.dueTime) throw new LocalDbError('VALIDATION', 'Set a due date before adding a due time.');
    if (input.recurrence !== 'none') throw new LocalDbError('VALIDATION', 'Repeating tasks need a due date.');
    if (input.reminderMinutesBefore != null) throw new LocalDbError('VALIDATION', 'Reminders need a due date.');
  }
}

export interface ListTasksOptions {
  status?: 'open' | 'completed' | 'all';
  limit?: number;
  cursor?: string;
  search?: string;
  priority?: Priority;
}

export async function listTasks(opts: ListTasksOptions = {}): Promise<Paged<Task>> {
  const db = await getDb();
  const status = opts.status ?? 'open';
  const limit = Math.min(Math.max(opts.limit ?? 200, 1), 500);
  const where: string[] = [];
  const params: SqlParam[] = [];

  if (status === 'open') where.push('completed = 0');
  else if (status === 'completed') where.push('completed = 1');

  if (opts.priority) {
    where.push('priority = ?');
    params.push(opts.priority);
  }
  if (opts.search?.trim()) {
    const like = `%${opts.search.trim().toLowerCase()}%`;
    where.push('(lower(title) LIKE ? OR lower(notes) LIKE ?)');
    params.push(like, like);
  }

  if (status === 'open') {
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    // Fix server bug: dated tasks ALWAYS sort before undated (NULL) tasks.
    const rows = await db.getAllAsync<TaskRow>(
      `SELECT * FROM tasks ${clause}
       ORDER BY CASE WHEN due_date IS NULL THEN 1 ELSE 0 END ASC,
                due_date ASC,
                CASE WHEN due_time IS NULL THEN 1 ELSE 0 END ASC,
                due_time ASC,
                created_at ASC
       LIMIT ?`,
      ...params,
      limit,
    );
    return { data: rows.map(mapTask), nextCursor: null };
  }

  if (opts.cursor) {
    const sep = opts.cursor.lastIndexOf('|');
    if (sep <= 0) throw new LocalDbError('VALIDATION', 'Invalid pagination cursor.');
    const sortAt = opts.cursor.slice(0, sep);
    const id = opts.cursor.slice(sep + 1);
    where.push('(updated_at < ? OR (updated_at = ? AND id < ?))');
    params.push(sortAt, sortAt, id);
  }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await db.getAllAsync<TaskRow>(
    `SELECT * FROM tasks ${clause}
     ORDER BY updated_at DESC, id DESC
     LIMIT ?`,
    ...params,
    limit + 1,
  );
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  return {
    data: page.map(mapTask),
    nextCursor: hasMore && last ? `${last.updated_at}|${last.id}` : null,
  };
}

export async function getTask(id: string): Promise<Task> {
  const db = await getDb();
  const row = await db.getFirstAsync<TaskRow>('SELECT * FROM tasks WHERE id = ?', id);
  if (!row) throw new LocalDbError('NOT_FOUND', 'Task not found.');
  return mapTask(row);
}

export async function createTask(input: TaskInput): Promise<Task> {
  const db = await getDb();
  const title = input.title.trim();
  if (!title || title.length > 200) throw new LocalDbError('VALIDATION', 'Enter a task title (max 200 characters).');
  validateSchedule(input);

  const id = generateId();
  const now = new Date().toISOString();
  const anchorDay = input.recurrence === 'monthly' && input.dueDate ? parseParts(input.dueDate).d : null;

  await db.runAsync(
    `INSERT INTO tasks
      (id, title, notes, priority, due_date, due_time, recurrence, anchor_day, reminder_minutes_before, completed, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    id,
    title,
    input.notes.trim(),
    input.priority,
    input.dueDate,
    input.dueTime,
    input.recurrence,
    anchorDay,
    input.reminderMinutesBefore,
    now,
    now,
  );
  return getTask(id);
}

export async function updateTask(id: string, patch: Partial<TaskInput>): Promise<Task> {
  const db = await getDb();
  const existing = await getTask(id);
  const next = {
    title: patch.title !== undefined ? patch.title.trim() : existing.title,
    notes: patch.notes !== undefined ? patch.notes.trim() : existing.notes,
    priority: patch.priority ?? existing.priority,
    dueDate: patch.dueDate !== undefined ? patch.dueDate : existing.dueDate,
    dueTime: patch.dueTime !== undefined ? patch.dueTime : existing.dueTime,
    recurrence: patch.recurrence ?? existing.recurrence,
    reminderMinutesBefore:
      patch.reminderMinutesBefore !== undefined ? patch.reminderMinutesBefore : existing.reminderMinutesBefore,
  };
  if (!next.title || next.title.length > 200) throw new LocalDbError('VALIDATION', 'Enter a task title (max 200 characters).');
  validateSchedule(next);

  let anchorDay = existing.anchorDay;
  if (next.recurrence !== 'monthly') anchorDay = null;
  else if (patch.dueDate !== undefined || patch.recurrence !== undefined || anchorDay == null) {
    anchorDay = next.dueDate ? parseParts(next.dueDate).d : null;
  }

  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE tasks
     SET title = ?, notes = ?, priority = ?, due_date = ?, due_time = ?, recurrence = ?,
         anchor_day = ?, reminder_minutes_before = ?, updated_at = ?
     WHERE id = ?`,
    next.title,
    next.notes,
    next.priority,
    next.dueDate,
    next.dueTime,
    next.recurrence,
    anchorDay,
    next.reminderMinutesBefore,
    now,
    id,
  );
  return getTask(id);
}

export async function deleteTask(id: string): Promise<void> {
  const db = await getDb();
  const res = await db.runAsync('DELETE FROM tasks WHERE id = ?', id);
  if (res.changes === 0) throw new LocalDbError('NOT_FOUND', 'Task not found.');
}

export async function completeTask(id: string, today: string): Promise<Task> {
  const db = await getDb();
  const task = await getTask(id);
  if (task.completed) return task;

  const now = new Date().toISOString();
  if (task.recurrence !== 'none' && task.dueDate) {
    const nextDue = advancePast(task.dueDate, task.recurrence, today, task.anchorDay);
    await db.runAsync(
      `UPDATE tasks
       SET previous_due_date = ?, due_date = ?, completed_on = ?, updated_at = ?
       WHERE id = ?`,
      task.dueDate,
      nextDue,
      today,
      now,
      id,
    );
  } else {
    await db.runAsync(
      `UPDATE tasks
       SET completed = 1, completed_at = ?, completed_on = ?, updated_at = ?
       WHERE id = ?`,
      now,
      today,
      now,
      id,
    );
  }
  return getTask(id);
}

export async function reopenTask(id: string): Promise<Task> {
  const db = await getDb();
  const task = await getTask(id);
  const now = new Date().toISOString();
  const restoredDue = task.recurrence !== 'none' && task.previousDueDate ? task.previousDueDate : task.dueDate;
  await db.runAsync(
    `UPDATE tasks
     SET due_date = ?, previous_due_date = NULL, completed = 0, completed_at = NULL, completed_on = NULL, updated_at = ?
     WHERE id = ?`,
    restoredDue,
    now,
    id,
  );
  return getTask(id);
}

export async function clearCompletedTasks(): Promise<number> {
  const db = await getDb();
  const res = await db.runAsync('DELETE FROM tasks WHERE completed = 1');
  return res.changes;
}
