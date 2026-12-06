import type { ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { makeStyles } from '@/theme';
import { Icon, type IconName } from './icon';
import { IconBadge } from './misc';
import { Text } from './text';

interface ListRowProps {
  title: string;
  subtitle?: string;
  icon?: IconName;
  iconColor?: string;
  leading?: ReactNode;
  value?: string;
  valueTone?: 'text' | 'textSecondary' | 'primaryStrong' | 'successText' | 'warningText' | 'dangerText';
  trailing?: ReactNode;
  chevron?: boolean;
  muted?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Standardized interactive row used across Settings, Search, Calendar, Digest,
 * and grouped lists. Guarantees >= 56dp height and crisp pressed surface tint.
 */
export function ListRow({
  title,
  subtitle,
  icon,
  iconColor,
  leading,
  value,
  valueTone = 'text',
  trailing,
  chevron,
  muted,
  onPress,
  accessibilityLabel,
  style,
}: ListRowProps) {
  const styles = useStyles();
  const showChevron = chevron ?? Boolean(onPress);
  const content = (
    <>
      {leading ?? (icon ? <IconBadge icon={icon} color={iconColor} size={36} /> : null)}
      <View style={styles.flex}>
        <Text variant="bodyMedium" tone={muted ? 'textSecondary' : 'text'} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" tone="textSecondary" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="amountSmall" tone={valueTone}>
          {value}
        </Text>
      ) : null}
      {trailing}
      {showChevron ? <Icon name="chevron-right" size={16} tone="textTertiary" /> : null}
    </>
  );

  if (!onPress) {
    return <View style={[styles.row, style]}>{content}</View>;
  }

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, style]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? [title, subtitle, value].filter(Boolean).join(', ')}>
      {content}
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1, gap: t.space.xxs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.md,
    minHeight: 58,
    paddingVertical: t.space.md,
    paddingHorizontal: t.space.lg,
  },
  pressed: { backgroundColor: t.colors.surfaceMuted },
}));
