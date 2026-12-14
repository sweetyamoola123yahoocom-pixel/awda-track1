import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, View } from 'react-native';

import { useI18n, type Lang } from '@/i18n';
import { colors, radius } from '@/theme';

import { AppText } from './app-text';
import { ltrProps, ltrStyle } from './screen';

const OPTIONS: { lang: Lang; label: string; a11y: string }[] = [
  { lang: 'en', label: 'EN', a11y: 'English' },
  { lang: 'ar', label: 'عربي', a11y: 'العربية' },
];

/** Two-option pill. Always shows English on the left so it's findable in both languages. */
export function LanguageToggle({ onDark = false }: { onDark?: boolean }) {
  const { lang, setLang } = useI18n();
  return (
    <View
      accessibilityRole="radiogroup"
      {...ltrProps}
      style={[styles.track, ltrStyle, { backgroundColor: onDark ? 'rgba(9,59,63,0.55)' : colors.sandDeep }]}>
      {OPTIONS.map((o) => {
        const active = o.lang === lang;
        return (
          <Pressable
            key={o.lang}
            accessibilityRole="radio"
            accessibilityLabel={o.a11y}
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (active) return;
              Haptics.selectionAsync().catch(() => {});
              setLang(o.lang);
            }}
            style={[styles.option, active && styles.active]}>
            <AppText variant="label" align="center" color={active ? colors.teal : colors.paper}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: radius.pill, padding: 4, alignSelf: 'flex-start' },
  option: { minWidth: 56, height: 36, paddingHorizontal: 12, borderRadius: radius.pill, justifyContent: 'center' },
  active: { backgroundColor: colors.paper },
});
