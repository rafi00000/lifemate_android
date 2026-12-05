import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, useFonts } from '@expo-google-fonts/inter';
import { QueryClientProvider } from '@tanstack/react-query';
import { isRunningInExpoGo } from 'expo';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider as NavigationThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useMemo } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DialogProvider } from '@/components/feedback/dialog';
import { ErrorState } from '@/components/feedback/states';
import { ToastProvider } from '@/components/feedback/toast';
import { configureNotifications, subscribeNotificationResponses } from '@/services/notifications/reminders';
import { queryClient } from '@/services/query-client';
import { useProfile } from '@/store/auth';
import { usePreferences } from '@/store/preferences';
import { ThemeProvider, useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});
if (!isRunningInExpoGo()) SplashScreen.setOptions({ duration: 300, fade: true });

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Fraunces_600SemiBold,
  });
  const status = useProfile((s) => s.status);
  const hydrated = usePreferences((s) => s.hydrated);

  useEffect(() => {
    void useProfile.getState().init();
    void configureNotifications();
  }, []);

  // Wait for fonts, persisted theme mode (no dark/light flash), and local SQLite init.
  const ready = (fontsLoaded || !!fontError) && hydrated && status !== 'loading';
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <DialogProvider>
              <ToastProvider>
                <RootNavigator />
              </ToastProvider>
            </DialogProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function RootNavigator() {
  const t = useTheme();
  const status = useProfile((s) => s.status);
  const initError = useProfile((s) => s.initError);
  const isReady = status === 'ready';

  const navTheme = useMemo(() => {
    const base = t.scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: t.colors.primary,
        background: t.colors.background,
        card: t.colors.surface,
        text: t.colors.text,
        border: t.colors.border,
      },
    };
  }, [t]);

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(t.colors.background).catch(() => {});
  }, [t]);

  // Wire notification taps (both warm and cold launch) to navigate to the target tab.
  useEffect(() => {
    if (!isReady) return;
    return subscribeNotificationResponses((route) => {
      if (route === '/tasks' || route === '/bills') {
        router.navigate(route);
      }
    });
  }, [isReady]);

  if (status === 'error') {
    return (
      <NavigationThemeProvider value={navTheme}>
        <StatusBar style={t.scheme === 'dark' ? 'light' : 'dark'} />
        <View style={{ flex: 1, backgroundColor: t.colors.background, justifyContent: 'center', padding: 24 }}>
          <ErrorState
            message={initError ?? 'Could not open your local database. Please restart LifeMate or try again.'}
            onRetry={() => void useProfile.getState().init()}
          />
        </View>
      </NavigationThemeProvider>
    );
  }

  return (
    <NavigationThemeProvider value={navTheme}>
      <StatusBar style={t.scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.colors.background }, animation: 'fade' }}>
        <Stack.Protected guard={!isReady}>
          <Stack.Screen name="welcome" />
        </Stack.Protected>
        <Stack.Protected guard={isReady}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
      </Stack>
    </NavigationThemeProvider>
  );
}
