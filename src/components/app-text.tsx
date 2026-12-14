import { StyleSheet, Text, type TextProps } from 'react-native';

import { useI18n } from '@/i18n';
import { colors, fonts } from '@/theme';

type Variant = 'display' | 'title' | 'heading' | 'body' | 'label' | 'small';

const base: Record<Variant, { fontFamily: string; fontSize: number; en: number; ar: number }> = {
  display: { fontFamily: fonts.display, fontSize: 40, en: 1.1, ar: 1.35 },
  title: { fontFamily: fonts.title, fontSize: 26, en: 1.15, ar: 1.4 },
  heading: { fontFamily: fonts.title, fontSize: 19, en: 1.2, ar: 1.45 },
  body: { fontFamily: fonts.body, fontSize: 16, en: 1.45, ar: 1.65 },
  label: { fontFamily: fonts.bodyBold, fontSize: 14, en: 1.35, ar: 1.55 },
  small: { fontFamily: fonts.body, fontSize: 13, en: 1.4, ar: 1.6 },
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
