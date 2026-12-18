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

/** "Your fox grew!": the old sprite pulses, flashes white, and the bigger one springs out. */
export function PetGrew({ species, from, to, onClose }: Props) {
  const { t, lang } = useI18n();
  const animal = animalById(species);
  const name = animal ? (lang === 'ar' ? animal.name_ar : animal.name_en) : species;
  const [grown, setGrown] = useState(false);

  const pulse = useSharedValue(1);
  const flash = useSharedValue(0);
  const spin = useSharedValue(0);
  const burst = useSharedValue(0);

  useEffect(() => {
    pulse.value = withRepeat(withSequence(withTiming(1.12, { duration: 140 }), withTiming(0.94, { duration: 140 })), 5, true);
    const ticks = [0, 300, 600, 900].map((ms) =>
      setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}), ms),
    );
    const grow = setTimeout(() => {
      flash.value = withSequence(withTiming(1, { duration: 120 }), withTiming(0, { duration: 420 }));
      spin.value = withRepeat(withTiming(1, { duration: 12000, easing: Easing.linear }), -1);
      burst.value = withSpring(1, { damping: 10, stiffness: 120 });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setGrown(true);
    }, GROW_MS);
    return () => {
      ticks.forEach(clearTimeout);
      clearTimeout(grow);
    };
  }, [pulse, flash, spin, burst]);

  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value }));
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
          {!grown ? (
            <Animated.View style={pulseStyle}>
              <PetSprite species={species} stage={from} size={200} />
            </Animated.View>
          ) : (
            <Animated.View entering={ZoomIn.springify().damping(8).stiffness(120)}>
              <PetSprite species={species} stage={to} size={220} />
            </Animated.View>
          )}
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
  flash: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.paper, borderRadius: 160 },
  text: { alignItems: 'center', gap: space.md },
  stageChip: { backgroundColor: colors.goldGlow, borderRadius: radius.pill, paddingHorizontal: space.lg, paddingVertical: 4 },
  actions: { alignSelf: 'stretch' },
});
