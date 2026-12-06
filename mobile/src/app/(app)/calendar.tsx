import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useConfirm } from '@/components/feedback/dialog';
import { SkeletonList } from '@/components/feedback/skeleton';
import { EmptyState, ErrorState } from '@/components/feedback/states';
import { useToast } from '@/components/feedback/toast';
import { StackHeader } from '@/components/layout/headers';
import { Screen } from '@/components/layout/screen';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChipGroup } from '@/components/ui/chip';
import { Calendar as DatePickerCalendar } from '@/components/ui/date-picker';
import { Fab } from '@/components/ui/fab';
import { Icon, type IconName } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { ListRow } from '@/components/ui/list-row';
import { Divider, Pill } from '@/components/ui/misc';
import { SwitchRow } from '@/components/ui/switch-row';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import {
  useCreateImportantDate,
  useDeleteImportantDate,
  useImportantDates,
  useMonthAgenda,
  useUpcomingCountdowns,
  useUpdateImportantDate,
} from '@/features/calendar/api';
import { FormError } from '@/features/forms/form-error';
import { useToday } from '@/hooks/use-today';
import { useI18n } from '@/i18n';
import { errorMessage } from '@/services/api/errors';
import { duration, enterCard, makeStyles, useTheme } from '@/theme';
import type { CalendarAgendaItem, ImportantDate, ImportantDateType } from '@/types/api';
import {
  formatDayMonth,
  formatLongDate,
  formatMonth,
  formatTime,
  monthGrid,
  monthKey,
  shiftMonth,
  WEEKDAYS_SHORT,
} from '@/utils/date';
import { haptics } from '@/utils/haptics';
import { formatMoney } from '@/utils/money';

const EVENT_TYPES: { value: ImportantDateType; label: string; icon: IconName; defaultYearly: boolean }[] = [
  { value: 'birthday', label: 'Birthday', icon: 'gift', defaultYearly: true },
  { value: 'anniversary', label: 'Anniversary', icon: 'heart', defaultYearly: true },
  { value: 'exam', label: 'Exam / Deadline', icon: 'book-open', defaultYearly: false },
  { value: 'renewal', label: 'Renewal / Warranty', icon: 'shield', defaultYearly: false },
  { value: 'event', label: 'Event', icon: 'star', defaultYearly: false },
];

const WEEKDAY_ORDER = [6, 0, 1, 2, 3, 4, 5]; // Saturday -> Friday (Bangladesh week)

export function countdownLabel(daysUntil: number): { label: string; tone: 'success' | 'warning' | 'primary' | 'neutral' } {
  if (daysUntil === 0) return { label: 'Today!', tone: 'success' };
  if (daysUntil === 1) return { label: 'Tomorrow', tone: 'warning' };
  if (daysUntil > 1 && daysUntil <= 14) return { label: `In ${daysUntil} days`, tone: 'primary' };
  if (daysUntil > 14) return { label: `In ${daysUntil} days`, tone: 'neutral' };
  return { label: `${-daysUntil}d ago`, tone: 'neutral' };
}

