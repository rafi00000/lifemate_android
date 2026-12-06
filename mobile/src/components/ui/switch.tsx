import { Platform, Switch as RNSwitch } from 'react-native';
import { useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';

interface SwitchProps {
  value: boolean;
  onValueChange: (value: boolean) => void;
  accessibilityLabel: string;
  disabled?: boolean;
}

/** Native switch in LifeMate colours with WCAG-compliant off-track border contrast. */
export function Switch({ value, onValueChange, accessibilityLabel, disabled }: SwitchProps) {
  const t = useTheme();
  const thumb = t.scheme === 'dark' ? t.colors.text : t.colors.surface;
  const webColors = Platform.OS === 'web' ? { activeThumbColor: thumb, activeTrackColor: t.colors.primary } : {};
  return (
    <RNSwitch
      value={value}
      onValueChange={(next) => {
        haptics.selection();
        onValueChange(next);
      }}
      disabled={disabled}
      trackColor={{ true: t.colors.primary, false: t.colors.borderControl }}
      thumbColor={thumb}
      accessibilityLabel={accessibilityLabel}
      {...webColors}
    />
  );
}
