import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as iousRepo from '@/db/repositories/ious';
import { invalidateMoney } from '@/features/money/api';
import { qk } from '@/services/query-client';
import { monthKey } from '@/utils/date';

export function useIous(status: 'open' | 'settled' | 'all' = 'all') {
  return useQuery({
    queryKey: qk.ious(status),
    queryFn: () => iousRepo.listIous(status),
  });
}

export function useIouPayments(iouId: string | undefined) {
  return useQuery({
    queryKey: qk.iouPayments(iouId ?? 'none'),
    enabled: !!iouId,
    queryFn: () => iousRepo.listIouPayments(iouId!),
  });
}

export function useCreateIou() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof iousRepo.createIou>[0]) => iousRepo.createIou(input),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: qk.iousAll }), qc.invalidateQueries({ queryKey: qk.digestAll })]),
  });
}

export function useDeleteIou() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => iousRepo.deleteIou(id),
    onSuccess: (_d, id) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: qk.iousAll }),
        qc.removeQueries({ queryKey: qk.iouPayments(id) }),
        qc.invalidateQueries({ queryKey: qk.digestAll }),
      ]),
  });
}

export function useRecordIouPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof iousRepo.recordIouPayment>[0]) => iousRepo.recordIouPayment(input),
    onSuccess: (_res, vars) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: qk.iousAll }),
        qc.invalidateQueries({ queryKey: qk.iouPayments(vars.iouId) }),
        qc.invalidateQueries({ queryKey: qk.digestAll }),
        vars.logExpense ? invalidateMoney(qc, monthKey(vars.date)) : Promise.resolve(),
      ]),
  });
}
