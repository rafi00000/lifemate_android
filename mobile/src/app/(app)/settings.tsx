import Constants from 'expo-constants';
import * as LocalAuthentication from 'expo-local-authentication';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { Linking, Platform, Pressable, View } from 'react-native';
import { useConfirm } from '@/components/feedback/dialog';
import { useToast } from '@/components/feedback/toast';
import { StackHeader } from '@/components/layout/headers';
import { Screen } from '@/components/layout/screen';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { Avatar, Divider, Pill } from '@/components/ui/misc';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Switch } from '@/components/ui/switch';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { TimePicker } from '@/components/ui/time-picker';
import { checkDbIntegrity } from '@/db/client';
import { listBills } from '@/db/repositories/bills';
import { listTasks } from '@/db/repositories/tasks';
import { useUpdateProfile } from '@/features/account/api';
import { errorMessage } from '@/services/api/errors';
import {
  exportExpensesCsvToDevice,
  exportJsonBackupToDevice,
  exportSqliteSnapshotToDevice,
  pickAndValidateBackupFile,
  restoreBackupData,
} from '@/services/backup/service';
import {
  getPermissionState,
  reminderAvailability,
  requestPermission,
  syncReminders,
  type PermissionState,
} from '@/services/notifications/reminders';
import { useI18n } from '@/i18n';
import { queryClient } from '@/services/query-client';
import { useProfile } from '@/store/auth';
import { usePreferences, type AppLanguage, type ThemeMode } from '@/store/preferences';
import { makeStyles } from '@/theme';
import { diffDays, formatDayMonth, formatTime, todayString } from '@/utils/date';
import { formatMoney } from '@/utils/money';
import { validateName } from '@/utils/validation';

type Sheet = 'name' | 'reminderTime' | null;

