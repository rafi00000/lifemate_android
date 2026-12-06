import { forwardRef, type ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { duration, spring } from '@/theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface PressableScaleProps extends Omit<PressableProps, 'style' | 'children'> {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  /** How far to shrink on press. Small surfaces can afford more. */
  pressedScale?: number;
  /** Opacity dip on press (ensures visible feedback even with Reduced Motion on). */
  pressedOpacity?: number;
}

/**
 * Pressable with a soft UI-thread spring "give" plus subtle opacity dip so
 * press feedback stays crisp even when OS Reduced Motion is enabled.
 */
export const PressableScale = forwardRef<View, PressableScaleProps>(function PressableScale(
  { style, children, pressedScale = 0.97, pressedOpacity = 0.86, onPressIn, onPressOut, disabled, accessibilityState, ...rest },
  ref,
) {
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ scale: scale.get() }],
  }));

  return (
    <AnimatedPressable
      ref={ref}
      accessibilityRole="button"
      disabled={disabled}
      onPressIn={(e) => {
        if (!reducedMotion) scale.set(withSpring(pressedScale, spring.press));
        opacity.set(withTiming(pressedOpacity, { duration: duration.press }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        if (!reducedMotion) scale.set(withSpring(1, spring.press));
        opacity.set(withTiming(1, { duration: duration.fast }));
        onPressOut?.(e);
      }}
      style={[style, animatedStyle]}
      {...rest}
      accessibilityState={{ disabled: !!disabled, ...accessibilityState }}>
      {children}
    </AnimatedPressable>
  );
});
