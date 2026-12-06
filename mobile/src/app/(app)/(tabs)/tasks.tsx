import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useConfirm } from '@/components/feedback/dialog';
import { SkeletonList } from '@/components/feedback/skeleton';
import { EmptyState, ErrorState } from '@/components/feedback/states';
import { useToast } from '@/components/feedback/toast';
import { PageTitle } from '@/components/layout/headers';
import { Screen } from '@/components/layout/screen';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChipGroup } from '@/components/ui/chip';
import { Fab } from '@/components/ui/fab';
import { Divider } from '@/components/ui/misc';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { useClearCompletedTasks, useCompletedTasks, useOpenTasks } from '@/features/tasks/api';
import { groupTasks, taskCounts, type TaskFilter } from '@/features/tasks/grouping';
import { QuickAddTaskSheet } from '@/features/tasks/quick-add-sheet';
import { TaskRow } from '@/features/tasks/task-row';
import { useTaskActions } from '@/features/tasks/use-task-actions';
import { useToday } from '@/hooks/use-today';
import { useI18n } from '@/i18n';
import { errorMessage } from '@/services/api/errors';
import { enterCard, makeStyles } from '@/theme';
import type { Priority } from '@/types/api';
import { addDays } from '@/utils/date';

type Filter = TaskFilter | 'done';
type PriorityFilter = 'all' | Priority;

const EMPTY: Record<Filter, { title: string; message: string }> = {
  today: { title: 'Nothing due today', message: 'Enjoy the space, or plan something for later.' },
  upcoming: { title: 'No upcoming tasks', message: 'Tasks with a future date will gather here.' },
  all: { title: 'Your list is clear', message: 'Add the first thing on your mind.' },
  done: { title: 'Nothing completed yet', message: 'Finished tasks will appear here.' },
};

