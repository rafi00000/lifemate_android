import type { Priority } from '@/types/api';

export const PRIORITY_LABEL: Record<Priority, string> = { low: 'Low', medium: 'Medium', high: 'High' };

export const REMINDER_OPTIONS: { value: string; label: string; minutes: number | null }[] = [
  { value: 'none', label: 'No reminder', minutes: null },
  { value: '0', label: 'At time', minutes: 0 },
  { value: '10', label: '10 min before', minutes: 10 },
  { value: '30', label: '30 min before', minutes: 30 },
  { value: '60', label: '1 hour before', minutes: 60 },
  { value: '1440', label: '1 day before', minutes: 1440 },
];
