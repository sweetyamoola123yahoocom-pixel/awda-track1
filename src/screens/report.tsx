import { useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimalReveal } from '@/components/animal-reveal';
import { AppText } from '@/components/app-text';
import { SpotPin } from '@/components/art/spot-pin';
import { GameButton } from '@/components/game-button';
import { Screen } from '@/components/screen';
import { useI18n } from '@/i18n';
import type { StringKey } from '@/i18n/strings';
import { uploadPhoto, verifyReport, type ReportResult } from '@/lib/cleanup';
import { getTestMode } from '@/lib/settings';
import { colors, radius, space } from '@/theme';

import { Capture } from './clean/capture';

type Passed = Extract<ReportResult, { status: 'passed' }>;
type Phase =
  | { k: 'photo' }
  | { k: 'checking'; uri: string }
  | { k: 'passed'; result: Passed }
  | { k: 'reveal'; result: Passed }
  | { k: 'failed'; reason: string }
  | { k: 'error'; message: StringKey; uri: string | null };

/** Report litter: one in-app photo → verify-report → public marker + a small reward. */
export function ReportScreen() {
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [phase, setPhase] = useState<Phase>({ k: 'photo' });
  const photo = useRef<{ uri: string; path: string | null } | null>(null);

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) requestPermission();
  }, [permission, requestPermission]);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

  async function send(uri: string) {
    setPhase({ k: 'checking', uri });
    if (photo.current?.uri !== uri) photo.current = { uri, path: null };
    try {
      if (!photo.current.path) photo.current.path = await uploadPhoto(uri, 'reports', 'report');
    } catch {
      return setPhase({ k: 'error', message: 'errUpload', uri });
    }

    const pos =
      (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null)) ??
      (await Location.getLastKnownPositionAsync().catch(() => null));
    if (!pos) return setPhase({ k: 'error', message: 'errNeedLocation', uri });

    const result = await verifyReport({
      photo_path: photo.current.path,
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      test_mode: getTestMode(),
    });
    if (result.status === 'error') {
      const message: StringKey =
        result.code === 'ai_unavailable'
          ? 'errAiUnavailable'
          : result.code === 'network'
            ? 'errNetwork'
            : result.code === 'too_many_reports'
              ? 'errTooManyReports'
              : result.code === 'no_location'
                ? 'errNeedLocation'
                : 'errGeneric';
      return setPhase({ k: 'error', message, uri: result.code === 'too_many_reports' ? null : uri });
    }
    if (result.status === 'failed') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      return setPhase({ k: 'failed', reason: lang === 'ar' ? result.reason_ar : result.reason_en });
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setPhase({ k: 'passed', result });
  }

  const retake = () => {
    photo.current = null;
    setPhase({ k: 'photo' });
  };

  if (!permission) return <Screen />;
  if (!permission.granted) {
    return (
      <Screen style={[styles.center, { paddingTop: insets.top }]}>
        <AppText variant="title" color={colors.teal} align="center">
          {t('cameraNeededTitle')}
        </AppText>
        <AppText align="center" color={colors.inkSoft}>
          {t('cameraNeededBody')}
        </AppText>
        {permission.canAskAgain ? (
          <GameButton label={t('allowCamera')} onPress={requestPermission} />
        ) : (
          <GameButton label={t('openSettings')} onPress={() => Linking.openSettings()} />
        )}
        <GameButton label={t('cancel')} tone="sand" size="md" onPress={leave} />
      </Screen>
    );
  }

  switch (phase.k) {
    case 'photo':
      return <Capture step="report" onCancel={leave} onAccept={(uri) => send(uri)} />;

    case 'checking':
      return (
        <Screen style={[styles.center, { paddingTop: insets.top }]}>
          <View style={styles.polaroid}>
            <Image source={{ uri: phase.uri }} style={styles.polaroidImg} contentFit="cover" />
          </View>
          <ActivityIndicator size="large" color={colors.teal} />
          <AppText variant="heading" color={colors.teal} align="center">
            {t('reportChecking')}
          </AppText>
        </Screen>
      );

    case 'passed':
      return (
        <Screen style={[styles.center, { paddingTop: insets.top }]}>
          <Animated.View entering={ZoomIn.springify().damping(9)}>
            <SpotPin type="reported" size={2.2} />
          </Animated.View>
          <Animated.View entering={FadeInDown.delay(200).springify()} style={styles.text}>
            <AppText variant="display" color={colors.teal} align="center">
              {t('reportPassTitle')}
            </AppText>
            <AppText align="center" color={colors.ink}>
              {t('reportPassBody')}
            </AppText>
          </Animated.View>
          <Animated.View entering={FadeInDown.delay(400).springify()} style={styles.actions}>
            <GameButton label={t('meetAnimal')} tone="gold" onPress={() => setPhase({ k: 'reveal', result: phase.result })} />
          </Animated.View>
        </Screen>
      );

    case 'reveal':
      return (
        <AnimalReveal
          species={phase.result.animal.species}
          rarity={phase.result.animal.rarity}
          pet={phase.result.pet ?? null}
          quest={phase.result.quest ?? null}
          stage={phase.result.animal_stage ?? null}
          duplicate={phase.result.duplicate ?? null}
          onDone={leave}
          onCollection={() => router.replace('/collection')}
        />
      );

    case 'failed':
    case 'error':
      return (
        <Screen style={[styles.center, { paddingTop: insets.top }]}>
          <AppText variant="title" color={colors.sunsetDeep} align="center">
            {phase.k === 'failed' ? t('reportFailTitle') : t('failTitle')}
          </AppText>
          <View style={styles.reason}>
            <AppText align="center" color={colors.ink}>
              {phase.k === 'failed' ? phase.reason : t(phase.message)}
            </AppText>
          </View>
          <View style={styles.actions}>
            {phase.k === 'error' && phase.uri ? (
              <GameButton label={t('tryAgain')} onPress={() => send(phase.uri!)} />
            ) : (
              <GameButton label={t('retake')} onPress={retake} />
            )}
            <GameButton label={t('backToMap')} tone="sand" size="md" onPress={leave} />
          </View>
        </Screen>
      );
  }
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg, paddingHorizontal: space.xl },
  text: { gap: space.sm },
  reason: { backgroundColor: colors.sandLight, borderRadius: radius.lg, padding: space.lg, alignSelf: 'stretch' },
  actions: { alignSelf: 'stretch', gap: space.md, marginTop: space.md },
  polaroid: {
    backgroundColor: colors.paper,
    padding: space.sm,
    borderRadius: radius.md,
    transform: [{ rotate: '-3deg' }],
    shadowColor: colors.tealDeep,
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  polaroidImg: { width: 180, height: 230, borderRadius: radius.sm, backgroundColor: colors.sandDeep },
});
