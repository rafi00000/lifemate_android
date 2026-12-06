import { useCallback } from 'react';
import { usePreferences } from '@/store/preferences';
import { formatMoney } from '@/utils/money';
import { localizedGreeting, localizeDigits, translate, type TranslationKey } from './translations';

export { localizedGreeting, localizeDigits, translate, type AppLanguage, type TranslationKey } from './translations';

export function useI18n() {
  const lang = usePreferences((s) => s.language);
  const tr = useCallback((key: TranslationKey) => translate(lang, key), [lang]);
  const digits = useCallback((text: string) => localizeDigits(text, lang), [lang]);
  const money = useCallback((minor: number) => localizeDigits(formatMoney(minor), lang), [lang]);
  return { lang, tr, digits, money, greeting: (now?: Date) => localizedGreeting(lang, now) };
}
