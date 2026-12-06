import { useEffect, useRef, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { duration, easing, useTheme } from '@/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export interface DonutSegment {
  key: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  segments: DonutSegment[];
  size?: number;
  stroke?: number;
  selectedKey?: string | null;
  children?: ReactNode;
  accessibilityLabel: string;
}

/**
 * Category share of spending. Sweeps in on initial mount and updates smoothly
 * without flashing blank; preserves small non-zero slices with a 3px floor.
 */
export function DonutChart({ segments, size = 168, stroke = 18, selectedKey, children, accessibilityLabel }: DonutChartProps) {
  const t = useTheme();
  const total = segments.reduce((s, x) => s + x.value, 0);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const progress = useSharedValue(0);
  const animatedOnce = useRef(false);
  const gap = segments.length > 1 ? Math.min(5, c * 0.01) : 0;

  useEffect(() => {
    if (animatedOnce.current) return;
    animatedOnce.current = true;
    progress.set(withTiming(1, { duration: duration.progress + 160, easing: easing.inOut }));
  }, [progress]);

  const arcs = segments.map((s, i) => {
    const before = segments.slice(0, i).reduce((sum, x) => sum + x.value, 0);
    const fraction = total > 0 ? s.value / total : 0;
    const rawLen = fraction * c - gap;
    const length = s.value > 0 ? Math.max(3, rawLen) : 0;
    return { ...s, length, start: total > 0 ? (before / total) * c : 0 };
  });

  return (
    <View
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={t.colors.track} strokeWidth={stroke} fill="none" />
        {arcs.map((a) => {
          const dimmed = selectedKey != null && selectedKey !== a.key;
          return (
            <Arc
              key={a.key}
              cx={size / 2}
              r={r}
              stroke={selectedKey === a.key ? stroke + 3 : stroke}
              color={a.color}
              opacity={dimmed ? 0.35 : 1}
              length={a.length}
              start={a.start}
              circumference={c}
              progress={progress}
            />
          );
        })}
      </Svg>
      {children}
    </View>
  );
}

interface ArcProps {
  cx: number;
  r: number;
  stroke: number;
  color: string;
  opacity: number;
  length: number;
  start: number;
  circumference: number;
  progress: ReturnType<typeof useSharedValue<number>>;
}

function Arc({ cx, r, stroke, color, opacity, length, start, circumference, progress }: ArcProps) {
  const animatedProps = useAnimatedProps(() => {
    const p = progress.get();
    const visible = length * p;
    return {
      strokeDasharray: [visible, circumference],
      strokeDashoffset: -start * p,
    };
  });
  return (
    <AnimatedCircle
      cx={cx}
      cy={cx}
      r={r}
      stroke={color}
      strokeOpacity={opacity}
      strokeWidth={stroke}
      strokeLinecap="butt"
      fill="none"
      animatedProps={animatedProps}
    />
  );
}
