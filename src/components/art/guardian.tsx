import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Ellipse, G, Path } from 'react-native-svg';

import { colors } from '@/theme';

/**
 * The player: an Emirati guardian in a white kandoora and ghutra with a black agal, seen from
 * behind (the map is heading-up, so he always walks "into" the screen). Placeholder for the
 * phase-2 3D character.
 */
export function GuardianFigure({ size = 64 }: { size?: number }) {
  const w = size;
  const h = size * 1.5;
  return (
    <Svg width={w} height={h} viewBox="0 0 60 90">
      {/* sandals */}
      <Path d="M22 82 h6 v4 h-6 z M32 82 h6 v4 h-6 z" fill="#6B4A2E" />
      {/* sleeves + hands */}
      <Path d="M11 38 Q9 52 11 64 L17 64 L18 38 Z" fill="#F1EDE4" stroke="#8F8673" strokeWidth={1.6} />
      <Path d="M49 38 Q51 52 49 64 L43 64 L42 38 Z" fill="#F1EDE4" stroke="#8F8673" strokeWidth={1.6} />
      <Ellipse cx={14} cy={66} rx={3} ry={3.4} fill="#B97E52" />
      <Ellipse cx={46} cy={66} rx={3} ry={3.4} fill="#B97E52" />
      {/* kandoora */}
      <Path
        d="M18 32 Q30 28 42 32 L46 80 Q30 86 14 80 Z"
        fill="#FDFCF8"
        stroke="#D9D2C2"
        strokeWidth={1.2}
      />
      <Path d="M36 40 L44 80 Q38 83 33 84 Z" fill="#E6E0D2" />
      <Path d="M30 46 L30 82" stroke="#D6CFBF" strokeWidth={1.2} />
      {/* ghutra drape over the back and shoulders */}
      <Path
        d="M17 18 Q14 30 17 40 Q24 52 30 56 Q36 52 43 40 Q46 30 43 18 Z"
        fill="#FFFFFF"
        stroke="#E2DCCD"
        strokeWidth={1.2}
      />
      <Path d="M33 22 Q42 30 40 40 Q36 48 30 56 Q36 44 35 30 Z" fill="#ECE7DB" />
      <Path d="M22 30 Q30 46 38 30" stroke="#DCD5C5" strokeWidth={1.2} fill="none" />
      {/* head under the ghutra */}
      <Ellipse cx={30} cy={15} rx={11} ry={11} fill="#FFFFFF" stroke="#8F8673" strokeWidth={1.8} />
      {/* agal: two black cords around the crown, with tails down the back */}
      <G stroke="#1D1D1D" strokeLinecap="round" fill="none">
        <Ellipse cx={30} cy={11.5} rx={10} ry={3.2} strokeWidth={2.2} />
        <Ellipse cx={30} cy={14.2} rx={10.2} ry={3.2} strokeWidth={2.2} />
        <Path d="M28.5 17 L27.5 33" strokeWidth={1.4} />
        <Path d="M31.5 17 L32.5 33" strokeWidth={1.4} />
      </G>
      <Ellipse cx={27.4} cy={34} rx={1.4} ry={2} fill="#1D1D1D" />
      <Ellipse cx={32.6} cy={34} rx={1.4} ry={2} fill="#1D1D1D" />
    </Svg>
  );
}

/** The guardian seen from the front (walking towards the camera): face, beard, kandoora tassel. */
export function GuardianFront({ size = 64 }: { size?: number }) {
  return (
    <Svg width={size} height={size * 1.5} viewBox="0 0 60 90">
      <Path d="M22 82 h6 v4 h-6 z M32 82 h6 v4 h-6 z" fill="#6B4A2E" />
      <Path d="M11 38 Q9 52 11 64 L17 64 L18 38 Z" fill="#F1EDE4" stroke="#8F8673" strokeWidth={1.6} />
      <Path d="M49 38 Q51 52 49 64 L43 64 L42 38 Z" fill="#F1EDE4" stroke="#8F8673" strokeWidth={1.6} />
      <Ellipse cx={14} cy={66} rx={3} ry={3.4} fill="#B97E52" />
      <Ellipse cx={46} cy={66} rx={3} ry={3.4} fill="#B97E52" />
      <Path d="M18 32 Q30 28 42 32 L46 80 Q30 86 14 80 Z" fill="#FDFCF8" stroke="#D9D2C2" strokeWidth={1.2} />
      {/* collar and tassel (farokha) */}
      <Path d="M27 31 L30 36 L33 31" stroke="#D6CFBF" strokeWidth={1.4} fill="none" />
      <Path d="M30 36 L30 52" stroke="#E6E0D2" strokeWidth={1.6} />
      <Ellipse cx={30} cy={53.5} rx={1.6} ry={2.4} fill="#E6E0D2" />
      {/* ghutra falling over the shoulders */}
      <Path d="M17 16 Q13 30 18 42 L23 40 Q20 28 22 18 Z" fill="#FFFFFF" stroke="#E2DCCD" strokeWidth={1.2} />
      <Path d="M43 16 Q47 30 42 42 L37 40 Q40 28 38 18 Z" fill="#FFFFFF" stroke="#E2DCCD" strokeWidth={1.2} />
      <Ellipse cx={30} cy={14} rx={11.5} ry={11} fill="#FFFFFF" stroke="#8F8673" strokeWidth={1.8} />
      {/* face, beard, eyes */}
      <Ellipse cx={30} cy={18} rx={7} ry={8} fill="#B97E52" />
      <Path d="M23.4 20 Q30 31 36.6 20 Q34 25 30 25.5 Q26 25 23.4 20 Z" fill="#2B211B" />
      <Ellipse cx={27.3} cy={17} rx={1.1} ry={1.3} fill="#1D1D1D" />
      <Ellipse cx={32.7} cy={17} rx={1.1} ry={1.3} fill="#1D1D1D" />
      <G stroke="#1D1D1D" strokeLinecap="round" fill="none">
        <Ellipse cx={30} cy={8.5} rx={10.2} ry={3} strokeWidth={2.2} />
        <Ellipse cx={30} cy={11} rx={10.4} ry={3} strokeWidth={2.2} />
      </G>
    </Svg>
  );
}

