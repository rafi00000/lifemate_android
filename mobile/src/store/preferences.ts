import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type ThemeMode = 'system' | 'light' | 'dark';
export type AppLanguage = 'en' | 'bn';

interface PreferencesState {
  themeMode: ThemeMode;
  language: AppLanguage;
  /** Whether we've already explained notifications before asking the OS. */
  notificationsPrimed: boolean;
  /** Set right after first-time setup: the welcome tour opens once. */
  welcomeTourPending: boolean;
  /** Optional local biometric / device PIN lock for personal privacy. */
  appLockEnabled: boolean;
  /** ISO timestamp of the most recent local backup export. */
  lastBackupAt: string | null;
  /** True once AsyncStorage hydration finishes (prevents cold-start theme flash). */
  hydrated: boolean;
  setThemeMode: (mode: ThemeMode) => void;
  setLanguage: (lang: AppLanguage) => void;
  setNotificationsPrimed: (value: boolean) => void;
  setWelcomeTourPending: (value: boolean) => void;
  setAppLockEnabled: (value: boolean) => void;
  setLastBackupAt: (iso: string | null) => void;
  setHydrated: (value: boolean) => void;
}

export const usePreferences = create<PreferencesState>()(
  persist(
    (set) => ({
      themeMode: 'system',
      language: 'en',
      notificationsPrimed: false,
      welcomeTourPending: false,
      appLockEnabled: false,
      lastBackupAt: null,
      hydrated: false,
      setThemeMode: (themeMode) => set({ themeMode }),
      setLanguage: (language) => set({ language }),
      setNotificationsPrimed: (notificationsPrimed) => set({ notificationsPrimed }),
      setWelcomeTourPending: (welcomeTourPending) => set({ welcomeTourPending }),
      setAppLockEnabled: (appLockEnabled) => set({ appLockEnabled }),
      setLastBackupAt: (lastBackupAt) => set({ lastBackupAt }),
      setHydrated: (hydrated) => set({ hydrated }),
    }),
    {
      name: 'lifemate.preferences',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        themeMode: state.themeMode,
        language: state.language,
        notificationsPrimed: state.notificationsPrimed,
        welcomeTourPending: state.welcomeTourPending,
        appLockEnabled: state.appLockEnabled,
        lastBackupAt: state.lastBackupAt,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    },
  ),
);
