import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import * as budgetsRepo from '@/db/repositories/budgets';
import * as expensesRepo from '@/db/repositories/expenses';
import { qk } from '@/services/query-client';
import type { BudgetPlan, ExpenseCategory, ExpenseInput } from '@/types/api';
import { monthKey } from '@/utils/date';

export function useMonthSummary(month: string) {
  return useQuery({
    queryKey: qk.summary(month),
    queryFn: () => expensesRepo.getMonthSummary(month),
    placeholderData: (prev) => prev,
  });
}

export function useMonthExpenses(month: string, filters?: { category?: ExpenseCategory; search?: string }) {
  const key = filters ? `${filters.category ?? ''}|${filters.search ?? ''}` : '';
  return useInfiniteQuery({
    queryKey: qk.expenses(month, key),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      expensesRepo.listExpenses({
        month,
        category: filters?.category,
        search: filters?.search,
        limit: 50,
        cursor: pageParam ?? undefined,
      }),
    getNextPageParam: (last) => last.nextCursor,
  });
}

export function useExpense(id: string | undefined) {
  return useQuery({
    queryKey: qk.expense(id ?? 'new'),
    enabled: !!id,
    queryFn: () => expensesRepo.getExpense(id!),
  });
}

export function useBillPayments(billId: string | undefined) {
  return useQuery({
    queryKey: qk.billPayments(billId ?? 'new'),
    enabled: !!billId,
    queryFn: () => expensesRepo.listBillPayments(billId!),
  });
}

export function useBudget(month: string) {
  return useQuery({
    queryKey: qk.budget(month),
    queryFn: () => budgetsRepo.getBudgetPlan(month),
  });
}

/** Surgical invalidation for spending changes; optionally scoped to one month. */
export const invalidateMoney = (qc: QueryClient, month?: string) =>
  Promise.all([
    qc.invalidateQueries({ queryKey: month ? ['expenses', month] : qk.expensesAll }),
    qc.invalidateQueries({ queryKey: month ? qk.summary(month) : qk.summaryAll }),
    qc.invalidateQueries({ queryKey: qk.dashboardAll }),
    qc.invalidateQueries({ queryKey: qk.digestAll }),
    qc.invalidateQueries({ queryKey: qk.wallets }),
  ]);

export function useCreateExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ExpenseInput) => expensesRepo.createExpense(input),
    onSuccess: ({ data }) => invalidateMoney(qc, monthKey(data.date)),
  });
}

export function useUpdateExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<ExpenseInput> }) => expensesRepo.updateExpense(id, input),
    onSuccess: ({ data }) => {
      qc.setQueryData(qk.expense(data.id), data);
      return invalidateMoney(qc);
    },
  });
}

export function useDeleteExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => expensesRepo.deleteExpense(id),
    onSuccess: (_d, id) => {
      qc.removeQueries({ queryKey: qk.expense(id) });
      return Promise.all([invalidateMoney(qc), qc.invalidateQueries({ queryKey: qk.billsAll })]);
    },
  });
}

export function useSaveBudget(month: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Pick<BudgetPlan, 'overall' | 'categories'>) => budgetsRepo.saveBudgetPlan(month, input),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: qk.budgetAll }),
        qc.invalidateQueries({ queryKey: qk.summaryAll }),
        qc.invalidateQueries({ queryKey: qk.dashboardAll }),
        qc.invalidateQueries({ queryKey: qk.digestAll }),
      ]),
  });
}