export default function CalendarScreen() {
  const t = useTheme();
  const styles = useStyles();
  const today = useToday();
  const { tr } = useI18n();
  const currentMonth = monthKey(today);

  const [month, setMonth] = useState(currentMonth);
  const [selectedDate, setSelectedDate] = useState(today);
  const [editing, setEditing] = useState<ImportantDate | 'new' | null>(null);

  const agenda = useMonthAgenda(month);
  const countdowns = useUpcomingCountdowns(today);
  const allEvents = useImportantDates();

  const days = useMemo(() => monthGrid(month, 6), [month]);
  const itemsByDate = useMemo(() => agenda.data?.itemsByDate ?? {}, [agenda.data]);
  const selectedItems = itemsByDate[selectedDate] ?? [];
  const countdownList = countdowns.data ?? [];

  const openAgendaItem = (item: CalendarAgendaItem) => {
    switch (item.kind) {
      case 'task':
        router.push({ pathname: '/task-editor', params: { id: item.targetId } });
        break;
      case 'bill':
        router.push({ pathname: '/bill-editor', params: { id: item.targetId } });
        break;
      case 'iou':
        router.push('/ious' as never);
        break;
      case 'goal':
        router.push('/goals' as never);
        break;
      case 'event': {
        const found = (allEvents.data ?? countdownList).find((c) => c.id === item.targetId);
        if (found) setEditing(found);
        break;
      }
    }
  };

  const jumpToday = () => {
    setMonth(currentMonth);
    setSelectedDate(today);
  };

  return (
    <>
      <Screen
        withFab
        header={
          <StackHeader
            title={tr('titleCalendar')}
            right={
              month !== currentMonth || selectedDate !== today ? (
                <Button label={tr('segToday')} size="sm" variant="ghost" onPress={jumpToday} />
              ) : undefined
            }
          />
        }
        onRefresh={() => Promise.all([agenda.refetch(), countdowns.refetch(), allEvents.refetch()])}>
        <Animated.View entering={enterCard(0)}>
          <Card style={styles.calCard}>
            <View style={styles.monthRow}>
              <IconButton icon="chevron-left" label="Previous month" size={38} onPress={() => setMonth(shiftMonth(month, -1))} />
              <Text variant="headline" style={styles.monthLabel} accessibilityLiveRegion="polite">
                {formatMonth(month)}
              </Text>
              <IconButton icon="chevron-right" label="Next month" size={38} onPress={() => setMonth(shiftMonth(month, 1))} />
            </View>

            <View style={styles.weekRow}>
              {WEEKDAY_ORDER.map((d) => (
                <Text key={d} variant="label" tone="textTertiary" style={styles.weekday}>
                  {WEEKDAYS_SHORT[d]!.slice(0, 2)}
                </Text>
              ))}
            </View>

            <Animated.View key={month} entering={FadeIn.duration(duration.fast)} style={styles.grid}>
              {days.map((date) => {
                const inMonth = date.startsWith(month);
                const selected = date === selectedDate;
                const isToday = date === today;
                const dayItems = itemsByDate[date] ?? [];
                const hasTask = dayItems.some((i) => i.kind === 'task');
                const hasMoney = dayItems.some((i) => i.kind === 'bill' || i.kind === 'iou');
                const hasEvent = dayItems.some((i) => i.kind === 'event' || i.kind === 'goal');
                return (
                  <Pressable
                    key={date}
                    onPress={() => {
                      haptics.selection();
                      setSelectedDate(date);
                      if (!inMonth) setMonth(monthKey(date));
                    }}
                    style={({ pressed }) => [styles.cell, pressed && { opacity: 0.72 }]}
                    accessibilityRole="button"
                    accessibilityLabel={`${formatLongDate(date)}${dayItems.length ? `, ${dayItems.length} items` : ''}`}
                    accessibilityState={{ selected }}>
                    <View style={[styles.day, selected && { backgroundColor: t.colors.primary }, !selected && isToday && styles.todayRing]}>
                      <Text
                        variant="callout"
                        color={selected ? t.colors.onPrimary : undefined}
                        tone={!inMonth ? 'textTertiary' : isToday ? 'primaryStrong' : 'text'}
                        style={!inMonth ? styles.faded : undefined}>
                        {Number(date.slice(8))}
                      </Text>
                    </View>
                    <View style={styles.dots}>
                      {hasTask ? <View style={[styles.dot, { backgroundColor: t.colors.primary }]} /> : null}
                      {hasMoney ? <View style={[styles.dot, { backgroundColor: t.colors.warning }]} /> : null}
                      {hasEvent ? <View style={[styles.dot, { backgroundColor: t.colors.accent }]} /> : null}
                    </View>
                  </Pressable>
                );
              })}
            </Animated.View>

            <View style={styles.legend}>
              <LegendDot color={t.colors.primary} label="Tasks" />
              <LegendDot color={t.colors.warning} label="Bills & IOUs" />
              <LegendDot color={t.colors.accent} label="Events & Goals" />
            </View>
          </Card>
        </Animated.View>

        <Animated.View entering={enterCard(1)} style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text variant="overline" tone="textSecondary">
              {formatLongDate(selectedDate)}
            </Text>
            <Text variant="caption" tone="textTertiary">
              {selectedItems.length} {selectedItems.length === 1 ? 'item' : 'items'}
            </Text>
          </View>
          <Card padded={false}>
            {agenda.isPending && !agenda.data ? (
              <View style={styles.skeletonPad}>
                <SkeletonList count={2} />
              </View>
            ) : agenda.isError && !agenda.data ? (
              <ErrorState compact message={errorMessage(agenda.error)} onRetry={() => void agenda.refetch()} />
            ) : selectedItems.length === 0 ? (
              <View style={styles.emptyDay}>
                <Icon name="sun" size={18} tone="textTertiary" />
                <Text variant="callout" tone="textSecondary" style={styles.flex}>
                  Nothing scheduled on this day.
                </Text>
              </View>
            ) : (
              selectedItems.map((item, i) => {
                const visual = agendaVisual(item, t.colors);
                const sub = [visual.label, item.kind === 'task' && item.subtitle ? formatTime(item.subtitle) : null, item.done ? 'Done' : null]
                  .filter(Boolean)
                  .join(' · ');
                return (
                  <View key={item.id}>
                    {i > 0 ? <Divider inset={68} /> : null}
                    <ListRow
                      icon={visual.icon}
                      iconColor={visual.color}
                      title={item.title}
                      subtitle={sub}
                      value={item.amount ? formatMoney(item.amount) : undefined}
                      muted={item.done}
                      onPress={() => openAgendaItem(item)}
                    />
                  </View>
                );
              })
            )}
          </Card>
        </Animated.View>

        <Animated.View entering={enterCard(2)} style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text variant="overline" tone="textSecondary">
              Important dates & countdowns
            </Text>
            <Text variant="caption" tone="textTertiary">
              {countdownList.length}
            </Text>
          </View>
          {countdowns.isPending && !countdowns.data ? (
            <Card>
              <SkeletonList count={2} />
            </Card>
          ) : countdowns.isError && !countdowns.data ? (
            <ErrorState compact message={errorMessage(countdowns.error)} onRetry={() => void countdowns.refetch()} />
          ) : countdownList.length === 0 ? (
            <Card>
              <EmptyState
                compact
                icon="gift"
                title="Track birthdays, exams & renewals"
                message="Never miss a birthday, anniversary, passport renewal, or exam countdown — completely offline."
                actionLabel="Add important date"
                onAction={() => setEditing('new')}
              />
            </Card>
          ) : (
            <Card padded={false}>
              {countdownList.map((ev, i) => {
                const meta = EVENT_TYPES.find((et) => et.value === ev.type) ?? EVENT_TYPES[4]!;
                const badge = countdownLabel(ev.daysUntil);
                return (
                  <View key={ev.id}>
                    {i > 0 ? <Divider inset={68} /> : null}
                    <ListRow
                      icon={meta.icon}
                      iconColor={t.colors.accent}
                      title={ev.title}
                      subtitle={`${formatDayMonth(ev.nextDate, today)}${ev.repeatsYearly ? ' · Yearly' : ''}`}
                      trailing={<Pill label={badge.label} tone={badge.tone} />}
                      chevron={false}
                      onPress={() => setEditing(ev)}
                    />
                  </View>
                );
              })}
            </Card>
          )}
        </Animated.View>
      </Screen>

      <Fab label="Add date" onPress={() => setEditing('new')} />

      <BottomSheet
        visible={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'New important date' : 'Edit important date'}>
        {editing !== null ? (
          <ImportantDateForm
            key={editing === 'new' ? 'new' : editing.id}
            existing={editing === 'new' ? undefined : editing}
            defaultDate={selectedDate}
            onClose={() => setEditing(null)}
          />
        ) : null}
      </BottomSheet>
    </>
  );
}

