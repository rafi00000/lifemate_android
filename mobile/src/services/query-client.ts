import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';

/**
 * Local SQLite is the single source of truth; TanStack Query provides instant
 * reactivity, optimistic UI, and clean cross-screen invalidation.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 0,
      gcTime: 10 * 60_000,
      retry: false,
    },
    mutations: { retry: false },
  },
});

if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    focusManager.setFocused(state === 'active');
  });
}

/** Query keys in one place so invalidation stays consistent. */
export const qk = {
  dashboard: (today: string) => ['dashboard', today] as const,
  dashboardAll: ['dashboard'] as const,
  tasks: (status: 'open' | 'completed', filterKey = '') =>
    filterKey ? (['tasks', status, filterKey] as const) : (['tasks', status] as const),
  tasksAll: ['tasks'] as const,
  task: (id: string) => ['tasks', 'detail', id] as const,
  expenses: (month: string, filterKey = '') =>
    filterKey ? (['expenses', month, filterKey] as const) : (['expenses', month] as const),
  expensesAll: ['expenses'] as const,
  expense: (id: string) => ['expenses', 'detail', id] as const,
  summary: (month: string) => ['summary', month] as const,
  summaryAll: ['summary'] as const,
  budget: (month: string) => ['budget', month] as const,
  budgetAll: ['budget'] as const,
  bills: (status: 'unpaid' | 'paid') => ['bills', status] as const,
  billsAll: ['bills'] as const,
  bill: (id: string) => ['bills', 'detail', id] as const,
  billPayments: (id: string) => ['bills', 'payments', id] as const,
  groceryLists: ['grocery-lists'] as const,
  groceryList: (id: string) => ['grocery-lists', id] as const,
  notes: (search = '') => (search ? (['notes', 'search', search] as const) : (['notes'] as const)),
  notesAll: ['notes'] as const,
  note: (id: string) => ['notes', 'detail', id] as const,
};
