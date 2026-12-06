import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { SkeletonList } from '@/components/feedback/skeleton';
import { EmptyState, ErrorState } from '@/components/feedback/states';
import { StackHeader } from '@/components/layout/headers';
import { Screen } from '@/components/layout/screen';
import { Card } from '@/components/ui/card';
import { type IconName } from '@/components/ui/icon';
import { ListRow } from '@/components/ui/list-row';
import { Divider, Pill } from '@/components/ui/misc';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { useAllCategories } from '@/features/categories/api';
import { useGlobalSearch } from '@/features/insights/api';
import { useToday } from '@/hooks/use-today';
import { useI18n } from '@/i18n';
import { errorMessage } from '@/services/api/errors';
import { makeStyles, useTheme } from '@/theme';
import { formatDayMonth, monthKey } from '@/utils/date';
import { formatMoney } from '@/utils/money';

export default function GlobalSearchScreen() {
  const t = useTheme();
  const styles = useStyles();
  const today = useToday();
  const { tr } = useI18n();
  const [query, setQuery] = useState('');
  const search = useGlobalSearch(query);
  const { getMeta } = useAllCategories();

  const clean = query.trim();
  const res = search.data;
  const totalCount = res
    ? res.tasks.length +
      res.expenses.length +
      res.bills.length +
      res.groceryLists.length +
      res.notes.length +
      res.habits.length +
      res.goals.length +
      res.ious.length +
      res.importantDates.length
    : 0;

  return (
    <Screen header={<StackHeader title={tr('titleSearch')} />}>
      <View style={styles.searchWrap}>
        <TextField
          value={query}
          onChangeText={setQuery}
          placeholder={tr('searchAllPlaceholder')}
          icon="search"
          clearable
          autoFocus
          returnKeyType="search"
          accessibilityLabel="Search across LifeMate"
        />
      </View>

      {!clean ? (
        <EmptyState
          compact
          icon="search"
          title="Instant offline search"
          message="Find anything across tasks, expenses, bills, grocery lists, notes, habits, savings goals, IOUs, and important dates."
        />
      ) : search.isPending && !res ? (
        <Card>
          <SkeletonList count={4} />
        </Card>
      ) : search.isError && !res ? (
        <ErrorState compact message={errorMessage(search.error)} onRetry={() => void search.refetch()} />
      ) : res && totalCount === 0 ? (
        <EmptyState
          compact
          icon="search"
          title={`No matches for “${clean}”`}
          message="Try a shorter keyword, person’s name, category, or item name."
          actionLabel="Clear search"
          actionIcon="x"
          onAction={() => setQuery('')}
        />
      ) : res ? (
        <View style={styles.results}>
          {res.tasks.length > 0 ? (
            <ResultSection title="Tasks" count={res.tasks.length}>
              {res.tasks.map((task, i) => (
                <View key={task.id}>
                  {i > 0 ? <Divider inset={68} /> : null}
                  <ListRow
                    icon={task.completed ? 'check-circle' : 'circle'}
                    iconColor={task.completed ? t.colors.success : t.colors.primary}
                    title={task.title}
                    subtitle={task.dueDate ? `Due ${formatDayMonth(task.dueDate, today)}` : task.notes || undefined}
                    trailing={task.completed ? <Pill label="Done" tone="success" /> : undefined}
                    onPress={() => router.push({ pathname: '/task-editor', params: { id: task.id } })}
                  />
                </View>
              ))}
            </ResultSection>
          ) : null}

          {res.expenses.length > 0 ? (
            <ResultSection title="Expenses" count={res.expenses.length}>
              {res.expenses.map((exp, i) => {
                const meta = getMeta(exp.category);
                return (
                  <View key={exp.id}>
                    {i > 0 ? <Divider inset={68} /> : null}
                    <ListRow
                      icon={meta.icon}
                      iconColor={meta.color}
                      title={exp.note || meta.label}
                      subtitle={`${meta.label} · ${formatDayMonth(exp.date, today)}`}
                      value={formatMoney(exp.amount)}
                      onPress={() => router.push({ pathname: '/expense-editor', params: { id: exp.id, month: monthKey(exp.date) } })}
                    />
                  </View>
                );
              })}
            </ResultSection>
          ) : null}

          {res.bills.length > 0 ? (
            <ResultSection title="Bills" count={res.bills.length}>
              {res.bills.map((bill, i) => (
                <View key={bill.id}>
                  {i > 0 ? <Divider inset={68} /> : null}
                  <ListRow
                    icon="calendar"
                    iconColor={bill.isPaid ? t.colors.success : t.colors.warning}
                    title={bill.name}
                    subtitle={bill.isPaid ? 'Paid' : `Due ${formatDayMonth(bill.dueDate, today)}`}
                    value={formatMoney(bill.amount)}
                    onPress={() => router.push({ pathname: '/bill-editor', params: { id: bill.id } })}
                  />
                </View>
              ))}
            </ResultSection>
          ) : null}

          {res.groceryLists.length > 0 ? (
            <ResultSection title="Grocery lists" count={res.groceryLists.length}>
              {res.groceryLists.map((list, i) => (
                <View key={list.id}>
                  {i > 0 ? <Divider inset={68} /> : null}
                  <ListRow
                    icon="shopping-cart"
                    iconColor={t.colors.primary}
                    title={list.name}
                    subtitle={`${list.pendingItems} to buy · ${list.totalItems} total`}
                    onPress={() => router.push({ pathname: '/grocery/[id]', params: { id: list.id } })}
                  />
                </View>
              ))}
            </ResultSection>
          ) : null}

          {res.notes.length > 0 ? (
            <ResultSection title="Notes" count={res.notes.length}>
              {res.notes.map((note, i) => (
                <View key={note.id}>
                  {i > 0 ? <Divider inset={68} /> : null}
                  <ListRow
                    icon="file-text"
                    iconColor={t.colors.accent}
                    title={note.title || 'Untitled note'}
                    subtitle={note.body || `${note.checklist.length} checklist items`}
                    onPress={() => router.push({ pathname: '/note-editor', params: { id: note.id } })}
                  />
                </View>
              ))}
            </ResultSection>
          ) : null}

          {res.habits.length > 0 ? (
            <ResultSection title="Habits" count={res.habits.length}>
              {res.habits.map((h, i) => (
                <View key={h.id}>
                  {i > 0 ? <Divider inset={68} /> : null}
                  <ListRow
                    icon={(h.icon as IconName) || 'activity'}
                    iconColor={h.color}
                    title={h.name}
                    subtitle={`Goal: ${h.targetPerWeek} days / week`}
                    onPress={() => router.push('/habits' as never)}
                  />
                </View>
              ))}
            </ResultSection>
          ) : null}

          {res.goals.length > 0 ? (
            <ResultSection title="Savings goals" count={res.goals.length}>
              {res.goals.map((g, i) => (
                <View key={g.id}>
                  {i > 0 ? <Divider inset={68} /> : null}
                  <ListRow
                    icon={(g.icon as IconName) || 'target'}
                    iconColor={g.color}
                    title={g.name}
                    subtitle={`${formatMoney(g.savedAmount)} of ${formatMoney(g.targetAmount)}`}
                    trailing={g.completed ? <Pill label="Reached" tone="success" /> : undefined}
                    onPress={() => router.push('/goals' as never)}
                  />
                </View>
              ))}
            </ResultSection>
          ) : null}

          {res.ious.length > 0 ? (
            <ResultSection title="Lend & borrow" count={res.ious.length}>
              {res.ious.map((iou, i) => (
                <View key={iou.id}>
                  {i > 0 ? <Divider inset={68} /> : null}
                  <ListRow
                    icon={iou.direction === 'lent' ? 'arrow-up-right' : 'arrow-down-left'}
                    iconColor={iou.direction === 'lent' ? t.colors.primary : t.colors.warning}
                    title={iou.personName}
                    subtitle={`${iou.direction === 'lent' ? 'Lent' : 'Borrowed'}${iou.note ? ` · ${iou.note}` : ''}`}
                    value={formatMoney(iou.settled ? iou.amount : Math.max(0, iou.amount - iou.paidAmount))}
                    onPress={() => router.push('/ious' as never)}
                  />
                </View>
              ))}
            </ResultSection>
          ) : null}

          {res.importantDates.length > 0 ? (
            <ResultSection title="Important dates" count={res.importantDates.length}>
              {res.importantDates.map((ev, i) => (
                <View key={ev.id}>
                  {i > 0 ? <Divider inset={68} /> : null}
                  <ListRow
                    icon="gift"
                    iconColor={t.colors.accent}
                    title={ev.title}
                    subtitle={`${formatDayMonth(ev.date, today)}${ev.repeatsYearly ? ' · Yearly' : ''}`}
                    onPress={() => router.push('/calendar' as never)}
                  />
                </View>
              ))}
            </ResultSection>
          ) : null}
        </View>
      ) : null}
    </Screen>
  );
}

function ResultSection({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text variant="overline" tone="textSecondary">
          {title}
        </Text>
        <Text variant="caption" tone="textTertiary">
          {count}
        </Text>
      </View>
      <Card padded={false}>{children}</Card>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  searchWrap: { marginTop: t.space.xs, marginBottom: t.space.lg },
  results: { gap: t.space.xl },
  section: { gap: t.space.sm },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: t.space.xs },
}));
