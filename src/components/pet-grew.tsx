import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  ZoomIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { AppText } from '@/components/app-text';
import { PetSprite } from '@/components/art/pet-sprite';
import { GameButton } from '@/components/game-button';
import { useI18n } from '@/i18n';
import { animalById, type SpeciesId } from '@/lib/animals';
import { STAGE_LABEL, type PetStage } from '@/lib/pets';
import { colors, radius, space } from '@/theme';

type Props = {
  species: SpeciesId;
  from: PetStage;
  to: PetStage;
  onClose: () => void;
};

const GROW_MS = 1400;

// Sparkle burst: chunky square "pixels" flying out from the pet.
const SPARKS = Array.from({ length: 18 }, (_, i) => ({
  angle: (i / 18) * Math.PI * 2 + (i % 2) * 0.18,
  dist: 105 + (i % 3) * 25,
  size: i % 3 === 0 ? 14 : 9,
  color: [colors.gold, colors.goldGlow, colors.paper][i % 3],
}));

/** "Your fox grew!": the old sprite pulses, flashes white, a golden glow and sparkles burst, and the bigger one springs out. */
export function PetGrew({ species, from, to, onClose }: Props) {
  const { t, lang } = useI18n();
  const animal = animalById(species);
  const name = animal ? (lang === 'ar' ? animal.name_ar : animal.name_en) : species;
  const [grown, setGrown] = useState(false);

  const pulse = useSharedValue(1);
  const flash = useSharedValue(0);
  const spin = useSharedValue(0);
  const burst = useSharedValue(0);
  const spark = useSharedValue(0);

  useEffect(() => {
    pulse.value = withRepeat(withSequence(withTiming(1.12, { duration: 140 }), withTiming(0.94, { duration: 140 })), 5, true);
    const ticks = [0, 300, 600, 900].map((ms) =>
      setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}), ms),
    );
    const grow = setTimeout(() => {
      flash.value = withSequence(withTiming(1, { duration: 120 }), withTiming(0, { duration: 420 }));
      spin.value = withRepeat(withTiming(1, { duration: 12000, easing: Easing.linear }), -1);
      burst.value = withSpring(1, { damping: 10, stiffness: 120 });
      spark.value = withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setGrown(true);
    }, GROW_MS);
    return () => {
      ticks.forEach(clearTimeout);
      clearTimeout(grow);
    };
  }, [pulse, flash, spin, burst, spark]);

  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: spark.value === 0 ? 0 : 0.9 * (1 - spark.value),
    transform: [{ scale: 0.4 + spark.value * 1.3 }],
  }));
  const raysStyle = useAnimatedStyle(() => ({
    opacity: burst.value,
    transform: [{ rotate: `${spin.value * 360}deg` }, { scale: 0.3 + burst.value * 0.7 }],
  }));

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={styles.stage}>
          <Animated.View style={[styles.layer, raysStyle]} pointerEvents="none">
            <Rays />
          </Animated.View>
          <Animated.View style={[styles.glow, glowStyle]} pointerEvents="none" />
          {!grown ? (
            <Animated.View style={pulseStyle}>
              <PetSprite species={species} stage={from} size={200} />
            </Animated.View>
          ) : (
            <Animated.View entering={ZoomIn.springify().damping(8).stiffness(120)}>
              <PetSprite species={species} stage={to} size={220} />
            </Animated.View>
          )}
          {SPARKS.map((sp, i) => (
            <Spark key={i} {...sp} progress={spark} />
          ))}
          <Animated.View style={[styles.flash, flashStyle]} pointerEvents="none" />
        </View>

        {grown && (
          <>
            <Animated.View entering={FadeInDown.delay(150).springify()} style={styles.text}>
              <AppText variant="display" color={colors.goldGlow} align="center">
                {t('petGrewTitle', { animal: name })}
              </AppText>
              <View style={styles.stageChip}>
                <AppText variant="label" color={colors.ink}>
                  {t('petGrewBody', { stage: t(STAGE_LABEL[to]) })}
                </AppText>
              </View>
            </Animated.View>
            <Animated.View entering={FadeInDown.delay(400).springify()} style={styles.actions}>
              <GameButton label={t('continue')} tone="gold" onPress={onClose} />
            </Animated.View>
          </>
        )}
      </View>
    </Modal>
  );
}

function Spark({
  angle,
  dist,
  size,
  color,
  progress,
}: {
  angle: number;
  dist: number;
  size: number;
  color: string;
  progress: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => {
    const p = progress.value;
    return {
      opacity: p === 0 ? 0 : p < 0.6 ? 1 : (1 - p) / 0.4,
      transform: [
        { translateX: Math.cos(angle) * dist * p },
        { translateY: Math.sin(angle) * dist * p + 30 * p * p }, // a little gravity
        { rotate: `${p * 180}deg` },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.spark, { width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2, backgroundColor: color }, style]}
    />
  );
}

function Rays() {
  const rays = Array.from({ length: 16 }, (_, i) => (i * 360) / 16);
  return (
    <Svg width={380} height={380} viewBox="-190 -190 380 380">
      <G>
        {rays.map((deg) => (
          <Path key={deg} d="M-12 -70 L0 -188 L12 -70 Z" fill={colors.gold} opacity={0.6} transform={`rotate(${deg})`} />
        ))}
      </G>
      <Circle r={100} fill={colors.goldGlow} opacity={0.35} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(9,59,63,0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.xl,
    gap: space.lg,
  },
  stage: { width: 320, height: 320, alignItems: 'center', justifyContent: 'center' },
  layer: { position: 'absolute' },
  glow: { position: 'absolute', width: 240, height: 240, borderRadius: 120, backgroundColor: colors.goldGlow },
  spark: { position: 'absolute', left: '50%', top: '50%' },
  flash: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.paper, borderRadius: 160 },
  text: { alignItems: 'center', gap: space.md },
  stageChip: { backgroundColor: colors.goldGlow, borderRadius: radius.pill, paddingHorizontal: space.lg, paddingVertical: 4 },
  actions: { alignSelf: 'stretch' },
});
