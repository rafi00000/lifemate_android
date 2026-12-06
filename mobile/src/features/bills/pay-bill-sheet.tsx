import { useState } from 'react';
import { View } from 'react-native';
import { useToast } from '@/components/feedback/toast';
import { AmountInput } from '@/components/ui/amount-input';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { ChipGroup } from '@/components/ui/chip';
import { Calendar } from '@/components/ui/date-picker';
import { IconBadge } from '@/components/ui/misc';
import { SwitchRow } from '@/components/ui/switch-row';
import { Text } from '@/components/ui/text';
import { useAllCategories } from '@/features/categories/api';
import { FormError } from '@/features/forms/form-error';
import { alertToast } from '@/features/money/budget-copy';
import { useWallets } from '@/features/wallets/api';
import { useRetained } from '@/hooks/use-retained';
import { errorMessage } from '@/services/api/errors';
import { makeStyles } from '@/theme';
import type { Bill } from '@/types/api';
import { addDays, dueLabel, formatDayMonth, nextOccurrence, todayString } from '@/utils/date';
import { haptics } from '@/utils/haptics';
import { formatMoney, parseMoneyInput, toMoneyInput } from '@/utils/money';
import { usePayBill, useUndoBillPayment } from './api';

interface PayBillSheetProps {
  bill: Bill | null;
  onClose: () => void;
}

/**
 * Confirms a bill payment with editable variable amount (e.g. electricity/gas)
 * and payment date, optionally logging it as an expense atomically.
 */
export function PayBillSheet({ bill, onClose }: PayBillSheetProps) {
  const shown = useRetained(bill);
  return (
    <BottomSheet visible={!!bill} onClose={onClose} title="Mark as paid">
      {shown ? <PayBillPanel key={shown.id} bill={shown} onClose={onClose} /> : null}
    </BottomSheet>
  );
}

function PayBillPanel({ bill, onClose }: { bill: Bill; onClose: () => void }) {
  const styles = useStyles();
  const toast = useToast();
  const pay = usePayBill();
  const undo = useUndoBillPayment();
  const [today] = useState(todayString);
  const [amountText, setAmountText] = useState(toMoneyInput(bill.amount));
  const [paidOn, setPaidOn] = useState(today);
  const [pickDate, setPickDate] = useState(false);
  const [logExpense, setLogExpense] = useState(true);
  const [walletId, setWalletId] = useState<string>('none');
  const wallets = useWallets();
  const { getMeta } = useAllCategories();
  const [error, setError] = useState<string>();
  const meta = getMeta(bill.category);

  const parsedAmount = parseMoneyInput(amountText);
  const yesterday = addDays(today, -1);
  const dateChoice = paidOn === today ? 'today' : paidOn === yesterday ? 'yesterday' : 'pick';

  const confirm = () => {
    if (parsedAmount === null) {
      setError('Enter a valid payment amount, e.g. 1200');
      return;
    }
    setError(undefined);
    pay.mutate(
      { bill, logExpense, amount: parsedAmount, paidOn, walletId: walletId === 'none' ? null : walletId },
      {
        onSuccess: ({ data: updated, alerts }) => {
          haptics.success();
          onClose();
          const budgetMsg = alertToast(alerts);
          if (budgetMsg) {
            haptics.warning();
            toast.warning(budgetMsg);
            return;
          }
          const next = bill.recurrence !== 'none' ? ` Next due ${formatDayMonth(updated.dueDate)}.` : '';
          toast.success(`${bill.name} paid.${next}`, {
            label: 'Undo',
            onPress: () => undo.mutate(bill.id, { onError: (err) => toast.error(errorMessage(err)) }),
          });
        },
        onError: (err) => {
          // Keep the sheet open on error so the user can retry or adjust values.
          setError(errorMessage(err));
        },
      },
    );
  };

  return (
    <View style={styles.body}>
      <FormError message={error} />
      <View style={styles.summary}>
        <IconBadge icon={meta.icon} color={meta.color} size={44} />
        <View style={styles.flex}>
          <Text variant="cardTitle">{bill.name}</Text>
          <Text variant="caption" tone="textSecondary">
            {dueLabel(bill.dueDate, today)}
          </Text>
        </View>
      </View>

      <AmountInput
        value={amountText}
        onChangeText={(v) => {
          setAmountText(v);
          if (error) setError(undefined);
        }}
      />

      <ChipGroup
        scroll
        accessibilityLabel="Payment date"
        value={pickDate ? 'pick' : dateChoice}
        onChange={(v) => {
          if (v === 'pick') return setPickDate(true);
          setPickDate(false);
          setPaidOn(v === 'today' ? today : yesterday);
        }}
        options={[
          { value: 'today', label: 'Paid today', icon: 'sun' },
          { value: 'yesterday', label: 'Yesterday', icon: 'rotate-ccw' },
          { value: 'pick', label: dateChoice === 'pick' ? formatDayMonth(paidOn, today) : 'Other day', icon: 'calendar' },
        ]}
      />
      {pickDate ? (
        <Calendar
          value={paidOn}
          onChange={(d) => {
            setPaidOn(d);
            setPickDate(false);
          }}
        />
      ) : null}

      {bill.recurrence !== 'none' ? (
        <Text variant="callout" tone="textSecondary">
          After paying, this bill moves to its next due date: {formatDayMonth(nextOccurrence(bill.dueDate, bill.recurrence, bill.anchorDay), today)}.
        </Text>
      ) : null}
      <SwitchRow
        label="Add to expenses"
        description={`Counts towards ${meta.label.toLowerCase()} spending.`}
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
      <Button
        label={parsedAmount !== null ? `Paid ${formatMoney(parsedAmount)}` : 'Mark as paid'}
        icon="check"
        size="lg"
        fullWidth
        onPress={confirm}
        loading={pay.isPending}
        testID="bill-pay-confirm"
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.lg, paddingBottom: t.space.xs },
  summary: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  flex: { flex: 1, gap: 2 },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.md,
    padding: t.space.lg,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.surfaceMuted,
  },
}));
