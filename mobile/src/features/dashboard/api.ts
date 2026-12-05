import { useQuery } from '@tanstack/react-query';
import { getDashboard } from '@/db/repositories/dashboard';
import { qk } from '@/services/query-client';

export function useDashboard(today: string) {
  return useQuery({
    queryKey: qk.dashboard(today),
    queryFn: () => getDashboard(today),
    placeholderData: (prev) => prev,
  });
}
