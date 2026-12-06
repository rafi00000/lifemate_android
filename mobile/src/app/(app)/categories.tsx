import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useConfirm } from '@/components/feedback/dialog';
import { SkeletonList } from '@/components/feedback/skeleton';
import { ErrorState } from '@/components/feedback/states';
import { useToast } from '@/components/feedback/toast';
import { StackHeader } from '@/components/layout/headers';
import { Screen } from '@/components/layout/screen';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Fab } from '@/components/ui/fab';
import { type IconName } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { Divider, IconBadge, Pill } from '@/components/ui/misc';
import { ColorSwatchPicker, IconPicker } from '@/components/ui/pickers';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { CATEGORY_META, CUSTOM_CATEGORY_COLORS, CUSTOM_CATEGORY_ICONS } from '@/constants/categories';
import {
  useCreateCustomCategory,
  useCustomCategories,
  useDeleteCustomCategory,
  useUpdateCustomCategory,
} from '@/features/categories/api';
import { useI18n } from '@/i18n';
import { errorMessage } from '@/services/api/errors';
import { makeStyles } from '@/theme';
import { EXPENSE_CATEGORIES, type CustomCategory } from '@/types/api';

export default function CategoriesScreen() {
  const styles = useStyles();
  const { tr } = useI18n();
  const custom = useCustomCategories();
  const remove = useDeleteCustomCategory();
  const confirm = useConfirm();
  const toast = useToast();
  const [editing, setEditing] = useState<CustomCategory | 'new' | null>(null);

  const destroy = async (cat: CustomCategory, onDone?: () => void) => {
    const ok = await confirm({
      title: `Delete “${cat.name}”?`,
      message: 'Existing expenses and bills in this category will move safely to Other.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    remove.mutate(cat.id, {
      onSuccess: () => {
        toast.success(`${cat.name} deleted`);
        onDone?.();
      },
      onError: (err) => toast.error(errorMessage(err)),
    });
  };

  return (
    <>
      <Screen withFab header={<StackHeader title={tr('titleCategories')} />} onRefresh={() => custom.refetch()}>
        <Text variant="body" tone="textSecondary" style={styles.intro}>
          Create your own expense & bill categories alongside the 9 defaults.
        </Text>

        <Text variant="overline" tone="textSecondary" style={styles.sectionTitle}>
          Custom categories · {custom.data?.length ?? 0}
        </Text>
        <Card padded={false}>
          {custom.isPending ? (
            <View style={styles.emptyCustom}>
              <SkeletonList count={2} />
            </View>
          ) : custom.isError && !custom.data ? (
            <ErrorState compact message={errorMessage(custom.error)} onRetry={() => void custom.refetch()} />
          ) : !custom.data || custom.data.length === 0 ? (
            <View style={styles.emptyCustom}>
              <Text variant="callout" tone="textSecondary">
                No custom categories yet. Tap + to add categories like Pets, Gym, Gifts, or Subscriptions.
              </Text>
            </View>
          ) : (
            custom.data.map((cat, i) => (
              <View key={cat.id}>
                {i > 0 ? <Divider inset={62} /> : null}
                <View style={styles.rowWrap}>
                  <Pressable
                    style={({ pressed }) => [styles.rowPress, pressed && styles.rowPressed]}
                    onPress={() => setEditing(cat)}
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${cat.name}`}>
                    <IconBadge icon={cat.icon as IconName} color={cat.color} size={38} />
                    <Text variant="bodyMedium" numberOfLines={1} style={styles.flex}>
                      {cat.name}
                    </Text>
                  </Pressable>
                  <IconButton
                    icon="trash-2"
                    label={`Delete ${cat.name}`}
                    size={38}
                    tone="dangerText"
                    onPress={() => void destroy(cat)}
                  />
                </View>
              </View>
            ))
          )}
        </Card>

        <Text variant="overline" tone="textSecondary" style={styles.sectionTitle}>
          Built-in categories
        </Text>
        <Card padded={false}>
          {EXPENSE_CATEGORIES.map((slug, i) => {
            const meta = CATEGORY_META[slug];
            return (
              <View key={slug}>
                {i > 0 ? <Divider inset={62} /> : null}
                <View style={styles.row}>
                  <IconBadge icon={meta.icon} color={meta.color} size={38} />
                  <Text variant="bodyMedium" style={styles.flex}>
                    {meta.label}
                  </Text>
                  <Pill label="Default" />
                </View>
              </View>
            );
          })}
        </Card>
      </Screen>

      <Fab label="New category" onPress={() => setEditing('new')} />
      <BottomSheet
        visible={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'New category' : 'Edit category'}>
        {editing !== null ? (
          <CategoryForm
            key={editing === 'new' ? 'new' : editing.id}
            existing={editing === 'new' ? undefined : editing}
            onDelete={editing === 'new' ? undefined : () => void destroy(editing, () => setEditing(null))}
            onClose={() => setEditing(null)}
          />
        ) : null}
      </BottomSheet>
    </>
  );
}

function CategoryForm({
  existing,
  onDelete,
  onClose,
}: {
  existing?: CustomCategory;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const create = useCreateCustomCategory();
  const update = useUpdateCustomCategory();
  const toast = useToast();

  const [name, setName] = useState(existing?.name ?? '');
  const [icon, setIcon] = useState<IconName>((existing?.icon as IconName) ?? 'tag');
  const [color, setColor] = useState(existing?.color ?? CUSTOM_CATEGORY_COLORS[0]!);
  const [error, setError] = useState<string>();

  const submit = () => {
    const clean = name.trim();
    if (!clean) return setError('Enter a category name');
    setError(undefined);
    if (existing) {
      update.mutate(
        { id: existing.id, patch: { name: clean, icon, color } },
        {
          onSuccess: () => {
            toast.success('Category updated');
            onClose();
          },
          onError: (err) => setError(errorMessage(err)),
        },
      );
    } else {
      create.mutate(
        { name: clean, icon, color },
        {
          onSuccess: () => {
            toast.success(`${clean} added`);
            onClose();
          },
          onError: (err) => setError(errorMessage(err)),
        },
      );
    }
  };

  return (
    <View style={styles.sheet}>
      <View style={styles.previewRow}>
        <IconBadge icon={icon} color={color} size={48} />
        <Text variant="headline" numberOfLines={1} style={styles.flex}>
          {name.trim() || 'Preview'}
        </Text>
      </View>

      <TextField
        label="Category name"
        value={name}
        onChangeText={(v) => {
          setName(v);
          if (error) setError(undefined);
        }}
        placeholder="e.g. Gifts, Gym, Pets, Tuition"
        maxLength={30}
        autoFocus={!existing}
        error={error}
      />

      <ColorSwatchPicker colors={CUSTOM_CATEGORY_COLORS} value={color} onChange={setColor} />
      <IconPicker icons={CUSTOM_CATEGORY_ICONS} value={icon} color={color} onChange={setIcon} />

      <Button
        label={existing ? 'Save changes' : 'Add category'}
        size="lg"
        fullWidth
        loading={create.isPending || update.isPending}
        onPress={submit}
      />
      {existing && onDelete ? (
        <Button label="Delete category" variant="dangerGhost" icon="trash-2" fullWidth onPress={onDelete} />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  intro: { marginTop: t.space.xs },
  sectionTitle: { marginTop: t.space.xxl, marginBottom: t.space.sm, marginLeft: t.space.xs },
  emptyCustom: { padding: t.space.lg },
  rowWrap: { flexDirection: 'row', alignItems: 'center', paddingRight: t.space.sm },
  rowPress: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.md,
    paddingHorizontal: t.space.lg,
    paddingVertical: t.space.md,
    minHeight: 58,
  },
  rowPressed: { backgroundColor: t.colors.surfaceMuted },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, paddingHorizontal: t.space.lg, paddingVertical: t.space.md, minHeight: 58 },
  sheet: { gap: t.space.lg, paddingBottom: t.space.xs },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
}));
