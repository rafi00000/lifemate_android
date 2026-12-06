import { useQuery } from '@tanstack/react-query';
import * as insightsRepo from '@/db/repositories/insights';
import { qk } from '@/services/query-client';

export function useMonthlyDigest(month: string, today: string) {
  return useQuery({
    queryKey: qk.digest(month, today),
    queryFn: () => insightsRepo.getMonthlyDigest(month, today),
    placeholderData: (prev) => prev,
  });
}

export function useGlobalSearch(query: string) {
  const clean = query.trim();
  return useQuery({
    queryKey: qk.search(clean),
    enabled: clean.length > 0,
    queryFn: () => insightsRepo.globalSearch(clean),
    placeholderData: (prev) => prev,
  });
}
