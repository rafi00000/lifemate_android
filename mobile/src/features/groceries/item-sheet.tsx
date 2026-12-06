import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { ChipGroup } from '@/components/ui/chip';
import { IconButton } from '@/components/ui/icon-button';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { FormError } from '@/features/forms/form-error';
import { useRetained } from '@/hooks/use-retained';
import { makeStyles, MAX_FONT_SCALE, typography } from '@/theme';
import type { GroceryItem } from '@/types/api';
import { validateRequired } from '@/utils/validation';
import { GROCERY_UNITS } from './parse-item';

export const UNITS = [...GROCERY_UNITS];

type ItemInput = { name: string; quantity: number; unit: string };

interface ItemSheetProps {
  item: GroceryItem | null;
  onClose: () => void;
  onSave: (input: ItemInput) => void;
  onDelete: () => void;
}

export function ItemSheet({ item, onClose, onSave, onDelete }: ItemSheetProps) {
  const shown = useRetained(item);
  return (
    <BottomSheet visible={!!item} onClose={onClose} title="Edit item">
      {shown ? <ItemForm key={shown.id} item={shown} onSave={onSave} onDelete={onDelete} /> : null}
    </BottomSheet>
  );
}

function ItemForm({ item, onSave, onDelete }: { item: GroceryItem; onSave: (input: ItemInput) => void; onDelete: () => void }) {
  const styles = useStyles();
  const [name, setName] = useState(item.name);
  const [qtyText, setQtyText] = useState(String(item.quantity));
  const [unit, setUnit] = useState(item.unit);
  const [error, setError] = useState<string>();

  const parsedQty = Number(qtyText);
  const step = unit === 'kg' || unit === 'L' ? 0.5 : unit === 'g' || unit === 'ml' ? 50 : 1;

  const adjust = (delta: number) => {
    const base = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 1;
    const next = Math.min(9999, Math.max(0.01, Math.round((base + delta) * 100) / 100));
    setQtyText(String(next));
    if (error) setError(undefined);
  };

  const save = () => {
    const problem = validateRequired(name, 'Item name', 100);
    if (problem) return setError(problem);
    const qty = Number(qtyText.replace(',', '.'));
    if (!Number.isFinite(qty) || qty < 0.01 || qty > 9999) {
      return setError('Enter a quantity between 0.01 and 9999');
    }
    onSave({ name: name.trim(), quantity: Math.round(qty * 100) / 100, unit });
  };

  return (
    <View style={styles.body}>
      <FormError message={error} />
      <TextField
        label="Item"
        value={name}
        onChangeText={(v) => {
          setName(v);
          if (error) setError(undefined);
        }}
        maxLength={100}
      />
      <View style={styles.qtyRow}>
        <Text variant="label" tone="textSecondary" style={styles.flex}>
          Quantity
        </Text>
        <IconButton icon="minus" label="Decrease quantity" variant="soft" onPress={() => adjust(-step)} />
        <TextInput
          value={qtyText}
          onChangeText={(v) => {
            setQtyText(v.replace(/[^0-9.,]/g, ''));
            if (error) setError(undefined);
          }}
          keyboardType="decimal-pad"
          selectTextOnFocus
          maxLength={7}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          style={[typography.amountL, styles.qtyInput]}
          accessibilityLabel="Quantity"
        />
        <IconButton icon="plus" label="Increase quantity" variant="soft" onPress={() => adjust(step)} />
      </View>
      <ChipGroup scroll value={unit} onChange={setUnit} options={UNITS.map((u) => ({ value: u, label: u || 'No unit' }))} accessibilityLabel="Unit" />
      <View style={styles.actions}>
        <Button label="Remove" variant="dangerGhost" icon="trash-2" onPress={onDelete} />
        <Button label="Save" size="lg" onPress={save} style={styles.flex} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.lg, paddingBottom: t.space.xs },
  flex: { flex: 1 },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  qtyInput: {
    minWidth: 72,
    paddingHorizontal: t.space.sm,
    paddingVertical: t.space.xs,
    textAlign: 'center',
    color: t.colors.text,
    backgroundColor: t.colors.surfaceMuted,
    borderRadius: t.radius.sm,
  },
  actions: { flexDirection: 'row', gap: t.space.md, alignItems: 'center' },
}));
