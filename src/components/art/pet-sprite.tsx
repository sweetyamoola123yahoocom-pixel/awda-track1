import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import type { SpeciesId } from '@/lib/animals';
import { petFrames, type PetStage } from '@/lib/pets';

type Props = {
  species: SpeciesId;
  stage: PetStage;
  size?: number;
  silhouette?: boolean;
  /** Loop the idle animation (default true). */
  animate?: boolean;
  /** Change this number to make the pet do a happy hop (e.g. when it gains XP). */
  hop?: number;
};

// Idle loop, as frame numbers: rest, breathe, rest, breathe, rest, move, rest, breathe, rest, blink.
const SEQ = [0, 1, 0, 1, 0, 2, 0, 1, 0, 3];
const STEP_MS = 280;

/**
 * Pixel-art pet with a looping idle animation. All 4 frames are stacked and only the
 * current one is visible; the switching runs on the UI thread, so React doesn't re-render.
 * silhouette = one dark tone, still, for animals not rescued yet.
 */
export function PetSprite({ species, stage, size = 120, silhouette, animate = true, hop = 0 }: Props) {
  const shownStage = silhouette ? 'adult' : stage;
  const frames = petFrames(species, shownStage);
  const playing = animate && !silhouette;

  // Each pet starts at a random point of the loop so a screen full of pets isn't in sync.
  const [phase] = useState(() => Math.floor(Math.random() * SEQ.length));
  const clock = useSharedValue(phase);
  useEffect(() => {
    if (!playing) return;
    clock.value = phase;
    clock.value = withRepeat(
      withTiming(phase + SEQ.length, { duration: SEQ.length * STEP_MS, easing: Easing.linear }),
      -1,
      false,
    );
    return () => cancelAnimation(clock);
  }, [playing, phase, clock]);

  // Happy hop: up, down, a smaller bounce.
  const lift = useSharedValue(0);
  useEffect(() => {
    if (!hop) return;
    const h = size * 0.16;
    lift.value = withSequence(
      withTiming(-h, { duration: 150, easing: Easing.out(Easing.quad) }),
      withTiming(0, { duration: 150, easing: Easing.in(Easing.quad) }),
      withTiming(-h * 0.45, { duration: 110, easing: Easing.out(Easing.quad) }),
      withTiming(0, { duration: 110, easing: Easing.in(Easing.quad) }),
    );
  }, [hop, size, lift]);
  const hopStyle = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value }] }));

  if (silhouette) {
    return (
      <Image
        source={frames[0]}
        style={{ width: size, height: size, opacity: 0.5 }}
        contentFit="contain"
        tintColor="#2C4446"
        accessibilityIgnoresInvertColors
      />
    );
  }

  return (
    <Animated.View style={[{ width: size, height: size }, hopStyle]}>
      {/* Keyed by animal + stage: when a pet grows, all 4 frame images are made fresh, so no frame
          can keep showing an older stage's picture (iPhone kept stale images in reused frames). */}
      {frames.map((source, i) => (
        <Frame key={`${species}-${shownStage}-${i}`} index={i} source={source} clock={clock} playing={playing} />
      ))}
    </Animated.View>
  );
}

function Frame({
  index,
  source,
  clock,
  playing,
}: {
  index: number;
  source: number;
  clock: SharedValue<number>;
  playing: boolean;
}) {
  const style = useAnimatedStyle(() => {
    const current = playing ? SEQ[Math.floor(clock.value) % SEQ.length] : 0;
    return { opacity: current === index ? 1 : 0 };
  });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Image source={source} style={styles.fill} contentFit="contain" accessibilityIgnoresInvertColors />
    </Animated.View>
  );
}

const styles = StyleSheet.create({ fill: { width: '100%', height: '100%' } });
