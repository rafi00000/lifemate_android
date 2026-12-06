import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { generateId } from '@/db/types';

/**
 * Picks or captures a receipt photo and copies it into app-private document storage
 * (`receipts/<id>.jpg`) so Android cache clearing never deletes saved receipts.
 */
export async function pickReceiptPhoto(source: 'camera' | 'library'): Promise<string | null> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error('Camera permission is needed to take a receipt photo.');
  } else {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) throw new Error('Photo library permission is needed to attach a receipt.');
  }

  const launcher =
    source === 'camera' ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;

  const result = await launcher({
    mediaTypes: ['images'],
    quality: 0.75,
    allowsEditing: false,
  });

  if (result.canceled || !result.assets?.[0]?.uri) return null;
  const pickedUri = result.assets[0].uri;

  if (Platform.OS === 'web') return pickedUri;

  const { Directory, File, Paths } = await import('expo-file-system');
  const dir = new Directory(Paths.document, 'receipts');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });

  const ext = pickedUri.split('.').pop()?.toLowerCase();
  const safeExt = ext && /^[a-z0-9]{2,5}$/.test(ext) ? ext : 'jpg';
  const dest = new File(dir, `receipt-${generateId().slice(0, 12)}.${safeExt}`);
  const src = new File(pickedUri);
  src.copy(dest);
  return dest.uri;
}

/** Best-effort cleanup when a receipt is removed or its expense is deleted. */
export async function deleteReceiptPhoto(uri: string | null | undefined): Promise<void> {
  if (!uri || Platform.OS === 'web') return;
  try {
    const { File } = await import('expo-file-system');
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    /* ignore missing/unreadable files */
  }
}
