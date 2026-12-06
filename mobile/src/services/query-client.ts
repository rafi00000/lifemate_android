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
  customCategories: ['custom-categories'] as const,
  habits: (today: string) => ['habits', today] as const,
  habitsAll: ['habits'] as const,
  goals: ['goals'] as const,
  goal: (id: string) => ['goals', 'detail', id] as const,
  goalTransactions: (id: string) => ['goals', 'tx', id] as const,
  ious: (status: 'open' | 'settled' | 'all') => ['ious', status] as const,
  iousAll: ['ious'] as const,
  iouPayments: (id: string) => ['ious', 'payments', id] as const,
  digest: (month: string, today: string) => ['digest', month, today] as const,
  digestAll: ['digest'] as const,
  search: (q: string) => ['global-search', q] as const,
  wallets: ['wallets'] as const,
  walletTransactions: ['wallet-transactions'] as const,
  monthIncome: (month: string) => ['month-income', month] as const,
  monthIncomeAll: ['month-income'] as const,
  quickSpends: ['quick-spends'] as const,
  importantDates: (today: string) => ['important-dates', today] as const,
  importantDatesAll: ['important-dates'] as const,
  calendarAgenda: (month: string) => ['calendar-agenda', month] as const,
  calendarAll: ['calendar-agenda'] as const,
};
