import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { Divider } from '@/components/ui/misc';
import { Text } from '@/components/ui/text';
import { useMonthlyDigest } from '@/features/insights/api';
import { useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { formatMonth } from '@/utils/date';
import { formatMoney } from '@/utils/money';

interface MonthlyDigestCardProps {
  month: string;
  today: string;
}

/**
 * 100% offline local SQLite monthly digest: summarizes safe daily spend,
 * committed upcoming bills, task completion rate, habit consistency, goals,
 * and net IOUs in a single scannable card.
 */
export function MonthlyDigestCard({ month, today }: MonthlyDigestCardProps) {
  const t = useTheme();
  const styles = useStyles();
  const { tr } = useI18n();
  const digest = useMonthlyDigest(month, today);
  const d = digest.data;

  if (!d) return null;

  const hasInsights =
    d.incomeTotal > 0 ||
    d.netWalletBalance !== 0 ||
    d.safeDailySpend !== null ||
    d.committedUpcomingBills > 0 ||
    d.tasksTotalRelevant > 0 ||
    d.habitConsistencyPct !== null ||
    d.goalsTotalTarget > 0 ||
    d.netOwedToMe > 0 ||
    d.netIOwe > 0;

  if (!hasInsights) return null;

  const rows: {
    key: string;
    icon: IconName;
    tint: string;
    label: string;
    value: string;
    hint?: string;
    onPress?: () => void;
  }[] = [];

  if (d.incomeTotal > 0 || d.netWalletBalance !== 0) {
    const net = d.incomeTotal - d.spendingTotal;
    rows.push({
      key: 'wallets',
      icon: 'credit-card',
      tint: t.colors.primary,
      label: d.incomeTotal > 0 ? 'Income vs spending' : 'Wallet balance',
      value:
        d.incomeTotal > 0
          ? net >= 0
            ? `+${formatMoney(net)}`
            : `−${formatMoney(-net)}`
          : d.netWalletBalance < 0
            ? `−${formatMoney(-d.netWalletBalance)}`
            : formatMoney(d.netWalletBalance),
      hint: d.incomeTotal > 0 ? `Income ${formatMoney(d.incomeTotal)} · Wallets ${formatMoney(d.netWalletBalance)}` : 'Across all offline wallets',
      onPress: () => router.push('/wallets' as never),
    });
  }

  if (d.safeDailySpend !== null) {
    rows.push({
      key: 'safe-daily',
      icon: 'shield',
      tint: t.colors.primary,
      label: 'Safe to spend / day',
      value: `${formatMoney(Math.floor(d.safeDailySpend / 100) * 100)}`,
      hint: d.committedUpcomingBills > 0 ? `After ${formatMoney(d.committedUpcomingBills)} in unpaid bills` : 'Based on your monthly budget',
    });
  } else if (d.committedUpcomingBills > 0) {
    rows.push({
      key: 'bills',
      icon: 'calendar',
      tint: t.colors.warning,
      label: 'Unpaid bills this month',
      value: formatMoney(d.committedUpcomingBills),
      onPress: () => router.push('/bills'),
    });
  }

  if (d.tasksTotalRelevant > 0 && d.taskCompletionRate !== null) {
    rows.push({
      key: 'tasks',
      icon: 'check-circle',
      tint: t.colors.success,
      label: 'Tasks finished',
      value: `${d.taskCompletionRate}%`,
      hint: d.bestTaskWeekday
        ? `${d.tasksCompleted} done · Best day: ${d.bestTaskWeekday}`
        : `${d.tasksCompleted} of ${d.tasksTotalRelevant} done`,
      onPress: () => router.push('/tasks'),
    });
  }

  if (d.habitConsistencyPct !== null) {
    rows.push({
      key: 'habits',
      icon: 'activity',
      tint: '#5E9C86',
      label: 'Habit consistency',
      value: `${d.habitConsistencyPct}%`,
      hint: `${d.habitCheckInsThisMonth} check-in${d.habitCheckInsThisMonth === 1 ? '' : 's'} in ${formatMonth(month, true)}`,
      onPress: () => router.push('/habits' as never),
    });
  }

  if (d.goalsTotalTarget > 0) {
    rows.push({
      key: 'goals',
      icon: 'target',
      tint: '#6C8EB8',
      label: 'Active savings goals',
      value: formatMoney(d.goalsTotalSaved),
      hint: `of ${formatMoney(d.goalsTotalTarget)} target`,
      onPress: () => router.push('/goals' as never),
    });
  }

  if (d.netOwedToMe > 0 || d.netIOwe > 0) {
    const netText =
      d.netOwedToMe > 0 && d.netIOwe > 0
        ? `Owed ${formatMoney(d.netOwedToMe)} · Owe ${formatMoney(d.netIOwe)}`
        : d.netOwedToMe > 0
          ? `${formatMoney(d.netOwedToMe)} owed to you`
          : `You owe ${formatMoney(d.netIOwe)}`;
    rows.push({
      key: 'ious',
      icon: 'users',
      tint: d.netIOwe > d.netOwedToMe ? t.colors.warning : t.colors.primary,
      label: 'Lend & borrow balance',
      value: d.netOwedToMe >= d.netIOwe ? `+${formatMoney(d.netOwedToMe - d.netIOwe)}` : `−${formatMoney(d.netIOwe - d.netOwedToMe)}`,
      hint: netText,
      onPress: () => router.push('/ious' as never),
    });
  }

  return (
    <Card padded={false}>
      <View style={styles.header}>
        <Icon name="zap" size={16} tone="primary" />
        <Text variant="cardTitle" style={styles.flex}>
          {tr('smartDigest')} · {formatMonth(month, true)}
        </Text>
      </View>
      <Divider />
      <View style={styles.list}>
        {rows.map((r, i) => {
          const inner = (
            <View style={styles.row}>
              <View style={[styles.dotIcon, { backgroundColor: `${r.tint}22` }]}>
                <Icon name={r.icon} size={16} color={r.tint} />
              </View>
              <View style={styles.flex}>
                <Text variant="bodyMedium">{r.label}</Text>
                {r.hint ? (
                  <Text variant="caption" tone="textSecondary">
                    {r.hint}
                  </Text>
                ) : null}
              </View>
              <Text variant="amount">{r.value}</Text>
              {r.onPress ? <Icon name="chevron-right" size={16} tone="textTertiary" /> : null}
            </View>
          );
          return (
            <View key={r.key}>
              {i > 0 ? <Divider inset={52} /> : null}
              {r.onPress ? (
                <Pressable onPress={r.onPress} accessibilityRole="button" accessibilityLabel={`${r.label}: ${r.value}`}>
                  {inner}
                </Pressable>
              ) : (
                inner
              )}
            </View>
          );
        })}
      </View>
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm, paddingHorizontal: t.space.lg, paddingVertical: t.space.md },
  list: { paddingHorizontal: t.space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, paddingVertical: t.space.md },
  dotIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
}));
