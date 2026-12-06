import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { makeStyles, MAX_FONT_SCALE, useTheme } from '@/theme';
import { CURRENCY_SYMBOL } from '@/utils/money';
import { Text } from './text';

interface AmountInputProps {
  value: string;
  onChangeText: (text: string) => void;
  error?: string;
  autoFocus?: boolean;
  label?: string;
  onSubmitEditing?: () => void;
}

function sanitizeAmount(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  const dot = cleaned.indexOf('.');
  if (dot === -1) return cleaned;
  const whole = cleaned.slice(0, dot);
  const frac = cleaned.slice(dot + 1).replace(/\./g, '').slice(0, 2);
  return `${whole}.${frac}`;
}

/**
 * Large, centred taka amount with single-decimal sanitization and full-row
 * tap-to-focus so tapping `৳` or nearby space immediately focuses the input.
 */
export const AmountInput = forwardRef<TextInput, AmountInputProps>(function AmountInput(
  { value, onChangeText, error, autoFocus, label = 'Amount', onSubmitEditing },
  ref,
) {
  const t = useTheme();
  const styles = useStyles();
  const innerRef = useRef<TextInput>(null);
  const [width, setWidth] = useState(40);

  useImperativeHandle(ref, () => innerRef.current as TextInput);

  return (
    <Pressable style={styles.wrap} onPress={() => innerRef.current?.focus()} accessible={false}>
      <View style={styles.row}>
        <Text variant="amountL" tone={value ? 'text' : 'textTertiary'} style={styles.symbol}>
          {CURRENCY_SYMBOL}
        </Text>
        <TextInput
          ref={innerRef}
          value={value}
          onChangeText={(text) => onChangeText(sanitizeAmount(text))}
          placeholder="0"
          placeholderTextColor={t.colors.textTertiary}
          keyboardType="decimal-pad"
          returnKeyType="done"
          autoFocus={autoFocus}
          onSubmitEditing={onSubmitEditing}
          maxLength={14}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          selectionColor={t.colors.primary}
          cursorColor={t.colors.primary}
          accessibilityLabel={`${label} (${CURRENCY_SYMBOL})`}
          accessibilityHint={error}
          style={[styles.input, { width: Math.min(260, width + 8), color: t.colors.text }]}
        />
        <Text
          variant="amountHero"
          style={[styles.input, styles.measure]}
          onLayout={(e) => setWidth(Math.ceil(e.nativeEvent.layout.width))}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants">
          {value || '0'}
        </Text>
      </View>
      {error ? (
        <Text variant="caption" tone="dangerText" align="center" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </Pressable>
  );
});

const useStyles = makeStyles((t) => ({
  wrap: { alignItems: 'center', gap: t.space.xs, paddingVertical: t.space.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', maxWidth: '100%' },
  symbol: { marginRight: t.space.xs, fontSize: 28, lineHeight: 36 },
  input: {
    ...t.typography.amountHero,
    paddingVertical: 0,
    paddingHorizontal: 0,
    maxWidth: 260,
    ...(Platform.OS === 'web' ? { outlineWidth: 0 } : null),
  },
  measure: { position: 'absolute', opacity: 0, left: 0, top: 0 },
}));
