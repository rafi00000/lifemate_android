import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import * as groceriesRepo from '@/db/repositories/groceries';
import { qk } from '@/services/query-client';
import type { ExpenseCategory, GroceryItem } from '@/types/api';
import { monthKey } from '@/utils/date';
import { invalidateMoney } from '../money/api';

export function useGroceryLists() {
  return useQuery({
    queryKey: qk.groceryLists,
    queryFn: () => groceriesRepo.listGroceryLists(),
  });
}

export function useGroceryList(id: string | undefined) {
  return useQuery({
    queryKey: qk.groceryList(id ?? ''),
    enabled: !!id,
    queryFn: () => groceriesRepo.getGroceryList(id!),
  });
}

const invalidateLists = (qc: QueryClient, id?: string) =>
  Promise.all([
    qc.invalidateQueries({ queryKey: qk.groceryLists, exact: true }),
    id ? qc.invalidateQueries({ queryKey: qk.groceryList(id) }) : null,
    qc.invalidateQueries({ queryKey: qk.dashboardAll }),
  ]);

export function useCreateList() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => groceriesRepo.createGroceryList(name),
    onSuccess: () => invalidateLists(qc),
  });
}

export function useRenameList(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => groceriesRepo.renameGroceryList(id, name),
    onSuccess: () => invalidateLists(qc, id),
  });
}

export function useDeleteList() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => groceriesRepo.deleteGroceryList(id),
    onSuccess: (_d, id) => {
      qc.removeQueries({ queryKey: qk.groceryList(id) });
      return invalidateLists(qc);
    },
  });
}

export function useAddItem(listId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; quantity: number; unit: string }) =>
      groceriesRepo.addGroceryItem(listId, input),
    onSuccess: () => invalidateLists(qc, listId),
  });
}

export function useAddItemsBatch(listId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (items: { name: string; quantity: number; unit: string }[]) =>
      groceriesRepo.addGroceryItemsBatch(listId, items),
    onSuccess: () => invalidateLists(qc, listId),
  });
}

export function useToggleItem(listId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, purchased }: { id: string; purchased: boolean }) =>
      groceriesRepo.updateGroceryItem(listId, id, { purchased }),
    onSuccess: () => invalidateLists(qc, listId),
  });
}

export function useUpdateItem(listId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: { name?: string; quantity?: number; unit?: string } }) =>
      groceriesRepo.updateGroceryItem(listId, id, input),
    onSuccess: () => invalidateLists(qc, listId),
  });
}

export function useDeleteItem(listId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => groceriesRepo.deleteGroceryItem(listId, id),
    onSuccess: () => invalidateLists(qc, listId),
  });
}

export function useClearPurchased(listId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => groceriesRepo.clearPurchasedItems(listId),
    onSuccess: () => invalidateLists(qc, listId),
  });
}

export function useRestoreGroceryItems(listId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (items: GroceryItem[]) => groceriesRepo.restoreGroceryItems(listId, items),
    onSuccess: () => invalidateLists(qc, listId),
  });
}

export function useCheckoutCart(listId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { amount: number; category: ExpenseCategory; date: string; note: string; clearCart: boolean; walletId?: string | null }) =>
      groceriesRepo.checkoutCartToExpense(listId, input),
    onSuccess: (_res, vars) =>
      Promise.all([invalidateLists(qc, listId), invalidateMoney(qc, monthKey(vars.date))]),
  });
}
