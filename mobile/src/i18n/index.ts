import { useCallback } from 'react';
import { usePreferences } from '@/store/preferences';
import { localizedGreeting, localizeDigits, translate, type TranslationKey } from './translations';

export { localizedGreeting, localizeDigits, translate, type AppLanguage, type TranslationKey } from './translations';

export function useI18n() {
  const lang = usePreferences((s) => s.language);
  const tr = useCallback((key: TranslationKey) => translate(lang, key), [lang]);
  const digits = useCallback((text: string) => localizeDigits(text, lang), [lang]);
  return { lang, tr, digits, greeting: (now?: Date) => localizedGreeting(lang, now) };
}
