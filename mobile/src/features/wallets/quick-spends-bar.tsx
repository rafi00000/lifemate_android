import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useConfirm } from '@/components/feedback/dialog';
import { useToast } from '@/components/feedback/toast';
import { AmountInput } from '@/components/ui/amount-input';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { ChipGroup } from '@/components/ui/chip';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { useAllCategories } from '@/features/categories/api';
import { FormError } from '@/features/forms/form-error';
import { alertToast } from '@/features/money/budget-copy';
import {
  useCreateQuickSpend,
  useDeleteQuickSpend,
  useQuickSpends,
  useTriggerQuickSpend,
  useWallets,
} from '@/features/wallets/api';
import { useI18n } from '@/i18n';
import { errorMessage } from '@/services/api/errors';
import { makeStyles, useTheme } from '@/theme';
import type { ExpenseCategory, QuickSpend } from '@/types/api';
import { haptics } from '@/utils/haptics';
import { formatMoney, parseMoneyInput } from '@/utils/money';

const STARTER_SHORTCUTS: { label: string; amount: number; category: ExpenseCategory }[] = [
  { label: 'Rickshaw', amount: 5000, category: 'transport' },
  { label: 'Tea & Snacks', amount: 4000, category: 'food' },
  { label: 'Lunch', amount: 15000, category: 'food' },
];

