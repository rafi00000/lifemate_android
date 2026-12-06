import { memo, useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { makeStyles, useTheme } from '@/theme';
import { addDays, formatDayMonth, WEEKDAYS_SHORT, weekday } from '@/utils/date';

interface HabitHeatmapProps {
  today: string;
  completedDates: string[];
  color: string;
  days?: number;
  onToggleDate?: (date: string) => void;
}

/**
 * Calm consistency grid showing the last 28 days (4 rows of 7) with optional
 * tap-to-toggle for catching up yesterday or earlier in the week.
 */
export const HabitHeatmap = memo(function HabitHeatmap({
  today,
  completedDates,
  color,
  days = 28,
  onToggleDate,
}: HabitHeatmapProps) {
  const t = useTheme();
  const styles = useStyles();
  const doneSet = useMemo(() => new Set(completedDates), [completedDates]);
  const cells = useMemo(
    () => Array.from({ length: days }, (_, i) => addDays(today, -(days - 1 - i))),
    [today, days],
  );

  return (
    <View style={styles.grid} accessibilityLabel={`${completedDates.length} check-ins in the last ${days} days`}>
      {cells.map((date) => {
        const done = doneSet.has(date);
        const isToday = date === today;
        const box = (
          <View
            style={[
              styles.cell,
              { backgroundColor: done ? color : t.colors.track },
              isToday && { borderWidth: 1.5, borderColor: t.colors.text },
            ]}
          />
        );
        if (!onToggleDate) return <View key={date}>{box}</View>;
        return (
          <Pressable
            key={date}
            onPress={() => onToggleDate(date)}
            hitSlop={4}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: done }}
            accessibilityLabel={`${formatDayMonth(date, today)}, ${done ? 'completed' : 'not completed'}`}>
            {box}
          </Pressable>
        );
      })}
    </View>
  );
});

/** Compact 7-day strip with weekday letters for quick weekly glance. */
export const HabitWeekStrip = memo(function HabitWeekStrip({
  today,
  completedDates,
  color,
  onToggleDate,
}: {
  today: string;
  completedDates: string[];
  color: string;
  onToggleDate?: (date: string) => void;
}) {
  const t = useTheme();
  const styles = useStyles();
  const doneSet = useMemo(() => new Set(completedDates), [completedDates]);
  const dates = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(today, -(6 - i))), [today]);

  return (
    <View style={styles.weekRow}>
      {dates.map((date) => {
        const done = doneSet.has(date);
        const isToday = date === today;
        const letter = WEEKDAYS_SHORT[weekday(date)]?.slice(0, 1) ?? '';
        return (
          <Pressable
            key={date}
            onPress={() => onToggleDate?.(date)}
            style={styles.weekCol}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: done }}
            accessibilityLabel={`${formatDayMonth(date, today)}, ${done ? 'done' : 'not done'}`}>
            <Text variant="label" tone={isToday ? 'primary' : 'textTertiary'}>
              {letter}
            </Text>
            <View
              style={[
                styles.weekDot,
                { backgroundColor: done ? color : t.colors.track },
                isToday && !done && { borderWidth: 1.5, borderColor: color },
              ]}
            />
          </Pressable>
        );
      })}
    </View>
  );
});

const useStyles = makeStyles((t) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  cell: { width: 16, height: 16, borderRadius: 4 },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: t.space.md },
  weekCol: { alignItems: 'center', gap: 5, minWidth: 32, paddingVertical: 2 },
  weekDot: { width: 20, height: 20, borderRadius: 10 },
}));
