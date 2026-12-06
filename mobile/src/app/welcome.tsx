import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LogoMark } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { type IconName } from '@/components/ui/icon';
import { IconBadge } from '@/components/ui/misc';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { FormError } from '@/features/forms/form-error';
import { useI18n } from '@/i18n';
import { errorMessage } from '@/services/api/errors';
import { useProfile } from '@/store/auth';
import { usePreferences, type AppLanguage } from '@/store/preferences';
import { enterCard, makeStyles } from '@/theme';
import { validateName } from '@/utils/validation';

const HIGHLIGHTS: { icon: IconName; title: string; body: string }[] = [
  { icon: 'lock', title: 'Private & 100% offline', body: 'Everything stays in a local database on your phone—no cloud required.' },
  { icon: 'check-circle', title: 'Plan your day', body: 'Tasks, recurring bills, and local reminders in one calm view.' },
  { icon: 'pie-chart', title: 'Know your spending', body: 'Track expenses against a monthly budget in taka with instant backups.' },
];

export default function WelcomeScreen() {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const completeOnboarding = useProfile((s) => s.completeOnboarding);
  const language = usePreferences((s) => s.language);
  const setLanguage = usePreferences((s) => s.setLanguage);
  const { tr } = useI18n();
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();
  const [submitting, setSubmitting] = useState<'fresh' | 'sample' | null>(null);

  const start = async (sampleData: boolean) => {
    const effectiveName = name.trim() || (sampleData ? (language === 'bn' ? 'বন্ধু' : 'Friend') : '');
    const problem = validateName(effectiveName);
    if (problem) return setError(problem);
    setError(undefined);
    setSubmitting(sampleData ? 'sample' : 'fresh');
    try {
      await completeOnboarding(effectiveName, { sampleData });
    } catch (err) {
      setError(errorMessage(err));
      setSubmitting(null);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.scroll} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.root, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}>
        <View style={styles.langBar}>
          <View style={styles.langSwitch}>
            <SegmentedControl<AppLanguage>
              value={language}
              onChange={setLanguage}
              accessibilityLabel="Language"
              options={[
                { value: 'en', label: 'English' },
                { value: 'bn', label: 'বাংলা' },
              ]}
            />
          </View>
        </View>
        <View style={styles.hero}>
          <Animated.View entering={enterCard(0)} style={styles.art} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={[styles.ring, styles.ringOuter]} />
            <View style={[styles.ring, styles.ringInner]} />
            <View style={styles.sun} />
            <LogoMark size={76} />
          </Animated.View>
          <Animated.View entering={enterCard(1)}>
            <Text variant="overline" tone="primary" align="center">
              {tr('welcomeEyebrow')}
            </Text>
            <Text variant="display" align="center" style={styles.headline} accessibilityRole="header">
              {tr('welcomeHeadline')}
            </Text>
            <Text variant="body" tone="textSecondary" align="center" style={styles.lede}>
              {tr('welcomeLede')}
            </Text>
          </Animated.View>
        </View>

        <View style={styles.highlights}>
          {HIGHLIGHTS.map((h, i) => (
            <Animated.View key={h.title} entering={enterCard(i + 2)} style={styles.highlight}>
              <IconBadge icon={h.icon} />
              <View style={styles.highlightText}>
                <Text variant="cardTitle">{h.title}</Text>
                <Text variant="caption" tone="textSecondary">
                  {h.body}
                </Text>
              </View>
            </Animated.View>
          ))}
        </View>

        <Animated.View entering={enterCard(5)} style={styles.actions}>
          <FormError message={error} />
          <TextField
            label={tr('welcomeNameLabel')}
            value={name}
            onChangeText={(v) => {
              setName(v);
              if (error) setError(undefined);
            }}
            placeholder={tr('welcomeNamePlaceholder')}
            autoCapitalize="words"
            returnKeyType="done"
            maxLength={60}
            onSubmitEditing={() => void start(false)}
            testID="welcome-name"
          />
          <Button
            label={tr('welcomeStart')}
            size="lg"
            fullWidth
            loading={submitting === 'fresh'}
            disabled={submitting !== null}
            onPress={() => void start(false)}
            testID="welcome-start"
          />
          <Button
            label={tr('welcomeSample')}
            variant="ghost"
            fullWidth
            loading={submitting === 'sample'}
            disabled={submitting !== null}
            onPress={() => void start(true)}
            testID="welcome-sample"
          />
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: { flex: 1, backgroundColor: t.colors.background },
  root: { flexGrow: 1, paddingHorizontal: t.space.xxl, justifyContent: 'space-between', gap: t.space.xl },
  langBar: { alignItems: 'flex-end', width: '100%' },
  langSwitch: { width: 176 },
  hero: { alignItems: 'center', gap: t.space.lg },
  art: { width: 180, height: 176, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', borderRadius: 999, borderWidth: 1, borderColor: t.colors.border },
  ringOuter: { width: 170, height: 170, backgroundColor: t.colors.surfaceMuted, opacity: 0.6 },
  ringInner: { width: 120, height: 120, backgroundColor: t.colors.primarySoft },
  sun: {
    position: 'absolute',
    top: 8,
    right: 18,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: t.colors.accentSoft,
    borderWidth: 1,
    borderColor: t.colors.accent,
  },
  headline: { marginTop: t.space.sm, maxWidth: 320, alignSelf: 'center' },
  lede: { marginTop: t.space.sm, maxWidth: 300, alignSelf: 'center' },
  highlights: { gap: t.space.lg, alignSelf: 'center', width: '100%', maxWidth: 380 },
  highlight: { flexDirection: 'row', alignItems: 'center', gap: t.space.lg },
  highlightText: { flex: 1, gap: 2 },
  actions: { gap: t.space.md, width: '100%', maxWidth: 420, alignSelf: 'center' },
}));
