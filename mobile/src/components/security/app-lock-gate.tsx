import * as LocalAuthentication from 'expo-local-authentication';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Modal, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LogoMark } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { usePreferences } from '@/store/preferences';
import { makeStyles } from '@/theme';

const LOCK_GRACE_MS = 60_000;

/**
 * Opt-in local Biometric / Device PIN privacy overlay rendered inside a native
 * full-screen Modal so it securely covers any open BottomSheets or Dialogs.
 */
export function AppLockGate() {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const enabled = usePreferences((s) => s.appLockEnabled);
  const [locked, setLocked] = useState(() => enabled && Platform.OS !== 'web');
  const [authenticating, setAuthenticating] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const inFlight = useRef(false);
  const backgroundedAt = useRef<number | null>(null);

  const isLocked = enabled && Platform.OS !== 'web' && locked;

  const unlock = useCallback(async () => {
    if (Platform.OS === 'web' || inFlight.current) return;
    inFlight.current = true;
    setAuthenticating(true);
    setHint(null);
    try {
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock LifeMate',
        cancelLabel: 'Cancel',
        disableDeviceFallback: false,
      });
      if (res.success) {
        setLocked(false);
      } else {
        setHint('Authentication cancelled. Tap Unlock to try again.');
      }
    } finally {
      inFlight.current = false;
      setAuthenticating(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') {
        backgroundedAt.current = Date.now();
      } else if (state === 'active' && backgroundedAt.current !== null) {
        const elapsed = Date.now() - backgroundedAt.current;
        backgroundedAt.current = null;
        if (elapsed >= LOCK_GRACE_MS) setLocked(true);
      }
    });
    return () => sub.remove();
  }, [enabled]);

  useEffect(() => {
    if (!isLocked || inFlight.current) return;
    let active = true;
    inFlight.current = true;
    void Promise.resolve()
      .then(() => {
        if (active) setAuthenticating(true);
        return LocalAuthentication.authenticateAsync({
          promptMessage: 'Unlock LifeMate',
          cancelLabel: 'Cancel',
          disableDeviceFallback: false,
        });
      })
      .then((res) => {
        if (!active) return;
        if (res.success) {
          setLocked(false);
          setHint(null);
        } else {
          setHint('Tap Unlock to authenticate.');
        }
      })
      .finally(() => {
        inFlight.current = false;
        if (active) setAuthenticating(false);
      });
    return () => {
      active = false;
    };
  }, [isLocked]);

  if (!isLocked) return null;

  return (
    <Modal visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => {}}>
      <View
        style={[styles.overlay, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}
        accessibilityViewIsModal>
        <LogoMark size={64} />
        <Text variant="title" style={styles.title}>
          LifeMate is locked
        </Text>
        <Text variant="callout" tone="textSecondary" align="center" style={styles.subtitle}>
          Use your fingerprint, face, or device PIN to continue.
        </Text>
        <Button label="Unlock" icon="lock" size="lg" loading={authenticating} onPress={() => void unlock()} />
        {hint ? (
          <Text variant="caption" tone="textTertiary" align="center" style={styles.hint}>
            {hint}
          </Text>
        ) : null}
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((t) => ({
  overlay: {
    flex: 1,
    backgroundColor: t.colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: t.space.xxl,
    gap: t.space.md,
  },
  title: { marginTop: t.space.md },
  subtitle: { maxWidth: 280, marginBottom: t.space.md },
  hint: { marginTop: t.space.xs },
}));
