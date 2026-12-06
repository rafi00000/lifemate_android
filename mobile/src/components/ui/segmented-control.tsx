import { useEffect, useRef, useState } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { makeStyles, spring } from '@/theme';
import { haptics } from '@/utils/haptics';
import { Text } from './text';

interface SegmentedControlProps<T extends string> {
  options: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
}

/**
 * Segments with an elevated `surfaceRaised` thumb that snaps to the initial
 * selection on mount (never slides from 0) and glides smoothly on changes.
 */
export function SegmentedControl<T extends string>({ options, value, onChange, accessibilityLabel }: SegmentedControlProps<T>) {
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const initialized = useRef(false);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const segment = options.length > 0 ? width / options.length : 0;
  const tx = useSharedValue(0);

  useEffect(() => {
    if (segment <= 0) return;
    if (!initialized.current) {
      initialized.current = true;
      tx.set(index * segment);
    } else {
      tx.set(withSpring(index * segment, spring.glide));
    }
  }, [index, segment, tx]);

  const thumbStyle = useAnimatedStyle(() => ({
    width: segment,
    transform: [{ translateX: tx.get() }],
  }));

  if (options.length === 0) return null;

  return (
    <View
      style={styles.track}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width - 8)}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}>
      {width > 0 ? <Animated.View style={[styles.thumb, thumbStyle]} /> : null}
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            style={({ pressed }) => [styles.segment, !selected && pressed && styles.segmentPressed]}
            hitSlop={{ top: 6, bottom: 6, left: 0, right: 0 }}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={o.count != null ? `${o.label}, ${o.count}` : o.label}
            onPress={() => {
              if (!selected) {
                haptics.selection();
                onChange(o.value);
              }
            }}>
            <Text variant="label" tone={selected ? 'text' : 'textSecondary'} numberOfLines={1}>
              {o.label}
              {o.count != null && o.count > 0 ? <Text variant="label" tone="textTertiary">{`  ${o.count}`}</Text> : null}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  track: {
    flexDirection: 'row',
    padding: t.space.xs,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.surfaceMuted,
  },
  thumb: {
    position: 'absolute',
    top: t.space.xs,
    bottom: t.space.xs,
    left: t.space.xs,
    borderRadius: t.radius.sm,
    backgroundColor: t.colors.surfaceRaised,
    ...t.elevation.card,
    ...(t.scheme === 'dark' ? t.elevation.hairline : {}),
  },
  segment: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', paddingHorizontal: t.space.xs2, paddingVertical: t.space.xs2 },
  segmentPressed: { opacity: 0.7 },
}));
