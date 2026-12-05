import { isRunningInExpoGo } from 'expo';
import type * as NotificationsModule from 'expo-notifications';
import { Platform } from 'react-native';
import type { Bill, Task } from '@/types/api';
import { DEFAULT_REMINDER_TIME, diffReminders, planReminders } from './plan';

export type ReminderAvailability = 'available' | 'expo-go' | 'web';

export const reminderAvailability: ReminderAvailability =
  Platform.OS === 'web' ? 'web' : isRunningInExpoGo() ? 'expo-go' : 'available';

const supported = reminderAvailability === 'available';
const OWNED_PREFIXES = ['task:', 'bill:'];

let loaded: typeof NotificationsModule | null = null;
function notifications(): typeof NotificationsModule {
  // Deferred require: expo-notifications' push side-effects must not load in Expo Go.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  loaded ??= require('expo-notifications') as typeof NotificationsModule;
  return loaded;
}

// Single-flight promise so concurrent callers await channel creation and failures can retry.
let configPromise: Promise<void> | null = null;

export function configureNotifications(): Promise<void> {
  if (!supported) return Promise.resolve();
  configPromise ??= (async () => {
    const Notifications = notifications();
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('tasks', {
        name: 'Task reminders',
        importance: Notifications.AndroidImportance.HIGH,
        lightColor: '#4F7A6F',
      });
      await Notifications.setNotificationChannelAsync('bills', {
        name: 'Bill due dates',
        importance: Notifications.AndroidImportance.DEFAULT,
        lightColor: '#D3A86F',
      });
    }
  })().catch((err) => {
    configPromise = null;
    throw err;
  });
  return configPromise;
}

export type PermissionState = 'granted' | 'denied' | 'undetermined' | 'unsupported';

export async function getPermissionState(): Promise<PermissionState> {
  if (!supported) return 'unsupported';
  const { status } = await notifications().getPermissionsAsync();
  return status as PermissionState;
}

export async function requestPermission(): Promise<PermissionState> {
  if (!supported) return 'unsupported';
  await configureNotifications();
  const Notifications = notifications();
  const current = await Notifications.getPermissionsAsync();
  if (current.status === 'granted') return 'granted';
  if (!current.canAskAgain) return 'denied';
  const { status } = await Notifications.requestPermissionsAsync();
  return status as PermissionState;
}

// True coalescing: keep only the latest requested snapshot while a sync is running.
let activeSync: Promise<void> | null = null;
let pendingSnapshot: { tasks: Task[]; bills: Bill[]; defaultTime: string } | null = null;

async function applySync(tasks: Task[], bills: Bill[], defaultTime: string): Promise<void> {
  if ((await getPermissionState()) !== 'granted') return;
  await configureNotifications();
  const Notifications = notifications();
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const ownedIds = scheduled
    .map((n) => n.identifier)
    .filter((id) => OWNED_PREFIXES.some((p) => id.startsWith(p)));
  const { cancel, schedule } = diffReminders(ownedIds, planReminders(tasks, bills, new Date(), defaultTime));

  await Promise.all(cancel.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})));
  for (const r of schedule) {
    // Isolate per-alarm failures (e.g. Android 14+ SCHEDULE_EXACT_ALARM restriction or past-date race)
    // so one failing notification never aborts the rest of the queue.
    try {
      await Notifications.scheduleNotificationAsync({
        identifier: r.id,
        content: { title: r.title, body: r.body, data: { route: r.route }, sound: 'default' },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: r.channel },
      });
    } catch {
      /* continue scheduling remaining alarms */
    }
  }
}

export function syncReminders(
  tasks: Task[],
  bills: Bill[],
  defaultTime = DEFAULT_REMINDER_TIME,
): Promise<void> {
  if (!supported) return Promise.resolve();
  pendingSnapshot = { tasks, bills, defaultTime };
  if (activeSync) return activeSync;

  activeSync = (async () => {
    while (pendingSnapshot) {
      const next = pendingSnapshot;
      pendingSnapshot = null;
      await applySync(next.tasks, next.bills, next.defaultTime).catch(() => {});
    }
  })().finally(() => {
    activeSync = null;
  });
  return activeSync;
}

export async function cancelAllReminders(): Promise<void> {
  if (!supported) return;
  pendingSnapshot = null;
  if (activeSync) await activeSync.catch(() => {});
  await notifications().cancelAllScheduledNotificationsAsync();
}

/**
 * Listens for notification taps (both warm foreground/background and cold launch)
 * and forwards `data.route` to the navigator.
 */
export function subscribeNotificationResponses(onRoute: (route: string) => void): () => void {
  if (!supported) return () => {};
  const Notifications = notifications();
  let handledColdId: string | null = null;

  const handle = (response: NotificationsModule.NotificationResponse | null) => {
    if (!response) return;
    const id = response.notification.request.identifier;
    if (id === handledColdId) return;
    handledColdId = id;
    const route = response.notification.request.content.data?.route;
    if (typeof route === 'string') onRoute(route);
  };

  void Notifications.getLastNotificationResponseAsync()
    .then(handle)
    .catch(() => {});

  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
}