function agendaVisual(
  item: CalendarAgendaItem,
  colors: ReturnType<typeof useTheme>['colors'],
): { icon: IconName; color: string; label: string } {
  switch (item.kind) {
    case 'task':
      return { icon: item.done ? 'check-circle' : 'circle', color: item.done ? colors.success : colors.primary, label: 'Task' };
    case 'bill':
      return { icon: 'calendar', color: item.done ? colors.success : colors.warning, label: 'Bill' };
    case 'iou':
      return { icon: 'users', color: colors.warning, label: 'Lend & Borrow' };
    case 'goal':
      return { icon: 'target', color: item.color ?? colors.accent, label: 'Savings Goal target' };
    case 'event': {
      const et = EVENT_TYPES.find((e) => e.value === item.subtitle);
      return { icon: et?.icon ?? 'star', color: colors.accent, label: et?.label ?? 'Event' };
    }
  }
}

function LegendDot({ color, label }: { color: string; label: string }) {
  const styles = useStyles();
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text variant="caption" tone="textSecondary">
        {label}
      </Text>
    </View>
  );
}

function ImportantDateForm({
  existing,
  defaultDate,
  onClose,
}: {
  existing?: ImportantDate;
  defaultDate: string;
  onClose: () => void;
}) {
  const styles = useStyles();
  const toast = useToast();
  const confirm = useConfirm();
  const create = useCreateImportantDate();
  const update = useUpdateImportantDate();
  const remove = useDeleteImportantDate();

  const [title, setTitle] = useState(existing?.title ?? '');
  const [type, setType] = useState<ImportantDateType>(existing?.type ?? 'birthday');
  const [date, setDate] = useState(existing?.date ?? defaultDate);
  const [showCalendar, setShowCalendar] = useState(false);
  const [repeatsYearly, setRepeatsYearly] = useState(existing?.repeatsYearly ?? true);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [error, setError] = useState<string>();

  const submit = () => {
    const clean = title.trim();
    if (!clean) return setError('Enter a title (e.g. Ammu’s Birthday)');
    setError(undefined);
    if (existing) {
      update.mutate(
        { id: existing.id, patch: { title: clean, type, date, repeatsYearly, notes } },
        {
          onSuccess: () => {
            toast.success('Date updated');
            onClose();
          },
          onError: (err) => setError(errorMessage(err)),
        },
      );
    } else {
      create.mutate(
        { title: clean, type, date, repeatsYearly, notes },
        {
          onSuccess: () => {
            haptics.success();
            toast.success(`Added “${clean}”`);
            onClose();
          },
          onError: (err) => setError(errorMessage(err)),
        },
      );
    }
  };

  const destroy = async () => {
    if (!existing) return;
    const ok = await confirm({
      title: `Delete “${existing.title}”?`,
      message: 'This countdown will be removed from your calendar.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    remove.mutate(existing.id, {
      onSuccess: () => {
        toast.success('Date deleted');
        onClose();
      },
      onError: (err) => toast.error(errorMessage(err)),
    });
  };

  return (
    <View style={styles.sheet}>
      <FormError message={error} />
      <TextField
        label="Title"
        value={title}
        onChangeText={(v) => {
          setTitle(v);
          if (error) setError(undefined);
        }}
        placeholder="e.g. Mom’s Birthday, Passport renewal, Final exam"
        maxLength={80}
        autoFocus={!existing}
      />
      <ChipGroup<ImportantDateType>
        scroll
        accessibilityLabel="Event type"
        value={type}
        onChange={(next) => {
          setType(next);
          if (!existing) {
            const def = EVENT_TYPES.find((e) => e.value === next);
            if (def) setRepeatsYearly(def.defaultYearly);
          }
        }}
        options={EVENT_TYPES.map((e) => ({ value: e.value, label: e.label, icon: e.icon }))}
      />
      <View style={styles.pickerBlock}>
        <Text variant="label" tone="textSecondary">
          Date
        </Text>
        <Button
          label={showCalendar ? `Hide calendar · ${formatLongDate(date)}` : formatLongDate(date)}
          icon="calendar"
          variant="secondary"
          onPress={() => setShowCalendar((s) => !s)}
        />
        {showCalendar ? (
          <DatePickerCalendar
            value={date}
            onChange={(d) => {
              setDate(d);
              setShowCalendar(false);
            }}
          />
        ) : null}
      </View>
      <SwitchRow
        label="Repeats every year"
        description="Great for birthdays and anniversaries"
        value={repeatsYearly}
        onValueChange={setRepeatsYearly}
      />
      <TextField label="Notes (optional)" value={notes} onChangeText={setNotes} placeholder="Gift idea, renewal link, location" maxLength={300} />
      <Button label={existing ? 'Save changes' : 'Save date'} size="lg" fullWidth loading={create.isPending || update.isPending} onPress={submit} />
      {existing ? <Button label="Delete date" variant="dangerGhost" icon="trash-2" fullWidth onPress={() => void destroy()} /> : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  calCard: { marginTop: t.space.xs, padding: t.space.md },
  monthRow: { flexDirection: 'row', alignItems: 'center', marginBottom: t.space.sm },
  monthLabel: { flex: 1, textAlign: 'center' },
  weekRow: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', paddingVertical: t.space.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, alignItems: 'center', justifyContent: 'center', paddingVertical: t.space.xs },
  day: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  todayRing: { borderWidth: 1.5, borderColor: t.colors.primary },
  faded: { opacity: 0.4 },
  dots: { flexDirection: 'row', gap: t.space.xxs + 1, height: 6, alignItems: 'center', marginTop: t.space.xxs },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: t.space.lg,
    marginTop: t.space.md,
    paddingTop: t.space.sm,
    borderTopWidth: 1,
    borderTopColor: t.colors.border,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs2 },
  section: { marginTop: t.space.xl, gap: t.space.sm },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: t.space.xs },
  skeletonPad: { padding: t.space.lg },
  emptyDay: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, padding: t.space.lg },
  sheet: { gap: t.space.lg, paddingBottom: t.space.xs },
  pickerBlock: { gap: t.space.sm },
}));
