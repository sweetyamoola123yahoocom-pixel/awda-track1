import Constants from 'expo-constants';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { GameButton } from '@/components/game-button';
import { BackIcon, StarIcon } from '@/components/icons';
import { ltrProps, ltrStyle, Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { useI18n } from '@/i18n';
import { supabase } from '@/lib/supabase';
import { colors, radius, space } from '@/theme';

export function FeedbackScreen() {
  const { t, isRTL, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const [rating, setRating] = useState(0);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function send() {
    if (rating < 1) return setError(t('feedbackNeedRating'));
    setError(null);
    setSending(true);
    const { error: e } = await supabase.from('feedback').insert({
      rating,
      message: message.trim().slice(0, 2000) || null,
      platform: `${Platform.OS} ${Platform.Version}`,
      app_version: Constants.expoConfig?.version ?? null,
      language: lang,
    });
    setSending(false);
    if (e) return setError(t('errNetwork'));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setSent(true);
  }

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <Screen>
      <View style={[styles.bar, { paddingTop: insets.top + space.sm }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('back')} onPress={back} hitSlop={10} style={styles.iconBtn}>
          <BackIcon color={colors.paper} rtl={isRTL} />
        </Pressable>
        <AppText variant="title" color={colors.paper}>
          {t('feedbackTitle')}
        </AppText>
      </View>

      {sent ? (
        <View style={styles.thanks}>
          <Animated.View entering={ZoomIn.springify().damping(9)} {...ltrProps} style={[styles.stars, ltrStyle]}>
            {[1, 2, 3, 4, 5].map((n) => (
              <StarIcon key={n} size={40} color={n <= rating ? colors.gold : colors.sandDeep} />
            ))}
          </Animated.View>
          <AppText variant="heading" color={colors.teal} align="center">
            {t('feedbackThanks')}
          </AppText>
          <GameButton label={t('backToMap')} onPress={back} />
        </View>
      ) : (
        <KeyboardAvoidingView style={styles.flex} behavior="padding">
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xxl }]}>
            <AppText color={colors.ink}>{t('feedbackIntro')}</AppText>

            <View style={styles.card}>
              <AppText variant="heading" color={colors.teal}>
                {t('feedbackRating')}
              </AppText>
              <View {...ltrProps} style={[styles.stars, ltrStyle]}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Pressable
                    key={n}
                    accessibilityRole="button"
                    accessibilityLabel={`${n} / 5`}
                    accessibilityState={{ selected: n === rating }}
                    hitSlop={4}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setRating(n);
                      setError(null);
                    }}
                    style={({ pressed }) => pressed && styles.pressed}>
                    <StarIcon size={44} color={n <= rating ? colors.gold : colors.sandDeep} />
                  </Pressable>
                ))}
              </View>
            </View>

            <TextField
              label={t('feedback')}
              placeholder={t('feedbackPlaceholder')}
              value={message}
              onChangeText={setMessage}
              multiline
              maxLength={2000}
              style={styles.message}
            />

            {!!error && (
              <AppText variant="small" color={colors.danger}>
                {error}
              </AppText>
            )}
            <GameButton label={t('feedbackSend')} loading={sending} onPress={send} />
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.teal,
    paddingHorizontal: space.lg,
    paddingBottom: space.md,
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
  card: { backgroundColor: colors.sandLight, borderRadius: radius.lg, padding: space.lg, gap: space.md },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: space.sm },
  pressed: { transform: [{ scale: 0.9 }] },
  message: { minHeight: 130, textAlignVertical: 'top' },
  thanks: { flex: 1, justifyContent: 'center', padding: space.xl, gap: space.xl },
});
