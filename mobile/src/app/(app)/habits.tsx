import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useConfirm } from '@/components/feedback/dialog';
import { SkeletonList } from '@/components/feedback/skeleton';
import { EmptyState } from '@/components/feedback/states';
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
import { IconBadge, Pill } from '@/components/ui/misc';
import { ProgressRing } from '@/components/ui/progress';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { CUSTOM_CATEGORY_COLORS } from '@/constants/categories';
import { useCreateHabit, useDeleteHabit, useHabits, useToggleHabit, useUpdateHabit } from '@/features/habits/api';
import { HabitHeatmap, HabitWeekStrip } from '@/features/habits/habit-heatmap';
import { useToday } from '@/hooks/use-today';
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
  { name: 'Drink 8 glasses of water', icon: 'droplet', color: '#6C8EB8', target: 7 },
  { name: 'Walk or exercise 30 min', icon: 'activity', color: '#5E9C86', target: 5 },
  { name: 'Read 15 minutes', icon: 'book-open', color: '#8F80BC', target: 7 },
];

export default function HabitsScreen() {
  const t = useTheme();
  const styles = useStyles();
  const today = useToday();
  const habits = useHabits(today);
  const toggle = useToggleHabit();
  const create = useCreateHabit();
  const toast = useToast();
  const [editing, setEditing] = useState<HabitWithStats | 'new' | null>(null);

  const list = useMemo(() => habits.data ?? [], [habits.data]);
  const doneToday = list.filter((h) => h.completedToday).length;
  const bestStreak = list.reduce((m, h) => Math.max(m, h.currentStreak), 0);

  const handleToggle = (habitId: string, date: string) => {
    haptics.selection();
    toggle.mutate({ habitId, date }, { onError: (err) => toast.error(errorMessage(err)) });
  };

  const addStarter = (preset: (typeof STARTER_PRESETS)[number]) => {
    create.mutate(
      { name: preset.name, icon: preset.icon, color: preset.color, targetPerWeek: preset.target },
      { onSuccess: () => toast.success(`Added “${preset.name}”`), onError: (err) => toast.error(errorMessage(err)) },
    );
  };

  return (
    <>
      <Screen withFab header={<StackHeader title="Habits & Streaks" />} onRefresh={() => habits.refetch()}>
        {list.length > 0 ? (
          <Animated.View entering={enterCard(0)}>
            <Card tone="tinted" style={styles.hero}>
              <ProgressRing
                value={list.length > 0 ? doneToday / list.length : 0}
                size={76}
                stroke={8}
                color={t.colors.primary}
                trackColor={t.scheme === 'light' ? '#FFFFFF' : t.colors.surfaceMuted}>
                <Text variant="cardTitle" tone="primaryStrong">
                  {doneToday}/{list.length}
                </Text>
              </ProgressRing>
              <View style={styles.flex}>
                <Text variant="headline" tone="primaryStrong">
                  {doneToday === list.length ? 'All habits done today' : `${list.length - doneToday} left for today`}
                </Text>
                <Text variant="callout" tone="textSecondary">
                  {bestStreak > 0 ? `Longest active streak: ${bestStreak} day${bestStreak === 1 ? '' : 's'}` : 'Tap a circle to start your streak.'}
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
                      onPress={() => addStarter(p)}
                    />
                  ))}
                </View>
              </View>
            </>
          ) : (
            <View style={styles.stack}>
              {list.map((h, i) => (
                <Animated.View key={h.id} entering={enterCard(i + 1)}>
                  <Card>
                    <View style={styles.cardTop}>
                      <Checkbox
                        checked={h.completedToday}
                        onToggle={() => handleToggle(h.id, today)}
                        ringColor={h.color}
                        label={`Check in ${h.name}`}
                      />
                      <Pressable style={styles.flex} onPress={() => setEditing(h)} accessibilityRole="button" accessibilityLabel={`Edit ${h.name}`}>
                        <Text variant="cardTitle">{h.name}</Text>
                        <Text variant="caption" tone="textSecondary">
                          {h.weekCount}/{h.targetPerWeek} this week · Best {h.longestStreak}d
                        </Text>
                      </Pressable>
                      <Pill
                        label={h.currentStreak > 0 ? `${h.currentStreak}d streak` : 'Start'}
                        tone={h.currentStreak >= 3 ? 'success' : 'neutral'}
                        icon={h.currentStreak > 0 ? 'zap' : undefined}
                      />
                    </View>

                    <HabitWeekStrip
                      today={today}
                      completedDates={h.recentDates}
                      color={h.color}
                      onToggleDate={(date) => handleToggle(h.id, date)}
                    />

                    <View style={styles.heatmapWrap}>
                      <Text variant="label" tone="textSecondary" style={styles.heatmapLabel}>
                        Last 28 days
                      </Text>
                      <HabitHeatmap
                        today={today}
                        completedDates={h.recentDates}
                        color={h.color}
                        onToggleDate={(date) => handleToggle(h.id, date)}
                      />
                    </View>
                  </Card>
                </Animated.View>
              ))}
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
          <HabitForm existing={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />
        ) : null}
      </BottomSheet>
    </>
  );
}

function HabitForm({ existing, onClose }: { existing?: HabitWithStats; onClose: () => void }) {
  const t = useTheme();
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

      <View style={styles.pickerBlock}>
        <Text variant="label" tone="textSecondary">
          Color
        </Text>
        <View style={styles.swatchGrid}>
          {CUSTOM_CATEGORY_COLORS.map((c) => (
            <Pressable
              key={c}
              onPress={() => setColor(c)}
              style={[styles.swatch, { backgroundColor: c }, color === c && { borderWidth: 3, borderColor: t.colors.text }]}
            />
          ))}
        </View>
      </View>

      <View style={styles.pickerBlock}>
        <Text variant="label" tone="textSecondary">
          Icon
        </Text>
        <View style={styles.iconGrid}>
          {HABIT_ICONS.map((ic) => {
            const active = icon === ic;
            return (
              <Pressable
                key={ic}
                onPress={() => setIcon(ic)}
                style={[
                  styles.iconCell,
                  { backgroundColor: active ? `${color}28` : t.colors.surfaceMuted },
                  active && { borderWidth: 1.5, borderColor: color },
                ]}>
                <Icon name={ic} size={20} color={active ? color : t.colors.textSecondary} />
              </Pressable>
            );
          })}
        </View>
      </View>

      <Button label={existing ? 'Save changes' : 'Create habit'} size="lg" fullWidth loading={create.isPending || update.isPending} onPress={submit} />
      {existing ? <Button label="Delete habit" variant="ghost" icon="trash-2" fullWidth onPress={() => void destroy()} /> : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: t.space.lg, padding: t.space.lg, marginTop: t.space.xs },
  content: { marginTop: t.space.xl },
  stack: { gap: t.space.lg },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  heatmapWrap: { marginTop: t.space.lg, paddingTop: t.space.md, borderTopWidth: 1, borderTopColor: t.colors.border },
  heatmapLabel: { marginBottom: t.space.sm },
  starters: { marginTop: t.space.xl, gap: t.space.sm },
  starterLabel: { marginLeft: t.space.xs },
  starterChips: { gap: t.space.sm },
  sheet: { gap: t.space.lg, paddingBottom: t.space.xs },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  pickerBlock: { gap: t.space.sm },
  swatchGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.md },
  swatch: { width: 32, height: 32, borderRadius: 16 },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  iconCell: { width: 44, height: 44, borderRadius: t.radius.md, alignItems: 'center', justifyContent: 'center' },
}));