export default function SettingsScreen() {
  const styles = useStyles();
  const { tr } = useI18n();
  const profile = useProfile((s) => s.profile);
  const resetWorkspace = useProfile((s) => s.resetWorkspace);
  const refreshProfile = useProfile((s) => s.refreshProfile);
  const themeMode = usePreferences((s) => s.themeMode);
  const setThemeMode = usePreferences((s) => s.setThemeMode);
  const language = usePreferences((s) => s.language);
  const setLanguage = usePreferences((s) => s.setLanguage);
  const appLockEnabled = usePreferences((s) => s.appLockEnabled);
  const setAppLockEnabled = usePreferences((s) => s.setAppLockEnabled);
  const lastBackupAt = usePreferences((s) => s.lastBackupAt);
  const setLastBackupAt = usePreferences((s) => s.setLastBackupAt);
  const confirm = useConfirm();
  const toast = useToast();
  const [sheet, setSheet] = useState<Sheet>(null);
  const [permission, setPermission] = useState<PermissionState>('undetermined');
  const [busy, setBusy] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void getPermissionState().then(setPermission);
    }, []),
  );

  const enableNotifications = async () => {
    const state = await requestPermission();
    setPermission(state);
    if (state === 'granted') {
      // Immediately reconcile scheduled reminders once permission is granted.
      const [tasksRes, bills] = await Promise.all([listTasks({ status: 'open' }), listBills('unpaid')]);
      await syncReminders(tasksRes.data, bills, profile?.defaultReminderTime ?? '09:00');
      toast.success('Reminders turned on');
    } else if (state === 'denied') {
      void Linking.openSettings();
    }
  };

  const toggleAppLock = async (next: boolean) => {
    if (Platform.OS === 'web') {
      toast.info('App lock is available on Android devices.');
      return;
    }
    if (next) {
      const hasHw = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hasHw && !enrolled) {
        toast.warning('Set up a screen lock or fingerprint in Android settings first.');
        return;
      }
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Confirm to enable App Lock',
        disableDeviceFallback: false,
      });
      if (!res.success) return;
      setAppLockEnabled(true);
      toast.success('App lock enabled');
    } else {
      setAppLockEnabled(false);
      toast.info('App lock turned off');
    }
  };

  const runBackupJson = async () => {
    setBusy('json');
    try {
      await exportJsonBackupToDevice();
      setLastBackupAt(new Date().toISOString());
      toast.success('Backup exported');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const runBackupSqlite = async () => {
    setBusy('db');
    try {
      await exportSqliteSnapshotToDevice();
      setLastBackupAt(new Date().toISOString());
      toast.success('Database snapshot exported');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const runExportCsv = async () => {
    setBusy('csv');
    try {
      await exportExpensesCsvToDevice();
      toast.success('Expenses CSV exported');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const runRestore = async () => {
    setBusy('restore');
    try {
      const parsed = await pickAndValidateBackupFile();
      if (!parsed) return;
      const { counts, totalExpenseMinor } = parsed.backup.manifest;
      const summary = [
        `${counts.tasks} tasks, ${counts.expenses} expenses (${formatMoney(totalExpenseMinor)}), ${counts.bills} bills, ${counts.groceryLists} grocery lists, ${counts.notes} notes.`,
        parsed.warnings.length ? `${parsed.warnings.length} minor reference warning(s) auto-cleaned.` : '',
        'This replaces your current local data atomically.',
      ]
        .filter(Boolean)
        .join('\n\n');

      const ok = await confirm({
        title: 'Restore this backup?',
        message: summary,
        confirmLabel: 'Restore',
        destructive: true,
      });
      if (!ok) return;

      await restoreBackupData(parsed.backup);
      await refreshProfile();
      await queryClient.invalidateQueries();
      toast.success('Backup restored cleanly');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const runIntegrityCheck = async () => {
    setBusy('check');
    try {
      const res = await checkDbIntegrity();
      if (res.ok) toast.success('Database integrity check passed (OK)');
      else toast.error(`Database check reported: ${res.detail}`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const backupAgeDays = lastBackupAt ? diffDays(lastBackupAt.slice(0, 10), todayString()) : null;
  const backupStatusText = !lastBackupAt
    ? 'Never backed up'
    : backupAgeDays === 0
      ? 'Backed up today'
      : `Last backup ${formatDayMonth(lastBackupAt.slice(0, 10))}`;

  return (
    <Screen header={<StackHeader title={tr('settingsTitle')} />}>
      <Card style={styles.profile}>
        <Avatar name={profile?.name ?? '?'} size={56} />
        <View style={styles.flex}>
          <Text variant="headline">{profile?.name}</Text>
          <Text variant="callout" tone="textSecondary">
            {tr('storedLocally')}
          </Text>
        </View>
      </Card>

      <Group title={tr('groupLanguage')}>
        <View style={styles.padded}>
          <SegmentedControl<AppLanguage>
            value={language}
            onChange={setLanguage}
            accessibilityLabel="Language"
            options={[
              { value: 'en', label: 'English' },
              { value: 'bn', label: 'বাংলা' },
            ]}
          />
        </View>
      </Group>

      <Group title={tr('groupPersonal')}>
        <Row icon="user" label={tr('rowName')} value={profile?.name} onPress={() => setSheet('name')} />
        <Divider inset={52} />
        <Row
          icon="clock"
          label={tr('rowMorningReminder')}
          value={formatTime(profile?.defaultReminderTime ?? '09:00')}
          onPress={() => setSheet('reminderTime')}
        />
      </Group>

      <Group title={tr('groupTools')}>
        <Row icon="credit-card" label={tr('rowWallets')} onPress={() => router.push('/wallets' as never)} />
        <Divider inset={52} />
        <Row icon="calendar" label={tr('rowCalendar')} onPress={() => router.push('/calendar' as never)} />
        <Divider inset={52} />
        <Row icon="tag" label={tr('rowManageCategories')} onPress={() => router.push('/categories' as never)} />
      </Group>

      <Group title={tr('groupReminders')}>
        <Row
          icon="bell"
          label={tr('rowNotifications')}
          trailing={
            permission === 'granted' ? (
              <Pill label="On" tone="success" icon="check" />
            ) : permission === 'unsupported' ? (
              <Pill label={reminderAvailability === 'expo-go' ? 'Installed app only' : 'Phone only'} />
            ) : (
              <Button label={permission === 'denied' ? 'Open settings' : 'Turn on'} variant="secondary" onPress={() => void enableNotifications()} />
            )
          }
        />
        {Platform.OS === 'android' && permission === 'granted' ? (
          <>
            <Divider inset={52} />
            <Row icon="sliders" label="Android notification settings" onPress={() => void Linking.openSettings()} />
            <Text variant="caption" tone="textSecondary" style={styles.hint}>
              For exact on-time alarms on Android 14+, allow “Alarms & reminders” and set battery usage to “Unrestricted”.
            </Text>
          </>
        ) : null}
        {reminderAvailability === 'expo-go' ? (
          <Text variant="caption" tone="textSecondary" style={styles.hint}>
            Expo Go can’t show reminders. They work in the installed LifeMate APK.
          </Text>
        ) : null}
      </Group>

      <Group title={tr('groupPrivacy')}>
        <Row
          icon="lock"
          label={tr('rowAppLock')}
          trailing={<Switch value={appLockEnabled} onValueChange={(v) => void toggleAppLock(v)} accessibilityLabel="Biometric or PIN app lock" />}
        />
        <Text variant="caption" tone="textSecondary" style={styles.hint}>
          Locks LifeMate when opened or after 1 minute in the background.
        </Text>
      </Group>

      <Group title={tr('groupBackup')}>
        <Row
          icon="shield"
          label={tr('rowBackupStatus')}
          trailing={
            <Pill
              label={backupStatusText}
              tone={!lastBackupAt || (backupAgeDays ?? 0) >= 30 ? 'warning' : 'success'}
            />
          }
        />
        <Divider inset={52} />
        <Row icon="download" label={tr('rowExportJson')} value={busy === 'json' ? 'Exporting…' : undefined} onPress={() => !busy && void runBackupJson()} />
        <Divider inset={52} />
        <Row icon="database" label={tr('rowExportDb')} value={busy === 'db' ? 'Saving…' : undefined} onPress={() => !busy && void runBackupSqlite()} />
        <Divider inset={52} />
        <Row icon="upload" label={tr('rowRestore')} value={busy === 'restore' ? 'Reading…' : undefined} onPress={() => !busy && void runRestore()} />
        <Divider inset={52} />
        <Row icon="file-text" label={tr('rowExportCsv')} value={busy === 'csv' ? 'Exporting…' : undefined} onPress={() => !busy && void runExportCsv()} />
        <Divider inset={52} />
        <Row icon="check-circle" label={tr('rowVerifyDb')} value={busy === 'check' ? 'Checking…' : undefined} onPress={() => !busy && void runIntegrityCheck()} />
      </Group>

      <Group title={tr('groupAppearance')}>
        <View style={styles.padded}>
          <SegmentedControl<ThemeMode>
            value={themeMode}
            onChange={setThemeMode}
            accessibilityLabel="Theme"
            options={[
              { value: 'system', label: tr('themeSystem') },
              { value: 'light', label: tr('themeLight') },
              { value: 'dark', label: tr('themeDark') },
            ]}
          />
        </View>
      </Group>

      <Group title={tr('groupHelp')}>
        <Row icon="compass" label={tr('rowHelpGuide')} onPress={() => router.push('/guide')} />
        <Divider inset={52} />
        <Row icon="play-circle" label={tr('rowReplayTour')} onPress={() => router.push('/welcome-tour')} />
      </Group>

      <Group title={tr('groupAbout')}>
        <Row icon="info" label={tr('rowVersion')} value={Constants.expoConfig?.version ?? '3.0.0'} />
        <Divider inset={52} />
        <Row icon="hard-drive" label={tr('rowStorageEngine')} value="Local SQLite (WAL)" />
      </Group>

      <View style={styles.actions}>
        <Button
          label={tr('resetAllData')}
          variant="dangerGhost"
          icon="trash-2"
          fullWidth
          onPress={async () => {
            const ok = await confirm({
              title: 'Erase all local data?',
              message: 'This permanently deletes all tasks, expenses, budgets, bills, lists, and notes on this device. Export a backup first if you want to keep them.',
              confirmLabel: 'Erase everything',
              destructive: true,
            });
            if (ok) void resetWorkspace();
          }}
        />
      </View>

      <NameSheet visible={sheet === 'name'} onClose={() => setSheet(null)} current={profile?.name ?? ''} />
      <ReminderTimeSheet
        visible={sheet === 'reminderTime'}
        onClose={() => setSheet(null)}
        current={profile?.defaultReminderTime ?? '09:00'}
      />
    </Screen>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.group}>
      <Text variant="overline" tone="textSecondary" style={styles.groupTitle}>
        {title}
      </Text>
      <Card padded={false}>{children}</Card>
    </View>
  );
}

function Row({ icon, label, value, onPress, trailing }: { icon: IconName; label: string; value?: string; onPress?: () => void; trailing?: ReactNode }) {
  const styles = useStyles();
  const content = (
    <>
      <View style={styles.rowIcon}>
        <Icon name={icon} size={18} tone="primary" />
      </View>
      <Text variant="bodyMedium" style={styles.flex}>
        {label}
      </Text>
      {value ? (
        <Text variant="callout" tone="textSecondary" numberOfLines={1} style={styles.value}>
          {value}
        </Text>
      ) : null}
      {trailing}
      {onPress ? <Icon name="chevron-right" size={18} tone="textTertiary" /> : null}
    </>
  );
  return onPress ? (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}>
      {content}
    </Pressable>
  ) : (
    <View style={styles.row}>{content}</View>
  );
}

function NameSheet({ visible, onClose, current }: { visible: boolean; onClose: () => void; current: string }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Your name">
      <NameForm onClose={onClose} current={current} />
    </BottomSheet>
  );
}

function NameForm({ onClose, current }: { onClose: () => void; current: string }) {
  const styles = useStyles();
  const update = useUpdateProfile();
  const toast = useToast();
  const [name, setName] = useState(current);
  const [error, setError] = useState<string>();
  return (
    <View style={styles.sheet}>
      <TextField
        value={name}
        onChangeText={(v) => {
          setName(v);
          if (error) setError(undefined);
        }}
        error={error}
        autoFocus
        maxLength={60}
        accessibilityLabel="Name"
      />
      <Button
        label="Save"
        size="lg"
        fullWidth
        loading={update.isPending}
        onPress={() => {
          const problem = validateName(name);
          if (problem) return setError(problem);
          update.mutate(
            { name: name.trim() },
            {
              onSuccess: () => {
                toast.success('Name updated');
                onClose();
              },
              onError: (err) => setError(errorMessage(err)),
            },
          );
        }}
      />
    </View>
  );
}

function ReminderTimeSheet({ visible, onClose, current }: { visible: boolean; onClose: () => void; current: string }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Morning reminder time">
      <ReminderTimeForm onClose={onClose} current={current} />
    </BottomSheet>
  );
}

function ReminderTimeForm({ onClose, current }: { onClose: () => void; current: string }) {
  const styles = useStyles();
  const update = useUpdateProfile();
  const toast = useToast();
  const [time, setTime] = useState(current);
  return (
    <View style={styles.sheet}>
      <Text variant="callout" tone="textSecondary">
        Used for bill alerts and tasks that have a due date without a specific time.
      </Text>
      <TimePicker value={time} onChange={(next) => setTime(next ?? '09:00')} />
      <Button
        label="Save time"
        size="lg"
        fullWidth
        loading={update.isPending}
        onPress={() =>
          update.mutate(
            { defaultReminderTime: time },
            {
              onSuccess: () => {
                toast.success('Reminder time updated');
                onClose();
              },
              onError: (err) => toast.error(errorMessage(err)),
            },
          )
        }
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: t.space.lg, marginTop: t.space.sm },
  group: { marginTop: t.space.xxl },
  groupTitle: { marginBottom: t.space.sm, marginLeft: t.space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, paddingHorizontal: t.space.lg, paddingVertical: t.space.md, minHeight: 56 },
  rowPressed: { backgroundColor: t.colors.surfaceMuted },
  rowIcon: { width: 28, alignItems: 'center' },
  value: { maxWidth: '48%' },
  padded: { padding: t.space.md },
  hint: { paddingHorizontal: t.space.lg, paddingBottom: t.space.md },
  actions: { marginTop: t.space.xxxl, gap: t.space.sm },
  sheet: { gap: t.space.lg, paddingBottom: t.space.xs },
}));
