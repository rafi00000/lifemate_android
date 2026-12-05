import { useState } from 'react';
import { Share, View } from 'react-native';
import { useToast } from '@/components/feedback/toast';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { errorMessage } from '@/services/api/errors';
import { makeStyles } from '@/theme';
import type { GroceryListDetail } from '@/types/api';
import { useAddItemsBatch } from './api';
import { quantityLabel } from './item-row';
import { parsePastedGroceryText } from './parse-item';

interface ShareSheetProps {
  list: GroceryListDetail;
  visible: boolean;
  onClose: () => void;
}

/**
 * Offline-first list sharing: export as a clean plain-text checklist via the
 * native Share Sheet (WhatsApp, SMS, Notes), or paste a checklist from someone
 * else to import multiple items in one tap.
 */
export function ShareSheet({ list, visible, onClose }: ShareSheetProps) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Share & import">
      <SharePanel list={list} onClose={onClose} />
    </BottomSheet>
  );
}

function formatListText(list: GroceryListDetail): string {
  const pending = list.items.filter((i) => !i.purchased);
  const bought = list.items.filter((i) => i.purchased);
  const lines = [`${list.name}`];
  for (const item of pending) {
    const qty = quantityLabel(item);
    lines.push(`- ${qty ? `${qty} ` : ''}${item.name}`);
  }
  if (bought.length > 0) {
    lines.push('', 'Already in cart:');
    for (const item of bought) {
      const qty = quantityLabel(item);
      lines.push(`✓ ${qty ? `${qty} ` : ''}${item.name}`);
    }
  }
  return lines.join('\n');
}

function SharePanel({ list, onClose }: Omit<ShareSheetProps, 'visible'>) {
  const styles = useStyles();
  const addBatch = useAddItemsBatch(list.id);
  const toast = useToast();
  const [pasted, setPasted] = useState('');
  const [error, setError] = useState<string>();

  const shareText = async () => {
    try {
      await Share.share({ title: list.name, message: formatListText(list) });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const importLines = () => {
    const parsed = parsePastedGroceryText(pasted);
    if (parsed.length === 0) return setError('Paste at least one item (one per line).');
    setError(undefined);
    addBatch.mutate(parsed, {
      onSuccess: (count) => {
        setPasted('');
        toast.success(`Added ${count} item${count === 1 ? '' : 's'}`);
        onClose();
      },
      onError: (err) => setError(errorMessage(err)),
    });
  };

  return (
    <View style={styles.body}>
      <Text variant="callout" tone="textSecondary">
        Send this checklist via WhatsApp, SMS, or any app—no account or server needed.
      </Text>
      <Button
        label="Share checklist"
        icon="share-2"
        size="lg"
        fullWidth
        disabled={list.items.length === 0}
        onPress={() => void shareText()}
      />
      <View style={styles.divider} />
      <TextField
        label="Paste items to add"
        value={pasted}
        onChangeText={(v) => {
          setPasted(v);
          if (error) setError(undefined);
        }}
        placeholder={'2 kg rice\n1 dozen eggs\n500 ml milk'}
        multiline
        numberOfLines={4}
        error={error}
        helper="One item per line. Quantities and units are detected automatically."
      />
      <Button
        label="Import items"
        variant="secondary"
        icon="download"
        fullWidth
        loading={addBatch.isPending}
        disabled={!pasted.trim()}
        onPress={importLines}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.md, paddingBottom: t.space.xs },
  divider: { height: 1, backgroundColor: t.colors.border, marginVertical: t.space.xs },
}));