export function QuickSpendsBar({ defaultDate, title = '1-Tap Quick Spend' }: { defaultDate: string; title?: string }) {
  const t = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const confirm = useConfirm();
  const { tr, money } = useI18n();
  const { getMeta } = useAllCategories();
  const shortcuts = useQuickSpends();
  const trigger = useTriggerQuickSpend();
  const remove = useDeleteQuickSpend();
  const [adding, setAdding] = useState(false);

  const list = shortcuts.data ?? [];

  const handleTap = (item: QuickSpend) => {
    haptics.selection();
    trigger.mutate(
      { id: item.id, date: defaultDate },
      {
        onSuccess: ({ alerts }) => {
          const msg = alertToast(alerts);
          if (msg) {
            haptics.warning();
            toast.warning(`${item.label} logged · ${msg}`);
          } else {
            haptics.success();
            toast.success(`${item.label} (${formatMoney(item.amount)}) logged`);
          }
        },
        onError: (err) => toast.error(errorMessage(err)),
      },
    );
  };

  const handleLongPress = async (item: QuickSpend) => {
    const ok = await confirm({
      title: `Remove “${item.label}” shortcut?`,
      message: 'Past expenses logged with it stay untouched.',
      confirmLabel: 'Remove',
      destructive: true,
    });
    if (!ok) return;
    remove.mutate(item.id, {
      onSuccess: () => toast.info('Shortcut removed'),
      onError: (err) => toast.error(errorMessage(err)),
    });
  };

  return (
    <>
      <View style={styles.wrap}>
        <View style={styles.header}>
          <Text variant="overline" tone="textSecondary">
            {title}
          </Text>
          {list.length > 0 ? (
            <Text variant="caption" tone="textTertiary">
              {tr('quickSpendHoldHint')}
            </Text>
          ) : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
          {list.map((item) => {
            const meta = getMeta(item.category);
            return (
              <Pressable
                key={item.id}
                disabled={trigger.isPending}
                onPress={() => handleTap(item)}
                onLongPress={() => void handleLongPress(item)}
                hitSlop={{ top: 4, bottom: 4, left: 0, right: 0 }}
                style={({ pressed }) => [
                  styles.pill,
                  { backgroundColor: t.colors.surface, borderColor: t.colors.border },
                  (pressed || trigger.isPending) && { opacity: 0.7 },
                ]}
                accessibilityRole="button"
                accessibilityLabel={`${item.label} ${money(item.amount)}`}>
                <View style={[styles.dot, { backgroundColor: meta.color }]} />
                <Text variant="label">{item.label}</Text>
                <Text variant="amountSmall" tone="primaryStrong">
                  {money(item.amount)}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => setAdding(true)}
            hitSlop={{ top: 4, bottom: 4, left: 0, right: 0 }}
            style={({ pressed }) => [styles.pill, styles.addPill, { borderColor: t.colors.primary }, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel={tr('quickSpendAddFirst')}>
            <Icon name="plus" size={14} tone="primary" />
            <Text variant="label" tone="primary">
              {list.length === 0 ? tr('quickSpendAddFirst') : tr('quickSpendAdd')}
            </Text>
          </Pressable>
        </ScrollView>
      </View>

      <BottomSheet visible={adding} onClose={() => setAdding(false)} title="New 1-tap shortcut">
        {adding ? <NewQuickSpendForm onClose={() => setAdding(false)} /> : null}
      </BottomSheet>
    </>
  );
}

function NewQuickSpendForm({ onClose }: { onClose: () => void }) {
  const styles = useStyles();
  const toast = useToast();
  const create = useCreateQuickSpend();
  const { options: categoryOptions } = useAllCategories();
  const wallets = useWallets();

  const [label, setLabel] = useState('');
  const [amountText, setAmountText] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('food');
  const [walletId, setWalletId] = useState<string>('none');
  const [error, setError] = useState<string>();

  const walletList = wallets.data ?? [];

  const submit = () => {
    const clean = label.trim();
    if (!clean) return setError('Enter a short label (e.g. Rickshaw, Coffee)');
    const amount = parseMoneyInput(amountText);
    if (!amount || amount <= 0) return setError('Enter an amount');
    setError(undefined);
    create.mutate(
      { label: clean, amount, category, walletId: walletId === 'none' ? null : walletId },
      {
        onSuccess: () => {
          haptics.success();
          toast.success(`Added “${clean}” shortcut`);
          onClose();
        },
        onError: (err) => setError(errorMessage(err)),
      },
    );
  };

  const addPreset = (p: (typeof STARTER_SHORTCUTS)[number]) => {
    create.mutate(
      { label: p.label, amount: p.amount, category: p.category, walletId: walletId === 'none' ? null : walletId },
      {
        onSuccess: () => {
          haptics.success();
          toast.success(`Added “${p.label}”`);
          onClose();
        },
        onError: (err) => setError(errorMessage(err)),
      },
    );
  };

  return (
    <View style={styles.sheet}>
      <FormError message={error} />
      <TextField
        label="Shortcut label"
        value={label}
        onChangeText={(v) => {
          setLabel(v);
          if (error) setError(undefined);
        }}
        placeholder="e.g. Rickshaw, Coffee, Lunch"
        maxLength={40}
        autoFocus
      />
      <AmountInput value={amountText} onChangeText={setAmountText} label="Amount" onSubmitEditing={submit} />
      <ChipGroup<ExpenseCategory> scroll value={category} onChange={setCategory} options={categoryOptions} />
      {walletList.length > 0 ? (
        <View style={styles.pickerBlock}>
          <Text variant="label" tone="textSecondary">
            Deduct from wallet (optional)
          </Text>
          <ChipGroup
            scroll
            value={walletId}
            onChange={setWalletId}
            options={[{ value: 'none', label: 'No wallet' }, ...walletList.map((w) => ({ value: w.id, label: w.name }))]}
          />
        </View>
      ) : null}
      <Button label="Save shortcut" size="lg" fullWidth loading={create.isPending} onPress={submit} />
      <View style={styles.presets}>
        <Text variant="caption" tone="textSecondary">
          Or add a common shortcut:
        </Text>
        <View style={styles.presetRow}>
          {STARTER_SHORTCUTS.map((p) => (
            <Button key={p.label} label={`${p.label} ${formatMoney(p.amount)}`} variant="secondary" onPress={() => addPreset(p)} />
          ))}
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { gap: t.space.sm, marginTop: t.space.md },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: t.space.xs },
  strip: { gap: t.space.sm, paddingVertical: 2 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.xs2,
    minHeight: 42,
    paddingHorizontal: t.space.md2,
    paddingVertical: t.space.sm,
    borderRadius: t.radius.pill,
    borderWidth: 1,
  },
  addPill: { borderStyle: 'dashed', backgroundColor: 'transparent' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  sheet: { gap: t.space.lg, paddingBottom: t.space.xs },
  pickerBlock: { gap: t.space.sm },
  presets: { gap: t.space.sm, marginTop: t.space.xs },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
}));
