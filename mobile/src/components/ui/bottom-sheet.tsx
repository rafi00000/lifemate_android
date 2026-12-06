import { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { duration, makeStyles, spring, useTheme } from '@/theme';
import { IconButton } from './icon-button';
import { Text } from './text';

interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  /**
   * Content mounts while the sheet is open and stays retained smoothly during
   * the exit slide animation even if the parent clears its selected item state.
   */
  children: ReactNode;
  testID?: string;
}

/**
 * Modal bottom sheet for quick, focused input (add a task, log an expense).
 * - Slides up on a damped spring, backdrop fades in.
 * - Retains last rendered children & title during close so exit never flickers blank.
 * - Drag the handle/header down, tap the backdrop, or press Android Back to dismiss.
 */
export function BottomSheet({ visible, onClose, title, children, testID }: BottomSheetProps) {
  const t = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const offscreen = Math.max(windowHeight, 720);

  const [mounted, setMounted] = useState(visible);
  const [retained, setRetained] = useState<{ title?: string; children: ReactNode }>({ title, children });
  const translateY = useSharedValue(offscreen);
  const backdrop = useSharedValue(0);

  // Sync mount & retain non-null content during render so closing sheets never collapse blank.
  if (visible && !mounted) {
    setMounted(true);
  }
  if (visible && (children !== retained.children || title !== retained.title)) {
    setRetained({ title, children });
  }

  useEffect(() => {
    if (!mounted) return;
    if (visible) {
      translateY.set(withSpring(0, spring.sheet));
      backdrop.set(withTiming(1, { duration: duration.base }));
    } else {
      backdrop.set(withTiming(0, { duration: duration.fast }));
      translateY.set(
        withTiming(offscreen, { duration: duration.base, easing: Easing.in(Easing.quad) }, (done) => {
          if (done) scheduleOnRN(setMounted, false);
        }),
      );
    }
  }, [visible, mounted, offscreen, translateY, backdrop]);

  const pan = Gesture.Pan()
    .onUpdate((e) => {
      translateY.set(Math.max(0, e.translationY));
    })
    .onEnd((e) => {
      if (e.translationY > 110 || e.velocityY > 900) {
        scheduleOnRN(onClose);
      } else {
        translateY.set(withSpring(0, spring.sheet));
      }
    });

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.get() }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdrop.get() }));

  if (!mounted) return null;

  const displayTitle = visible ? title : retained.title;
  const displayChildren = visible ? children : retained.children;

  return (
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.root}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: t.colors.overlay }, backdropStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
        </Animated.View>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.avoider} pointerEvents="box-none">
          <Animated.View
            testID={testID}
            style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, t.space.lg) }, sheetStyle]}
            accessibilityViewIsModal>
            <GestureDetector gesture={pan}>
              <View style={styles.header}>
                <View style={styles.handleHit}>
                  <View style={styles.handle} />
                </View>
                {displayTitle ? (
                  <View style={styles.titleRow}>
                    <Text variant="headline" accessibilityRole="header" numberOfLines={1} style={styles.title}>
                      {displayTitle}
                    </Text>
                    <IconButton icon="x" label="Close" variant="soft" size={34} onPress={onClose} />
                  </View>
                ) : null}
              </View>
            </GestureDetector>
            <ScrollView
              bounces={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.body}>
              {displayChildren}
            </ScrollView>
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1 },
  avoider: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: t.colors.surfaceRaised,
    borderTopLeftRadius: t.radius.xxl,
    borderTopRightRadius: t.radius.xxl,
    maxHeight: '92%',
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    ...t.elevation.floating,
    ...(t.scheme === 'dark' ? { borderTopWidth: 1, borderLeftWidth: 1, borderRightWidth: 1, borderColor: t.colors.border } : {}),
  },
  header: { paddingTop: t.space.xs, paddingHorizontal: t.gutter },
  handleHit: { alignItems: 'center', justifyContent: 'center', paddingVertical: t.space.sm2 },
  handle: {
    width: 40,
    height: 4,
    borderRadius: t.radius.pill,
    backgroundColor: t.colors.borderControl,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm, marginBottom: t.space.sm },
  title: { flex: 1 },
  body: { paddingHorizontal: t.gutter, paddingTop: t.space.xs2 },
}));
