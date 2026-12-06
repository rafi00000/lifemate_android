import { StyleSheet, type ViewStyle } from 'react-native';
import type { ColorTokens } from './colors';

/**
 * Quiet, refined elevation: resting cards use a crisp hairline and barely-there
 * shadow in light mode, and monotonic tonal contrast + hairline in dark mode.
 * Only floating chrome (tab bar, sheets, FAB, toasts) casts a soft lift shadow.
 */
export function elevation(colors: ColorTokens, scheme: 'light' | 'dark') {
  const tint = scheme === 'light' ? '27, 54, 47' : '0, 0, 0';
  return {
    none: {} as ViewStyle,
    card: (scheme === 'light'
      ? { boxShadow: `0px 1px 2px rgba(${tint}, 0.03), 0px 3px 10px rgba(${tint}, 0.03)` }
      : {}) as ViewStyle,
    floating: { boxShadow: `0px 8px 24px rgba(${tint}, ${scheme === 'light' ? 0.11 : 0.42})` } as ViewStyle,
    hairline: { borderWidth: StyleSheet.hairlineWidth * 1.5, borderColor: colors.border } as ViewStyle,
  };
}
