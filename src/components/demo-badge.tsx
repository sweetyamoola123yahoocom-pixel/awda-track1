// ⚠️ TEST MODE ONLY — while Demo mode is on, a thin red "DEMO" band sits at the very top of the app.
// It takes its own space (screens are moved down below it), so it never covers titles or buttons.
// It also asks the server whether test mode is allowed, so Demo mode can switch itself on/off.
import { useEffect, useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useI18n } from '@/i18n';
import { setServerAllowsTestMode, useDemoMode } from '@/lib/demo';
import { serverAllowsTestMode } from '@/lib/pets';
import { useTestMode } from '@/lib/settings';
import { colors, radius } from '@/theme';

import { AppText } from './app-text';

export function DemoFrame({ userId, children }: { userId: string | null; children: ReactNode }) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const testMode = useTestMode();
  const demo = useDemoMode() && userId != null;

  useEffect(() => {
    if (!testMode || !userId) {
      setServerAllowsTestMode(false);
      return;
    }
    serverAllowsTestMode().catch(() => setServerAllowsTestMode(false));
  }, [testMode, userId]);

  // Below the band the top safe area is already used up, so screens get top inset 0.
  const inner = useMemo(() => (demo ? { ...insets, top: 0 } : insets), [demo, insets]);

  // The tree keeps the same shape when the band appears, so screens are never reloaded.
  return (
    <View style={styles.flex}>
      {demo && (
        <View
          style={[styles.band, { paddingTop: insets.top }]}
          accessibilityRole="text"
          accessibilityLabel={t('demoBadge')}>
          <View style={styles.pill}>
            <AppText variant="label" color={colors.danger} align="center">
              {t('demoBadge')}
            </AppText>
          </View>
        </View>
      )}
      <SafeAreaInsetsContext.Provider value={inner}>
        <View style={styles.flex}>{children}</View>
      </SafeAreaInsetsContext.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  band: { backgroundColor: colors.danger, alignItems: 'center', paddingBottom: 3 },
  pill: { backgroundColor: colors.paper, borderRadius: radius.pill, paddingHorizontal: 10 },
});
