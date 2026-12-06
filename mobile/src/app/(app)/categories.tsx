import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useConfirm } from '@/components/feedback/dialog';
import { useToast } from '@/components/feedback/toast';
import { StackHeader } from '@/components/layout/headers';
import { Screen } from '@/components/layout/screen';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Fab } from '@/components/ui/fab';
import { Icon, type IconName } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { Divider, IconBadge, Pill } from '@/components/ui/misc';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { CATEGORY_META, CUSTOM_CATEGORY_COLORS, CUSTOM_CATEGORY_ICONS } from '@/constants/categories';
import {
  useCreateCustomCategory,
  useCustomCategories,
  useDeleteCustomCategory,
  useUpdateCustomCategory,
} from '@/features/categories/api';
import { errorMessage } from '@/services/api/errors';
import { makeStyles, useTheme } from '@/theme';
import { EXPENSE_CATEGORIES, type CustomCategory } from '@/types/api';

export default function CategoriesScreen() {
  const styles = useStyles();
  const custom = useCustomCategories();
  const remove = useDeleteCustomCategory();
  const confirm = useConfirm();
  const toast = useToast();
  const [editing, setEditing] = useState<CustomCategory | 'new' | null>(null);

  const destroy = async (cat: CustomCategory) => {
    const ok = await confirm({
      title: `Delete “${cat.name}”?`,
      message: 'Existing expenses and bills in this category will move safely to Other.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    remove.mutate(cat.id, {
      onSuccess: () => toast.success(`${cat.name} deleted`),
      onError: (err) => toast.error(errorMessage(err)),
    });
  };

  return (
    <>
      <Screen withFab header={<StackHeader title="Categories" />}>
        <Text variant="body" tone="textSecondary" style={styles.intro}>
          Create your own expense & bill categories alongside the 9 defaults.
        </Text>

        <Text variant="overline" tone="textSecondary" style={styles.sectionTitle}>
          Custom categories · {custom.data?.length ?? 0}
        </Text>
        <Card padded={false}>
          {!custom.data || custom.data.length === 0 ? (
            <View style={styles.emptyCustom}>
              <Text variant="callout" tone="textSecondary">
                No custom categories yet. Tap + to add categories like Pets, Gym, Gifts, or Subscriptions.
              </Text>
            </View>
          ) : (
            custom.data.map((cat, i) => (
              <View key={cat.id}>
                {i > 0 ? <Divider inset={62} /> : null}
                <Pressable style={styles.row} onPress={() => setEditing(cat)} accessibilityRole="button" accessibilityLabel={`Edit ${cat.name}`}>
                  <IconBadge icon={cat.icon as IconName} color={cat.color} size={38} />
                  <Text variant="bodyMedium" style={styles.flex}>
                    {cat.name}
                  </Text>
                  <IconButton icon="trash-2" label={`Delete ${cat.name}`} size={36} tone="dangerText" onPress={() => void destroy(cat)} />
                </Pressable>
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
            existing={editing === 'new' ? undefined : editing}
            onClose={() => setEditing(null)}
          />
        ) : null}
      </BottomSheet>
    </>
  );
}

function CategoryForm({ existing, onClose }: { existing?: CustomCategory; onClose: () => void }) {
  const t = useTheme();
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
        <Text variant="headline">{name.trim() || 'Preview'}</Text>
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

      <View style={styles.pickerBlock}>
        <Text variant="label" tone="textSecondary">
          Color
        </Text>
        <View style={styles.swatchGrid}>
          {CUSTOM_CATEGORY_COLORS.map((c) => (
            <Pressable
              key={c}
              onPress={() => setColor(c)}
              accessibilityRole="button"
              accessibilityLabel={`Color ${c}`}
              style={[
                styles.swatch,
                { backgroundColor: c },
                color === c && { borderWidth: 3, borderColor: t.colors.text },
              ]}
            />
          ))}
        </View>
      </View>

      <View style={styles.pickerBlock}>
        <Text variant="label" tone="textSecondary">
          Icon
        </Text>
        <View style={styles.iconGrid}>
          {CUSTOM_CATEGORY_ICONS.map((ic) => {
            const active = icon === ic;
            return (
              <Pressable
                key={ic}
                onPress={() => setIcon(ic)}
                accessibilityRole="button"
                accessibilityLabel={`Icon ${ic}`}
                style={[
                  styles.iconCell,
                  { backgroundColor: active ? `${color}28` : t.colors.surfaceMuted },
                  active && { borderWidth: 1.5, borderColor: color },
                ]}>
                <Icon name={ic} size={20} color={active ? color : t.colors.textSecondary} />
              </Pressable>
            );
          })}
        </View>
      </View>

      <Button
        label={existing ? 'Save changes' : 'Add category'}
        size="lg"
        fullWidth
        loading={create.isPending || update.isPending}
        onPress={submit}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  intro: { marginTop: t.space.xs },
  sectionTitle: { marginTop: t.space.xxl, marginBottom: t.space.sm, marginLeft: t.space.xs },
  emptyCustom: { padding: t.space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, paddingHorizontal: t.space.lg, paddingVertical: t.space.md, minHeight: 58 },
  sheet: { gap: t.space.lg, paddingBottom: t.space.xs },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  pickerBlock: { gap: t.space.sm },
  swatchGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.md },
  swatch: { width: 34, height: 34, borderRadius: 17 },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  iconCell: { width: 44, height: 44, borderRadius: t.radius.md, alignItems: 'center', justifyContent: 'center' },
}));
