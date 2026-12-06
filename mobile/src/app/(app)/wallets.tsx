import { useMemo, useState } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useConfirm } from '@/components/feedback/dialog';
import { SkeletonList } from '@/components/feedback/skeleton';
import { EmptyState, ErrorState } from '@/components/feedback/states';
import { useToast } from '@/components/feedback/toast';
import { StackHeader } from '@/components/layout/headers';
import { Screen } from '@/components/layout/screen';
import { AmountInput } from '@/components/ui/amount-input';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChipGroup } from '@/components/ui/chip';
import { Fab } from '@/components/ui/fab';
import { type IconName } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { Divider, IconBadge, Pill } from '@/components/ui/misc';
import { ColorSwatchPicker } from '@/components/ui/pickers';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { CUSTOM_CATEGORY_COLORS } from '@/constants/categories';
import { FormError } from '@/features/forms/form-error';
import { useMonthSummary } from '@/features/money/api';
import {
  useCreateWallet,
  useDeleteWallet,
  useDeleteWalletTransaction,
  useMonthIncome,
  useRecordIncome,
  useRecordTransfer,
  useSeedStarterWallets,
  useUpdateWallet,
  useWallets,
  useWalletTransactions,
} from '@/features/wallets/api';
import { useToday } from '@/hooks/use-today';
import { useI18n } from '@/i18n';
import { errorMessage } from '@/services/api/errors';
import { enterCard, makeStyles, useTheme } from '@/theme';
import type { Wallet, WalletType } from '@/types/api';
import { formatDayMonth, formatMonth, monthKey } from '@/utils/date';
import { haptics } from '@/utils/haptics';
import { formatMoney, parseMoneyInput, toMoneyInput } from '@/utils/money';

const WALLET_TYPE_OPTIONS: { value: WalletType; label: string; icon: IconName; defaultColor: string }[] = [
  { value: 'cash', label: 'Cash', icon: 'dollar-sign', defaultColor: '#3F6B60' },
  { value: 'bkash', label: 'bKash', icon: 'smartphone', defaultColor: '#D12053' },
  { value: 'nagad', label: 'Nagad', icon: 'zap', defaultColor: '#E07A2F' },
  { value: 'bank', label: 'Bank', icon: 'briefcase', defaultColor: '#5D80B6' },
  { value: 'card', label: 'Card', icon: 'credit-card', defaultColor: '#7C6BB0' },
  { value: 'other', label: 'Other', icon: 'layers', defaultColor: '#7A837E' },
];

const WALLET_COLORS = ['#3F6B60', '#D12053', '#E07A2F', '#5D80B6', '#7C6BB0', ...CUSTOM_CATEGORY_COLORS];

