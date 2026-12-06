import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useConfirm } from '@/components/feedback/dialog';
import { SkeletonList } from '@/components/feedback/skeleton';
import { EmptyState } from '@/components/feedback/states';
import { useToast } from '@/components/feedback/toast';
import { StackHeader } from '@/components/layout/headers';
import { Screen } from '@/components/layout/screen';
import { AmountInput } from '@/components/ui/amount-input';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DueDateField } from '@/components/ui/date-picker';
import { Fab } from '@/components/ui/fab';
import { Icon, type IconName } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { Divider, IconBadge, Pill } from '@/components/ui/misc';
import { ProgressBar, ProgressRing } from '@/components/ui/progress';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { CUSTOM_CATEGORY_COLORS } from '@/constants/categories';
import { FormError } from '@/features/forms/form-error';
import {
  useCreateGoal,
  useDeleteGoal,
  useGoals,
  useGoalTransactions,
  useRecordGoalTransaction,
  useUpdateGoal,
} from '@/features/goals/api';
import { useToday } from '@/hooks/use-today';
import { errorMessage } from '@/services/api/errors';
import { enterCard, makeStyles, useTheme } from '@/theme';
import type { SavingsGoal } from '@/types/api';
import { diffDays, formatDayMonth } from '@/utils/date';
import { haptics } from '@/utils/haptics';
import { formatMoney, parseMoneyInput, toMoneyInput } from '@/utils/money';

const GOAL_ICONS: IconName[] = [
  'target',
  'shield',
  'home',
  'smartphone',
  'briefcase',
  'heart',
  'gift',
  'compass',
  'truck',
  'book',
  'star',
  'award',
];

function paceHint(goal: SavingsGoal, today: string): string | null {
  if (goal.completed) return 'Goal reached!';
  const remaining = Math.max(0, goal.targetAmount - goal.savedAmount);
  if (!goal.targetDate) return `${formatMoney(remaining)} left to save`;
  const days = diffDays(today, goal.targetDate);
  if (days <= 0) return `Target date passed · ${formatMoney(remaining)} left`;
  if (days < 30) return `${formatMoney(remaining)} left · Due ${formatDayMonth(goal.targetDate, today)}`;
  const months = Math.max(1, Math.ceil(days / 30.44));
  const perMonth = Math.ceil(remaining / months);
  return `Save ~${formatMoney(perMonth)}/mo to hit ${formatDayMonth(goal.targetDate, today)}`;
}

