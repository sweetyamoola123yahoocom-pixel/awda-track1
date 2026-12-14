import { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { useI18n } from '@/i18n';
import { colors, fonts, radius } from '@/theme';

import { AppText } from './app-text';

type Props = TextInputProps & { label: string; hint?: string };

export function TextField({ label, hint, style, ...rest }: Props) {
  const { textStart, lang } = useI18n();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.wrap}>
      <AppText variant="label" color={colors.teal}>
        {label}
      </AppText>
      <TextInput
        placeholderTextColor={colors.inkSoft}
        {...rest}
        onFocus={(e) => {
          setFocused(true);
          rest.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          rest.onBlur?.(e);
        }}
        style={[
          styles.input,
          {
            borderColor: focused ? colors.teal : colors.sandDeep,
            textAlign: textStart,
            writingDirection: lang === 'ar' ? 'rtl' : 'ltr',
          },
          style,
        ]}
      />
      {hint ? (
        <AppText variant="small" color={colors.inkSoft}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  input: {
    height: 52,
    borderWidth: 2,
    borderRadius: radius.md,
    backgroundColor: colors.paper,
    paddingHorizontal: 16,
    fontFamily: fonts.bodySemi,
    fontSize: 16,
    color: colors.ink,
  },
});
