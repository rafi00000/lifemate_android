import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useConfirm } from '@/components/feedback/dialog';
import { SkeletonList } from '@/components/feedback/skeleton';
import { EmptyState, ErrorState } from '@/components/feedback/states';
import { useToast } from '@/components/feedback/toast';
import { StackHeader } from '@/components/layout/headers';
import { Screen } from '@/components/layout/screen';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { ChipGroup } from '@/components/ui/chip';
import { Fab } from '@/components/ui/fab';
import { Icon, type IconName } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { IconBadge, Pill } from '@/components/ui/misc';
import { ColorSwatchPicker, IconPicker } from '@/components/ui/pickers';
import { ProgressRing } from '@/components/ui/progress';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { CUSTOM_CATEGORY_COLORS } from '@/constants/categories';
import { useCreateHabit, useDeleteHabit, useHabits, useToggleHabit, useUpdateHabit } from '@/features/habits/api';
import { HabitHeatmap, HabitWeekStrip } from '@/features/habits/habit-heatmap';
import { useToday } from '@/hooks/use-today';
import { useI18n } from '@/i18n';
import { errorMessage } from '@/services/api/errors';
import { enterCard, makeStyles, useTheme } from '@/theme';
import type { HabitWithStats } from '@/types/api';
import { haptics } from '@/utils/haptics';

const HABIT_ICONS: IconName[] = [
  'droplet',
  'activity',
  'book-open',
  'sun',
  'moon',
  'heart',
  'coffee',
  'award',
  'feather',
  'music',
  'compass',
  'check-circle',
];

const STARTER_PRESETS: { name: string; icon: IconName; color: string; target: number }[] = [
  { name: 'Drink 8 glasses of water', icon: 'droplet', color: '#4C6F99', target: 7 },
  { name: 'Walk or exercise 30 min', icon: 'activity', color: '#3F7F69', target: 5 },
  { name: 'Read 15 minutes', icon: 'book-open', color: '#6E5FA1', target: 7 },
];

