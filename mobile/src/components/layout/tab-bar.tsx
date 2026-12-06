import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSpotlight } from '@/features/onboarding/spotlight-store';
import { duration, fonts, makeStyles, spring, TAB_BAR_HEIGHT, useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';
import { Icon, type IconName } from '../ui/icon';
import { Text } from '../ui/text';

export const TAB_ICONS: Record<string, IconName> = {
  index: 'sun',
  tasks: 'check-circle',
  money: 'pie-chart',
  bills: 'calendar',
  lists: 'shopping-cart',
};

/**
 * Floating tab bar on `surfaceRaised`. Snaps to initial tab on first layout
 * (never slides in from tab 0) and glides smoothly on user tab switches.
 */
export function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const t = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const barRef = useRef<View>(null);
  const initialized = useRef(false);
  const setTabBarRect = useSpotlight((s) => s.setTabBar);
  const count = state.routes.length;
  const slot = width / count;
  const x = useSharedValue(0);

  useEffect(() => {
    if (slot <= 0) return;
    if (!initialized.current) {
      initialized.current = true;
      x.set(state.index * slot);
    } else {
      x.set(withSpring(state.index * slot, spring.glide));
    }
  }, [state.index, slot, x]);

  const indicator = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, t.space.sm2) }]}>
      <View
        ref={barRef}
        style={styles.bar}
        onLayout={(e: LayoutChangeEvent) => {
          setWidth(e.nativeEvent.layout.width);
          barRef.current?.measureInWindow((wx, wy, w, h) => setTabBarRect({ x: wx, y: wy, width: w, height: h }));
        }}
        accessibilityRole="tablist">
        {slot > 0 ? (
          <Animated.View style={[styles.indicatorSlot, { width: slot }, indicator]}>
            <View style={styles.indicator} />
          </Animated.View>
        ) : null}
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key]!;
          const label = typeof options.title === 'string' ? options.title : route.name;
          const focused = state.index === index;
          return (
            <TabItem
              key={route.key}
              label={label}
              icon={TAB_ICONS[route.name] ?? 'circle'}
              focused={focused}
              color={focused ? t.colors.primaryStrong : t.colors.textSecondary}
              onPress={() => {
                const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) {
                  haptics.selection();
                  navigation.navigate(route.name, route.params);
                }
              }}
              onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
            />
          );
        })}
      </View>
    </View>
  );
}

interface TabItemProps {
  label: string;
  icon: IconName;
  focused: boolean;
  color: string;
  onPress: () => void;
  onLongPress: () => void;
}

function TabItem({ label, icon, focused, color, onPress, onLongPress }: TabItemProps) {
  const styles = useStyles();
  const lift = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    lift.set(withTiming(focused ? 1 : 0, { duration: duration.base }));
  }, [focused, lift]);
  const iconStyle = useAnimatedStyle(() => {
    const v = lift.get();
    return { transform: [{ translateY: -1.5 * v }, { scale: 1 + 0.06 * v }] };
  });

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: focused }}>
      <Animated.View style={iconStyle}>
        <Icon name={icon} size={21} color={color} />
      </Animated.View>
      <Text variant="tabLabel" color={color} style={focused ? styles.labelActive : undefined} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: t.space.md },
  bar: {
    flexDirection: 'row',
    height: TAB_BAR_HEIGHT,
    borderRadius: t.radius.xl,
    backgroundColor: t.colors.surfaceRaised,
    alignSelf: 'center',
    width: '100%',
    maxWidth: 560,
    ...t.elevation.floating,
    ...t.elevation.hairline,
  },
  indicatorSlot: { position: 'absolute', top: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  indicator: {
    width: '78%',
    maxWidth: 76,
    height: 52,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.primarySoft,
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: t.space.xxs + 1 },
  itemPressed: { opacity: 0.72 },
  labelActive: { fontFamily: fonts.semibold },
}));
