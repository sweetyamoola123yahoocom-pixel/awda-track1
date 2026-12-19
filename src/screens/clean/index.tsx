import { useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimalReveal } from '@/components/animal-reveal';
import { AppText } from '@/components/app-text';
import { GameButton } from '@/components/game-button';
import { Screen } from '@/components/screen';
import { useI18n } from '@/i18n';
import type { StringKey } from '@/i18n/strings';
import {
  cleanupAttemptsToday,
  DAILY_CLEANUP_LIMIT,
  uploadPhoto,
  verifyCleanup,
  type CleanupResult,
} from '@/lib/cleanup';
import { getTestMode } from '@/lib/settings';
import { colors, radius, space } from '@/theme';

import { Capture } from './capture';
import { Checking } from './checking';
import { Result } from './result';

type Shot = { uri: string; at: string };
type Phase =
  | { k: 'before' }
  | { k: 'cleaning' }
  | { k: 'after' }
  | { k: 'checking' }
  | { k: 'result'; result: Exclude<CleanupResult, { status: 'error' }> }
  | { k: 'reveal'; result: Extract<CleanupResult, { status: 'passed' }> }
  | { k: 'error'; message: StringKey; retryVerify: boolean }
  | { k: 'limit' };

export function CleanFlow({ zoneId }: { zoneId: string | null }) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [phase, setPhase] = useState<Phase>({ k: 'before' });

  const [before, setBefore] = useState<Shot | null>(null);
  const [after, setAfter] = useState<Shot | null>(null);
  const beforeUpload = useRef<Promise<string> | null>(null);
  const afterPath = useRef<string | null>(null);

  // Daily limit: tell the player before they start cleaning (the server enforces it too).
  useEffect(() => {
    let live = true;
    cleanupAttemptsToday().then((n) => {
      if (live && n >= DAILY_CLEANUP_LIMIT) setPhase({ k: 'limit' });
    });
    return () => {
      live = false;
    };
  }, []);

  function restart() {
    setBefore(null);
    setAfter(null);
    beforeUpload.current = null;
    afterPath.current = null;
    setPhase({ k: 'before' });
  }

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

  async function runCheck(b: Shot | null = before, a: Shot | null = after) {
    if (!b || !a) return restart();
    setPhase({ k: 'checking' });
    let beforePath: string;
    try {
      beforePath = await beforeUpload.current!;
      if (!afterPath.current) afterPath.current = await uploadPhoto(a.uri, 'cleanups', 'after');
    } catch {
      // Upload failed: let them retry the upload with the same photos.
      beforeUpload.current = uploadPhoto(b.uri, 'cleanups', 'before');
      beforeUpload.current.catch(() => {});
      return setPhase({ k: 'error', message: 'errUpload', retryVerify: true });
    }

    const pos =
      (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).catch(() => null)) ??
      (await Location.getLastKnownPositionAsync().catch(() => null));

    const result = await verifyCleanup({
      zone_id: zoneId,
      before_path: beforePath,
      after_path: afterPath.current,
      before_taken_at: b.at,
      after_taken_at: a.at,
      lat: pos?.coords.latitude ?? null,
      lng: pos?.coords.longitude ?? null,
      test_mode: getTestMode(),
    });

    if (result.status === 'error') {
      if (result.code === 'daily_limit') return setPhase({ k: 'limit' });
      const message: StringKey =
        result.code === 'ai_unavailable' ? 'errAiUnavailable' : result.code === 'network' ? 'errNetwork' : 'errGeneric';
      return setPhase({ k: 'error', message, retryVerify: result.code === 'ai_unavailable' || result.code === 'network' });
    }
    setPhase({ k: 'result', result });
  }

  // ── Camera permission ──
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
    case 'before':
      return (
        <Capture
          step="before"
          onCancel={leave}
          onAccept={(uri, at) => {
            setBefore({ uri, at });
            // Start uploading now, while the player cleans.
            beforeUpload.current = uploadPhoto(uri, 'cleanups', 'before');
            beforeUpload.current.catch(() => {});
            setPhase({ k: 'cleaning' });
          }}
        />
      );

    case 'cleaning':
      return (
        <Screen style={[styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom + space.lg }]}>
          <View style={styles.polaroid}>
            <Image source={{ uri: before?.uri }} style={styles.polaroidImg} contentFit="cover" />
            <AppText variant="label" color={colors.sunsetDeep} align="center">
              {t('labelBefore')}
            </AppText>
          </View>
          <AppText variant="display" color={colors.teal} align="center">
            {t('nowClean')}
          </AppText>
          <AppText align="center" color={colors.ink}>
            {t('nowCleanBody')}
          </AppText>
          <View style={styles.timerChip}>
            <AppText variant="label" color={colors.paper}>
              {t('within15')}
            </AppText>
          </View>
          <View style={styles.actions}>
            <GameButton label={t('takeAfter')} tone="teal" onPress={() => setPhase({ k: 'after' })} />
            <GameButton label={t('cancel')} tone="sand" size="md" onPress={leave} />
          </View>
        </Screen>
      );

    case 'after':
      return (
        <Capture
          step="after"
          ghostUri={before?.uri}
          onCancel={() => setPhase({ k: 'cleaning' })}
          onAccept={(uri, at) => {
            const shot = { uri, at };
            setAfter(shot);
            afterPath.current = null;
            runCheck(before, shot);
          }}
        />
      );

    case 'checking':
      return <Checking beforeUri={before?.uri ?? ''} afterUri={after?.uri ?? ''} />;

    case 'result':
      return (
        <Result
          result={phase.result}
          onRetry={restart}
          onDone={leave}
          onPrimary={() => {
            if (phase.result.status === 'passed') setPhase({ k: 'reveal', result: phase.result });
          }}
        />
      );

    case 'reveal':
      return (
        <AnimalReveal
          species={phase.result.animal.species}
          rarity={phase.result.animal.rarity}
          bonusLabel={
            phase.result.tier === 'special' ? t('tierSpecial') : phase.result.tier === 'zone' ? t('tierZone') : null
          }
          pet={phase.result.pet ?? null}
          quest={phase.result.quest ?? null}
          stage={phase.result.animal_stage ?? null}
          duplicate={phase.result.duplicate ?? null}
          onDone={leave}
          onCollection={() => router.replace('/collection')}
        />
      );

    case 'limit':
      return (
        <Screen style={[styles.center, { paddingTop: insets.top }]}>
          <AppText variant="title" color={colors.teal} align="center">
            {t('dailyLimitTitle')}
          </AppText>
          <AppText align="center" color={colors.ink}>
            {t('errDailyLimit', { limit: DAILY_CLEANUP_LIMIT })}
          </AppText>
          <View style={styles.actions}>
            <GameButton label={t('backToMap')} onPress={leave} />
          </View>
        </Screen>
      );

    case 'error':
      return (
        <Screen style={[styles.center, { paddingTop: insets.top }]}>
          <AppText variant="title" color={colors.sunsetDeep} align="center">
            {t('failTitle')}
          </AppText>
          <AppText align="center" color={colors.ink}>
            {t(phase.message)}
          </AppText>
          <View style={styles.actions}>
            {phase.retryVerify ? (
              <GameButton label={t('tryAgain')} onPress={() => runCheck()} />
            ) : (
              <GameButton label={t('tryAgainClean')} onPress={restart} />
            )}
            <GameButton label={t('backToMap')} tone="sand" size="md" onPress={leave} />
          </View>
        </Screen>
      );
  }
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', gap: space.lg, paddingHorizontal: space.xl },
  actions: { alignSelf: 'stretch', gap: space.md, marginTop: space.md },
  polaroid: {
    backgroundColor: colors.paper,
    padding: space.sm,
    paddingBottom: space.xs,
    borderRadius: radius.md,
    transform: [{ rotate: '-4deg' }],
    shadowColor: colors.tealDeep,
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  polaroidImg: { width: 160, height: 200, borderRadius: radius.sm, backgroundColor: colors.sandDeep },
  timerChip: { backgroundColor: colors.sunset, borderRadius: radius.pill, paddingHorizontal: space.lg, paddingVertical: 4 },
});
