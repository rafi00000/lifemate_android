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
 * True 4-row × 7-column consistency matrix (28 days) so weeks align cleanly
 * across every screen width from 320dp phones to tablets.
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
  const rows = useMemo(() => {
    const all = Array.from({ length: days }, (_, i) => addDays(today, -(days - 1 - i)));
    const chunks: string[][] = [];
    for (let i = 0; i < all.length; i += 7) chunks.push(all.slice(i, i + 7));
    return chunks;
  }, [today, days]);
  const doneInWindow = useMemo(() => rows.flat().filter((d) => doneSet.has(d)).length, [rows, doneSet]);

  return (
    <View style={styles.matrix} accessibilityLabel={`${doneInWindow} of ${days} days completed`}>
      {rows.map((week, wi) => (
        <View key={wi} style={styles.matrixRow}>
          {week.map((date) => {
            const done = doneSet.has(date);
            const isToday = date === today;
            const inner = (
              <View
                style={[
                  styles.cell,
                  { backgroundColor: done ? color : t.colors.track },
                  isToday && { borderWidth: 1.5, borderColor: t.colors.text },
                ]}
              />
            );
            if (!onToggleDate) {
              return (
                <View key={date} style={styles.cellSlot}>
                  {inner}
                </View>
              );
            }
            return (
              <Pressable
                key={date}
                onPress={() => onToggleDate(date)}
                style={({ pressed }) => [styles.cellSlot, pressed && { opacity: 0.7 }]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: done }}
                accessibilityLabel={`${formatDayMonth(date, today)}, ${done ? 'completed' : 'not completed'}`}>
                {inner}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
});

/** Interactive 7-day check-in strip with generous 44–48dp targets. */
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
            style={({ pressed }) => [styles.weekCol, pressed && styles.weekColPressed]}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: done }}
            accessibilityLabel={`${formatDayMonth(date, today)}, ${done ? 'done' : 'not done'}`}>
            <Text variant="label" tone={isToday ? 'primaryStrong' : 'textTertiary'}>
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
  matrix: { gap: t.space.xs2 },
  matrixRow: { flexDirection: 'row', gap: t.space.xs2 },
  cellSlot: { flex: 1, minHeight: 28, alignItems: 'center', justifyContent: 'center' },
  cell: { width: '100%', height: 22, maxWidth: 36, borderRadius: t.radius.xs },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: t.space.md },
  weekCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space.xs2,
    minHeight: 48,
    paddingVertical: t.space.xs,
    borderRadius: t.radius.sm,
  },
  weekColPressed: { backgroundColor: t.colors.surfaceMuted },
  weekDot: { width: 22, height: 22, borderRadius: 11 },
}));
