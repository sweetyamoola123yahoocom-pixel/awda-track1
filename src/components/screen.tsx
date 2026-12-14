import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useI18n } from '@/i18n';
import { colors } from '@/theme';

/**
 * Every screen sits in this. It sets the layout direction (right-to-left for Arabic),
 * which Expo Go can't do for the whole app at runtime.
 */
export function Screen({ children, style }: { children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { isRTL } = useI18n();
  return <View style={[styles.root, { direction: isRTL ? 'rtl' : 'ltr' }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.sand },
});
