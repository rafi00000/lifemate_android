import * as LocalAuthentication from 'expo-local-authentication';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import { LogoMark } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { usePreferences } from '@/store/preferences';
import { makeStyles } from '@/theme';

const LOCK_GRACE_MS = 60_000;

/**
 * Opt-in local Biometric / Device PIN privacy overlay. Protects personal
 * financial records on cold start and after 60s in the background.
 */
export function AppLockGate() {
  const styles = useStyles();
  const enabled = usePreferences((s) => s.appLockEnabled);
  const [locked, setLocked] = useState(() => enabled && Platform.OS !== 'web');
  const [authenticating, setAuthenticating] = useState(false);
  const inFlight = useRef(false);
  const backgroundedAt = useRef<number | null>(null);

  const isLocked = enabled && Platform.OS !== 'web' && locked;

  const unlock = useCallback(async () => {
    if (Platform.OS === 'web' || inFlight.current) return;
    inFlight.current = true;
    setAuthenticating(true);
    try {
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock LifeMate',
        cancelLabel: 'Cancel',
        disableDeviceFallback: false,
      });
      if (res.success) setLocked(false);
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
    void LocalAuthentication.authenticateAsync({
      promptMessage: 'Unlock LifeMate',
      cancelLabel: 'Cancel',
      disableDeviceFallback: false,
    })
      .then((res) => {
        if (active && res.success) setLocked(false);
      })
      .finally(() => {
        inFlight.current = false;
      });
    return () => {
      active = false;
    };
  }, [isLocked]);

  if (!isLocked) return null;

  return (
    <View style={[StyleSheet.absoluteFill, styles.overlay]} accessibilityViewIsModal>
      <LogoMark size={64} />
      <Text variant="title" style={styles.title}>
        LifeMate is locked
      </Text>
      <Text variant="callout" tone="textSecondary" align="center" style={styles.subtitle}>
        Use your fingerprint, face, or device PIN to continue.
      </Text>
      <Button label="Unlock" icon="lock" size="lg" loading={authenticating} onPress={() => void unlock()} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  overlay: {
    backgroundColor: t.colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: t.space.xxl,
    gap: t.space.md,
    zIndex: 9999,
  },
  title: { marginTop: t.space.md },
  subtitle: { maxWidth: 280, marginBottom: t.space.md },
}));
