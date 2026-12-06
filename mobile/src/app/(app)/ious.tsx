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
import { DueDateField } from '@/components/ui/date-picker';
import { Fab } from '@/components/ui/fab';
import { Divider, IconBadge, Pill } from '@/components/ui/misc';
import { ProgressBar } from '@/components/ui/progress';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SwitchRow } from '@/components/ui/switch-row';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { FormError } from '@/features/forms/form-error';
import { useCreateIou, useDeleteIou, useIouPayments, useIous, useRecordIouPayment } from '@/features/ious/api';
import { alertToast } from '@/features/money/budget-copy';
import { useWallets } from '@/features/wallets/api';
import { useToday } from '@/hooks/use-today';
import { useI18n } from '@/i18n';
import { errorMessage } from '@/services/api/errors';
import { enterCard, makeStyles, useTheme } from '@/theme';
import type { Iou, IouDirection } from '@/types/api';
import { dueLabel, formatDayMonth } from '@/utils/date';
import { haptics } from '@/utils/haptics';
import { formatMoney, parseMoneyInput, toMoneyInput } from '@/utils/money';

export default function IousScreen() {
  const t = useTheme();
  const styles = useStyles();
  const today = useToday();
  const { tr } = useI18n();
  const ious = useIous('all');

  const [tab, setTab] = useState<'open' | 'settled'>('open');
  const [creating, setCreating] = useState(false);
  const [active, setActive] = useState<Iou | null>(null);

  const { openList, settledList, owedToMe, iOwe } = useMemo(() => {
    const all = ious.data ?? [];
    const open = all.filter((i) => !i.settled);
    const settled = all.filter((i) => i.settled);
    const lent = open.filter((i) => i.direction === 'lent').reduce((s, i) => s + Math.max(0, i.amount - i.paidAmount), 0);
    const borrowed = open.filter((i) => i.direction === 'borrowed').reduce((s, i) => s + Math.max(0, i.amount - i.paidAmount), 0);
    return { openList: open, settledList: settled, owedToMe: lent, iOwe: borrowed };
  }, [ious.data]);

  const visible = tab === 'open' ? openList : settledList;

  return (
    <>
      <Screen withFab header={<StackHeader title={tr('titleIous')} />} onRefresh={() => ious.refetch()}>
        <Animated.View entering={enterCard(0)} style={styles.summaryRow}>
          <Card tone="tinted" style={styles.summaryCard}>
            <Text variant="overline" tone="primaryStrong">
              Owed to me
            </Text>
            <Text variant="amountL" tone="primaryStrong" style={styles.summaryAmount}>
              {formatMoney(owedToMe)}
            </Text>
          </Card>
          <Card style={styles.summaryCard}>
            <Text variant="overline" tone="warningText">
              I owe
            </Text>
            <Text variant="amountL" tone={iOwe > 0 ? 'warningText' : 'text'} style={styles.summaryAmount}>
              {formatMoney(iOwe)}
            </Text>
          </Card>
        </Animated.View>

        <View style={styles.segmentWrap}>
          <SegmentedControl
            value={tab}
            onChange={setTab}
            options={[
              { value: 'open', label: 'Open', count: openList.length },
              { value: 'settled', label: 'Settled', count: settledList.length },
            ]}
          />
        </View>

        <View style={styles.content}>
          {ious.isPending ? (
            <Card>
              <SkeletonList count={3} />
            </Card>
          ) : ious.isError && !ious.data ? (
            <ErrorState message={errorMessage(ious.error)} onRetry={() => void ious.refetch()} />
          ) : visible.length === 0 ? (
            <EmptyState
              icon="users"
              title={tab === 'open' ? 'All square' : 'No settled records yet'}
              message={
                tab === 'open'
                  ? 'Keep track of money you lent to friends or borrowed—with partial repayments and one-tap settle.'
                  : 'Once an IOU is fully repaid, it moves here for your records.'
              }
              actionLabel={tab === 'open' ? 'Add record' : undefined}
              onAction={tab === 'open' ? () => setCreating(true) : undefined}
            />
          ) : (
            <View style={styles.stack}>
              {visible.map((iou, i) => {
                const remaining = Math.max(0, iou.amount - iou.paidAmount);
                const ratio = iou.amount > 0 ? Math.min(1, iou.paidAmount / iou.amount) : 0;
                const isLent = iou.direction === 'lent';
                const isOverdue = !iou.settled && !!iou.dueDate && iou.dueDate < today;
                return (
                  <Animated.View key={iou.id} entering={enterCard(i + 1)}>
                    <Card onPress={iou.settled ? () => setActive(iou) : undefined}>
                      <View style={styles.rowTop}>
                        <IconBadge
                          icon={isLent ? 'arrow-up-right' : 'arrow-down-left'}
                          color={isLent ? t.colors.primary : t.colors.warning}
                          size={40}
                        />
                        <View style={styles.flex}>
                          <View style={styles.titleRow}>
                            <Text variant="cardTitle" numberOfLines={1} style={styles.flex}>
                              {iou.personName}
                            </Text>
                            <Pill label={isLent ? 'Lent' : 'Borrowed'} tone={isLent ? 'primary' : 'warning'} />
                          </View>
                          <Text variant="caption" tone={isOverdue ? 'dangerText' : 'textSecondary'}>
                            {iou.settled
                              ? `Settled ${iou.settledOn ? formatDayMonth(iou.settledOn, today) : ''}`
                              : iou.dueDate
                                ? dueLabel(iou.dueDate, today)
                                : `Added ${formatDayMonth(iou.date, today)}`}
                          </Text>
                        </View>
                        <View style={styles.amountCol}>
                          <Text variant="amount" tone={iou.settled ? 'textSecondary' : isLent ? 'primaryStrong' : 'warningText'}>
                            {formatMoney(iou.settled ? iou.amount : remaining)}
                          </Text>
                          {!iou.settled && iou.paidAmount > 0 ? (
                            <Text variant="caption" tone="textTertiary">
                              of {formatMoney(iou.amount)}
                            </Text>
                          ) : null}
                        </View>
                      </View>

                      {iou.note ? (
                        <Text variant="caption" tone="textSecondary" style={styles.note}>
                          {iou.note}
                        </Text>
                      ) : null}

                      {!iou.settled && iou.paidAmount > 0 ? (
                        <View style={styles.progressWrap}>
                          <ProgressBar value={ratio} color={isLent ? t.colors.primary : t.colors.warning} height={6} />
                        </View>
                      ) : null}

                      {!iou.settled ? (
                        <View style={styles.cardFooter}>
                          <Button
                            label={iou.paidAmount > 0 ? 'Record payment' : isLent ? 'Mark received' : 'Record repayment'}
                            variant="secondary"
                            icon="check"
                            onPress={() => setActive(iou)}
                          />
                        </View>
                      ) : null}
                    </Card>
                  </Animated.View>
                );
              })}
            </View>
          )}
        </View>
      </Screen>

      <Fab label="Add IOU" onPress={() => setCreating(true)} />

      <BottomSheet visible={creating} onClose={() => setCreating(false)} title="New lend / borrow">
        {creating ? <NewIouForm onClose={() => setCreating(false)} /> : null}
      </BottomSheet>

      <BottomSheet
        visible={active !== null}
        onClose={() => setActive(null)}
        title={active ? `${active.direction === 'lent' ? 'Lent to' : 'Borrowed from'} ${active.personName}` : ''}>
        {active ? <IouDetailSheet key={active.id} iou={active} onClose={() => setActive(null)} /> : null}
      </BottomSheet>
    </>
  );
}

