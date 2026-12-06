import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as goalsRepo from '@/db/repositories/goals';
import { qk } from '@/services/query-client';

export function useGoals() {
  return useQuery({
    queryKey: qk.goals,
    queryFn: () => goalsRepo.listGoals(),
  });
}

export function useGoalTransactions(goalId: string | undefined) {
  return useQuery({
    queryKey: qk.goalTransactions(goalId ?? 'none'),
    enabled: !!goalId,
    queryFn: () => goalsRepo.listGoalTransactions(goalId!),
  });
}

export function useCreateGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof goalsRepo.createGoal>[0]) => goalsRepo.createGoal(input),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: qk.goals }), qc.invalidateQueries({ queryKey: qk.digestAll })]),
  });
}

export function useUpdateGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Parameters<typeof goalsRepo.updateGoal>[1] }) =>
      goalsRepo.updateGoal(id, patch),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: qk.goals }), qc.invalidateQueries({ queryKey: qk.digestAll })]),
  });
}

export function useDeleteGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => goalsRepo.deleteGoal(id),
    onSuccess: (_d, id) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: qk.goals }),
        qc.removeQueries({ queryKey: qk.goalTransactions(id) }),
        qc.invalidateQueries({ queryKey: qk.digestAll }),
      ]),
  });
}

export function useRecordGoalTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { goalId: string; deltaAmount: number; note: string; date: string }) =>
      goalsRepo.recordGoalTransaction(input.goalId, input.deltaAmount, input.note, input.date),
    onSuccess: (_d, vars) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: qk.goals }),
        qc.invalidateQueries({ queryKey: qk.goalTransactions(vars.goalId) }),
        qc.invalidateQueries({ queryKey: qk.digestAll }),
      ]),
  });
}
