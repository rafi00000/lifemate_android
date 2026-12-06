import { Pressable, View } from 'react-native';
import { makeStyles, useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';
import { Icon, type IconName } from './icon';
import { Text } from './text';

const COLOR_NAMES: Record<string, string> = {
  '#3F6B60': 'Sage green',
  '#4F7A6F': 'Sage green',
  '#5E9C86': 'Eucalyptus',
  '#3F7F69': 'Forest sage',
  '#6C8EB8': 'Slate blue',
  '#4C6F99': 'Ocean blue',
  '#5D80B6': 'Cobalt blue',
  '#C98A79': 'Terracotta',
  '#AD6553': 'Rust',
  '#D2A55A': 'Warm amber',
  '#E07A2F': 'Tangerine',
  '#86AE6A': 'Olive green',
  '#8F80BC': 'Lavender',
  '#7C6BB0': 'Purple',
  '#CF8CA6': 'Rose pink',
  '#D12053': 'Crimson',
  '#A88B6B': 'Warm sand',
  '#5D9B9B': 'Teal',
  '#97A39E': 'Cool gray',
  '#7A837E': 'Stone gray',
};

const ICON_NAMES: Partial<Record<IconName, string>> = {
  target: 'Target',
  shield: 'Shield',
  home: 'Home',
  smartphone: 'Phone',
  briefcase: 'Briefcase',
  heart: 'Heart',
  gift: 'Gift',
  compass: 'Compass',
  truck: 'Vehicle',
  book: 'Book',
  'book-open': 'Reading',
  star: 'Star',
  award: 'Award',
  droplet: 'Water',
  activity: 'Activity',
  sun: 'Sun',
  moon: 'Moon',
  coffee: 'Coffee',
  feather: 'Feather',
  music: 'Music',
  'check-circle': 'Checkmark',
  tag: 'Tag',
  'shopping-bag': 'Shopping bag',
  zap: 'Lightning',
  'dollar-sign': 'Cash',
  'credit-card': 'Card',
  layers: 'Layers',
  tv: 'Entertainment',
  scissors: 'Personal care',
  globe: 'Travel',
  camera: 'Camera',
  tool: 'Tools',
  smile: 'Lifestyle',
};

interface ColorSwatchPickerProps {
  label?: string;
  colors: readonly string[];
  value: string;
  onChange: (color: string) => void;
}

/** Accessible, deduplicated 48dp-hit-target color swatch selector with named colors. */
export function ColorSwatchPicker({ label = 'Color', colors, value, onChange }: ColorSwatchPickerProps) {
  const t = useTheme();
  const styles = useStyles();
  const unique = Array.from(new Set(colors));

  return (
    <View style={styles.block} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {label ? (
        <Text variant="label" tone="textSecondary">
          {label}
        </Text>
      ) : null}
      <View style={styles.swatchGrid}>
        {unique.map((c) => {
          const selected = value.toLowerCase() === c.toLowerCase();
          const name = COLOR_NAMES[c.toUpperCase()] ?? COLOR_NAMES[c] ?? 'Accent color';
          return (
            <Pressable
              key={c}
              onPress={() => {
                haptics.selection();
                onChange(c);
              }}
              hitSlop={6}
              accessibilityRole="radio"
              accessibilityLabel={name}
              accessibilityState={{ selected }}
              style={({ pressed }) => [
                styles.swatchRing,
                selected && { borderColor: t.colors.text },
                pressed && { opacity: 0.78 },
              ]}>
              <View style={[styles.swatchDot, { backgroundColor: c }]}>
                {selected ? <Icon name="check" size={14} color="#FFFFFF" /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

interface IconPickerProps {
  label?: string;
  icons: readonly IconName[];
  value: IconName;
  color: string;
  onChange: (icon: IconName) => void;
}

/** Accessible 48dp-target icon picker with radio semantics and human-readable names. */
export function IconPicker({ label = 'Icon', icons, value, color, onChange }: IconPickerProps) {
  const t = useTheme();
  const styles = useStyles();
  const unique = Array.from(new Set(icons));

  return (
    <View style={styles.block} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {label ? (
        <Text variant="label" tone="textSecondary">
          {label}
        </Text>
      ) : null}
      <View style={styles.iconGrid}>
        {unique.map((ic) => {
          const active = value === ic;
          return (
            <Pressable
              key={ic}
              onPress={() => {
                haptics.selection();
                onChange(ic);
              }}
              accessibilityRole="radio"
              accessibilityLabel={ICON_NAMES[ic] ?? ic}
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [
                styles.iconCell,
                { backgroundColor: active ? `${color}26` : t.colors.surfaceMuted },
                active && { borderWidth: 1.5, borderColor: color },
                pressed && { opacity: 0.78 },
              ]}>
              <Icon name={ic} size={20} color={active ? color : t.colors.textSecondary} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.sm },
  swatchGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  swatchRing: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  iconCell: {
    width: 48,
    height: 48,
    borderRadius: t.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
