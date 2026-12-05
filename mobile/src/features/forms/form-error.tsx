import { View } from 'react-native';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { makeStyles } from '@/theme';

/** Consistent inline error banner for forms and editors. */
export function FormError({ message }: { message?: string }) {
  const styles = useStyles();
  if (!message) return null;
  return (
    <View style={styles.banner} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Icon name="alert-circle" size={16} tone="dangerText" />
      <Text variant="callout" tone="dangerText" style={styles.text}>
        {message}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    paddingHorizontal: t.space.md,
    paddingVertical: t.space.sm + 2,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.dangerSoft,
  },
  text: { flex: 1 },
}));
