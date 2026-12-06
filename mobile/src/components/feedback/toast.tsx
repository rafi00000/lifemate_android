import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import Animated, { FadeOutUp, SlideInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { duration, easing, makeStyles, useTheme } from '@/theme';
import { Icon, type IconName } from '../ui/icon';
import { Text } from '../ui/text';

type ToastTone = 'neutral' | 'success' | 'warning' | 'danger';

interface ToastOptions {
  message: string;
  tone?: ToastTone;
  /** e.g. { label: 'Undo', onPress } */
  action?: { label: string; onPress: () => void };
  durationMs?: number;
}

interface ToastState extends ToastOptions {
  id: number;
}

interface ToastApi {
  show: (options: ToastOptions) => void;
  success: (message: string, action?: ToastOptions['action']) => void;
  info: (message: string) => void;
  warning: (message: string) => void;
  error: (message: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}

const ICONS: Record<ToastTone, IconName> = {
  neutral: 'info',
  success: 'check-circle',
  warning: 'alert-triangle',
  danger: 'alert-circle',
};

/**
 * Top-anchored toast pill: stays completely clear of the floating TabBar,
 * FABs, and the Android soft keyboard while remaining glanceable & tappable.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const counter = useRef(0);

  const dismiss = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setToast(null);
  }, []);

  const show = useCallback((options: ToastOptions) => {
    if (timer.current) clearTimeout(timer.current);
    counter.current += 1;
    setToast({ ...options, id: counter.current });
    AccessibilityInfo.announceForAccessibility(options.message);
    timer.current = setTimeout(() => setToast(null), options.durationMs ?? (options.action ? 5000 : 3200));
  }, []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      show,
      success: (message, action) => show({ message, tone: 'success', action }),
      info: (message) => show({ message, tone: 'neutral' }),
      warning: (message) => show({ message, tone: 'warning', durationMs: 4800 }),
      error: (message) => show({ message, tone: 'danger', durationMs: 4500 }),
    }),
    [show],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <ToastHost toast={toast} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

function ToastHost({ toast, onDismiss }: { toast: ToastState | null; onDismiss: () => void }) {
  const t = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const tone = toast?.tone ?? 'neutral';
  const iconColor = {
    neutral: t.colors.accentOnInverse,
    success: t.scheme === 'light' ? '#8BD6AD' : t.colors.successText,
    warning: t.scheme === 'light' ? '#F3C77C' : t.colors.warningText,
    danger: t.colors.dangerOnInverse,
  }[tone];

  return (
    <View pointerEvents="box-none" style={[styles.host, { top: insets.top + t.space.sm2 }]}>
      {toast ? (
        <Animated.View
          key={toast.id}
          entering={SlideInUp.duration(duration.base).easing(easing.standard)}
          exiting={FadeOutUp.duration(duration.fast)}
          style={styles.toast}
          accessibilityLiveRegion="polite">
          <Pressable style={styles.bodyPress} onPress={onDismiss} accessibilityRole="button" accessibilityLabel={toast.message}>
            <Icon name={ICONS[tone]} size={18} color={iconColor} />
            <Text variant="callout" color={t.colors.onSurfaceInverse} style={styles.message} numberOfLines={2}>
              {toast.message}
            </Text>
          </Pressable>
          {toast.action ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={toast.action.label}
              hitSlop={12}
              style={({ pressed }) => [styles.actionBtn, pressed && styles.actionPressed]}
              onPress={() => {
                toast.action?.onPress();
                onDismiss();
              }}>
              <Text variant="button" color={t.colors.accentOnInverse}>
                {toast.action.label}
              </Text>
            </Pressable>
          ) : null}
        </Animated.View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  host: { position: 'absolute', left: t.gutter, right: t.gutter, alignItems: 'center', zIndex: 1000 },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.md,
    width: '100%',
    maxWidth: 520,
    minHeight: 50,
    paddingHorizontal: t.space.lg,
    paddingVertical: t.space.md,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.surfaceInverse,
    ...t.elevation.floating,
  },
  bodyPress: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  message: { flex: 1 },
  actionBtn: { paddingVertical: t.space.xs, paddingHorizontal: t.space.xs2, borderRadius: t.radius.xs },
  actionPressed: { opacity: 0.7 },
}));
