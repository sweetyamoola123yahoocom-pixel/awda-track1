// Navigation to the chosen hotspot: an arrow at the edge of the screen pointing towards it,
// and a chip with its name, live distance and time left (or "You're in the hotspot!").
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInUp,
  FadeOut,
  FadeOutUp,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { AppText } from '@/components/app-text';
import { CloseIcon, StarIcon } from '@/components/icons';
import { useI18n } from '@/i18n';
import { hotspotDistance, isInside, timeLeftText, type Zone } from '@/lib/zones';
import { colors, radius, space } from '@/theme';
import { bearingDeg, formatKm, type LatLng } from '@/utils/geo';

const ARROW = 54;

type Props = {
  target: Zone;
  me: LatLng;
  heading: number;
  /** Screen size and where the guardian stands on it. */
  screen: { w: number; h: number };
  player: { x: number; y: number };
  /** Area the arrow may use (keeps clear of the top bar and the bottom bar). */
  bounds: { top: number; bottom: number };
  chipTop: number;
  onClear: () => void;
};

export function TargetNav({ target, me, heading, screen, player, bounds, chipTop, onClear }: Props) {
  const { t, lang } = useI18n();
  const inside = isInside(me, target);
  const dist = Math.max(0, hotspotDistance(me, target) - target.radius_m);

  // Direction on screen: the map is heading-up, so "ahead" is up.
  const rel = (((bearingDeg(me, { latitude: target.lat, longitude: target.lng }) - heading) % 360) + 360) % 360;
  const a = (rel * Math.PI) / 180;
  const dx = Math.sin(a), dy = -Math.cos(a);
  // Walk from the guardian along that direction to the edge of the allowed box.
  const m = ARROW / 2 + space.sm;
  const box = { l: m, r: screen.w - m, t: bounds.top + ARROW / 2, b: bounds.bottom - ARROW / 2 };
  const tx = dx > 0 ? (box.r - player.x) / dx : dx < 0 ? (box.l - player.x) / dx : Infinity;
  const ty = dy > 0 ? (box.b - player.y) / dy : dy < 0 ? (box.t - player.y) / dy : Infinity;
  const k = Math.max(0, Math.min(tx, ty));
  const x = player.x + dx * k, y = player.y + dy * k;

  const pulse = useSharedValue(1);
  useEffect(() => {
    pulse.value = withRepeat(withSequence(withTiming(1.12, { duration: 600 }), withTiming(1, { duration: 600 })), -1);
  }, [pulse]);
  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));

  const gold = target.is_special;
  const name = lang === 'ar' ? target.name_ar : target.name_en;

  // Appears with a fade (chip also slides down a little) and fades away when cleared; these
  // layout animations run on the UI thread and follow the system's Reduce Motion setting.
  return (
    <>
      {!inside && (
        <Animated.View
          pointerEvents="none"
          entering={FadeIn.duration(320).delay(120)}
          exiting={FadeOut.duration(200)}
          style={[styles.arrow, { left: x - ARROW / 2, top: y - ARROW / 2 }, pulseStyle]}>
          <Svg width={ARROW} height={ARROW} viewBox="0 0 54 54" style={{ transform: [{ rotate: `${rel}deg` }] }}>
            <Path
              d="M27 4 L46 44 L27 35 L8 44 Z"
              fill={gold ? colors.gold : colors.teal}
              stroke={gold ? colors.goldDeep : colors.tealDeep}
              strokeWidth={3.5}
              strokeLinejoin="round"
            />
            <Path d="M27 12 L38 36 L27 31 Z" fill={colors.paper} opacity={0.45} />
          </Svg>
        </Animated.View>
      )}

      <Animated.View
        entering={FadeInUp.duration(300).easing(Easing.out(Easing.cubic))}
        exiting={FadeOutUp.duration(220)}
        style={[styles.chipWrap, { top: chipTop }]}
        pointerEvents="box-none">
        <View style={[styles.chip, gold ? styles.chipGold : styles.chipTeal, inside && styles.chipInside]}>
          {gold ? <StarIcon size={18} color={colors.goldDeep} /> : <View style={styles.dot} />}
          <View style={styles.flex}>
            {inside ? (
              <AppText variant="label" color={gold ? colors.goldDeep : colors.paper}>
                {t('inHotspot')}
              </AppText>
            ) : (
              <>
                <AppText variant="label" color={gold ? colors.goldDeep : colors.paper} numberOfLines={1}>
                  {name}
                </AppText>
                <AppText variant="small" color={gold ? colors.ink : colors.sandLight}>
                  {formatKm(dist, lang)}
                  {' · '}
                  {gold ? t('changesIn', { time: timeLeftText(target, t) }) : t('movesIn', { time: timeLeftText(target, t) })}
                </AppText>
              </>
            )}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('clearTarget')} onPress={onClear} hitSlop={10} style={styles.clear}>
            <CloseIcon size={14} color={gold ? colors.goldDeep : colors.teal} />
          </Pressable>
        </View>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  arrow: {
    position: 'absolute',
    width: ARROW,
    height: ARROW,
    shadowColor: colors.tealDeep,
    shadowOpacity: 0.3,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  chipWrap: { position: 'absolute', left: space.lg, right: space.lg, alignItems: 'center' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderRadius: radius.lg,
    borderWidth: 2,
    paddingHorizontal: space.md,
    paddingVertical: 6,
    maxWidth: 440,
    width: '100%',
    shadowColor: colors.tealDeep,
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  chipTeal: { backgroundColor: colors.teal, borderColor: colors.tealDeep },
  chipGold: { backgroundColor: colors.goldGlow, borderColor: colors.gold },
  chipInside: { borderColor: colors.sunset, borderWidth: 3 },
  dot: { width: 14, height: 14, borderRadius: 7, backgroundColor: colors.paper, borderWidth: 3, borderColor: colors.shore },
  clear: {
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
