import { router, Stack } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { AppLockGate } from '@/components/security/app-lock-gate';
import { useReminderSync } from '@/features/reminders/use-reminder-sync';
import { usePreferences } from '@/store/preferences';
import { useTheme } from '@/theme';

export default function AppLayout() {
  const t = useTheme();
  const welcomeTourPending = usePreferences((s) => s.welcomeTourPending);
  useReminderSync();

  useEffect(() => {
    if (!welcomeTourPending) return;
    const timer = setTimeout(() => router.push('/welcome-tour'), 400);
    return () => clearTimeout(timer);
  }, [welcomeTourPending]);

  return (
    <View style={{ flex: 1 }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.colors.background }, animation: 'slide_from_right' }}>
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen name="welcome-tour" options={{ animation: 'fade_from_bottom', gestureEnabled: false }} />
        <Stack.Screen name="task-editor" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="expense-editor" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="bill-editor" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="budget" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="note-editor" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="search" options={{ animation: 'fade' }} />
      </Stack>
      <AppLockGate />
    </View>
  );
}