export default function WalletsScreen() {
  const t = useTheme();
  const styles = useStyles();
  const today = useToday();
  const { tr } = useI18n();
  const month = monthKey(today);
  const toast = useToast();
  const confirm = useConfirm();

  const wallets = useWallets();
  const txs = useWalletTransactions();
  const income = useMonthIncome(month);
  const summary = useMonthSummary(month);
  const seed = useSeedStarterWallets();
  const deleteTx = useDeleteWalletTransaction();

  const [editingWallet, setEditingWallet] = useState<Wallet | 'new' | null>(null);
  const [incomeWallet, setIncomeWallet] = useState<Wallet | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);

  const list = useMemo(() => wallets.data ?? [], [wallets.data]);
  const walletMap = useMemo(() => new Map(list.map((w) => [w.id, w])), [list]);
  const totalBalance = useMemo(() => list.reduce((s, w) => s + w.balance, 0), [list]);
  const monthIncome = income.data ?? 0;
  const monthSpend = summary.data?.total ?? 0;
  const netFlow = monthIncome - monthSpend;

  const removeTx = async (id: string, label: string) => {
    const ok = await confirm({
      title: `Delete “${label}”?`,
      message: 'The linked wallet balance will be adjusted back automatically.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    deleteTx.mutate(id, {
      onSuccess: () => toast.success('Transaction deleted'),
      onError: (err) => toast.error(errorMessage(err)),
    });
  };

  return (
    <>
      <Screen
        withFab
        header={<StackHeader title={tr('titleWallets')} />}
        onRefresh={() => Promise.all([wallets.refetch(), txs.refetch(), income.refetch(), summary.refetch()])}>
        {list.length > 0 ? (
          <Animated.View entering={enterCard(0)}>
            <Card tone="tinted" style={styles.hero}>
              <Text variant="overline" tone="primaryStrong">
                Total balance across {list.length} {list.length === 1 ? 'wallet' : 'wallets'}
              </Text>
              <Text variant="amountXL" tone={totalBalance < 0 ? 'dangerText' : 'primaryStrong'}>
                {totalBalance < 0 ? `−${formatMoney(-totalBalance)}` : formatMoney(totalBalance)}
              </Text>
              <View style={styles.flowRow}>
                <View style={styles.flowItem}>
                  <Text variant="caption" tone="textSecondary">
                    {formatMonth(month, true)} income
                  </Text>
                  <Text variant="amountSmall" tone="successText">
                    +{formatMoney(monthIncome)}
                  </Text>
                </View>
                <View style={styles.flowItem}>
                  <Text variant="caption" tone="textSecondary">
                    Spent
                  </Text>
                  <Text variant="amountSmall" tone="text">
                    −{formatMoney(monthSpend)}
                  </Text>
                </View>
                <View style={styles.flowItem}>
                  <Text variant="caption" tone="textSecondary">
                    Net
                  </Text>
                  <Text variant="amountSmall" tone={netFlow >= 0 ? 'primaryStrong' : 'dangerText'}>
                    {netFlow >= 0 ? `+${formatMoney(netFlow)}` : `−${formatMoney(-netFlow)}`}
                  </Text>
                </View>
              </View>
              <View style={styles.heroActions}>
                <Button
                  label="Add income"
                  icon="plus-circle"
                  style={styles.flex}
                  onPress={() => setIncomeWallet(list[0] ?? null)}
                />
                {list.length >= 2 ? (
                  <Button
                    label="Transfer"
                    icon="repeat"
                    variant="secondary"
                    style={styles.flex}
                    onPress={() => setTransferOpen(true)}
                  />
                ) : null}
              </View>
            </Card>
          </Animated.View>
        ) : null}

        <View style={styles.content}>
          {wallets.isPending ? (
            <Card>
              <SkeletonList count={3} />
            </Card>
          ) : wallets.isError && !wallets.data ? (
            <ErrorState message={errorMessage(wallets.error)} onRetry={() => void wallets.refetch()} />
          ) : list.length === 0 ? (
            <>
              <EmptyState
                icon="credit-card"
                title="Track Cash, bKash, Nagad & Bank"
                message="See your live offline balances across every wallet. Expenses, income, and transfers update balances automatically."
                actionLabel={seed.isPending ? 'Setting up…' : 'Set up Cash, bKash, Nagad & Bank'}
                onAction={() => {
                  if (seed.isPending) return;
                  seed.mutate(undefined, {
                    onSuccess: () => {
                      haptics.success();
                      toast.success('Added Cash, bKash, Nagad & Bank wallets');
                    },
                    onError: (err) => toast.error(errorMessage(err)),
                  });
                }}
              />
              <View style={styles.customBtnWrap}>
                <Button label="Create a custom wallet" variant="secondary" fullWidth onPress={() => setEditingWallet('new')} />
              </View>
            </>
          ) : (
            <>
              <View style={styles.walletGrid}>
                {list.map((w, i) => (
                  <Animated.View key={w.id} entering={enterCard(i + 1)}>
                    <Card>
                      <View style={styles.walletTop}>
                        <IconBadge icon={(w.icon as IconName) || 'credit-card'} color={w.color} size={40} />
                        <View style={styles.flex}>
                          <Text variant="cardTitle" numberOfLines={1}>
                            {w.name}
                          </Text>
                          <Text variant="caption" tone="textSecondary">
                            {WALLET_TYPE_OPTIONS.find((o) => o.value === w.type)?.label ?? 'Wallet'}
                          </Text>
                        </View>
                        <Text variant="amountL" tone={w.balance < 0 ? 'dangerText' : 'text'}>
                          {w.balance < 0 ? `−${formatMoney(-w.balance)}` : formatMoney(w.balance)}
                        </Text>
                        <IconButton icon="edit-2" label={`Edit ${w.name}`} size={36} onPress={() => setEditingWallet(w)} />
                      </View>
                    </Card>
                  </Animated.View>
                ))}
              </View>

              {txs.data && txs.data.length > 0 ? (
                <View style={styles.txSection}>
                  <Text variant="overline" tone="textSecondary" style={styles.sectionLabel}>
                    Recent income & transfers
                  </Text>
                  <Card padded={false}>
                    <View style={styles.cardInner}>
                      {txs.data.map((tx, i) => {
                        const from = walletMap.get(tx.walletId)?.name ?? 'Wallet';
                        const to = tx.toWalletId ? (walletMap.get(tx.toWalletId)?.name ?? 'Wallet') : null;
                        const isTransfer = tx.type === 'transfer';
                        const title = isTransfer ? `${from} → ${to ?? 'Wallet'}` : tx.source || 'Income';
                        return (
                          <View key={tx.id}>
                            {i > 0 ? <Divider inset={52} /> : null}
                            <View style={styles.txRow}>
                              <IconBadge
                                icon={isTransfer ? 'repeat' : 'arrow-down-left'}
                                color={isTransfer ? t.colors.accent : t.colors.success}
                                size={36}
                              />
                              <View style={styles.flex}>
                                <Text variant="bodyMedium" numberOfLines={1}>
                                  {title}
                                </Text>
                                <Text variant="caption" tone="textSecondary" numberOfLines={1}>
                                  {isTransfer ? (tx.note || 'Wallet transfer') : `${from}${tx.note ? ` · ${tx.note}` : ''}`} ·{' '}
                                  {formatDayMonth(tx.date, today)}
                                </Text>
                              </View>
                              <View style={styles.txRight}>
                                <Text variant="amountSmall" tone={isTransfer ? 'text' : 'successText'}>
                                  {isTransfer ? formatMoney(tx.amount) : `+${formatMoney(tx.amount)}`}
                                </Text>
                                {isTransfer ? <Pill label="Transfer" tone="neutral" /> : null}
                              </View>
                              <IconButton
                                icon="trash-2"
                                label={`Delete ${title}`}
                                size={36}
                                tone="textTertiary"
                                onPress={() => void removeTx(tx.id, title)}
                              />
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  </Card>
                </View>
              ) : null}
            </>
          )}
        </View>
      </Screen>

      <Fab label="New wallet" onPress={() => setEditingWallet('new')} />

      <BottomSheet
        visible={editingWallet !== null}
        onClose={() => setEditingWallet(null)}
        title={editingWallet === 'new' ? 'New wallet' : 'Edit wallet'}>
        {editingWallet !== null ? (
          <WalletForm
            key={editingWallet === 'new' ? 'new' : editingWallet.id}
            existing={editingWallet === 'new' ? undefined : editingWallet}
            onClose={() => setEditingWallet(null)}
          />
        ) : null}
      </BottomSheet>

      <BottomSheet visible={incomeWallet !== null} onClose={() => setIncomeWallet(null)} title="Log income">
        {incomeWallet ? (
          <IncomeForm key={incomeWallet.id} wallets={list} initialWalletId={incomeWallet.id} onClose={() => setIncomeWallet(null)} />
        ) : null}
      </BottomSheet>

      <BottomSheet visible={transferOpen} onClose={() => setTransferOpen(false)} title="Transfer between wallets">
        {transferOpen && list.length >= 2 ? <TransferForm wallets={list} onClose={() => setTransferOpen(false)} /> : null}
      </BottomSheet>
    </>
  );
}

function WalletForm({ existing, onClose }: { existing?: Wallet; onClose: () => void }) {
  const styles = useStyles();
  const create = useCreateWallet();
  const update = useUpdateWallet();
  const remove = useDeleteWallet();
  const confirm = useConfirm();
  const toast = useToast();

  const [type, setType] = useState<WalletType>(existing?.type ?? 'cash');
  const [name, setName] = useState(existing?.name ?? '');
  const [sign, setSign] = useState<'positive' | 'negative'>(existing && existing.balance < 0 ? 'negative' : 'positive');
  const [balanceText, setBalanceText] = useState(existing ? toMoneyInput(Math.abs(existing.balance)) : '');
  const [color, setColor] = useState(existing?.color ?? '#3F6B60');
  const [error, setError] = useState<string>();

  const icon = WALLET_TYPE_OPTIONS.find((o) => o.value === type)?.icon ?? 'credit-card';

  const submit = () => {
    const clean = name.trim();
    if (!clean) return setError('Enter a wallet name');
    const parsedMag = balanceText.trim() ? parseMoneyInput(balanceText) : 0;
    if (parsedMag === null) return setError('Enter a valid balance');
    const balance = sign === 'negative' ? -parsedMag : parsedMag;
    setError(undefined);

    if (existing) {
      update.mutate(
        { id: existing.id, patch: { name: clean, type, icon, color, balance } },
        {
          onSuccess: () => {
            toast.success('Wallet updated');
            onClose();
          },
          onError: (err) => setError(errorMessage(err)),
        },
      );
    } else {
      create.mutate(
        { name: clean, type, icon, color, balance },
        {
          onSuccess: () => {
            haptics.success();
            toast.success(`Added ${clean}`);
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
      message: 'Past expenses stay safe in Money, only this wallet and its income/transfer records are removed.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    remove.mutate(existing.id, {
      onSuccess: () => {
        toast.success('Wallet deleted');
        onClose();
      },
      onError: (err) => toast.error(errorMessage(err)),
    });
  };

  return (
    <View style={styles.sheet}>
      <FormError message={error} />
      <ChipGroup<WalletType>
        scroll
        accessibilityLabel="Wallet type"
        value={type}
        onChange={(next) => {
          setType(next);
          const opt = WALLET_TYPE_OPTIONS.find((o) => o.value === next);
          if (opt) {
            if (!existing && !name.trim()) setName(opt.label);
            setColor(opt.defaultColor);
          }
        }}
        options={WALLET_TYPE_OPTIONS.map((o) => ({ value: o.value, label: o.label, icon: o.icon }))}
      />
      <TextField
        label="Wallet name"
        value={name}
        onChangeText={(v) => {
          setName(v);
          if (error) setError(undefined);
        }}
        placeholder="e.g. Cash, bKash, City Bank"
        maxLength={40}
        autoFocus={!existing}
      />
      <View style={styles.pickerBlock}>
        <Text variant="label" tone="textSecondary">
          {existing ? 'Current balance' : 'Starting balance'}
        </Text>
        <SegmentedControl<'positive' | 'negative'>
          value={sign}
          onChange={setSign}
          accessibilityLabel="Balance sign"
          options={[
            { value: 'positive', label: 'Positive (+)' },
            { value: 'negative', label: 'Overdrawn (−)' },
          ]}
        />
        <AmountInput value={balanceText} onChangeText={setBalanceText} label="Balance" />
      </View>
      <ColorSwatchPicker colors={WALLET_COLORS} value={color} onChange={setColor} />
      <Button label={existing ? 'Save changes' : 'Create wallet'} size="lg" fullWidth loading={create.isPending || update.isPending} onPress={submit} />
      {existing ? <Button label="Delete wallet" variant="dangerGhost" icon="trash-2" fullWidth onPress={() => void destroy()} /> : null}
    </View>
  );
}

function IncomeForm({ wallets, initialWalletId, onClose }: { wallets: Wallet[]; initialWalletId: string; onClose: () => void }) {
  const styles = useStyles();
  const today = useToday();
  const record = useRecordIncome();
  const toast = useToast();

  const [walletId, setWalletId] = useState(initialWalletId);
  const [amountText, setAmountText] = useState('');
  const [source, setSource] = useState('Salary');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();

  const submit = () => {
    const amount = parseMoneyInput(amountText);
    if (!amount || amount <= 0) return setError('Enter an income amount');
    setError(undefined);
    record.mutate(
      { walletId, amount, source: source.trim() || 'Income', note, date: today },
      {
        onSuccess: () => {
          haptics.success();
          toast.success(`+${formatMoney(amount)} added`);
          onClose();
        },
        onError: (err) => setError(errorMessage(err)),
      },
    );
  };

  return (
    <View style={styles.sheet}>
      <FormError message={error} />
      <AmountInput value={amountText} onChangeText={setAmountText} autoFocus label="Income amount" onSubmitEditing={submit} />
      <View style={styles.pickerBlock}>
        <Text variant="label" tone="textSecondary">
          Deposit into
        </Text>
        <ChipGroup
          scroll
          accessibilityLabel="Deposit into wallet"
          value={walletId}
          onChange={setWalletId}
          options={wallets.map((w) => ({ value: w.id, label: w.name, icon: (w.icon as IconName) || 'credit-card' }))}
        />
      </View>
      <ChipGroup
        scroll
        accessibilityLabel="Income source presets"
        value={source}
        onChange={setSource}
        options={[
          { value: 'Salary', label: 'Salary' },
          { value: 'Freelance', label: 'Freelance' },
          { value: 'Allowance', label: 'Allowance' },
          { value: 'Gift', label: 'Gift' },
          { value: 'Refund', label: 'Refund' },
        ]}
      />
      <TextField label="Source" value={source} onChangeText={setSource} maxLength={60} />
      <TextField label="Note (optional)" value={note} onChangeText={setNote} placeholder="e.g. April salary" maxLength={200} />
      <Button label="Save income" size="lg" fullWidth loading={record.isPending} onPress={submit} />
    </View>
  );
}

function TransferForm({ wallets, onClose }: { wallets: Wallet[]; onClose: () => void }) {
  const styles = useStyles();
  const today = useToday();
  const transfer = useRecordTransfer();
  const toast = useToast();

  const [fromId, setFromId] = useState(wallets[0]!.id);
  const [toId, setToId] = useState(wallets[1]!.id);
  const [amountText, setAmountText] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();

  const submit = () => {
    if (fromId === toId) return setError('Pick two different wallets');
    const amount = parseMoneyInput(amountText);
    if (!amount || amount <= 0) return setError('Enter a transfer amount');
    setError(undefined);
    transfer.mutate(
      { fromWalletId: fromId, toWalletId: toId, amount, note, date: today },
      {
        onSuccess: () => {
          haptics.success();
          toast.success(`Transferred ${formatMoney(amount)}`);
          onClose();
        },
        onError: (err) => setError(errorMessage(err)),
      },
    );
  };

  return (
    <View style={styles.sheet}>
      <FormError message={error} />
      <AmountInput value={amountText} onChangeText={setAmountText} autoFocus label="Transfer amount" onSubmitEditing={submit} />
      <View style={styles.pickerBlock}>
        <Text variant="label" tone="textSecondary">
          From wallet
        </Text>
        <ChipGroup
          scroll
          accessibilityLabel="From wallet"
          value={fromId}
          onChange={setFromId}
          options={wallets.map((w) => ({ value: w.id, label: w.name }))}
        />
      </View>
      <View style={styles.pickerBlock}>
        <Text variant="label" tone="textSecondary">
          To wallet
        </Text>
        <ChipGroup
          scroll
          accessibilityLabel="To wallet"
          value={toId}
          onChange={setToId}
          options={wallets.map((w) => ({ value: w.id, label: w.name }))}
        />
      </View>
      <TextField label="Note (optional)" value={note} onChangeText={setNote} placeholder="e.g. Cash out from bKash" maxLength={200} />
      <Button label="Complete transfer" size="lg" fullWidth loading={transfer.isPending} onPress={submit} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  hero: { gap: t.space.md, padding: t.space.lg, marginTop: t.space.xs },
  flowRow: { flexDirection: 'row', gap: t.space.md, paddingTop: t.space.xs },
  flowItem: { flex: 1, gap: t.space.xxs },
  heroActions: { flexDirection: 'row', gap: t.space.sm, marginTop: t.space.xs },
  content: { marginTop: t.space.xl },
  customBtnWrap: { marginTop: t.space.md },
  walletGrid: { gap: t.space.sm },
  walletTop: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  txSection: { marginTop: t.space.xxl, gap: t.space.sm },
  sectionLabel: { marginLeft: t.space.xs },
  cardInner: { paddingHorizontal: t.space.lg },
  txRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, paddingVertical: t.space.md },
  txRight: { alignItems: 'flex-end', gap: t.space.xs },
  sheet: { gap: t.space.lg, paddingBottom: t.space.xs },
  pickerBlock: { gap: t.space.sm },
}));
