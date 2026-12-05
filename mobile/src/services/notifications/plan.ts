import type { Bill, Task } from '@/types/api';
import { addDays, advancePast, nextOccurrence, toDateString, toLocalDate } from '@/utils/date';
import { formatMoney } from '@/utils/money';

export interface PlannedReminder {
  /** Stable id: re-planning the same occurrence yields the same id. */
  id: string;
  at: Date;
  title: string;
  body: string;
  channel: 'tasks' | 'bills';
  route: '/tasks' | '/bills';
}

export const DEFAULT_REMINDER_TIME = '09:00';
const HORIZON_DAYS = 35;
const MAX_OCCURRENCES_PER_TASK = 7;
/** Android caps alarms per app (~500); stay far below it. */
export const MAX_SCHEDULED = 60;

function reminderMoment(task: Task, date: string, defaultTime: string): Date {
  const at = toLocalDate(date, task.dueTime ?? defaultTime);
  return new Date(at.getTime() - (task.dueTime ? (task.reminderMinutesBefore ?? 0) : 0) * 60_000);
}

function taskOccurrences(task: Task, now: Date, defaultTime: string): string[] {
  if (!task.dueDate) return [];
  const today = toDateString(now);
  // Anchor the 35-day horizon to `now` (not overdue `dueDate`), so overdue recurring
  // tasks still schedule upcoming occurrences cleanly.
  const horizon = addDays(today > task.dueDate ? today : task.dueDate, HORIZON_DAYS);

  let start = task.dueDate;
  if (task.recurrence !== 'none' && reminderMoment(task, start, defaultTime).getTime() <= now.getTime()) {
    // Advance overdue recurring tasks cleanly up to/past today.
    start = advancePast(start, task.recurrence, addDays(today, -1), task.anchorDay);
    if (reminderMoment(task, start, defaultTime).getTime() <= now.getTime()) {
      start = nextOccurrence(start, task.recurrence, task.anchorDay);
    }
  }

  const dates = [start];
  if (task.recurrence !== 'none') {
    let d = start;
    while (dates.length < MAX_OCCURRENCES_PER_TASK) {
      d = nextOccurrence(d, task.recurrence, task.anchorDay);
      if (d > horizon) break;
      dates.push(d);
    }
  }
  return dates.filter((d) => reminderMoment(task, d, defaultTime).getTime() > now.getTime());
}

function describeLead(minutes: number): string {
  if (minutes === 0) return 'Due now';
  if (minutes < 60) return `Due in ${minutes} min`;
  if (minutes % 1440 === 0) return minutes === 1440 ? 'Due tomorrow' : `Due in ${minutes / 1440} days`;
  const h = Math.round(minutes / 60);
  return `Due in ${h} hour${h === 1 ? '' : 's'}`;
}

export function planTaskReminders(tasks: Task[], now: Date, defaultTime = DEFAULT_REMINDER_TIME): PlannedReminder[] {
  const out: PlannedReminder[] = [];
  for (const task of tasks) {
    if (task.completed || task.reminderMinutesBefore == null || !task.dueDate) continue;
    for (const date of taskOccurrences(task, now, defaultTime)) {
      out.push({
        id: `task:${task.id}:${date}`,
        at: reminderMoment(task, date, defaultTime),
        title: task.title,
        body: task.dueTime ? describeLead(task.reminderMinutesBefore) : 'Due today',
        channel: 'tasks',
        route: '/tasks',
      });
    }
  }
  return out;
}

export function planBillReminders(bills: Bill[], now: Date, defaultTime = DEFAULT_REMINDER_TIME): PlannedReminder[] {
  const out: PlannedReminder[] = [];
  for (const bill of bills) {
    // `reminderDaysBefore === null` explicitly disables reminders for this bill.
    if (bill.isPaid || bill.reminderDaysBefore === null) continue;
    const amount = formatMoney(bill.amount);
    const moments: { date: string; body: string }[] = [{ date: bill.dueDate, body: `${amount} is due today` }];
    if (bill.reminderDaysBefore > 0) {
      const d = bill.reminderDaysBefore;
      moments.push({
        date: addDays(bill.dueDate, -d),
        body: `${amount} is due ${d === 1 ? 'tomorrow' : `in ${d} days`}`,
      });
    }
    for (const m of moments) {
      const at = toLocalDate(m.date, defaultTime);
      if (at.getTime() <= now.getTime()) continue;
      out.push({ id: `bill:${bill.id}:${m.date}`, at, title: bill.name, body: m.body, channel: 'bills', route: '/bills' });
    }
  }
  return out;
}

function hash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

export function planReminders(
  tasks: Task[],
  bills: Bill[],
  now = new Date(),
  defaultTime = DEFAULT_REMINDER_TIME,
): PlannedReminder[] {
  return [...planTaskReminders(tasks, now, defaultTime), ...planBillReminders(bills, now, defaultTime)]
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, MAX_SCHEDULED)
    .map((r) => ({ ...r, id: `${r.id}:${r.at.getTime()}:${hash(r.title + r.body)}` }));
}

export function diffReminders(scheduledIds: string[], planned: PlannedReminder[]) {
  const plannedIds = new Set(planned.map((p) => p.id));
  const existing = new Set(scheduledIds);
  return {
    cancel: scheduledIds.filter((id) => !plannedIds.has(id)),
    schedule: planned.filter((p) => !existing.has(p.id)),
  };
}