export default function GoalsScreen() {
  const t = useTheme();
  const styles = useStyles();
  const today = useToday();
  const goals = useGoals();

  const [editing, setEditing] = useState<SavingsGoal | 'new' | null>(null);
  const [txTarget, setTxTarget] = useState<{ goal: SavingsGoal; mode: 'deposit' | 'withdraw' } | null>(null);

  const list = useMemo(() => goals.data ?? [], [goals.data]);
  const totals = useMemo(() => {
    const saved = list.reduce((s, g) => s + g.savedAmount, 0);
    const target = list.reduce((s, g) => s + g.targetAmount, 0);
    const completed = list.filter((g) => g.completed).length;
    return { saved, target, completed, ratio: target > 0 ? Math.min(1, saved / target) : 0 };
  }, [list]);

  return (
    <>
      <Screen withFab header={<StackHeader title="Savings Goals" />} onRefresh={() => goals.refetch()}>
        {list.length > 0 ? (
          <Animated.View entering={enterCard(0)}>
            <Card tone="tinted" style={styles.hero}>
              <Text variant="overline" tone="primaryStrong">
                Total saved across {list.length} {list.length === 1 ? 'goal' : 'goals'}
              </Text>
              <View style={styles.heroAmountRow}>
                <Text variant="amountL" tone="primaryStrong">
                  {formatMoney(totals.saved)}
                </Text>
                <Text variant="callout" tone="textSecondary">
                  of {formatMoney(totals.target)}
                </Text>
              </View>
              <ProgressBar
                value={totals.ratio}
                color={t.colors.primary}
                height={8}
              />
              <Text variant="caption" tone="textSecondary">
                {totals.completed > 0
                  ? `${totals.completed} completed · ${Math.round(totals.ratio * 100)}% overall`
                  : `${Math.round(totals.ratio * 100)}% of combined targets`}
              </Text>
            </Card>
          </Animated.View>
        ) : null}

        <View style={styles.content}>
          {goals.isPending ? (
            <Card>
              <SkeletonList count={3} />
            </Card>
          ) : list.length === 0 ? (
            <EmptyState
              icon="target"
              title="Set a savings goal"
              message="Create buckets for an emergency fund, new phone, or trip—and watch each deposit bring you closer."
              actionLabel="Create a goal"
              onAction={() => setEditing('new')}
            />
          ) : (
            <View style={styles.stack}>
              {list.map((goal, idx) => {
                const ratio = goal.targetAmount > 0 ? Math.min(1, goal.savedAmount / goal.targetAmount) : 0;
                const pct = Math.min(100, Math.round(ratio * 100));
                const hint = paceHint(goal, today);
                return (
                  <Animated.View key={goal.id} entering={enterCard(idx + 1)}>
                    <Card>
                      <View style={styles.cardHeader}>
                        <ProgressRing
                          value={ratio}
                          size={60}
                          stroke={6}
                          color={goal.completed ? t.colors.success : goal.color}
                          trackColor={t.colors.surfaceMuted}>
                          <Icon name={(goal.icon as IconName) || 'target'} size={20} color={goal.completed ? t.colors.success : goal.color} />
                        </ProgressRing>
                        <View style={styles.flex}>
                          <View style={styles.titleRow}>
                            <Text variant="cardTitle" numberOfLines={1} style={styles.flex}>
                              {goal.name}
                            </Text>
                            {goal.completed ? <Pill label="Reached" tone="success" icon="check" /> : <Pill label={`${pct}%`} tone="neutral" />}
                          </View>
                          <Text variant="amount" style={styles.savedLine}>
                            {formatMoney(goal.savedAmount)}{' '}
                            <Text variant="caption" tone="textSecondary">
                              / {formatMoney(goal.targetAmount)}
                            </Text>
                          </Text>
                          {hint ? (
                            <Text variant="caption" tone={goal.completed ? 'successText' : 'textSecondary'}>
                              {hint}
                            </Text>
                          ) : null}
                        </View>
                        <IconButton icon="edit-2" label={`Edit ${goal.name}`} size={36} onPress={() => setEditing(goal)} />
                      </View>

                      {goal.notes ? (
                        <Text variant="caption" tone="textSecondary" style={styles.notes}>
                          {goal.notes}
                        </Text>
                      ) : null}

                      <View style={styles.actions}>
                        <Button
                          label="Deposit"
                          icon="plus"
                          variant="secondary"
                          style={styles.flex}
                          onPress={() => setTxTarget({ goal, mode: 'deposit' })}
                        />
                        <Button
                          label="Withdraw"
                          icon="minus"
                          variant="ghost"
                          style={styles.flex}
                          disabled={goal.savedAmount <= 0}
                          onPress={() => setTxTarget({ goal, mode: 'withdraw' })}
                        />
                      </View>
                    </Card>
                  </Animated.View>
                );
              })}
            </View>
          )}
        </View>
      </Screen>

      <Fab label="New goal" onPress={() => setEditing('new')} />

      <BottomSheet
        visible={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'New savings goal' : 'Edit goal'}>
        {editing !== null ? (
          <GoalForm existing={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />
        ) : null}
      </BottomSheet>

      <BottomSheet
        visible={txTarget !== null}
        onClose={() => setTxTarget(null)}
        title={txTarget ? `${txTarget.mode === 'deposit' ? 'Add to' : 'Withdraw from'} ${txTarget.goal.name}` : ''}>
        {txTarget ? (
          <GoalTransactionForm goal={txTarget.goal} initialMode={txTarget.mode} onClose={() => setTxTarget(null)} />
        ) : null}
      </BottomSheet>
    </>
  );
}

function GoalForm({ existing, onClose }: { existing?: SavingsGoal; onClose: () => void }) {
  const t = useTheme();
  const styles = useStyles();
  const create = useCreateGoal();
  const update = useUpdateGoal();
  const remove = useDeleteGoal();
  const confirm = useConfirm();
  const toast = useToast();

  const [name, setName] = useState(existing?.name ?? '');
  const [targetText, setTargetText] = useState(existing ? toMoneyInput(existing.targetAmount) : '');
  const [savedText, setSavedText] = useState('');
  const [targetDate, setTargetDate] = useState<string | null>(existing?.targetDate ?? null);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [icon, setIcon] = useState<IconName>((existing?.icon as IconName) ?? 'target');
  const [color, setColor] = useState(existing?.color ?? CUSTOM_CATEGORY_COLORS[0]!);
  const [error, setError] = useState<string>();

  const submit = () => {
    const clean = name.trim();
    if (!clean) return setError('Enter a goal name');
    const targetAmount = parseMoneyInput(targetText);
    if (!targetAmount || targetAmount <= 0) return setError('Enter a valid target amount');

    setError(undefined);
    if (existing) {
      update.mutate(
        { id: existing.id, patch: { name: clean, targetAmount, targetDate, notes, icon, color } },
        {
          onSuccess: () => {
            toast.success('Goal updated');
            onClose();
          },
          onError: (err) => setError(errorMessage(err)),
        },
      );
    } else {
      const savedAmount = savedText.trim() ? parseMoneyInput(savedText) ?? 0 : 0;
      create.mutate(
        { name: clean, targetAmount, savedAmount, targetDate, notes, icon, color },
        {
          onSuccess: () => {
            toast.success('Goal created');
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
      message: 'Its deposit history will also be removed.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    remove.mutate(existing.id, {
      onSuccess: () => {
        toast.success('Goal deleted');
        onClose();
      },
      onError: (err) => toast.error(errorMessage(err)),
    });
  };

  return (
    <View style={styles.sheet}>
      <FormError message={error} />
      <View style={styles.previewRow}>
        <IconBadge icon={icon} color={color} size={46} />
        <Text variant="headline" numberOfLines={1} style={styles.flex}>
          {name.trim() || 'Savings goal'}
        </Text>
      </View>

      <TextField
        label="Goal name"
        value={name}
        onChangeText={setName}
        placeholder="e.g. Emergency fund, New laptop, Cox’s Bazar trip"
        maxLength={60}
        autoFocus={!existing}
      />

      <View style={styles.pickerBlock}>
        <Text variant="label" tone="textSecondary">
          Target amount
        </Text>
        <AmountInput value={targetText} onChangeText={setTargetText} label="Target amount" />
      </View>

      {!existing ? (
        <TextField
          label="Already saved (optional)"
          value={savedText}
          onChangeText={(v) => setSavedText(v.replace(/[^0-9.,]/g, ''))}
          placeholder="0"
          keyboardType="decimal-pad"
        />
      ) : null}

      <View style={styles.pickerBlock}>
        <Text variant="label" tone="textSecondary">
          Target date (optional)
        </Text>
        <DueDateField value={targetDate} onChange={setTargetDate} allowNone />
      </View>

      <TextField label="Notes (optional)" value={notes} onChangeText={setNotes} placeholder="Why this matters to you" maxLength={200} />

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
          {GOAL_ICONS.map((ic) => {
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

      <Button label={existing ? 'Save changes' : 'Create goal'} size="lg" fullWidth loading={create.isPending || update.isPending} onPress={submit} />
      {existing ? <Button label="Delete goal" variant="ghost" icon="trash-2" fullWidth onPress={() => void destroy()} /> : null}
    </View>
  );
}

function GoalTransactionForm({
  goal,
  initialMode,
  onClose,
}: {
  goal: SavingsGoal;
  initialMode: 'deposit' | 'withdraw';
  onClose: () => void;
}) {
  const styles = useStyles();
  const today = useToday();
  const toast = useToast();
  const record = useRecordGoalTransaction();
  const history = useGoalTransactions(goal.id);

  const [mode, setMode] = useState<'deposit' | 'withdraw'>(initialMode);
  const [amountText, setAmountText] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();

  const submit = () => {
    const parsed = parseMoneyInput(amountText);
    if (!parsed || parsed <= 0) return setError('Enter an amount');
    if (mode === 'withdraw' && parsed > goal.savedAmount) {
      return setError(`You can withdraw at most ${formatMoney(goal.savedAmount)}`);
    }
    setError(undefined);
    const deltaAmount = mode === 'deposit' ? parsed : -parsed;
    record.mutate(
      { goalId: goal.id, deltaAmount, note, date: today },
      {
        onSuccess: (updated) => {
          haptics.success();
          toast.success(updated.completed && mode === 'deposit' ? `Goal “${goal.name}” reached!` : mode === 'deposit' ? 'Deposit added' : 'Withdrawal recorded');
          onClose();
        },
        onError: (err) => setError(errorMessage(err)),
      },
    );
  };

  return (
    <View style={styles.sheet}>
      <FormError message={error} />
      <SegmentedControl
        value={mode}
        onChange={(v) => {
          setMode(v);
          setError(undefined);
        }}
        options={[
          { value: 'deposit', label: 'Deposit' },
          { value: 'withdraw', label: 'Withdraw' },
        ]}
      />

      <Text variant="caption" tone="textSecondary" align="center">
        Current balance: {formatMoney(goal.savedAmount)} of {formatMoney(goal.targetAmount)}
      </Text>

      <AmountInput value={amountText} onChangeText={setAmountText} autoFocus label="Amount" onSubmitEditing={submit} />

      <TextField label="Note (optional)" value={note} onChangeText={setNote} placeholder="e.g. Monthly savings, bonus" maxLength={150} />

      <Button
        label={mode === 'deposit' ? 'Add deposit' : 'Record withdrawal'}
        size="lg"
        fullWidth
        loading={record.isPending}
        onPress={submit}
      />

      {history.data && history.data.length > 0 ? (
        <View style={styles.historyBlock}>
          <Text variant="overline" tone="textSecondary">
            Recent activity
          </Text>
          <View style={styles.historyList}>
            {history.data.slice(0, 6).map((tx, i) => (
              <View key={tx.id}>
                <View style={styles.historyRow}>
                  <View style={styles.flex}>
                    <Text variant="callout">{tx.note || (tx.deltaAmount > 0 ? 'Deposit' : 'Withdrawal')}</Text>
                    <Text variant="caption" tone="textSecondary">
                      {formatDayMonth(tx.date, today)}
                    </Text>
                  </View>
                  <Text variant="amountSmall" tone={tx.deltaAmount > 0 ? 'successText' : 'dangerText'}>
                    {tx.deltaAmount > 0 ? `+${formatMoney(tx.deltaAmount)}` : `−${formatMoney(-tx.deltaAmount)}`}
                  </Text>
                </View>
                {i < Math.min(history.data.length, 6) - 1 ? <Divider /> : null}
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  hero: { gap: t.space.sm, padding: t.space.lg, marginTop: t.space.xs },
  heroAmountRow: { flexDirection: 'row', alignItems: 'baseline', gap: t.space.sm },
  content: { marginTop: t.space.xl },
  stack: { gap: t.space.lg },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  savedLine: { marginTop: 2 },
  notes: { marginTop: t.space.sm },
  actions: { flexDirection: 'row', gap: t.space.sm, marginTop: t.space.md },
  sheet: { gap: t.space.lg, paddingBottom: t.space.xs },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  pickerBlock: { gap: t.space.sm },
  swatchGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.md },
  swatch: { width: 32, height: 32, borderRadius: 16 },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  iconCell: { width: 44, height: 44, borderRadius: t.radius.md, alignItems: 'center', justifyContent: 'center' },
  historyBlock: { gap: t.space.sm, marginTop: t.space.xs },
  historyList: { backgroundColor: t.colors.surfaceMuted, borderRadius: t.radius.md, paddingHorizontal: t.space.md },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, paddingVertical: t.space.sm },
}));
