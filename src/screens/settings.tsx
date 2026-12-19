import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { GameButton } from '@/components/game-button';
import { BackIcon } from '@/components/icons';
import { LanguageToggle } from '@/components/language-toggle';
import { Screen } from '@/components/screen';
import { useI18n } from '@/i18n';
import { setDemoWanted, useDemoWanted, useServerAllowsTestMode } from '@/lib/demo';
import { setTestMode, useTestMode } from '@/lib/settings';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth';
import { colors, radius, space } from '@/theme';

export function Settings() {
  const { t, isRTL } = useI18n();
  const { session } = useAuth();
  const insets = useSafeAreaInsets();
  const testMode = useTestMode();
  const serverTestMode = useServerAllowsTestMode();
  const demoWanted = useDemoWanted();

  return (
    <Screen>
      <View style={[styles.bar, { paddingTop: insets.top + space.sm }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('back')}
          onPress={() => router.back()}
          hitSlop={10}
          style={styles.iconBtn}>
          <BackIcon color={colors.paper} rtl={isRTL} />
        </Pressable>
        <AppText variant="title" color={colors.paper}>
          {t('settings')}
        </AppText>
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xxl }]}>
        <View style={styles.section}>
          <AppText variant="heading" color={colors.teal}>
            {t('language')}
          </AppText>
          <LanguageToggle />
        </View>

        {/* ⚠️ TEST MODE — remove this block before the finals. */}
        <View style={[styles.section, styles.testCard, testMode && styles.testCardOn]}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText variant="heading" color={colors.goldDeep}>
                {t('testModeTitle')}
              </AppText>
            </View>
            <Switch
              accessibilityLabel={t('testModeTitle')}
              value={testMode}
              onValueChange={setTestMode}
              trackColor={{ false: colors.sandDeep, true: colors.gold }}
              thumbColor={colors.paper}
              ios_backgroundColor={colors.sandDeep}
            />
          </View>
          <AppText variant="small" color={colors.ink}>
            {t('testModeBody')}
          </AppText>
        </View>

        {/* ⚠️ TEST MODE — Demo mode exists only when test mode is on here AND on the server. */}
        {testMode && serverTestMode && (
          <View style={[styles.section, styles.testCard, demoWanted && styles.testCardOn]}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <AppText variant="heading" color={colors.goldDeep}>
                  {t('demoModeTitle')}
                </AppText>
              </View>
              <Switch
                accessibilityLabel={t('demoModeTitle')}
                value={demoWanted}
                onValueChange={setDemoWanted}
                trackColor={{ false: colors.sandDeep, true: colors.gold }}
                thumbColor={colors.paper}
                ios_backgroundColor={colors.sandDeep}
              />
            </View>
            <AppText variant="small" color={colors.ink}>
              {t('demoModeBody')}
            </AppText>
          </View>
        )}

        <View style={styles.section}>
          <AppText variant="heading" color={colors.teal}>
            {t('feedbackTitle')}
          </AppText>
          <AppText variant="small" color={colors.ink}>
            {t('feedbackIntro')}
          </AppText>
          <GameButton label={t('feedbackSend')} tone="teal" size="md" onPress={() => router.push('/feedback')} />
        </View>

        <View style={styles.section}>
          <AppText variant="heading" color={colors.teal}>
            {t('account')}
          </AppText>
          <AppText color={colors.inkSoft}>{session?.user.email}</AppText>
          <GameButton label={t('signOut')} tone="sand" size="md" onPress={() => supabase.auth.signOut()} />
        </View>
      </ScrollView>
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
  content: { padding: space.xl, gap: space.lg },
  section: { backgroundColor: colors.sandLight, borderRadius: radius.lg, padding: space.lg, gap: space.md },
  testCard: { borderWidth: 3, borderStyle: 'dashed', borderColor: colors.goldDeep },
  testCardOn: { backgroundColor: colors.goldGlow },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
