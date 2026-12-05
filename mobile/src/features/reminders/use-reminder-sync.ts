import { useEffect } from 'react';
import { useBills } from '@/features/bills/api';
import { useOpenTasks } from '@/features/tasks/api';
import { reminderAvailability, syncReminders } from '@/services/notifications/reminders';
import { useProfile } from '@/store/auth';

const canSchedule = reminderAvailability === 'available';

/**
 * Reconciles on-device scheduled reminders whenever local open tasks, unpaid bills,
 * or default reminder time change. Disabled on Web and Expo Go to avoid wasted queries.
 */
export function useReminderSync() {
  const defaultTime = useProfile((s) => s.profile?.defaultReminderTime ?? '09:00');
  const tasks = useOpenTasks();
  const bills = useBills('unpaid', canSchedule);

  useEffect(() => {
    if (!canSchedule) return;
    if (tasks.data && bills.data) {
      void syncReminders(tasks.data, bills.data, defaultTime);
    }
  }, [tasks.data, bills.data, defaultTime]);
}
