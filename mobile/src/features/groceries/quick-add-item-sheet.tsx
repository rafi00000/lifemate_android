import { useState } from 'react';
import { View } from 'react-native';
import { useToast } from '@/components/feedback/toast';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { ChipGroup } from '@/components/ui/chip';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { errorMessage } from '@/services/api/errors';
import { makeStyles } from '@/theme';
import { useAddItem, useCreateList, useGroceryLists } from './api';
import { parseQuickItem } from './parse-item';

interface QuickAddGrocerySheetProps {
  visible: boolean;
  onClose: () => void;
}

/** Lets Today's "Grocery" Quick Action add an item in 2 taps without leaving Home. */
export function QuickAddGrocerySheet({ visible, onClose }: QuickAddGrocerySheetProps) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Add grocery item">
      <QuickAddGroceryForm onClose={onClose} />
    </BottomSheet>
  );
}

function QuickAddGroceryForm({ onClose }: { onClose: () => void }) {
  const styles = useStyles();
  const toast = useToast();
  const lists = useGroceryLists();
  const createList = useCreateList();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const activeListId = selectedId ?? lists.data?.[0]?.id ?? '';
  const addItem = useAddItem(activeListId);
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();

  const submit = async () => {
    const clean = text.trim();
    if (!clean) return setError('Enter an item, e.g. 2 kg rice');
    setError(undefined);
    try {
      let targetId = activeListId;
      if (!targetId) {
        const created = await createList.mutateAsync('Groceries');
        targetId = created.id;
      }
      const parsed = parseQuickItem(clean);
      if (targetId === activeListId) {
        await addItem.mutateAsync(parsed);
      } else {
        // Fallback when list was just created inside this submit
        const { addGroceryItem } = await import('@/db/repositories/groceries');
        const { queryClient, qk } = await import('@/services/query-client');
        await addGroceryItem(targetId, parsed);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: qk.groceryLists }),
          queryClient.invalidateQueries({ queryKey: qk.dashboardAll }),
        ]);
      }
      toast.success(`Added ${parsed.name}`);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <View style={styles.body}>
      {lists.data && lists.data.length > 0 ? (
        <View style={styles.lists}>
          <Text variant="label" tone="textSecondary">
            List
          </Text>
          <ChipGroup
            scroll
            accessibilityLabel="Grocery list"
            value={activeListId}
            onChange={setSelectedId}
            options={lists.data.map((l) => ({ value: l.id, label: l.name }))}
          />
        </View>
      ) : (
        <Text variant="caption" tone="textSecondary">
          A “Groceries” list will be created automatically.
        </Text>
      )}
      <TextField
        value={text}
        onChangeText={(v) => {
          setText(v);
          if (error) setError(undefined);
        }}
        placeholder="e.g. 2 kg rice, 500 ml milk, eggs x12"
        autoFocus
        maxLength={100}
        returnKeyType="done"
        onSubmitEditing={() => void submit()}
        error={error}
        accessibilityLabel="Grocery item"
      />
      <Button
        label="Add to list"
        icon="shopping-cart"
        size="lg"
        fullWidth
        loading={addItem.isPending || createList.isPending}
        onPress={() => void submit()}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.lg, paddingBottom: t.space.xs },
  lists: { gap: t.space.sm },
}));
