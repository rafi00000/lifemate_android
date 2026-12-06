import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { EmptyState } from '@/components/feedback/states';
import { StackHeader } from '@/components/layout/headers';
import { Screen } from '@/components/layout/screen';
import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { Divider, IconBadge, Pill } from '@/components/ui/misc';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { useAllCategories } from '@/features/categories/api';
import { useGlobalSearch } from '@/features/insights/api';
import { useToday } from '@/hooks/use-today';
import { makeStyles, useTheme } from '@/theme';
import { formatDayMonth, monthKey } from '@/utils/date';
import { formatMoney } from '@/utils/money';

export default function GlobalSearchScreen() {
  const t = useTheme();
  const styles = useStyles();
  const today = useToday();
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
    <Screen header={<StackHeader title="Search everything" />}>
      <View style={styles.searchWrap}>
        <TextField
          value={query}
          onChangeText={setQuery}
          placeholder="Tasks, expenses, bills, groceries, notes, goals…"
          icon="search"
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
          message="Find anything across tasks, expenses, bills, grocery lists, notes, habits, savings goals, and IOUs."
        />
      ) : res && totalCount === 0 ? (
        <EmptyState
          compact
          icon="search"
          title={`No matches for “${clean}”`}
          message="Try a shorter keyword, person’s name, category, or item name."
        />
      ) : res ? (
        <View style={styles.results}>
          {res.tasks.length > 0 ? (
            <ResultSection title="Tasks" count={res.tasks.length}>
              {res.tasks.map((task, i) => (
                <ResultRow
                  key={task.id}
                  divider={i > 0}
                  icon={task.completed ? 'check-circle' : 'circle'}
                  color={task.completed ? t.colors.success : t.colors.primary}
                  title={task.title}
                  subtitle={task.dueDate ? `Due ${formatDayMonth(task.dueDate, today)}` : task.notes || undefined}
                  trailing={task.completed ? <Pill label="Done" tone="success" /> : undefined}
                  onPress={() => router.push({ pathname: '/task-editor', params: { id: task.id } })}
                />
              ))}
            </ResultSection>
          ) : null}

          {res.expenses.length > 0 ? (
            <ResultSection title="Expenses" count={res.expenses.length}>
              {res.expenses.map((exp, i) => {
                const meta = getMeta(exp.category);
                return (
                  <ResultRow
                    key={exp.id}
                    divider={i > 0}
                    icon={meta.icon}
                    color={meta.color}
                    title={exp.note || meta.label}
                    subtitle={`${meta.label} · ${formatDayMonth(exp.date, today)}`}
                    amount={formatMoney(exp.amount)}
                    onPress={() => router.push({ pathname: '/expense-editor', params: { id: exp.id, month: monthKey(exp.date) } })}
                  />
                );
              })}
            </ResultSection>
          ) : null}

          {res.bills.length > 0 ? (
            <ResultSection title="Bills" count={res.bills.length}>
              {res.bills.map((bill, i) => (
                <ResultRow
                  key={bill.id}
                  divider={i > 0}
                  icon="calendar"
                  color={bill.isPaid ? t.colors.success : t.colors.warning}
                  title={bill.name}
                  subtitle={bill.isPaid ? 'Paid' : `Due ${formatDayMonth(bill.dueDate, today)}`}
                  amount={formatMoney(bill.amount)}
                  onPress={() => router.push({ pathname: '/bill-editor', params: { id: bill.id } })}
                />
              ))}
            </ResultSection>
          ) : null}

          {res.groceryLists.length > 0 ? (
            <ResultSection title="Grocery lists" count={res.groceryLists.length}>
              {res.groceryLists.map((list, i) => (
                <ResultRow
                  key={list.id}
                  divider={i > 0}
                  icon="shopping-cart"
                  color={t.colors.primary}
                  title={list.name}
                  subtitle={`${list.pendingItems} to buy · ${list.totalItems} total`}
                  onPress={() => router.push({ pathname: '/grocery/[id]', params: { id: list.id } })}
                />
              ))}
            </ResultSection>
          ) : null}

          {res.notes.length > 0 ? (
            <ResultSection title="Notes" count={res.notes.length}>
              {res.notes.map((note, i) => (
                <ResultRow
                  key={note.id}
                  divider={i > 0}
                  icon="file-text"
                  color={t.colors.accent}
                  title={note.title || 'Untitled note'}
                  subtitle={note.body || `${note.checklist.length} checklist items`}
                  onPress={() => router.push({ pathname: '/note-editor', params: { id: note.id } })}
                />
              ))}
            </ResultSection>
          ) : null}

          {res.habits.length > 0 ? (
            <ResultSection title="Habits" count={res.habits.length}>
              {res.habits.map((h, i) => (
                <ResultRow
                  key={h.id}
                  divider={i > 0}
                  icon={(h.icon as IconName) || 'activity'}
                  color={h.color}
                  title={h.name}
                  subtitle={`Goal: ${h.targetPerWeek} days / week`}
                  onPress={() => router.push('/habits' as never)}
                />
              ))}
            </ResultSection>
          ) : null}

          {res.goals.length > 0 ? (
            <ResultSection title="Savings goals" count={res.goals.length}>
              {res.goals.map((g, i) => (
                <ResultRow
                  key={g.id}
                  divider={i > 0}
                  icon={(g.icon as IconName) || 'target'}
                  color={g.color}
                  title={g.name}
                  subtitle={`${formatMoney(g.savedAmount)} of ${formatMoney(g.targetAmount)}`}
                  trailing={g.completed ? <Pill label="Reached" tone="success" /> : undefined}
                  onPress={() => router.push('/goals' as never)}
                />
              ))}
            </ResultSection>
          ) : null}

          {res.ious.length > 0 ? (
            <ResultSection title="Lend & borrow" count={res.ious.length}>
              {res.ious.map((iou, i) => (
                <ResultRow
                  key={iou.id}
                  divider={i > 0}
                  icon={iou.direction === 'lent' ? 'arrow-up-right' : 'arrow-down-left'}
                  color={iou.direction === 'lent' ? t.colors.primary : t.colors.warning}
                  title={iou.personName}
                  subtitle={`${iou.direction === 'lent' ? 'Lent' : 'Borrowed'}${iou.note ? ` · ${iou.note}` : ''}`}
                  amount={formatMoney(iou.settled ? iou.amount : Math.max(0, iou.amount - iou.paidAmount))}
                  onPress={() => router.push('/ious' as never)}
                />
              ))}
            </ResultSection>
          ) : null}

          {res.importantDates.length > 0 ? (
            <ResultSection title="Important dates" count={res.importantDates.length}>
              {res.importantDates.map((ev, i) => (
                <ResultRow
                  key={ev.id}
                  divider={i > 0}
                  icon="gift"
                  color={t.colors.accent}
                  title={ev.title}
                  subtitle={`${formatDayMonth(ev.date, today)}${ev.repeatsYearly ? ' · Yearly' : ''}`}
                  onPress={() => router.push('/calendar' as never)}
                />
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
      <Card padded={false}>
        <View style={styles.cardInner}>{children}</View>
      </Card>
    </View>
  );
}

function ResultRow({
  divider,
  icon,
  color,
  title,
  subtitle,
  amount,
  trailing,
  onPress,
}: {
  divider: boolean;
  icon: IconName;
  color: string;
  title: string;
  subtitle?: string;
  amount?: string;
  trailing?: ReactNode;
  onPress: () => void;
}) {
  const styles = useStyles();
  return (
    <View>
      {divider ? <Divider inset={52} /> : null}
      <Pressable style={styles.row} onPress={onPress} accessibilityRole="button" accessibilityLabel={title}>
        <IconBadge icon={icon} color={color} size={36} />
        <View style={styles.flex}>
          <Text variant="bodyMedium" numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text variant="caption" tone="textSecondary" numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {amount ? <Text variant="amountSmall">{amount}</Text> : null}
        {trailing}
        <Icon name="chevron-right" size={16} tone="textTertiary" />
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  searchWrap: { marginTop: t.space.xs, marginBottom: t.space.lg },
  results: { gap: t.space.xl },
  section: { gap: t.space.sm },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: t.space.xs },
  cardInner: { paddingHorizontal: t.space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, paddingVertical: t.space.md },
}));
