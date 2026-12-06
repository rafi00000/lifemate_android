import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, SectionList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SkeletonList } from '@/components/feedback/skeleton';
import { EmptyState, ErrorState } from '@/components/feedback/states';
import { StackHeader } from '@/components/layout/headers';
import { ChipGroup } from '@/components/ui/chip';
import { IconButton } from '@/components/ui/icon-button';
import { Divider } from '@/components/ui/misc';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { useAllCategories } from '@/features/categories/api';
import { AddExpenseSheet } from '@/features/money/add-expense-sheet';
import { useMonthExpenses } from '@/features/money/api';
import { ExpenseRow } from '@/features/money/expense-row';
import { groupByDay } from '@/features/money/group-by-day';
import { MonthSwitcher } from '@/features/money/month-switcher';
import { useToday } from '@/hooks/use-today';
import { errorMessage } from '@/services/api/errors';
import { makeStyles, useTheme } from '@/theme';
import type { Expense, ExpenseCategory } from '@/types/api';
import { daysInMonth, formatMonth, formatShortDate, monthKey, parseParts } from '@/utils/date';
import { formatMoney } from '@/utils/money';

type CatFilter = 'all' | ExpenseCategory;

/** Full searchable, category-filterable monthly expense history. */
export default function ExpensesScreen() {
  const t = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const currentMonth = monthKey(today);
  const { month: initialMonth } = useLocalSearchParams<{ month?: string }>();
  const [month, setMonth] = useState(initialMonth ?? currentMonth);
  const [category, setCategory] = useState<CatFilter>('all');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const { options: categoryOptions } = useAllCategories();

  const filters = useMemo(
    () => ({
      category: category === 'all' ? undefined : category,
      search: search.trim() || undefined,
    }),
    [category, search],
  );
  const q = useMonthExpenses(month, filters);

  const allItems = useMemo(() => q.data?.pages.flatMap((p) => p.data) ?? [], [q.data]);
  const sections = useMemo(() => groupByDay(allItems).map((g) => ({ ...g, data: g.items })), [allItems]);
  const filteredTotal = useMemo(() => allItems.reduce((sum, e) => sum + e.amount, 0), [allItems]);

  const openExpense = useCallback(
    (e: Expense) => router.push({ pathname: '/expense-editor', params: { id: e.id, month } }),
    [month],
  );

  const defaultExpenseDate = useMemo(() => {
    if (month === currentMonth) return today;
    const { y, m } = parseParts(`${month}-01`);
    return `${month}-${String(daysInMonth(y, m)).padStart(2, '0')}`;
  }, [month, currentMonth, today]);

  const filterChips = useMemo(
    () => [{ value: 'all' as const, label: 'All' }, ...categoryOptions],
    [categoryOptions],
  );

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StackHeader
        title="Expenses"
        right={<IconButton icon="plus" label="Add expense" onPress={() => setAdding(true)} />}
      />
      <View style={styles.controls}>
        <MonthSwitcher month={month} onChange={setMonth} maxMonth={currentMonth} />
        <TextField
          value={search}
          onChangeText={setSearch}
          placeholder="Search expense notes…"
          icon="search"
          clearable
          returnKeyType="search"
          accessibilityLabel="Search expenses"
        />
        <ChipGroup<CatFilter>
          scroll
          accessibilityLabel="Filter by category"
          value={category}
          onChange={setCategory}
          options={filterChips}
        />
        {allItems.length > 0 ? (
          <View style={styles.totalBar}>
            <Text variant="label" tone="textSecondary">
              {allItems.length}{q.hasNextPage ? '+' : ''} item{allItems.length === 1 ? '' : 's'} shown
            </Text>
            <Text variant="amountSmall">{formatMoney(filteredTotal)}</Text>
          </View>
        ) : null}
      </View>

      {q.isPending ? (
        <View style={styles.pad}>
          <SkeletonList count={6} />
        </View>
      ) : q.isError && !q.data ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(e) => e.id}
          contentContainerStyle={[styles.pad, { paddingBottom: insets.bottom + 24 }]}
          stickySectionHeadersEnabled={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage();
          }}
          refreshing={q.isRefetching && !q.isFetchingNextPage}
          onRefresh={() => void q.refetch()}
          renderSectionHeader={({ section }) => (
            <View style={styles.header}>
              <Text variant="overline" tone="textSecondary">
                {formatShortDate(section.date)}
              </Text>
              <Text variant="amountSmall" tone="textSecondary">
                {formatMoney(section.total)}
              </Text>
            </View>
          )}
          renderItem={({ item, index, section }) => {
            const isFirst = index === 0;
            const isLast = index === section.data.length - 1;
            return (
              <View style={[styles.item, isFirst && styles.itemFirst, isLast && styles.itemLast]}>
                {!isFirst ? <Divider inset={52} /> : null}
                <ExpenseRow expense={item} onPress={openExpense} />
              </View>
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon={search || category !== 'all' ? 'search' : 'credit-card'}
              title={search || category !== 'all' ? 'No matching expenses' : `No expenses in ${formatMonth(month)}`}
              message={search || category !== 'all' ? 'Try clearing your search or category filter.' : 'Tap + above to log an expense for this month.'}
              actionLabel={search || category !== 'all' ? 'Clear filters' : 'Add expense'}
              actionIcon={search || category !== 'all' ? 'x' : 'plus'}
              onAction={
                search || category !== 'all'
                  ? () => {
                      setSearch('');
                      setCategory('all');
                    }
                  : () => setAdding(true)
              }
            />
          }
          ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator color={t.colors.primary} style={styles.footer} /> : null}
        />
      )}
      <AddExpenseSheet visible={adding} onClose={() => setAdding(false)} defaultDate={defaultExpenseDate} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  controls: { paddingHorizontal: t.gutter, gap: t.space.sm, paddingBottom: t.space.sm },
  totalBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: t.space.xs, paddingTop: t.space.xs },
  pad: { paddingHorizontal: t.gutter },
  header: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: t.space.lg, paddingBottom: t.space.xs, paddingHorizontal: t.space.xs },
  item: { backgroundColor: t.colors.surface, paddingHorizontal: t.space.lg },
  itemFirst: { borderTopLeftRadius: t.radius.lg, borderTopRightRadius: t.radius.lg },
  itemLast: { borderBottomLeftRadius: t.radius.lg, borderBottomRightRadius: t.radius.lg },
  footer: { paddingVertical: t.space.xl },
}));
