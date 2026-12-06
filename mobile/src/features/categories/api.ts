import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { CATEGORY_META, categoryOptions, resolveCategoryMeta, type CategoryMeta } from '@/constants/categories';
import * as categoriesRepo from '@/db/repositories/categories';
import { qk } from '@/services/query-client';
import type { IconName } from '@/components/ui/icon';
import type { ExpenseCategory } from '@/types/api';

export function useCustomCategories() {
  return useQuery({
    queryKey: qk.customCategories,
    queryFn: () => categoriesRepo.listCustomCategories(),
  });
}

/** Merges built-in categories with user-defined custom categories for pickers & charts. */
export function useAllCategories() {
  const query = useCustomCategories();
  const custom = useMemo(() => query.data ?? [], [query.data]);

  const metaMap = useMemo(() => {
    const map = new Map<string, CategoryMeta>(Object.entries(CATEGORY_META));
    for (const c of custom) {
      map.set(c.id, { label: c.name, icon: c.icon as IconName, color: c.color, isCustom: true });
    }
    return map;
  }, [custom]);

  const options = useMemo(
    () => [
      ...categoryOptions,
      ...custom.map((c) => ({
        value: c.id as ExpenseCategory,
        label: c.name,
        icon: c.icon as IconName,
        accent: c.color,
      })),
    ],
    [custom],
  );

  const getMeta = useMemo(
    () => (category: ExpenseCategory) => resolveCategoryMeta(category, metaMap),
    [metaMap],
  );

  return { options, metaMap, custom, getMeta, isPending: query.isPending };
}

export function useCreateCustomCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; icon: string; color: string }) => categoriesRepo.createCustomCategory(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.customCategories }),
  });
}

export function useUpdateCustomCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<{ name: string; icon: string; color: string }> }) =>
      categoriesRepo.updateCustomCategory(id, patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.customCategories }),
  });
}

export function useDeleteCustomCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => categoriesRepo.deleteCustomCategory(id),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: qk.customCategories }),
        qc.invalidateQueries({ queryKey: qk.expensesAll }),
        qc.invalidateQueries({ queryKey: qk.summaryAll }),
        qc.invalidateQueries({ queryKey: qk.budgetAll }),
        qc.invalidateQueries({ queryKey: qk.billsAll }),
        qc.invalidateQueries({ queryKey: qk.dashboardAll }),
      ]),
  });
}
