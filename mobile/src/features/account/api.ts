import { useMutation } from '@tanstack/react-query';
import { seedSampleWorkspace, updateProfile } from '@/db/repositories/profile';
import { queryClient } from '@/services/query-client';
import { useProfile } from '@/store/auth';

export function useUpdateProfile() {
  return useMutation({
    mutationFn: (patch: { name?: string; currency?: string; defaultReminderTime?: string }) =>
      updateProfile(patch),
    onSuccess: (profile) => useProfile.getState().setProfile(profile),
  });
}

export function useUpdateName() {
  return useMutation({
    mutationFn: (name: string) => updateProfile({ name }),
    onSuccess: (profile) => useProfile.getState().setProfile(profile),
  });
}

export function useSeedSampleData() {
  return useMutation({
    mutationFn: () => seedSampleWorkspace(),
    onSuccess: () => queryClient.invalidateQueries(),
  });
}
