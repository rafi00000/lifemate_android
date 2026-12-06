import { useState } from 'react';
import { Image, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useToast } from '@/components/feedback/toast';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { Text } from '@/components/ui/text';
import { errorMessage } from '@/services/api/errors';
import { pickReceiptPhoto } from '@/services/receipts/storage';
import { makeStyles, useTheme } from '@/theme';

interface ReceiptPickerProps {
  uri: string | null;
  onChange: (uri: string | null) => void;
}

/** Attach, preview full-screen, or remove a local receipt photo on an expense. */
export function ReceiptPicker({ uri, onChange }: ReceiptPickerProps) {
  const t = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const choose = async (source: 'camera' | 'library') => {
    setBusy(true);
    try {
      const saved = await pickReceiptPhoto(source);
      if (saved) onChange(saved);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (uri) {
    return (
      <>
        <View style={styles.attached}>
          <Pressable
            onPress={() => setPreviewOpen(true)}
            style={styles.thumbWrap}
            accessibilityRole="button"
            accessibilityLabel="View receipt photo full screen">
            <Image source={{ uri }} style={styles.thumb} resizeMode="cover" />
            <View style={styles.thumbMeta}>
              <Text variant="bodyMedium">Receipt attached</Text>
              <Text variant="caption" tone="textSecondary">
                Tap to view full size
              </Text>
            </View>
          </Pressable>
          <IconButton icon="trash-2" label="Remove receipt photo" tone="dangerText" onPress={() => onChange(null)} />
        </View>

        <Modal visible={previewOpen} transparent animationType="fade" onRequestClose={() => setPreviewOpen(false)}>
          <View style={[styles.modal, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.modalHeader}>
              <Text variant="headline" color="#FFFFFF">
                Receipt
              </Text>
              <Pressable
                onPress={() => setPreviewOpen(false)}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel="Close preview"
                style={styles.closeBtn}>
                <Icon name="x" size={24} color="#FFFFFF" />
              </Pressable>
            </View>
            <Image source={{ uri }} style={styles.fullImage} resizeMode="contain" />
          </View>
        </Modal>
      </>
    );
  }

  return (
    <View style={styles.row}>
      <Button
        label="Camera"
        icon="camera"
        variant="secondary"
        disabled={busy}
        onPress={() => void choose('camera')}
        style={styles.btn}
      />
      <Button
        label="Gallery"
        icon="image"
        variant="secondary"
        disabled={busy}
        onPress={() => void choose('library')}
        style={styles.btn}
      />
      {busy ? <Icon name="loader" size={16} color={t.colors.primary} /> : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  btn: { flex: 1 },
  attached: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.md,
    padding: t.space.sm,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.surfaceMuted,
  },
  thumbWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  thumb: { width: 52, height: 52, borderRadius: t.radius.sm, backgroundColor: t.colors.track },
  thumbMeta: { flex: 1, gap: 2 },
  modal: {
    flex: 1,
    backgroundColor: 'rgba(10, 14, 12, 0.94)',
    paddingHorizontal: t.gutter,
  },
  closeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: t.space.md },
  fullImage: { flex: 1, width: '100%' },
}));
