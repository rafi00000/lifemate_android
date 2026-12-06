import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import * as billsRepo from '@/db/repositories/bills';
import { qk } from '@/services/query-client';
import type { Bill, BillInput } from '@/types/api';
import { monthKey, todayString } from '@/utils/date';
import { invalidateMoney } from '../money/api';

export function useBills(status: 'unpaid' | 'paid' = 'unpaid', enabled = true) {
  return useQuery({
    queryKey: qk.bills(status),
    enabled,
    queryFn: () => billsRepo.listBills(status),
  });
}

export function useBill(id: string | undefined) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: qk.bill(id ?? 'new'),
    enabled: !!id,
    queryFn: () => billsRepo.getBill(id!),
    placeholderData: () =>
      qc.getQueryData<Bill[]>(qk.bills('unpaid'))?.find((b) => b.id === id) ??
      qc.getQueryData<Bill[]>(qk.bills('paid'))?.find((b) => b.id === id),
  });
}

const invalidateBills = (qc: QueryClient) =>
  Promise.all([qc.invalidateQueries({ queryKey: qk.billsAll }), qc.invalidateQueries({ queryKey: qk.dashboardAll })]);

export function useSaveBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: BillInput }) =>
      id ? billsRepo.updateBill(id, input) : billsRepo.createBill(input),
    onSuccess: () => invalidateBills(qc),
  });
}

export function useDeleteBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => billsRepo.deleteBill(id),
    onSuccess: (_d, id) => {
      qc.removeQueries({ queryKey: qk.bill(id) });
      qc.removeQueries({ queryKey: qk.billPayments(id) });
      return invalidateBills(qc);
    },
  });
}

export function usePayBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      bill,
      logExpense,
      amount,
      walletId,
      paidOn = todayString(),
    }: {
      bill: Bill;
      logExpense: boolean;
      amount?: number;
      walletId?: string | null;
      paidOn?: string;
    }) => billsRepo.payBill(bill.id, { dueDate: bill.dueDate, paidOn, logExpense, amount, walletId }),
    onSuccess: (_res, vars) =>
      Promise.all([
        invalidateBills(qc),
        vars.logExpense ? invalidateMoney(qc, monthKey(vars.paidOn ?? todayString())) : null,
        qc.invalidateQueries({ queryKey: qk.billPayments(vars.bill.id) }),
      ]),
  });
}

export function useUndoBillPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => billsRepo.undoBillPayment(id),
    onSuccess: (_bill, id) =>
      Promise.all([
        invalidateBills(qc),
        invalidateMoney(qc),
        qc.invalidateQueries({ queryKey: qk.billPayments(id) }),
      ]),
  });
}
