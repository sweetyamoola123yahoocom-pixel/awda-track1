import { StyleSheet, Text, type TextProps } from 'react-native';

import { useI18n } from '@/i18n';
import { colors, fonts } from '@/theme';

type Variant = 'display' | 'title' | 'heading' | 'body' | 'label' | 'small';

// Line heights (× font size) come from the fonts' own measurements, so no letter is cut off.
// The phone keeps the bottom part of a line (below the baseline) whole and cuts the top when the
// line is too short, so a line must fit: descent + tallest letter.
// - Baloo Bhaijaan 2 (display/title/heading): descent 0.63, Latin letters and digits up to ~0.8,
//   Arabic up to 1.08 → at least 1.5 (English) and 1.75 (Arabic). Its tall top is why big numbers
//   were clipped at 1.1.
// - Cairo (body/label/small): descent 0.57, Latin up to ~0.8, Arabic up to 1.09 → at least
//   1.4 (English) and 1.7 (Arabic).
const base: Record<Variant, { fontFamily: string; fontSize: number; en: number; ar: number }> = {
  display: { fontFamily: fonts.display, fontSize: 40, en: 1.5, ar: 1.75 },
  title: { fontFamily: fonts.title, fontSize: 26, en: 1.5, ar: 1.75 },
  heading: { fontFamily: fonts.title, fontSize: 19, en: 1.5, ar: 1.75 },
  body: { fontFamily: fonts.body, fontSize: 16, en: 1.45, ar: 1.7 },
  label: { fontFamily: fonts.bodyBold, fontSize: 14, en: 1.4, ar: 1.7 },
  small: { fontFamily: fonts.body, fontSize: 13, en: 1.4, ar: 1.7 },
};

export type AppTextProps = TextProps & {
  variant?: Variant;
  color?: string;
  align?: 'start' | 'center' | 'end';
};

export function AppText({ variant = 'body', color = colors.ink, align = 'start', style, ...rest }: AppTextProps) {
  const { lang, textStart } = useI18n();
  const v = base[variant];
  const textEnd = textStart === 'left' ? 'right' : 'left';
  return (
    <Text
      {...rest}
      style={[
        styles.reset,
        {
          fontFamily: v.fontFamily,
          fontSize: v.fontSize,
          lineHeight: Math.round(v.fontSize * (lang === 'ar' ? v.ar : v.en)),
          color,
          textAlign: align === 'center' ? 'center' : align === 'end' ? textEnd : textStart,
          writingDirection: lang === 'ar' ? 'rtl' : 'ltr',
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  reset: { includeFontPadding: false },
});
