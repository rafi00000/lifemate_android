import { useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, View, type TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useConfirm } from '@/components/feedback/dialog';
import { SkeletonList } from '@/components/feedback/skeleton';
import { EmptyState, ErrorState } from '@/components/feedback/states';
import { useToast } from '@/components/feedback/toast';
import { StackHeader } from '@/components/layout/headers';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/icon-button';
import { Divider } from '@/components/ui/misc';
import { ProgressBar } from '@/components/ui/progress';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import {
  useAddItem,
  useClearPurchased,
  useDeleteItem,
  useDeleteList,
  useGroceryList,
  useRenameList,
  useRestoreGroceryItems,
  useToggleItem,
  useUpdateItem,
} from '@/features/groceries/api';
import { CheckoutCartSheet } from '@/features/groceries/checkout-sheet';
import { ItemRow } from '@/features/groceries/item-row';
import { ItemSheet } from '@/features/groceries/item-sheet';
import { parseQuickItem } from '@/features/groceries/parse-item';
import { ShareSheet } from '@/features/groceries/share-sheet';
import { errorMessage } from '@/services/api/errors';
import { makeStyles, useTheme } from '@/theme';
import type { GroceryItem } from '@/types/api';
import { goBack } from '@/utils/navigation';

export default function GroceryListScreen() {
  const t = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const list = useGroceryList(id);
  const add = useAddItem(id);
  const toggle = useToggleItem(id);
  const updateItem = useUpdateItem(id);
  const deleteItem = useDeleteItem(id);
  const clear = useClearPurchased(id);
  const restoreItems = useRestoreGroceryItems(id);
  const rename = useRenameList(id);
  const deleteList = useDeleteList();
  const confirm = useConfirm();
  const toast = useToast();

  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<GroceryItem | null>(null);
  const [menu, setMenu] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const inputRef = useRef<TextInput>(null);

  const items = useMemo(() => list.data?.items ?? [], [list.data]);
  const pending = useMemo(() => items.filter((i) => !i.purchased), [items]);
  const bought = useMemo(() => items.filter((i) => i.purchased), [items]);

  const onError = useCallback((err: unknown) => toast.error(errorMessage(err)), [toast]);

  const onTogglePending = useCallback(
    (it: GroceryItem) => toggle.mutate({ id: it.id, purchased: true }, { onError }),
    [toggle, onError],
  );
  const onToggleBought = useCallback(
    (it: GroceryItem) => toggle.mutate({ id: it.id, purchased: false }, { onError }),
    [toggle, onError],
  );

  const submit = () => {
    if (!draft.trim()) return;
    add.mutate(parseQuickItem(draft), { onError });
    setDraft('');
    inputRef.current?.focus();
  };

  const removeItem = (item: GroceryItem) => {
    setEditing(null);
    deleteItem.mutate(item.id, {
      onSuccess: () =>
        toast.success(`${item.name} removed`, {
          label: 'Undo',
          onPress: () => add.mutate({ name: item.name, quantity: item.quantity, unit: item.unit }, { onError }),
        }),
      onError,
    });
  };

  const clearCart = async () => {
    const ok = await confirm({
      title: `Clear ${bought.length} bought item${bought.length === 1 ? '' : 's'}?`,
      message: 'You can undo this immediately if needed.',
      confirmLabel: 'Clear',
      destructive: true,
    });
    if (!ok) return;
    clear.mutate(undefined, {
      onSuccess: ({ removed, restoredItems }) => {
        if (removed === 0) return;
        toast.success(`Cleared ${removed} bought item${removed === 1 ? '' : 's'}`, {
          label: 'Undo',
          onPress: () => restoreItems.mutate(restoredItems, { onError }),
        });
      },
      onError,
    });
  };

  const destroyList = async () => {
    setMenu(false);
    if (
      !(await confirm({
        title: `Delete “${list.data?.name}”?`,
        message: 'All items in this list will be deleted.',
        confirmLabel: 'Delete',
        destructive: true,
      }))
    ) {
      return;
    }
    deleteList.mutate(id, {
      onSuccess: () => {
        toast.success('List deleted');
        goBack();
      },
      onError,
    });
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await list.refetch();
    } finally {
      setRefreshing(false);
    }
  };

  if (list.isError && !list.data) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <StackHeader title="List" />
        <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
      </View>
    );
  }

  const data = list.data;
  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingTop: insets.top }}>
        <StackHeader
          title={data?.name ?? 'List'}
          right={
            data ? (
              <>
                <IconButton icon="share-2" label="Share or import items" onPress={() => setSharing(true)} />
                <IconButton icon="more-vertical" label="List options" onPress={() => setMenu(true)} />
              </>
            ) : null
          }
        />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: 24 }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} tintColor={t.colors.primary} colors={[t.colors.primary]} />
        }>
        {list.isPending && !data ? (
          <SkeletonList count={6} />
        ) : !data ? (
          <EmptyState
            icon="shopping-cart"
            title="List not found"
            message="This grocery list may have been deleted."
            actionLabel="Go back"
            actionIcon="arrow-left"
            onAction={() => goBack()}
          />
        ) : (
          <>
            {items.length > 0 ? (
              <View style={styles.progressRow}>
                <ProgressBar value={bought.length / items.length} color={pending.length === 0 ? t.colors.success : t.colors.primary} style={styles.flex} />
                <Text variant="label" tone="textSecondary">
                  {bought.length}/{items.length}
                </Text>
              </View>
            ) : null}

            {pending.length === 0 && bought.length === 0 ? (
              <EmptyState icon="shopping-cart" title="This list is empty" message="Type items below. Try “2 kg rice”, “500 ml milk”, or “eggs x12”." compact />
            ) : pending.length === 0 ? (
              <EmptyState icon="check" title="All bought" message="Nice. Clear the cart when you’re home." compact />
            ) : (
              <Card padded={false}>
                <View style={styles.inner}>
                  {pending.map((item, i) => (
                    <View key={item.id}>
                      {i > 0 ? <Divider inset={38} /> : null}
                      <ItemRow item={item} onToggle={onTogglePending} onPress={setEditing} />
                    </View>
                  ))}
                </View>
              </Card>
            )}

            {bought.length > 0 ? (
              <>
                <View style={styles.cartHeader}>
                  <Text variant="overline" tone="textSecondary">
                    In the cart · {bought.length}
                  </Text>
                  <Pressable
                    onPress={() => void clearCart()}
                    hitSlop={10}
                    style={({ pressed }) => pressed && { opacity: 0.65 }}
                    accessibilityRole="button"
                    accessibilityLabel="Clear bought items">
                    <Text variant="label" tone="textSecondary">
                      Clear
                    </Text>
                  </Pressable>
                </View>
                <Button
                  label={`Checkout cart (${bought.length}) → Log expense`}
                  variant="secondary"
                  icon="credit-card"
                  fullWidth
                  onPress={() => setCheckoutOpen(true)}
                  style={styles.checkoutBtn}
                />
                <Card padded={false} tone="muted">
                  <View style={styles.inner}>
                    {bought.map((item, i) => (
                      <View key={item.id}>
                        {i > 0 ? <Divider inset={38} /> : null}
                        <ItemRow item={item} onToggle={onToggleBought} onPress={setEditing} />
                      </View>
                    ))}
                  </View>
                </Card>
              </>
            ) : null}
          </>
        )}
      </ScrollView>

      {data ? (
        <View style={[styles.addBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <View style={styles.flex}>
            <TextField
              ref={inputRef}
              value={draft}
              onChangeText={setDraft}
              placeholder="Add item, e.g. 2 kg rice"
              icon="plus"
              returnKeyType="done"
              blurOnSubmit={false}
              onSubmitEditing={submit}
              maxLength={100}
              accessibilityLabel="New item"
              testID="grocery-add-input"
            />
          </View>
          <IconButton icon="arrow-up" label="Add item" variant="filled" size={48} onPress={submit} disabled={!draft.trim()} testID="grocery-add-submit" />
        </View>
      ) : null}

      <ItemSheet
        item={editing}
        onClose={() => setEditing(null)}
        onDelete={() => editing && removeItem(editing)}
        onSave={(input) => {
          if (editing) updateItem.mutate({ id: editing.id, input }, { onError });
          setEditing(null);
        }}
      />
      {data ? <ShareSheet list={data} visible={sharing} onClose={() => setSharing(false)} /> : null}
      {data ? <CheckoutCartSheet list={data} boughtCount={bought.length} visible={checkoutOpen} onClose={() => setCheckoutOpen(false)} /> : null}
      <BottomSheet visible={menu} onClose={() => setMenu(false)} title="List options">
        {data ? (
          <ListOptionsForm
            initialName={data.name}
            pending={rename.isPending}
            onRename={(name) => rename.mutate(name, { onSuccess: () => setMenu(false), onError })}
            onDelete={() => void destroyList()}
          />
        ) : null}
      </BottomSheet>
    </KeyboardAvoidingView>
  );
}

