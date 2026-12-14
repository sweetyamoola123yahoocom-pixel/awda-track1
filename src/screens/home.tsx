import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { GearIcon } from '@/components/icons';
import { Screen } from '@/components/screen';
import { useI18n } from '@/i18n';
import { useTestMode } from '@/lib/settings';
import { useAuth } from '@/providers/auth';
import { colors, radius, space } from '@/theme';

// Step 1 placeholder. The map replaces the body in step 3.
export function Home() {
  const { t } = useI18n();
  const { session } = useAuth();
  const insets = useSafeAreaInsets();
  const testMode = useTestMode();
  const name =
    (session?.user.user_metadata?.display_name as string | undefined) ?? session?.user.email?.split('@')[0] ?? '';

  return (
    <Screen>
      <View style={[styles.bar, { paddingTop: insets.top + space.sm }]}>
        <View style={styles.flex}>
          <AppText variant="heading" color={colors.paper} numberOfLines={1}>
            {t('hello', { name })}
          </AppText>
          {testMode && (
            <AppText variant="small" color={colors.goldGlow}>
              {t('testModeOn')}
            </AppText>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('settings')}
          onPress={() => router.push('/settings')}
          hitSlop={10}
          style={styles.iconBtn}>
          <GearIcon color={colors.paper} />
        </Pressable>
      </View>

      <View style={styles.body}>
        <View style={styles.card}>
          <AppText variant="title" color={colors.teal} align="center">
            {t('appName')}
          </AppText>
          <AppText align="center" color={colors.inkSoft}>
            {t('mapComing')}
          </AppText>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: {
    backgroundColor: colors.teal,
    paddingHorizontal: space.lg,
    paddingBottom: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, justifyContent: 'center', padding: space.xl },
  card: { backgroundColor: colors.sandLight, borderRadius: radius.xl, padding: space.xl, gap: space.sm },
});
