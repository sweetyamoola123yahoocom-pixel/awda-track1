import { CameraView } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { GameButton } from '@/components/game-button';
import { CloseIcon } from '@/components/icons';
import { useI18n } from '@/i18n';
import { colors, radius, space } from '@/theme';

type Props = {
  step: 'before' | 'after' | 'report';
  ghostUri?: string;
  onCancel: () => void;
  onAccept: (uri: string, takenAt: string) => void;
};

/** In-app camera only (no gallery): shoot, preview, retake or accept. */
export function Capture({ step, ghostUri, onCancel, onAccept }: Props) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const cam = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shot, setShot] = useState<{ uri: string; at: string } | null>(null);

  async function shoot() {
    if (!cam.current || busy) return;
    setBusy(true);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      const photo = await cam.current.takePictureAsync({ quality: 0.5, exif: false });
      if (photo?.uri) setShot({ uri: photo.uri, at: new Date().toISOString() });
    } finally {
      setBusy(false);
    }
  }

  const label = step === 'before' ? t('stepBefore') : step === 'after' ? t('stepAfter') : t('reportStep');
  const tip = step === 'before' ? t('beforeTip') : step === 'after' ? t('afterTip') : t('reportTip');
  const accent = step === 'before' ? colors.sunset : step === 'after' ? colors.shore : colors.teal;

  return (
    <View style={styles.root}>
      {shot ? (
        <Image source={{ uri: shot.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
      ) : (
        <>
          <CameraView
            ref={cam}
            style={StyleSheet.absoluteFill}
            facing="back"
            animateShutter
            onCameraReady={() => setReady(true)}
          />
          {ghostUri && (
            <Image
              source={{ uri: ghostUri }}
              style={[StyleSheet.absoluteFill, styles.ghost]}
              contentFit="cover"
              pointerEvents="none"
            />
          )}
        </>
      )}

      {/* Top: step label + tip */}
      <View style={[styles.top, { paddingTop: insets.top + space.sm }]}>
        <View style={styles.topRow}>
          <View style={[styles.stepChip, { backgroundColor: accent }]}>
            <AppText variant="label" color={colors.paper}>
              {label}
            </AppText>
          </View>
          <View style={styles.flex} />
          <Pressable accessibilityRole="button" accessibilityLabel={t('cancel')} onPress={onCancel} hitSlop={10} style={styles.close}>
            <CloseIcon size={20} color={colors.paper} />
          </Pressable>
        </View>
        {!shot && (
          <View style={styles.tip}>
            <AppText variant="label" color={colors.paper}>
              {tip}
            </AppText>
          </View>
        )}
      </View>

      {/* Bottom: shutter, or retake / accept */}
      <View style={[styles.bottom, { paddingBottom: insets.bottom + space.lg }]}>
        {shot ? (
          <View style={styles.choiceRow}>
            <GameButton label={t('retake')} tone="sand" onPress={() => setShot(null)} style={styles.flex} />
            <GameButton
              label={step === 'before' ? t('usePhoto') : step === 'after' ? t('checkCleanup') : t('sendReport')}
              onPress={() => onAccept(shot.uri, shot.at)}
              style={styles.flex}
            />
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={label}
            disabled={!ready || busy}
            onPress={shoot}
            style={({ pressed }) => [styles.shutter, pressed && styles.shutterPressed, !ready && styles.dim]}>
            {busy || !ready ? <ActivityIndicator color={colors.teal} /> : <View style={[styles.shutterCore, { backgroundColor: accent }]} />}
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { flex: 1, backgroundColor: '#000' },
  ghost: { opacity: 0.32 },
  top: { position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: space.lg, gap: space.sm },
  topRow: { flexDirection: 'row', alignItems: 'center' },
  stepChip: { borderRadius: radius.pill, paddingHorizontal: space.lg, paddingVertical: 6 },
  close: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(9,59,63,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tip: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(9,59,63,0.72)',
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', paddingHorizontal: space.xl },
  choiceRow: { flexDirection: 'row', gap: space.md, alignSelf: 'stretch' },
  shutter: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: colors.paper,
    borderWidth: 5,
    borderColor: 'rgba(255,255,255,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterPressed: { transform: [{ scale: 0.92 }] },
  shutterCore: { width: 58, height: 58, borderRadius: 29 },
  dim: { opacity: 0.6 },
});
