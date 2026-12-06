import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useConfirm } from '@/components/feedback/dialog';
import { SkeletonList } from '@/components/feedback/skeleton';
import { EmptyState, ErrorState } from '@/components/feedback/states';
import { useToast } from '@/components/feedback/toast';
import { AmountInput } from '@/components/ui/amount-input';
import { Button } from '@/components/ui/button';
import { ChipGroup } from '@/components/ui/chip';
import { Calendar } from '@/components/ui/date-picker';
import { IconButton } from '@/components/ui/icon-button';
import { ReceiptPicker } from '@/components/ui/receipt-picker';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { useAllCategories } from '@/features/categories/api';
import { EditorScaffold } from '@/features/forms/editor-scaffold';
import { FormError } from '@/features/forms/form-error';
import { FormSection } from '@/features/forms/form-section';
import { useDeleteExpense, useExpense, useUpdateExpense } from '@/features/money/api';
import { alertToast } from '@/features/money/budget-copy';
import { useWallets } from '@/features/wallets/api';
import { errorMessage } from '@/services/api/errors';
import { deleteReceiptPhoto } from '@/services/receipts/storage';
import type { Expense, ExpenseCategory } from '@/types/api';
import { formatLongDate } from '@/utils/date';
import { parseMoneyInput, toMoneyInput } from '@/utils/money';
import { goBack } from '@/utils/navigation';

/** Edit or delete an existing expense loaded directly from local SQLite. */
export default function ExpenseEditorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: expense, isPending, isError, error, refetch } = useExpense(id);

  if (isPending) {
    return (
      <EditorScaffold title="Edit expense" footer={null}>
        <SkeletonList count={4} />
      </EditorScaffold>
    );
  }
  if (isError && !expense) {
    return (
      <EditorScaffold title="Expense" footer={null}>
        <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
      </EditorScaffold>
    );
  }
  if (!expense) {
    return (
      <EditorScaffold title="Expense" footer={null}>
        <EmptyState
          icon="search"
          title="Expense not found"
          message="This expense may have been deleted."
          actionLabel="Go back"
          actionIcon="arrow-left"
          onAction={() => goBack()}
        />
      </EditorScaffold>
    );
  }
  return <ExpenseForm key={expense.id} expense={expense} />;
}

function ExpenseForm({ expense }: { expense: Expense }) {
  const update = useUpdateExpense();
  const remove = useDeleteExpense();
  const { options: categoryOptions } = useAllCategories();
  const wallets = useWallets();
  const confirm = useConfirm();
  const toast = useToast();
  const [amount, setAmount] = useState(toMoneyInput(expense.amount));
  const [category, setCategory] = useState<ExpenseCategory>(expense.category);
  const [walletId, setWalletId] = useState<string>(expense.walletId ?? 'none');
  const [date, setDate] = useState(expense.date);
  const [showCalendar, setShowCalendar] = useState(false);
  const [note, setNote] = useState(expense.note);
  const [receiptUri, setReceiptUri] = useState<string | null>(expense.receiptUri);
  const [error, setError] = useState<string>();

  const save = () => {
    const minor = parseMoneyInput(amount);
    if (minor === null) return setError('Enter an amount like 250 or 99.50');
    setError(undefined);
    const oldReceipt = expense.receiptUri;
    update.mutate(
      {
        id: expense.id,
        input: { amount: minor, category, date, note: note.trim(), receiptUri, walletId: walletId === 'none' ? null : walletId },
      },
      {
        onSuccess: ({ alerts }) => {
          if (oldReceipt && oldReceipt !== receiptUri) void deleteReceiptPhoto(oldReceipt);
          const msg = alertToast(alerts);
          if (msg) toast.warning(msg);
          else toast.success('Expense updated');
          goBack();
        },
        onError: (err) => setError(errorMessage(err)),
      },
    );
  };

  const destroy = async () => {
    if (!(await confirm({ title: 'Delete this expense?', message: 'Your monthly totals will update.', confirmLabel: 'Delete', destructive: true }))) return;
    remove.mutate(expense.id, {
      onSuccess: () => {
        if (expense.receiptUri) void deleteReceiptPhoto(expense.receiptUri);
        toast.success('Expense deleted');
        goBack();
      },
      onError: (err) => toast.error(errorMessage(err)),
    });
  };

  return (
    <EditorScaffold
      title="Edit expense"
      headerRight={<IconButton icon="trash-2" label="Delete expense" tone="dangerText" onPress={destroy} />}
      footer={<Button label="Save changes" size="lg" fullWidth onPress={save} loading={update.isPending} />}>
      <FormError message={error} />
      <AmountInput
        value={amount}
        onChangeText={(v) => {
          setAmount(v);
          if (error) setError(undefined);
        }}
      />
      {expense.bill ? (
        <Text variant="caption" tone="textSecondary" align="center">
          Logged from a bill payment.
        </Text>
      ) : null}
      <FormSection label="Category" icon="tag">
        <ChipGroup<ExpenseCategory> scroll options={categoryOptions} value={category} onChange={setCategory} />
      </FormSection>
      {wallets.data && wallets.data.length > 0 ? (
        <FormSection label="Wallet" icon="credit-card">
          <ChipGroup
            scroll
            value={walletId}
            onChange={setWalletId}
            options={[{ value: 'none', label: 'No wallet' }, ...wallets.data.map((w) => ({ value: w.id, label: w.name }))]}
          />
        </FormSection>
      ) : null}
      <FormSection label="Date" icon="calendar">
        <Button
          label={showCalendar ? `Hide calendar · ${formatLongDate(date)}` : formatLongDate(date)}
          icon="calendar"
          variant="secondary"
          onPress={() => setShowCalendar((s) => !s)}
        />
        {showCalendar ? (
          <Calendar
            value={date}
            onChange={(d) => {
              setDate(d);
              setShowCalendar(false);
            }}
          />
        ) : null}
      </FormSection>
      <FormSection label="Note" icon="edit-3">
        <TextField value={note} onChangeText={setNote} placeholder="What was it for?" maxLength={200} />
      </FormSection>
      <FormSection label="Receipt photo" icon="camera">
        <ReceiptPicker uri={receiptUri} onChange={setReceiptUri} />
      </FormSection>
    </EditorScaffold>
  );
}
