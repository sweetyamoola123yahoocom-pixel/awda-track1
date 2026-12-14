import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useI18n } from '@/i18n';
import { colors } from '@/theme';

/**
 * Every screen sits in this. It sets the layout direction (right-to-left for Arabic),
 * which Expo Go can't do for the whole app at runtime.
 */
export function Screen({ children, style }: { children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { isRTL } = useI18n();
  const dir = isRTL ? 'rtl' : 'ltr';
  // Browsers use the HTML dir attribute; phones use the direction style.
  if (Platform.OS === 'web') {
    return (
      <View {...({ dir } as object)} style={[styles.root, style]}>
        {children}
      </View>
    );
  }
  return <View style={[styles.root, { direction: dir }, style]}>{children}</View>;
}

/** Keep a row left-to-right even in Arabic (phones: direction style, browsers: dir attribute). */
export const ltrProps: object = Platform.OS === 'web' ? { dir: 'ltr' } : {};
export const ltrStyle: ViewStyle | null = Platform.OS === 'web' ? null : { direction: 'ltr' };

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.sand },
});
