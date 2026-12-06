import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as calendarRepo from '@/db/repositories/calendar';
import { qk } from '@/services/query-client';

export function useMonthAgenda(month: string) {
  return useQuery({
    queryKey: qk.calendarAgenda(month),
    queryFn: () => calendarRepo.getMonthAgenda(month),
    placeholderData: (prev) => prev,
  });
}

export function useUpcomingCountdowns(today: string) {
  return useQuery({
    queryKey: qk.importantDates(today),
    queryFn: () => calendarRepo.listUpcomingCountdowns(today),
  });
}

export function useImportantDates() {
  return useQuery({
    queryKey: [...qk.importantDatesAll, 'all'],
    queryFn: () => calendarRepo.listImportantDates(),
  });
}

const invalidateCalendar = (qc: ReturnType<typeof useQueryClient>) =>
  Promise.all([
    qc.invalidateQueries({ queryKey: qk.calendarAll }),
    qc.invalidateQueries({ queryKey: qk.importantDatesAll }),
  ]);

export function useCreateImportantDate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof calendarRepo.createImportantDate>[0]) => calendarRepo.createImportantDate(input),
    onSuccess: () => invalidateCalendar(qc),
  });
}

export function useUpdateImportantDate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Parameters<typeof calendarRepo.updateImportantDate>[1] }) =>
      calendarRepo.updateImportantDate(id, patch),
    onSuccess: () => invalidateCalendar(qc),
  });
}

export function useDeleteImportantDate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => calendarRepo.deleteImportantDate(id),
    onSuccess: () => invalidateCalendar(qc),
  });
}
