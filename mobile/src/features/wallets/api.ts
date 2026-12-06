import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as walletsRepo from '@/db/repositories/wallets';
import { invalidateMoney } from '@/features/money/api';
import { qk } from '@/services/query-client';
import { monthKey } from '@/utils/date';

export function useWallets() {
  return useQuery({
    queryKey: qk.wallets,
    queryFn: () => walletsRepo.listWallets(),
  });
}

export function useWalletTransactions(limit = 30) {
  return useQuery({
    queryKey: qk.walletTransactions,
    queryFn: () => walletsRepo.listWalletTransactions(limit),
  });
}

export function useMonthIncome(month: string) {
  return useQuery({
    queryKey: qk.monthIncome(month),
    queryFn: () => walletsRepo.getMonthIncomeTotal(month),
  });
}

const invalidateWallets = (qc: ReturnType<typeof useQueryClient>) =>
  Promise.all([
    qc.invalidateQueries({ queryKey: qk.wallets }),
    qc.invalidateQueries({ queryKey: qk.walletTransactions }),
    qc.invalidateQueries({ queryKey: qk.monthIncomeAll }),
    qc.invalidateQueries({ queryKey: qk.digestAll }),
  ]);

export function useCreateWallet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof walletsRepo.createWallet>[0]) => walletsRepo.createWallet(input),
    onSuccess: () => invalidateWallets(qc),
  });
}

export function useUpdateWallet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Parameters<typeof walletsRepo.updateWallet>[1] }) =>
      walletsRepo.updateWallet(id, patch),
    onSuccess: () => invalidateWallets(qc),
  });
}

export function useDeleteWallet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => walletsRepo.deleteWallet(id),
    onSuccess: () => Promise.all([invalidateWallets(qc), qc.invalidateQueries({ queryKey: qk.quickSpends })]),
  });
}

export function useSeedStarterWallets() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => walletsRepo.seedStarterWallets(),
    onSuccess: () => invalidateWallets(qc),
  });
}

export function useRecordIncome() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof walletsRepo.recordIncome>[0]) => walletsRepo.recordIncome(input),
    onSuccess: () => invalidateWallets(qc),
  });
}

export function useRecordTransfer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof walletsRepo.recordTransfer>[0]) => walletsRepo.recordTransfer(input),
    onSuccess: () => invalidateWallets(qc),
  });
}

export function useDeleteWalletTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => walletsRepo.deleteWalletTransaction(id),
    onSuccess: () => invalidateWallets(qc),
  });
}

// --- 1-Tap Quick-Spend Shortcuts ---

export function useQuickSpends() {
  return useQuery({
    queryKey: qk.quickSpends,
    queryFn: () => walletsRepo.listQuickSpends(),
  });
}

export function useCreateQuickSpend() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof walletsRepo.createQuickSpend>[0]) => walletsRepo.createQuickSpend(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.quickSpends }),
  });
}

export function useDeleteQuickSpend() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => walletsRepo.deleteQuickSpend(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.quickSpends }),
  });
}

export function useTriggerQuickSpend() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, date }: { id: string; date: string }) => walletsRepo.triggerQuickSpend(id, date),
    onSuccess: (_res, vars) => Promise.all([invalidateMoney(qc, monthKey(vars.date)), invalidateWallets(qc)]),
  });
}
