import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import * as habitsRepo from '@/db/repositories/habits';
import { qk } from '@/services/query-client';

export function useHabits(today: string) {
  return useQuery({
    queryKey: qk.habits(today),
    queryFn: () => habitsRepo.listHabitsWithStats(today),
  });
}

const invalidateHabits = (qc: QueryClient) =>
  Promise.all([qc.invalidateQueries({ queryKey: qk.habitsAll }), qc.invalidateQueries({ queryKey: qk.digestAll })]);

export function useCreateHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; icon?: string; color?: string; targetPerWeek?: number }) =>
      habitsRepo.createHabit(input),
    onSuccess: () => invalidateHabits(qc),
  });
}

export function useUpdateHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      patch,
    }: {
      id: string;
      patch: Partial<{ name: string; icon: string; color: string; targetPerWeek: number }>;
    }) => habitsRepo.updateHabit(id, patch),
    onSuccess: () => invalidateHabits(qc),
  });
}

export function useDeleteHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => habitsRepo.deleteHabit(id),
    onSuccess: () => invalidateHabits(qc),
  });
}

export function useToggleHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ habitId, date }: { habitId: string; date: string }) => habitsRepo.toggleHabitLog(habitId, date),
    onSuccess: () => invalidateHabits(qc),
  });
}
