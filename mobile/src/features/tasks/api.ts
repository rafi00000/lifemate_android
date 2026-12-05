import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import * as tasksRepo from '@/db/repositories/tasks';
import { qk } from '@/services/query-client';
import type { Dashboard, Priority, Task, TaskInput } from '@/types/api';
import { todayString } from '@/utils/date';

export function useOpenTasks(filters?: { search?: string; priority?: Priority }) {
  const key = filters ? `${filters.search ?? ''}|${filters.priority ?? ''}` : '';
  return useQuery({
    queryKey: qk.tasks('open', key),
    queryFn: async () =>
      (await tasksRepo.listTasks({ status: 'open', limit: 500, search: filters?.search, priority: filters?.priority })).data,
  });
}

export function useCompletedTasks(enabled: boolean, filters?: { search?: string; priority?: Priority }) {
  const key = filters ? `${filters.search ?? ''}|${filters.priority ?? ''}` : '';
  return useInfiniteQuery({
    queryKey: qk.tasks('completed', key),
    enabled,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      tasksRepo.listTasks({
        status: 'completed',
        limit: 30,
        cursor: pageParam ?? undefined,
        search: filters?.search,
        priority: filters?.priority,
      }),
    getNextPageParam: (last) => last.nextCursor,
  });
}

export function useTask(id: string | undefined) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: qk.task(id ?? 'new'),
    enabled: !!id,
    queryFn: () => tasksRepo.getTask(id!),
    placeholderData: () => qc.getQueryData<Task[]>(qk.tasks('open'))?.find((t) => t.id === id),
  });
}

function patchTaskCaches(qc: QueryClient, id: string, patch: (t: Task) => Task) {
  qc.setQueriesData<Task[]>({ queryKey: ['tasks', 'open'] }, (list) => list?.map((t) => (t.id === id ? patch(t) : t)));
  qc.setQueriesData<Dashboard>({ queryKey: qk.dashboardAll }, (d) =>
    d ? { ...d, tasks: { ...d.tasks, items: d.tasks.items.map((t) => (t.id === id ? patch(t) : t)) } } : d,
  );
}

const invalidateTasks = (qc: QueryClient) =>
  Promise.all([qc.invalidateQueries({ queryKey: qk.tasksAll }), qc.invalidateQueries({ queryKey: qk.dashboardAll })]);

export function useCreateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<TaskInput> & { title: string }) =>
      tasksRepo.createTask({
        title: input.title,
        notes: input.notes ?? '',
        priority: input.priority ?? 'medium',
        dueDate: input.dueDate ?? null,
        dueTime: input.dueTime ?? null,
        recurrence: input.recurrence ?? 'none',
        reminderMinutesBefore: input.reminderMinutesBefore ?? null,
      }),
    onSuccess: () => invalidateTasks(qc),
  });
}

export function useUpdateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<TaskInput> }) => tasksRepo.updateTask(id, input),
    onSuccess: (task) => {
      qc.setQueryData(qk.task(task.id), task);
      void invalidateTasks(qc);
    },
  });
}

export function useDeleteTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => tasksRepo.deleteTask(id),
    onMutate: async (id) => {
      await Promise.all([qc.cancelQueries({ queryKey: qk.tasksAll }), qc.cancelQueries({ queryKey: qk.dashboardAll })]);
      const previous = qc.getQueriesData<Task[]>({ queryKey: ['tasks', 'open'] });
      qc.setQueriesData<Task[]>({ queryKey: ['tasks', 'open'] }, (list) => list?.filter((t) => t.id !== id));
      qc.setQueriesData<Dashboard>({ queryKey: qk.dashboardAll }, (d) =>
        d ? { ...d, tasks: { ...d.tasks, items: d.tasks.items.filter((t) => t.id !== id) } } : d,
      );
      return { previous };
    },
    onError: (_e, _id, ctx) => {
      ctx?.previous.forEach(([key, data]) => qc.setQueryData(key, data));
    },
    onSuccess: (_d, id) => {
      qc.removeQueries({ queryKey: qk.task(id) });
    },
    onSettled: () => invalidateTasks(qc),
  });
}

let toggleSettleTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Complete / reopen with an optimistic tick: the checkbox animates at once,
 * and the list settles cleanly after the completion animation plays.
 */
export function useToggleTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ task, complete }: { task: Task; complete: boolean }) =>
      complete ? tasksRepo.completeTask(task.id, todayString()) : tasksRepo.reopenTask(task.id),
    onMutate: async ({ task, complete }) => {
      if (toggleSettleTimer) {
        clearTimeout(toggleSettleTimer);
        toggleSettleTimer = null;
      }
      await Promise.all([qc.cancelQueries({ queryKey: qk.tasksAll }), qc.cancelQueries({ queryKey: qk.dashboardAll })]);
      const snapshot = {
        open: qc.getQueriesData<Task[]>({ queryKey: ['tasks', 'open'] }),
        dashboards: qc.getQueriesData<Dashboard>({ queryKey: qk.dashboardAll }),
      };
      patchTaskCaches(qc, task.id, (t) => ({ ...t, completed: complete }));
      return snapshot;
    },
    onError: (_e, _v, snapshot) => {
      snapshot?.open.forEach(([key, data]) => qc.setQueryData(key, data));
      snapshot?.dashboards.forEach(([key, data]) => qc.setQueryData(key, data));
    },
    onSettled: () => {
      if (toggleSettleTimer) clearTimeout(toggleSettleTimer);
      toggleSettleTimer = setTimeout(() => {
        toggleSettleTimer = null;
        void invalidateTasks(qc);
      }, 650);
    },
  });
}

export function useClearCompletedTasks() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => tasksRepo.clearCompletedTasks(),
    onSuccess: () => invalidateTasks(qc),
  });
}
