import { memo, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { duration, easing, makeStyles, useTheme } from '@/theme';
import { daysInMonth, formatMonth, parseParts } from '@/utils/date';
import { haptics } from '@/utils/haptics';
import { formatMoney, formatMoneyCompact } from '@/utils/money';
import { Text } from '../ui/text';

interface DailyBarsProps {
  month: string; // YYYY-MM
  daily: { date: string; total: number }[];
  today: string;
  height?: number;
}

/**
 * Interactive daily spending bar chart. Tap any bar to inspect that day's
 * exact spend without leaving the screen; hides "Peak ৳0" when empty.
 */
export function DailyBars({ month, daily, today, height = 104 }: DailyBarsProps) {
  const t = useTheme();
  const styles = useStyles();
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [y, m] = month.split('-').map(Number) as [number, number];
  const days = daysInMonth(y, m);
  const totals = new Map(daily.map((d) => [parseParts(d.date).d, d.total]));
  const maxRaw = daily.reduce((acc, d) => Math.max(acc, d.total), 0);
  const max = Math.max(1, maxRaw);
  const peak = daily.reduce((best, d) => (d.total > (best?.total ?? 0) ? d : best), undefined as (typeof daily)[number] | undefined);
  const todayDay = today.startsWith(month) ? parseParts(today).d : today > month ? days + 1 : 0;
  const shortMonth = formatMonth(month, true).split(' ')[0];

  const progress = useSharedValue(0);
  useEffect(() => {
    progress.set(0);
    progress.set(withTiming(1, { duration: duration.progress, easing: easing.standard }));
  }, [month, progress]);

  const activeDay = selectedDay !== null && selectedDay <= days ? selectedDay : null;
  const activeValue = activeDay !== null ? (totals.get(activeDay) ?? 0) : null;

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={
        peak
          ? `Daily spending chart. Highest day: ${parseParts(peak.date).d} ${formatMonth(month)}, ${formatMoney(peak.total)}.`
          : 'Daily spending chart, no spending yet.'
      }>
      <View style={styles.header}>
        {activeDay !== null && activeValue !== null ? (
          <Text variant="label" tone="primaryStrong">
            {activeDay} {shortMonth} · {formatMoney(activeValue)}
          </Text>
        ) : (
          <Text variant="caption" tone="textTertiary">
            Tap a bar to inspect
          </Text>
        )}
        {maxRaw > 0 ? (
          <Text variant="label" tone="textSecondary">
            Peak {formatMoneyCompact(maxRaw)}
          </Text>
        ) : null}
      </View>
      <View style={[styles.chart, { height }]}>
        {Array.from({ length: days }, (_, i) => {
          const day = i + 1;
          const value = totals.get(day) ?? 0;
          const isSelected = activeDay === day;
          const color = isSelected
            ? t.colors.primaryStrong
            : day === todayDay
              ? t.colors.primary
              : value > 0
                ? t.colors.secondary
                : t.colors.track;
          return (
            <Bar
              key={day}
              progress={progress}
              ratio={value / max}
              height={height}
              color={color}
              future={day > todayDay && !isSelected}
              dimmed={activeDay !== null && !isSelected}
              onPress={() => {
                haptics.selection();
                setSelectedDay((prev) => (prev === day ? null : day));
              }}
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
  dimmed,
  onPress,
}: {
  progress: SharedValue<number>;
  ratio: number;
  height: number;
  color: string;
  future: boolean;
  dimmed: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const style = useAnimatedStyle(() => ({
    height: Math.max(3, progress.get() * ratio * height),
  }));
  return (
    <Pressable style={styles.slot} onPress={onPress} hitSlop={{ top: 8, bottom: 8, left: 1, right: 1 }}>
      <Animated.View
        style={[
          styles.bar,
          { backgroundColor: color, opacity: dimmed ? 0.4 : future ? 0.5 : 1 },
          style,
        ]}
      />
    </Pressable>
  );
});

const useStyles = makeStyles((t) => ({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: t.space.sm },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: t.space.xxs },
  slot: { flex: 1, justifyContent: 'flex-end', height: '100%' },
  bar: { width: '100%', borderRadius: t.radius.xxs },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: t.space.xs2 },
}));
