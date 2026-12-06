import { router } from 'expo-router';
import { View } from 'react-native';
import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { ListRow } from '@/components/ui/list-row';
import { Divider } from '@/components/ui/misc';
import { Text } from '@/components/ui/text';
import { useMonthlyDigest } from '@/features/insights/api';
import { useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { formatMonth } from '@/utils/date';

interface MonthlyDigestCardProps {
  month: string;
  today: string;
}

/**
 * 100% offline local SQLite monthly digest: summarizes income vs spending,
 * safe daily spend, committed bills, task completion rate, habit consistency,
 * savings goals, and net IOUs using standardized `ListRow`s.
 */
export function MonthlyDigestCard({ month, today }: MonthlyDigestCardProps) {
  const t = useTheme();
  const styles = useStyles();
  const { tr, money, digits } = useI18n();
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
      label: d.incomeTotal > 0 ? tr('digestIncomeVsSpend') : tr('digestWalletBalance'),
      value:
        d.incomeTotal > 0
          ? net >= 0
            ? `+${money(net)}`
            : `−${money(-net)}`
          : d.netWalletBalance < 0
            ? `−${money(-d.netWalletBalance)}`
            : money(d.netWalletBalance),
      hint:
        d.incomeTotal > 0
          ? `${money(d.incomeTotal)} · ${money(d.netWalletBalance)}`
          : undefined,
      onPress: () => router.push('/wallets' as never),
    });
  }

  if (d.safeDailySpend !== null) {
    rows.push({
      key: 'safe-daily',
      icon: 'shield',
      tint: t.colors.primary,
      label: tr('digestSafeDaily'),
      value: `${money(Math.floor(d.safeDailySpend / 100) * 100)}`,
      hint:
        d.committedUpcomingBills > 0
          ? `After ${money(d.committedUpcomingBills)} in unpaid bills`
          : undefined,
    });
  } else if (d.committedUpcomingBills > 0) {
    rows.push({
      key: 'bills',
      icon: 'calendar',
      tint: t.colors.warning,
      label: tr('digestUnpaidBills'),
      value: money(d.committedUpcomingBills),
      onPress: () => router.push('/bills'),
    });
  }

  if (d.tasksTotalRelevant > 0 && d.taskCompletionRate !== null) {
    rows.push({
      key: 'tasks',
      icon: 'check-circle',
      tint: t.colors.success,
      label: tr('digestTasksFinished'),
      value: digits(`${d.taskCompletionRate}%`),
      hint: d.bestTaskWeekday
        ? `${digits(String(d.tasksCompleted))} done · Best day: ${d.bestTaskWeekday}`
        : `${digits(String(d.tasksCompleted))}/${digits(String(d.tasksTotalRelevant))}`,
      onPress: () => router.push('/tasks'),
    });
  }

  if (d.habitConsistencyPct !== null) {
    rows.push({
      key: 'habits',
      icon: 'activity',
      tint: t.categoryColors.food,
      label: tr('digestHabitConsistency'),
      value: digits(`${d.habitConsistencyPct}%`),
      hint: digits(`${d.habitCheckInsThisMonth} · ${formatMonth(month, true)}`),
      onPress: () => router.push('/habits' as never),
    });
  }

  if (d.goalsTotalTarget > 0) {
    rows.push({
      key: 'goals',
      icon: 'target',
      tint: t.categoryColors.transport,
      label: tr('digestSavingsGoals'),
      value: money(d.goalsTotalSaved),
      hint: `/ ${money(d.goalsTotalTarget)}`,
      onPress: () => router.push('/goals' as never),
    });
  }

  if (d.netOwedToMe > 0 || d.netIOwe > 0) {
    const netText =
      d.netOwedToMe > 0 && d.netIOwe > 0
        ? `+${money(d.netOwedToMe)} · −${money(d.netIOwe)}`
        : d.netOwedToMe > 0
          ? `+${money(d.netOwedToMe)}`
          : `−${money(d.netIOwe)}`;
    rows.push({
      key: 'ious',
      icon: 'users',
      tint: d.netIOwe > d.netOwedToMe ? t.colors.warning : t.colors.primary,
      label: tr('digestIouBalance'),
      value:
        d.netOwedToMe >= d.netIOwe
          ? `+${money(d.netOwedToMe - d.netIOwe)}`
          : `−${money(d.netIOwe - d.netOwedToMe)}`,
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
      {rows.map((r, i) => (
        <View key={r.key}>
          {i > 0 ? <Divider inset={68} /> : null}
          <ListRow
            icon={r.icon}
            iconColor={r.tint}
            title={r.label}
            subtitle={r.hint}
            value={r.value}
            onPress={r.onPress}
            chevron={Boolean(r.onPress)}
          />
        </View>
      ))}
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm, paddingHorizontal: t.space.lg, paddingVertical: t.space.md },
}));