/**
 * Teal ring + soft shadow that marks the player's exact position on the ground; with `dir`
 * (degrees on screen, 0 = away from the camera) a small pointer shows his walking direction.
 */
function GroundRing({ size, dir }: { size: number; dir?: number | null }) {
  const a = dir == null ? 0 : (dir * Math.PI) / 180;
  // Point on the (flattened) ring in that direction, and the pointer's angle as seen on screen.
  const px = 39 + 33 * Math.sin(a), py = 13.5 - 10 * Math.cos(a);
  const rot = (Math.atan2(33 * Math.sin(a), 10 * Math.cos(a)) * 180) / Math.PI; // flattened like the ring
  return (
    <Svg width={size * 1.3} height={size * 0.45} viewBox="0 0 78 27">
      <Ellipse cx={39} cy={13.5} rx={37} ry={12} fill={colors.shore} opacity={0.22} />
      <Ellipse cx={39} cy={13.5} rx={37} ry={12} fill="none" stroke={colors.teal} strokeWidth={2.5} />
      <Ellipse cx={39} cy={13.5} rx={16} ry={5} fill="#000" opacity={0.22} />
      {dir != null && (
        <Path
          d="M0 -6 L5 3 L-5 3 Z"
          fill={colors.sunset}
          stroke={colors.paper}
          strokeWidth={1.2}
          transform={`translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${rot.toFixed(0)})`}
        />
      )}
    </Svg>
  );
}

/**
 * Animated guardian standing on the map: a walking bob and sway while the player moves. `dir`
 * is his walking direction on screen (0 = away from the camera): seen from behind when walking
 * away, from the front when walking towards the camera, with a pointer on the ground ring.
 */
export function GuardianSprite({ size = 64, walking, dir = null }: { size?: number; walking: boolean; dir?: number | null }) {
  const front = dir != null && Math.abs((((dir % 360) + 360) % 360) - 180) < 80; // walking towards the camera
  const step = useSharedValue(0);

  useEffect(() => {
    if (walking) {
      step.value = withRepeat(
        withSequence(
          withTiming(1, { duration: 230, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 230, easing: Easing.in(Easing.quad) }),
          withTiming(-1, { duration: 230, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 230, easing: Easing.in(Easing.quad) }),
        ),
        -1,
      );
    } else {
      cancelAnimation(step);
      step.value = withTiming(0, { duration: 200 });
    }
  }, [walking, step]);

  const body = useAnimatedStyle(() => ({
    transform: [
      { translateY: -Math.abs(step.value) * size * 0.06 },
      { rotate: `${step.value * 2.5}deg` },
    ],
  }));
  const shadow = useAnimatedStyle(() => ({ transform: [{ scale: 1 - Math.abs(step.value) * 0.08 }] }));

  return (
    <View style={styles.wrap}>
      <Animated.View style={[styles.ring, { bottom: -size * 0.12 }, shadow]}>
        <GroundRing size={size} dir={dir} />
      </Animated.View>
      <Animated.View style={body}>
        {front ? <GuardianFront size={size} /> : <GuardianFigure size={size} />}
      </Animated.View>
    </View>
  );
}

/** Static version for map markers (free / full-map mode). */
export function GuardianPin({ size = 44 }: { size?: number }) {
  return (
    <View style={styles.wrap}>
      <View style={[styles.ring, { bottom: -size * 0.12 }]}>
        <GroundRing size={size} />
      </View>
      <GuardianFigure size={size} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'flex-end' },
  ring: { position: 'absolute' },
});