function ListOptionsForm({
  initialName,
  pending,
  onRename,
  onDelete,
}: {
  initialName: string;
  pending: boolean;
  onRename: (name: string) => void;
  onDelete: () => void;
}) {
  const styles = useStyles();
  const [name, setName] = useState(initialName);
  return (
    <View style={styles.menu}>
      <TextField label="Name" value={name} onChangeText={setName} maxLength={60} />
      <Button
        label="Rename"
        variant="secondary"
        loading={pending}
        disabled={!name.trim() || name.trim() === initialName}
        onPress={() => {
          if (name.trim()) onRename(name.trim());
        }}
      />
      <Button label="Delete list" variant="dangerGhost" icon="trash-2" onPress={onDelete} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  flex: { flex: 1 },
  content: { paddingHorizontal: t.gutter, paddingTop: t.space.sm, maxWidth: 640, width: '100%', alignSelf: 'center' },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, marginBottom: t.space.lg },
  inner: { paddingHorizontal: t.space.lg },
  cartHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: t.space.xxl, marginBottom: t.space.sm, paddingHorizontal: t.space.xs },
  cartActions: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  checkoutBtn: { marginBottom: t.space.md },
  addBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    paddingHorizontal: t.gutter,
    paddingTop: t.space.md,
    backgroundColor: t.colors.background,
    borderTopWidth: 1,
    borderTopColor: t.colors.border,
  },
  menu: { gap: t.space.md, paddingBottom: t.space.xs },
}));
