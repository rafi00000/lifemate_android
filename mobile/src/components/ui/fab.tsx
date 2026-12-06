import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { duration, easing, makeStyles, TAB_BAR_HEIGHT } from '@/theme';
import { haptics } from '@/utils/haptics';
import { Icon, type IconName } from './icon';
import { PressableScale } from './pressable-scale';
import { Text } from './text';

interface FabProps {
  label: string;
  onPress: () => void;
  icon?: IconName;
  /** Show the label next to the icon (extended FAB). */
  extended?: boolean;
  /** Set true on tab screens so the FAB clears the floating bottom TabBar. */
  aboveTabBar?: boolean;
  testID?: string;
}

/** Primary floating action button, grounded cleanly on both tab and stack screens. */
export function Fab({ label, onPress, icon = 'plus', extended = false, aboveTabBar = false, testID }: FabProps) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const bottom = insets.bottom + (aboveTabBar ? TAB_BAR_HEIGHT + 20 : 20);

  return (
    <Animated.View
      entering={
        reducedMotion
          ? FadeIn.duration(duration.fast)
          : ZoomIn.duration(duration.entrance).easing(easing.standard).delay(100)
      }
      style={[styles.wrap, { bottom }]}>
      <PressableScale
        testID={testID}
        onPress={() => {
          haptics.light();
          onPress();
        }}
        pressedScale={0.93}
        accessibilityLabel={label}
        style={[styles.fab, extended && styles.extended]}>
        <Icon name={icon} size={22} tone="onPrimary" />
        {extended ? (
          <Text variant="button" tone="onPrimary">
            {label}
          </Text>
        ) : null}
      </PressableScale>
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { position: 'absolute', right: t.gutter },
  fab: {
    minHeight: 56,
    minWidth: 56,
    borderRadius: t.radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: t.space.sm,
    backgroundColor: t.colors.primary,
    ...t.elevation.floating,
  },
  extended: { paddingHorizontal: t.space.xl },
}));