export default function TasksScreen() {
  const styles = useStyles();
  const today = useToday();
  const { tr } = useI18n();
  const [filter, setFilter] = useState<Filter>('today');
  const [search, setSearch] = useState('');
  const [priority, setPriority] = useState<PriorityFilter>('all');
  const [adding, setAdding] = useState(false);

  const queryFilters = useMemo(
    () => ({
      search: search.trim() || undefined,
      priority: priority === 'all' ? undefined : priority,
    }),
    [search, priority],
  );
  const open = useOpenTasks(queryFilters);
  const done = useCompletedTasks(filter === 'done', queryFilters);
  const clearDone = useClearCompletedTasks();
  const confirm = useConfirm();
  const toast = useToast();
  const { onToggle, onOpen } = useTaskActions();

  const counts = useMemo(() => taskCounts(open.data ?? [], today), [open.data, today]);
  const sections = useMemo(
    () => (filter === 'done' ? [] : groupTasks(open.data ?? [], today, filter)),
    [open.data, today, filter],
  );
  const doneTasks = useMemo(() => done.data?.pages.flatMap((p) => p.data) ?? [], [done.data]);
  const hasFilters = search.trim().length > 0 || priority !== 'all';

  const subtitle =
    counts.today + counts.overdue === 0
      ? 'You’re all caught up'
      : [counts.today ? `${counts.today} due today` : null, counts.overdue ? `${counts.overdue} overdue` : null].filter(Boolean).join(' · ');

  const loading = filter === 'done' ? done.isPending : open.isPending;
  const error = filter === 'done' ? (done.isError && !done.data ? done.error : null) : (open.isError && !open.data ? open.error : null);
  const refetch = filter === 'done' ? done.refetch : open.refetch;

  const handleClearCompleted = async () => {
    const ok = await confirm({
      title: 'Clear completed tasks?',
      message: 'All finished tasks will be permanently removed.',
      confirmLabel: 'Clear',
      destructive: true,
    });
    if (!ok) return;
    clearDone.mutate(undefined, {
      onSuccess: (count) => toast.success(`Cleared ${count} completed task${count === 1 ? '' : 's'}`),
      onError: (err) => toast.error(errorMessage(err)),
    });
  };

  return (
    <>
      <Screen withTabBar withFab onRefresh={() => Promise.all([open.refetch(), filter === 'done' ? done.refetch() : null])}>
        <PageTitle
          title={tr('tasksTitle')}
          subtitle={open.data ? subtitle : undefined}
          right={<Button label={tr('habitsBtn')} icon="activity" variant="secondary" onPress={() => router.push('/habits' as never)} />}
        />
        <SegmentedControl<Filter>
          accessibilityLabel="Task filter"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'today', label: tr('segToday'), count: counts.today + counts.overdue },
            { value: 'upcoming', label: tr('segUpcoming'), count: counts.upcoming },
            { value: 'all', label: tr('segAll') },
            { value: 'done', label: tr('segDone') },
          ]}
        />

        <View style={styles.filters}>
          <TextField
            value={search}
            onChangeText={setSearch}
            placeholder={tr('searchTasksPlaceholder')}
            icon="search"
            clearable
            returnKeyType="search"
            accessibilityLabel="Search tasks"
          />
          <ChipGroup<PriorityFilter>
            scroll
            accessibilityLabel="Filter by priority"
            value={priority}
            onChange={setPriority}
            options={[
              { value: 'all', label: 'All priorities' },
              { value: 'high', label: 'High', icon: 'flag' },
              { value: 'medium', label: 'Medium', icon: 'minus' },
              { value: 'low', label: 'Low', icon: 'arrow-down' },
            ]}
          />
        </View>

        <View style={styles.content}>
          {loading ? (
            <Card style={styles.group}>
              <SkeletonList count={4} />
            </Card>
          ) : error ? (
            <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
          ) : filter === 'done' ? (
            doneTasks.length === 0 ? (
              <EmptyState
                icon={hasFilters ? 'search' : 'check-circle'}
                title={hasFilters ? 'No matching completed tasks' : EMPTY.done.title}
                message={hasFilters ? 'Try clearing your search or priority filter.' : EMPTY.done.message}
                actionLabel={hasFilters ? 'Clear filters' : undefined}
                actionIcon="x"
                onAction={hasFilters ? () => { setSearch(''); setPriority('all'); } : undefined}
              />
            ) : (
              <Animated.View entering={enterCard(0)}>
                <View style={styles.doneHeader}>
                  <Text variant="overline" tone="textSecondary">
                    Completed · {doneTasks.length}
                  </Text>
                  <Pressable onPress={() => void handleClearCompleted()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Clear completed tasks">
                    <Text variant="label" tone="primary">
                      Clear all
                    </Text>
                  </Pressable>
                </View>
                <Card style={styles.group} padded={false}>
                  <View style={styles.groupInner}>
                    {doneTasks.map((task, i) => (
                      <View key={task.id}>
                        {i > 0 ? <Divider inset={38} /> : null}
                        <TaskRow task={task} today={today} onToggle={onToggle} onPress={onOpen} showDate />
                      </View>
                    ))}
                  </View>
                </Card>
                {done.hasNextPage ? (
                  <Button label="Show more" variant="ghost" loading={done.isFetchingNextPage} onPress={() => void done.fetchNextPage()} />
                ) : null}
              </Animated.View>
            )
          ) : sections.length === 0 ? (
            <EmptyState
              icon={hasFilters ? 'search' : filter === 'today' ? 'sun' : 'inbox'}
              title={hasFilters ? 'No matching tasks' : EMPTY[filter].title}
              message={hasFilters ? 'Try clearing your search or priority filter.' : EMPTY[filter].message}
              actionLabel={hasFilters ? 'Clear filters' : 'Add a task'}
              actionIcon={hasFilters ? 'x' : 'plus'}
              onAction={hasFilters ? () => { setSearch(''); setPriority('all'); } : () => setAdding(true)}
            />
          ) : (
            sections.map((section, si) => (
              <Animated.View key={section.key} entering={enterCard(si)} style={styles.section}>
                <Text variant="overline" tone={section.tone === 'danger' ? 'dangerText' : 'textSecondary'} style={styles.sectionTitle}>
                  {section.title} · {section.tasks.length}
                </Text>
                <Card padded={false}>
                  <View style={styles.groupInner}>
                    {section.tasks.map((task, i) => (
                      <View key={task.id}>
                        {i > 0 ? <Divider inset={38} /> : null}
                        <TaskRow
                          task={task}
                          today={today}
                          onToggle={onToggle}
                          onPress={onOpen}
                          showDate={filter === 'all' && section.key !== 'today'}
                        />
                      </View>
                    ))}
                  </View>
                </Card>
              </Animated.View>
            ))
          )}
        </View>
      </Screen>
      <Fab aboveTabBar label="Add task" onPress={() => setAdding(true)} testID="tasks-fab" />
      <QuickAddTaskSheet
        visible={adding}
        onClose={() => setAdding(false)}
        defaultDate={filter === 'all' ? null : filter === 'upcoming' ? addDays(today, 1) : undefined}
      />
    </>
  );
}

const useStyles = makeStyles((t) => ({
  filters: { marginTop: t.space.lg, gap: t.space.sm },
  content: { marginTop: t.space.xl },
  section: { marginBottom: t.space.xl },
  sectionTitle: { marginBottom: t.space.sm, marginLeft: t.space.xs },
  doneHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: t.space.sm, paddingHorizontal: t.space.xs },
  group: { marginBottom: t.space.md },
  groupInner: { paddingHorizontal: t.space.lg },
}));