export default function HabitsScreen() {
  const t = useTheme();
  const styles = useStyles();
  const today = useToday();
  const { tr } = useI18n();
  const habits = useHabits(today);
  const toggle = useToggleHabit();
  const create = useCreateHabit();
  const toast = useToast();
  const [editing, setEditing] = useState<HabitWithStats | 'new' | null>(null);
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});

  const list = useMemo(() => habits.data ?? [], [habits.data]);
  const doneToday = list.filter((h) => h.completedToday).length;
  const bestStreak = list.reduce((m, h) => Math.max(m, h.currentStreak), 0);

  const handleToggle = (habitId: string, date: string) => {
    haptics.selection();
    toggle.mutate({ habitId, date }, { onError: (err) => toast.error(errorMessage(err)) });
  };

  const addStarter = (preset: (typeof STARTER_PRESETS)[number]) => {
    if (create.isPending) return;
    create.mutate(
      { name: preset.name, icon: preset.icon, color: preset.color, targetPerWeek: preset.target },
      { onSuccess: () => toast.success(`Added “${preset.name}”`), onError: (err) => toast.error(errorMessage(err)) },
    );
  };

  return (
    <>
      <Screen withFab header={<StackHeader title={tr('titleHabits')} />} onRefresh={() => habits.refetch()}>
        {list.length > 0 ? (
          <Animated.View entering={enterCard(0)}>
            <Card tone="tinted" style={styles.hero}>
              <ProgressRing
                value={list.length > 0 ? doneToday / list.length : 0}
                size={76}
                stroke={8}
                color={t.colors.primary}
                trackColor={t.colors.surface}>
                <Text variant="cardTitle" tone="primaryStrong">
                  {doneToday}/{list.length}
                </Text>
              </ProgressRing>
              <View style={styles.flex}>
                <Text variant="headline" tone="primaryStrong">
                  {doneToday === list.length ? 'All habits done today' : `${list.length - doneToday} left for today`}
                </Text>
                <Text variant="callout" tone="textSecondary">
                  {bestStreak > 0
                    ? `Longest active streak: ${bestStreak} day${bestStreak === 1 ? '' : 's'}`
                    : 'Tap a circle to start your streak.'}
                </Text>
              </View>
            </Card>
          </Animated.View>
        ) : null}

        <View style={styles.content}>
          {habits.isPending ? (
            <Card>
              <SkeletonList count={3} />
            </Card>
          ) : habits.isError && !habits.data ? (
            <ErrorState message={errorMessage(habits.error)} onRetry={() => void habits.refetch()} />
          ) : list.length === 0 ? (
            <>
              <EmptyState
                icon="activity"
                title="Build calm daily habits"
                message="Track simple routines with streaks and a 28-day consistency map—completely offline."
                actionLabel="Create a habit"
                onAction={() => setEditing('new')}
              />
              <View style={styles.starters}>
                <Text variant="overline" tone="textSecondary" style={styles.starterLabel}>
                  Quick ideas
                </Text>
                <View style={styles.starterChips}>
                  {STARTER_PRESETS.map((p) => (
                    <Button
                      key={p.name}
                      label={`+ ${p.name}`}
                      variant="secondary"
                      disabled={create.isPending}
                      onPress={() => addStarter(p)}
                    />
                  ))}
                </View>
              </View>
            </>
          ) : (
            <View style={styles.stack}>
              {list.map((h, i) => {
                const showMap = Boolean(expandedMap[h.id]);
                return (
                  <Animated.View key={h.id} entering={enterCard(i + 1)}>
                    <Card>
                      <View style={styles.cardTop}>
                        <Checkbox
                          checked={h.completedToday}
                          onToggle={() => handleToggle(h.id, today)}
                          ringColor={h.color}
                          label={`Check in ${h.name}`}
                        />
                        <View style={styles.flex}>
                          <Text variant="cardTitle" numberOfLines={1}>
                            {h.name}
                          </Text>
                          <Text variant="caption" tone="textSecondary">
                            {h.weekCount}/{h.targetPerWeek} this week · Best {h.longestStreak}d
                          </Text>
                        </View>
                        {h.currentStreak > 0 ? (
                          <Pill label={`${h.currentStreak}d`} tone={h.currentStreak >= 3 ? 'success' : 'primary'} icon="zap" />
                        ) : null}
                        <IconButton icon="edit-2" label={`Edit ${h.name}`} size={36} onPress={() => setEditing(h)} />
                      </View>

                      <HabitWeekStrip
                        today={today}
                        completedDates={h.recentDates}
                        color={h.color}
                        onToggleDate={(date) => handleToggle(h.id, date)}
                      />

                      <View style={styles.heatmapWrap}>
                        <Pressable
                          onPress={() => setExpandedMap((prev) => ({ ...prev, [h.id]: !prev[h.id] }))}
                          style={({ pressed }) => [styles.mapToggle, pressed && { opacity: 0.7 }]}
                          accessibilityRole="button"
                          accessibilityState={{ expanded: showMap }}
                          accessibilityLabel={`${showMap ? 'Hide' : 'Show'} 28-day map for ${h.name}`}>
                          <Text variant="label" tone="textSecondary">
                            Last 28 days
                          </Text>
                          <Icon name={showMap ? 'chevron-up' : 'chevron-down'} size={15} tone="textTertiary" />
                        </Pressable>
                        {showMap ? (
                          <View style={styles.mapBody}>
                            <HabitHeatmap
                              today={today}
                              completedDates={h.recentDates}
                              color={h.color}
                              onToggleDate={(date) => handleToggle(h.id, date)}
                            />
                          </View>
                        ) : null}
                      </View>
                    </Card>
                  </Animated.View>
                );
              })}
            </View>
          )}
        </View>
      </Screen>

      <Fab label="New habit" onPress={() => setEditing('new')} />
      <BottomSheet
        visible={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'New habit' : 'Edit habit'}>
        {editing !== null ? (
          <HabitForm
            key={editing === 'new' ? 'new' : editing.id}
            existing={editing === 'new' ? undefined : editing}
            onClose={() => setEditing(null)}
          />
        ) : null}
      </BottomSheet>
    </>
  );
}

