// ⚠️ TEST MODE ONLY — small "DEMO" badge shown on every screen while Demo mode is on.
// It also asks the server whether test mode is allowed, so Demo mode can switch itself on/off.
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useI18n } from '@/i18n';
import { setServerAllowsTestMode, useDemoMode } from '@/lib/demo';
import { serverAllowsTestMode } from '@/lib/pets';
import { useTestMode } from '@/lib/settings';
import { colors, radius } from '@/theme';

import { AppText } from './app-text';

export function DemoBadge({ userId }: { userId: string }) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const testMode = useTestMode();
  const demo = useDemoMode();

  useEffect(() => {
    if (!testMode) {
      setServerAllowsTestMode(false);
      return;
    }
    serverAllowsTestMode().catch(() => setServerAllowsTestMode(false));
  }, [testMode, userId]);

  if (!demo) return null;
  return (
    <View pointerEvents="none" style={[styles.wrap, { top: insets.top + 2 }]}>
      <View style={styles.badge} accessibilityRole="text" accessibilityLabel={t('demoBadge')}>
        <AppText variant="label" color={colors.paper}>
          {t('demoBadge')}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 1000, elevation: 1000 },
  badge: {
    backgroundColor: colors.danger,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 0,
    borderWidth: 2,
    borderColor: colors.paper,
  },
});
