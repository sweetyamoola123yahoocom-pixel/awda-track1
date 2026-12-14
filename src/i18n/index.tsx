import { getLocales } from 'expo-localization';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { I18nManager } from 'react-native';

import { readSetting, writeSetting } from '@/lib/storage';

import { ar, en, type StringKey } from './strings';

export type Lang = 'en' | 'ar';
const LANG_KEY = 'dg.lang';

function initialLang(): Lang {
  const saved = readSetting(LANG_KEY);
  if (saved === 'en' || saved === 'ar') return saved;
  return getLocales()[0]?.languageCode === 'ar' ? 'ar' : 'en';
}

type I18n = {
  lang: Lang;
  isRTL: boolean;
  setLang: (lang: Lang) => void;
  t: (key: StringKey, vars?: Record<string, string | number>) => string;
  /** Text alignment that reads as "start of line" in the current language. */
  textStart: 'left' | 'right';
};

const I18nContext = createContext<I18n | null>(null);

// Expo Go cannot flip the whole phone to right-to-left while running,
// so every screen sets its own layout `direction` (see <Screen>).
// If the phone itself is already right-to-left, React Native swaps
// left/right for us, so we undo that swap for text alignment.
const nativeSwapsSides = I18nManager.isRTL && I18nManager.doLeftAndRightSwapInRTL;

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);

  const setLang = useCallback((next: Lang) => {
    writeSetting(LANG_KEY, next);
    setLangState(next);
  }, []);

  const value = useMemo<I18n>(() => {
    const dict = lang === 'ar' ? ar : en;
    const isRTL = lang === 'ar';
    const visualStart: 'left' | 'right' = isRTL ? 'right' : 'left';
    const flip = (s: 'left' | 'right') => (s === 'left' ? 'right' : 'left');
    return {
      lang,
      isRTL,
      setLang,
      textStart: nativeSwapsSides ? flip(visualStart) : visualStart,
      t: (key, vars) => {
        let s: string = dict[key] ?? en[key];
        if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
      },
    };
  }, [lang, setLang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be inside <I18nProvider>');
  return ctx;
}