function HabitForm({ existing, onClose }: { existing?: HabitWithStats; onClose: () => void }) {
  const styles = useStyles();
  const create = useCreateHabit();
  const update = useUpdateHabit();
  const remove = useDeleteHabit();
  const confirm = useConfirm();
  const toast = useToast();

  const [name, setName] = useState(existing?.name ?? '');
  const [icon, setIcon] = useState<IconName>((existing?.icon as IconName) ?? 'check-circle');
  const [color, setColor] = useState(existing?.color ?? CUSTOM_CATEGORY_COLORS[0]!);
  const [target, setTarget] = useState(String(existing?.targetPerWeek ?? 7));
  const [error, setError] = useState<string>();

  const submit = () => {
    const clean = name.trim();
    if (!clean) return setError('Enter a habit name');
    setError(undefined);
    const targetPerWeek = Number(target) || 7;
    if (existing) {
      update.mutate(
        { id: existing.id, patch: { name: clean, icon, color, targetPerWeek } },
        {
          onSuccess: () => {
            toast.success('Habit updated');
            onClose();
          },
          onError: (err) => setError(errorMessage(err)),
        },
      );
    } else {
      create.mutate(
        { name: clean, icon, color, targetPerWeek },
        {
          onSuccess: () => {
            toast.success('Habit created');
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
      title: `Delete “${existing.name}”?`,
      message: 'Its streak history will be removed.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    remove.mutate(existing.id, {
      onSuccess: () => {
        toast.success('Habit deleted');
        onClose();
      },
      onError: (err) => toast.error(errorMessage(err)),
    });
  };

  return (
    <View style={styles.sheet}>
      <View style={styles.previewRow}>
        <IconBadge icon={icon} color={color} size={46} />
        <Text variant="headline" numberOfLines={1} style={styles.flex}>
          {name.trim() || 'Daily habit'}
        </Text>
      </View>

      <TextField
        label="Habit name"
        value={name}
        onChangeText={(v) => {
          setName(v);
          if (error) setError(undefined);
        }}
        placeholder="e.g. Walk 30 min, Read, Drink water"
        maxLength={60}
        autoFocus={!existing}
        error={error}
      />

      <View style={styles.pickerBlock}>
        <Text variant="label" tone="textSecondary">
          Weekly goal
        </Text>
        <ChipGroup
          scroll
          accessibilityLabel="Weekly goal"
          value={target}
          onChange={setTarget}
          options={[
            { value: '7', label: 'Every day' },
            { value: '5', label: '5 days / wk' },
            { value: '4', label: '4 days / wk' },
            { value: '3', label: '3 days / wk' },
          ]}
        />
      </View>

      <ColorSwatchPicker colors={CUSTOM_CATEGORY_COLORS} value={color} onChange={setColor} />
      <IconPicker icons={HABIT_ICONS} value={icon} color={color} onChange={setIcon} />

      <Button label={existing ? 'Save changes' : 'Create habit'} size="lg" fullWidth loading={create.isPending || update.isPending} onPress={submit} />
      {existing ? <Button label="Delete habit" variant="dangerGhost" icon="trash-2" fullWidth onPress={() => void destroy()} /> : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: t.space.lg, padding: t.space.lg, marginTop: t.space.xs },
  content: { marginTop: t.space.xl },
  stack: { gap: t.space.md },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  heatmapWrap: { marginTop: t.space.md, paddingTop: t.space.sm, borderTopWidth: 1, borderTopColor: t.colors.border },
  mapToggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: t.space.xs },
  mapBody: { marginTop: t.space.sm },
  starters: { marginTop: t.space.xl, gap: t.space.sm },
  starterLabel: { marginLeft: t.space.xs },
  starterChips: { gap: t.space.sm },
  sheet: { gap: t.space.lg, paddingBottom: t.space.xs },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  pickerBlock: { gap: t.space.sm },
}));