function NewIouForm({ onClose }: { onClose: () => void }) {
  const styles = useStyles();
  const today = useToday();
  const create = useCreateIou();
  const toast = useToast();

  const [direction, setDirection] = useState<IouDirection>('lent');
  const [personName, setPersonName] = useState('');
  const [amountText, setAmountText] = useState('');
  const [note, setNote] = useState('');
  const [dueDate, setDueDate] = useState<string | null>(null);
  const [error, setError] = useState<string>();

  const submit = () => {
    const clean = personName.trim();
    if (!clean) return setError('Enter the person’s name');
    const amount = parseMoneyInput(amountText);
    if (!amount || amount <= 0) return setError('Enter an amount');

    setError(undefined);
    create.mutate(
      { direction, personName: clean, amount, note, date: today, dueDate },
      {
        onSuccess: () => {
          haptics.success();
          toast.success(direction === 'lent' ? `Recorded lent to ${clean}` : `Recorded borrowed from ${clean}`);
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
        value={direction}
        onChange={setDirection}
        options={[
          { value: 'lent', label: 'I lent' },
          { value: 'borrowed', label: 'I borrowed' },
        ]}
      />
      <AmountInput value={amountText} onChangeText={setAmountText} autoFocus label="Amount" />
      <TextField
        label={direction === 'lent' ? 'Who did you lend to?' : 'Who did you borrow from?'}
        value={personName}
        onChangeText={setPersonName}
        placeholder="e.g. Rahim, Karim, Office colleague"
        maxLength={60}
      />
      <TextField label="Note (optional)" value={note} onChangeText={setNote} placeholder="e.g. Lunch split, bike repair" maxLength={200} />
      <View style={styles.pickerBlock}>
        <Text variant="label" tone="textSecondary">
          Expected return date (optional)
        </Text>
        <DueDateField value={dueDate} onChange={setDueDate} allowNone />
      </View>
      <Button label="Save record" size="lg" fullWidth loading={create.isPending} onPress={submit} />
    </View>
  );
}

function IouDetailSheet({ iou, onClose }: { iou: Iou; onClose: () => void }) {
  const styles = useStyles();
  const today = useToday();
  const toast = useToast();
  const confirm = useConfirm();
  const recordPayment = useRecordIouPayment();
  const remove = useDeleteIou();
  const payments = useIouPayments(iou.id);
  const wallets = useWallets();

  const remaining = Math.max(0, iou.amount - iou.paidAmount);
  const [amountText, setAmountText] = useState(remaining > 0 ? toMoneyInput(remaining) : '');
  const [note, setNote] = useState('');
  const [logExpense, setLogExpense] = useState(iou.direction === 'borrowed');
  const [walletId, setWalletId] = useState<string>('none');
  const [error, setError] = useState<string>();

  const parsedInput = parseMoneyInput(amountText);

  const submit = () => {
    if (!parsedInput || parsedInput <= 0) return setError('Enter a payment amount');
    if (parsedInput > remaining) return setError(`Remaining balance is ${formatMoney(remaining)}`);
    setError(undefined);
    recordPayment.mutate(
      {
        iouId: iou.id,
        amount: parsedInput,
        note,
        date: today,
        logExpense: iou.direction === 'borrowed' && logExpense,
        walletId: walletId === 'none' ? null : walletId,
      },
      {
        onSuccess: ({ data, alerts }) => {
          haptics.success();
          const budgetMsg = alertToast(alerts);
          if (budgetMsg) {
            haptics.warning();
            toast.warning(data.settled ? `Settled · ${budgetMsg}` : budgetMsg);
          } else {
            toast.success(data.settled ? `Settled with ${iou.personName}` : `Recorded ${formatMoney(parsedInput)}`);
          }
          onClose();
        },
        onError: (err) => setError(errorMessage(err)),
      },
    );
  };

  const destroy = async () => {
    const ok = await confirm({
      title: `Delete record with ${iou.personName}?`,
      message: 'This removes the IOU and its repayment history. Any expenses already logged stay untouched.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    remove.mutate(iou.id, {
      onSuccess: () => {
        toast.success('Record deleted');
        onClose();
      },
      onError: (err) => toast.error(errorMessage(err)),
    });
  };

  return (
    <View style={styles.sheet}>
      <FormError message={error} />
      {!iou.settled ? (
        <>
          <Text variant="caption" tone="textSecondary" align="center">
            Remaining: {formatMoney(remaining)} of {formatMoney(iou.amount)}
          </Text>
          <AmountInput value={amountText} onChangeText={setAmountText} label="Payment amount" onSubmitEditing={submit} />
          <TextField label="Note (optional)" value={note} onChangeText={setNote} placeholder="e.g. bKash, cash" maxLength={150} />
          {iou.direction === 'borrowed' ? (
            <>
              <SwitchRow
                label="Add repayment to expenses"
                description="Logs an expense under “Other” for today"
                value={logExpense}
                onValueChange={setLogExpense}
              />
              {logExpense && wallets.data && wallets.data.length > 0 ? (
                <ChipGroup
                  scroll
                  accessibilityLabel="Paid from wallet"
                  value={walletId}
                  onChange={setWalletId}
                  options={[{ value: 'none', label: 'No wallet' }, ...wallets.data.map((w) => ({ value: w.id, label: w.name }))]}
                />
              ) : null}
            </>
          ) : null}
          <Button
            label={parsedInput !== null && parsedInput >= remaining ? 'Settle full balance' : 'Record partial payment'}
            size="lg"
            fullWidth
            loading={recordPayment.isPending}
            onPress={submit}
          />
        </>
      ) : (
        <Card tone="tinted">
          <Text variant="callout" tone="primaryStrong" align="center">
            Fully settled ({formatMoney(iou.amount)})
            {iou.settledOn ? ` on ${formatDayMonth(iou.settledOn, today)}` : ''}
          </Text>
        </Card>
      )}

      {payments.data && payments.data.length > 0 ? (
        <View style={styles.historyBlock}>
          <Text variant="overline" tone="textSecondary">
            Payment history
          </Text>
          <View style={styles.historyList}>
            {payments.data.map((p, i) => (
              <View key={p.id}>
                <View style={styles.historyRow}>
                  <View style={styles.flex}>
                    <Text variant="callout">{p.note || (iou.direction === 'lent' ? 'Received' : 'Repaid')}</Text>
                    <Text variant="caption" tone="textSecondary">
                      {formatDayMonth(p.date, today)}
                      {p.expenseId ? ' · Logged to expenses' : ''}
                    </Text>
                  </View>
                  <Text variant="amountSmall">{formatMoney(p.amount)}</Text>
                </View>
                {i < payments.data.length - 1 ? <Divider /> : null}
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <Button label="Delete record" variant="dangerGhost" icon="trash-2" fullWidth onPress={() => void destroy()} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  summaryRow: { flexDirection: 'row', gap: t.space.md, marginTop: t.space.xs },
  summaryCard: { flex: 1, padding: t.space.lg },
  summaryAmount: { marginTop: t.space.xs },
  segmentWrap: { marginTop: t.space.lg },
  content: { marginTop: t.space.lg },
  stack: { gap: t.space.md },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  amountCol: { alignItems: 'flex-end' },
  note: { marginTop: t.space.sm },
  progressWrap: { marginTop: t.space.md },
  cardFooter: { marginTop: t.space.md, alignItems: 'flex-start' },
  sheet: { gap: t.space.lg, paddingBottom: t.space.xs },
  pickerBlock: { gap: t.space.sm },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.md,
    backgroundColor: t.colors.surfaceMuted,
    padding: t.space.md,
    borderRadius: t.radius.md,
  },
  historyBlock: { gap: t.space.sm },
  historyList: { backgroundColor: t.colors.surfaceMuted, borderRadius: t.radius.md, paddingHorizontal: t.space.md },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, paddingVertical: t.space.sm },
}));
