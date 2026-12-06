import { useState } from 'react';
import { View } from 'react-native';
import { useToast } from '@/components/feedback/toast';
import { AmountInput } from '@/components/ui/amount-input';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { ChipGroup } from '@/components/ui/chip';
import { Switch } from '@/components/ui/switch';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { useAllCategories } from '@/features/categories/api';
import { FormError } from '@/features/forms/form-error';
import { alertToast } from '@/features/money/budget-copy';
import { errorMessage } from '@/services/api/errors';
import { makeStyles } from '@/theme';
import type { ExpenseCategory, GroceryListDetail } from '@/types/api';
import { todayString } from '@/utils/date';
import { haptics } from '@/utils/haptics';
import { formatMoney, parseMoneyInput } from '@/utils/money';
import { useCheckoutCart } from './api';

interface CheckoutCartSheetProps {
  list: GroceryListDetail;
  boughtCount: number;
  visible: boolean;
  onClose: () => void;
}

/**
 * One-tap Grocery Checkout -> Expense: turns a finished shopping trip into an
 * Expense and optionally clears bought items atomically in local SQLite.
 */
export function CheckoutCartSheet({ list, boughtCount, visible, onClose }: CheckoutCartSheetProps) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Checkout & log expense">
      <CheckoutForm list={list} boughtCount={boughtCount} onClose={onClose} />
    </BottomSheet>
  );
}

function CheckoutForm({ list, boughtCount, onClose }: Omit<CheckoutCartSheetProps, 'visible'>) {
  const styles = useStyles();
  const toast = useToast();
  const checkout = useCheckoutCart(list.id);
  const { options: categoryOptions } = useAllCategories();

  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('food');
  const [note, setNote] = useState(`${list.name} (${boughtCount} item${boughtCount === 1 ? '' : 's'})`);
  const [clearCart, setClearCart] = useState(true);
  const [error, setError] = useState<string>();

  const submit = () => {
    const minor = parseMoneyInput(amount);
    if (minor === null) return setError('Enter the total amount spent, e.g. 1450');
    setError(undefined);

    checkout.mutate(
      {
        amount: minor,
        category,
        date: todayString(),
        note: note.trim() || list.name,
        clearCart,
      },
      {
        onSuccess: ({ alerts }) => {
          haptics.success();
          onClose();
          const budgetMsg = alertToast(alerts);
          if (budgetMsg) {
            haptics.warning();
            toast.warning(budgetMsg);
          } else {
            toast.success(`${formatMoney(minor)} logged to expenses`);
          }
        },
        onError: (err) => setError(errorMessage(err)),
      },
    );
  };

  return (
    <View style={styles.body}>
      <FormError message={error} />
      <Text variant="callout" tone="textSecondary">
        Log your {list.name} trip directly into Money in one tap.
      </Text>
      <AmountInput
        value={amount}
        onChangeText={(v) => {
          setAmount(v);
          if (error) setError(undefined);
        }}
        autoFocus
      />
      <ChipGroup<ExpenseCategory>
        scroll
        accessibilityLabel="Expense category"
        options={categoryOptions}
        value={category}
        onChange={setCategory}
      />
      <TextField label="Note" value={note} onChangeText={setNote} maxLength={200} icon="edit-3" />
      <View style={styles.toggle}>
        <View style={styles.flex}>
          <Text variant="bodyMedium">Clear {boughtCount} bought item{boughtCount === 1 ? '' : 's'}</Text>
          <Text variant="caption" tone="textSecondary">
            Empties the cart after logging the expense.
          </Text>
        </View>
        <Switch value={clearCart} onValueChange={setClearCart} accessibilityLabel="Clear bought items after checkout" />
      </View>
      <Button
        label="Log expense"
        icon="check-circle"
        size="lg"
        fullWidth
        loading={checkout.isPending}
        onPress={submit}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.lg, paddingBottom: t.space.xs },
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
