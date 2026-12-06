import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { duration, easing, makeStyles, useTheme } from '@/theme';
import { Button } from '../ui/button';
import { Text } from '../ui/text';

interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

type Confirm = (options: ConfirmOptions) => Promise<boolean>;

const DialogContext = createContext<Confirm | null>(null);

/** `const confirm = useConfirm(); if (await confirm({...})) ...` */
export function useConfirm(): Confirm {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error('useConfirm must be used inside <DialogProvider>');
  return ctx;
}

/**
 * Confirmation dialogs for irreversible actions only (delete, reset).
 * Smoothly animates both entrance and exit before unmounting the native Modal.
 */
export function DialogProvider({ children }: { children: ReactNode }) {
  const t = useTheme();
  const styles = useStyles();
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const [mounted, setMounted] = useState(false);
  const [retained, setRetained] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((v: boolean) => void) | null>(null);
  const progress = useSharedValue(0);

  const visible = !!options;
  if (visible && !mounted) setMounted(true);
  if (visible && options !== retained) setRetained(options);

  useEffect(() => {
    if (!mounted) return;
    if (visible) {
      progress.set(withTiming(1, { duration: duration.base, easing: easing.standard }));
    } else {
      progress.set(
        withTiming(0, { duration: duration.fast, easing: easing.exit }, (done) => {
          if (done) scheduleOnRN(setMounted, false);
        }),
      );
    }
  }, [visible, mounted, progress]);

  const confirm = useCallback<Confirm>((opts) => {
    if (resolver.current) {
      resolver.current(false);
      resolver.current = null;
    }
    setOptions(opts);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const close = (result: boolean) => {
    resolver.current?.(result);
    resolver.current = null;
    setOptions(null);
  };

  const backdropStyle = useAnimatedStyle(() => ({ opacity: progress.get() }));
  const cardStyle = useAnimatedStyle(() => {
    const p = progress.get();
    return { opacity: p, transform: [{ scale: 0.95 + 0.05 * p }] };
  });

  const display = options ?? retained;

  return (
    <DialogContext.Provider value={confirm}>
      {children}
      {mounted && display ? (
        <Modal
          visible
          transparent
          statusBarTranslucent
          navigationBarTranslucent
          animationType="none"
          onRequestClose={() => close(false)}>
          <View style={styles.center}>
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: t.colors.overlay }, backdropStyle]}>
              <Pressable
                style={StyleSheet.absoluteFill}
                onPress={() => close(false)}
                accessibilityRole="button"
                accessibilityLabel="Cancel"
              />
            </Animated.View>
            <Animated.View
              style={[styles.dialog, cardStyle]}
              accessibilityViewIsModal
              accessibilityRole="alert">
              <Text variant="headline" accessibilityRole="header">
                {display.title}
              </Text>
              {display.message ? (
                <Text variant="body" tone="textSecondary" style={styles.message}>
                  {display.message}
                </Text>
              ) : null}
              <View style={styles.actions}>
                <Button label={display.cancelLabel ?? 'Cancel'} variant="ghost" onPress={() => close(false)} />
                <Button
                  label={display.confirmLabel ?? 'Confirm'}
                  variant={display.destructive ? 'danger' : 'primary'}
                  onPress={() => close(true)}
                />
              </View>
            </Animated.View>
          </View>
        </Modal>
      ) : null}
    </DialogContext.Provider>
  );
}

const useStyles = makeStyles((t) => ({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: t.space.xxl },
  dialog: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: t.colors.surfaceRaised,
    borderRadius: t.radius.xl,
    padding: t.space.xxl,
    ...t.elevation.floating,
    ...(t.scheme === 'dark' ? t.elevation.hairline : {}),
  },
  message: { marginTop: t.space.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: t.space.sm, marginTop: t.space.xxl },
}));
