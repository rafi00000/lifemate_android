import { create } from 'zustand';
import { getProfile, seedSampleWorkspace, updateProfile, wipeAllWorkspaceData, type LocalProfile } from '@/db/repositories/profile';
import { cancelAllReminders } from '@/services/notifications/reminders';
import { queryClient } from '@/services/query-client';
import { usePreferences } from './preferences';

type WorkspaceStatus = 'loading' | 'onboarding' | 'ready' | 'error';

interface ProfileState {
  status: WorkspaceStatus;
  profile: LocalProfile | null;
  initError: string | null;
  init: () => Promise<void>;
  completeOnboarding: (name: string, opts?: { sampleData?: boolean }) => Promise<void>;
  refreshProfile: () => Promise<void>;
  setProfile: (profile: LocalProfile) => void;
  resetWorkspace: () => Promise<void>;
}

/**
 * Local-first workspace store backed by SQLite's singleton `profile` table.
 * Replaces remote JWT/cloud authentication with instant on-device startup.
 */
export const useProfile = create<ProfileState>()((set) => ({
  status: 'loading',
  profile: null,
  initError: null,

  init: async () => {
    try {
      const profile = await getProfile();
      set({
        profile,
        initError: null,
        status: profile.setupComplete ? 'ready' : 'onboarding',
      });
    } catch (err) {
      set({
        status: 'error',
        initError: err instanceof Error ? err.message : 'Unable to open the local database.',
      });
    }
  },

  completeOnboarding: async (name, opts) => {
    const profile = await updateProfile({ name: name.trim(), setupComplete: true });
    if (opts?.sampleData) {
      await seedSampleWorkspace();
    }
    queryClient.clear();
    usePreferences.getState().setWelcomeTourPending(true);
    set({ profile, status: 'ready', initError: null });
  },

  refreshProfile: async () => {
    const profile = await getProfile();
    set({ profile, status: profile.setupComplete ? 'ready' : 'onboarding', initError: null });
  },

  setProfile: (profile) => set({ profile }),

  resetWorkspace: async () => {
    await wipeAllWorkspaceData();
    await cancelAllReminders().catch(() => {});
    const profile = await updateProfile({ name: 'Friend', setupComplete: false });
    queryClient.clear();
    usePreferences.getState().setWelcomeTourPending(false);
    set({ profile, status: 'onboarding', initError: null });
  },
}));
