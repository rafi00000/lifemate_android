import { memo, useEffect } from 'react';
import { View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { duration, easing, makeStyles, useTheme } from '@/theme';
import { daysInMonth, formatMonth, parseParts } from '@/utils/date';
import { formatMoney, formatMoneyCompact } from '@/utils/money';
import { Text } from '../ui/text';

interface DailyBarsProps {
  month: string; // YYYY-MM
  daily: { date: string; total: number }[];
  today: string;
  height?: number;
}

/**
 * Spending per day across the month. Driven by a single shared progress value
 * (rather than 31 separate shared values/timers) for smooth React Compiler &
 * Reanimated 4 performance.
 */
export function DailyBars({ month, daily, today, height = 96 }: DailyBarsProps) {
  const t = useTheme();
  const styles = useStyles();
  const [y, m] = month.split('-').map(Number) as [number, number];
  const days = daysInMonth(y, m);
  const totals = new Map(daily.map((d) => [parseParts(d.date).d, d.total]));
  const max = Math.max(1, ...daily.map((d) => d.total));
  const peak = daily.reduce((best, d) => (d.total > (best?.total ?? 0) ? d : best), undefined as (typeof daily)[number] | undefined);
  const todayDay = today.startsWith(month) ? parseParts(today).d : today > month ? days + 1 : 0;

  const progress = useSharedValue(0);
  useEffect(() => {
    progress.set(0);
    progress.set(withTiming(1, { duration: duration.progress, easing: easing.standard }));
  }, [month, max, daily.length, progress]);

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={
        peak
          ? `Daily spending chart. Highest day: ${parseParts(peak.date).d} ${formatMonth(month)}, ${formatMoney(peak.total)}.`
          : 'Daily spending chart, no spending yet.'
      }>
      <View style={styles.header}>
        <Text variant="label" tone="textSecondary">
          Peak {formatMoneyCompact(max)}
        </Text>
      </View>
      <View style={[styles.chart, { height }]}>
        {Array.from({ length: days }, (_, i) => {
          const day = i + 1;
          const value = totals.get(day) ?? 0;
          return (
            <Bar
              key={day}
              progress={progress}
              ratio={value / max}
              height={height}
              color={day === todayDay ? t.colors.primary : value > 0 ? t.colors.secondary : t.colors.track}
              future={day > todayDay}
            />
          );
        })}
      </View>
      <View style={styles.axis}>
        <Text variant="label" tone="textSecondary">
          1
        </Text>
        <Text variant="label" tone="textSecondary">
          {Math.ceil(days / 2)}
        </Text>
        <Text variant="label" tone="textSecondary">
          {days}
        </Text>
      </View>
    </View>
  );
}

const Bar = memo(function Bar({
  progress,
  ratio,
  height,
  color,
  future,
}: {
  progress: SharedValue<number>;
  ratio: number;
  height: number;
  color: string;
  future: boolean;
}) {
  const styles = useStyles();
  const style = useAnimatedStyle(() => ({
    height: Math.max(3, progress.get() * ratio * height),
  }));
  return (
    <View style={styles.slot}>
      <Animated.View style={[styles.bar, { backgroundColor: color, opacity: future ? 0.5 : 1 }, style]} />
    </View>
  );
});

const useStyles = makeStyles((t) => ({
  header: { flexDirection: 'row', justifyContent: 'flex-end', marginBottom: t.space.xs },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  slot: { flex: 1, justifyContent: 'flex-end', height: '100%' },
  bar: { width: '100%', borderRadius: 3 },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: t.space.xs },
}));
