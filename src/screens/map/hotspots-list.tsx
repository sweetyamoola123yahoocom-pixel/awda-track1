// The Hotspots sheet: slides up over the softly dimmed map, with a pixel-art radar that turns
// with the camera and the list of all hotspots. Close it with X, a swipe down or a tap on the
// dimmed map. Tapping a card, dot or star highlights it, then the sheet slides away and the
// hotspot becomes the target. Nothing jumps while it's open: the order is fixed when it opens
// and every card keeps its size (the "Target" badge always has its space).
// All motion runs on the UI thread (Reanimated); with Reduce Motion on, it fades instead of sliding.
import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  interpolateColor,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { G, Rect, Text as SvgText } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { AppText } from '@/components/app-text';
import { GuardianFigure } from '@/components/art/guardian';
import { GameButton } from '@/components/game-button';
import { CloseIcon, StarIcon } from '@/components/icons';
import { useI18n } from '@/i18n';
import { hotspotDistance, timeLeftText, type Zone } from '@/lib/zones';
import { colors, radius, space } from '@/theme';
import { bearingDeg, formatKm, type LatLng } from '@/utils/geo';

type Props = {
  zones: Zone[];
  me: LatLng;
  /** The camera's bearing: "up" on the radar and the card arrows is where the camera faces. */
  heading: number;
  targetId: string | null;
  testMode: boolean;
  /** Called after the sheet has slid away. */
  onChoose: (z: Zone) => void;
  /** Called after the sheet has slid away. */
  onClose: () => void;
  /** ⚠️ TEST MODE: move personal hotspots / rotate Al Dhafra ones now. Resolves to an error text or null. */
  onTest: (kind: 'personal' | 'special') => Promise<string | null>;
};

const OPEN_MS = 280;
const CLOSE_MS = 240;
const PICK_MS = 260; // the highlight shows this long before the sheet starts closing
const SWIPE_CLOSE_PX = 110;
const SWIPE_CLOSE_SPEED = 900;

/** Direction of a hotspot on screen, degrees clockwise from "up" (where the camera faces). */
function screenAngle(me: LatLng, z: Zone, heading: number) {
  return (bearingDeg(me, { latitude: z.lat, longitude: z.lng }) - heading + 360) % 360;
}

export function HotspotsList({ zones, me, heading, targetId, testMode, onChoose, onClose, onTest }: Props) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { height: screenH } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const [busy, setBusy] = useState<'personal' | 'special' | null>(null);
  const [testError, setTestError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const closing = useRef(false);

  // Sheet position (0 = open, screenH = hidden) and how dim the map behind is (0..1).
  const offset = useSharedValue(reduceMotion ? 0 : screenH);
  const shown = useSharedValue(0);
  useEffect(() => {
    const ease = { duration: OPEN_MS, easing: Easing.out(Easing.cubic) };
    offset.value = withTiming(0, ease);
    shown.value = withTiming(1, { ...ease, reduceMotion: ReduceMotion.Never });
  }, [offset, shown]);

  /** Slide the sheet away (or fade, with Reduce Motion), then run `then`. */
  function close(then: () => void) {
    if (closing.current) return;
    closing.current = true;
    const ease = { duration: CLOSE_MS, easing: Easing.in(Easing.cubic) };
    shown.set(withTiming(0, { ...ease, reduceMotion: ReduceMotion.Never }));
    if (reduceMotion) {
      setTimeout(then, CLOSE_MS);
      return;
    }
    offset.set(
      withTiming(screenH, ease, (done) => {
        if (done) scheduleOnRN(then);
      }),
    );
  }

  // Swipe the sheet down by its top bar to close it.
  const swipe = usePanGesture({
    activeOffsetY: 6,
    onUpdate: (e) => {
      'worklet';
      offset.set(Math.max(0, e.translationY));
    },
    onDeactivate: (e) => {
      'worklet';
      if (e.translationY > SWIPE_CLOSE_PX || e.velocityY > SWIPE_CLOSE_SPEED) scheduleOnRN(close, onClose);
      else offset.set(withSpring(0, { damping: 20, stiffness: 220 }));
    },
  });

  const backdropStyle = useAnimatedStyle(() => ({ opacity: shown.value }));
  const sheetStyle = useAnimatedStyle(() =>
    reduceMotion ? { opacity: shown.value } : { transform: [{ translateY: offset.value }] },
  );

  // Order by distance once, when the sheet opens (or when the hotspots themselves change).
  const idsKey = zones.map((z) => z.id).join(',');
  const order = useMemo(
    () => [...zones].sort((a, b) => hotspotDistance(me, a) - hotspotDistance(me, b)).map((z) => z.id),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- on purpose: no re-sorting while walking
    [idsKey],
  );
  const sorted = order.map((id) => zones.find((z) => z.id === id)).filter((z): z is Zone => !!z);
  const highlight = picked ?? targetId;

  function pick(z: Zone) {
    if (picked || closing.current) return;
    Haptics.selectionAsync().catch(() => {});
    setPicked(z.id);
    setTimeout(() => close(() => onChoose(z)), PICK_MS);
  }

  async function test(kind: 'personal' | 'special') {
    setBusy(kind);
    setTestError(await onTest(kind));
    setBusy(null);
  }

  return (
    <GestureHandlerRootView style={styles.root}>
      {/* The map behind, softly dimmed; tap it to close. */}
      <Animated.View style={[styles.backdrop, backdropStyle]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('close')} style={styles.flex} onPress={() => close(onClose)} />
      </Animated.View>

      <Animated.View style={[styles.sheet, { top: insets.top + space.xl }, sheetStyle]}>
        <GestureDetector gesture={swipe}>
          <View style={styles.grab}>
            <View style={styles.handle} />
            <View style={styles.header}>
              <AppText variant="title" color={colors.teal} style={styles.flex}>
                {t('hotspots')}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('close')}
                onPress={() => close(onClose)}
                hitSlop={12}
                style={styles.close}>
                <CloseIcon size={18} color={colors.teal} />
              </Pressable>
            </View>
          </View>
        </GestureDetector>

        <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + space.xl }]}>
          <Radar zones={sorted} me={me} heading={heading} highlightId={highlight} onPick={pick} />
          <AppText variant="small" color={colors.inkSoft}>
            {t('pickTarget')}
          </AppText>

          {sorted.map((z) => (
            <HotspotCard
              key={z.id}
              zone={z}
              me={me}
              heading={heading}
              active={z.id === highlight}
              onPress={() => pick(z)}
            />
          ))}

          {/* ⚠️ TEST MODE ONLY */}
          {testMode && (
            <View style={styles.test}>
              <GameButton label={t('testMovePersonal')} tone="sand" size="md" onPress={() => test('personal')} />
              <GameButton label={t('testRotateSpecial')} tone="sand" size="md" onPress={() => test('special')} />
              {busy && <ActivityIndicator color={colors.teal} />}
              {testError && (
                <AppText variant="small" color={colors.danger} align="center">
                  {testError}
                </AppText>
              )}
            </View>
          )}
        </ScrollView>
      </Animated.View>
    </GestureHandlerRootView>
  );
}

// ───────────────────────── card ─────────────────────────

function HotspotCard({
  zone: z,
  me,
  heading,
  active,
  onPress,
}: {
  zone: Zone;
  me: LatLng;
  heading: number;
  active: boolean;
  onPress: () => void;
}) {
  const { t, lang } = useI18n();
  const on = useSharedValue(active ? 1 : 0);
  useEffect(() => {
    on.value = withTiming(active ? 1 : 0, { duration: 220 });
  }, [active, on]);
  const base = z.is_special ? colors.goldGlow : colors.paper;
  const edge = z.is_special ? colors.gold : colors.sandDeep;
  const card = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(on.value, [0, 1], [base, z.is_special ? '#FFD86B' : '#D7F0EE']),
    borderColor: interpolateColor(on.value, [0, 1], [edge, colors.sunset]),
  }));
  const badge = useAnimatedStyle(() => ({ opacity: on.value }));
  // Soft press: the card dips a little under the finger and springs back (no size change in layout).
  const press = useSharedValue(1);
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: press.value }] }));

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      onPressIn={() => press.set(withTiming(0.97, { duration: 90 }))}
      onPressOut={() => press.set(withSpring(1, { damping: 14, stiffness: 320 }))}>
      <Animated.View style={[styles.row, card, pressStyle]}>
        <View style={[styles.icon, { backgroundColor: z.is_special ? colors.gold : colors.teal }]}>
          {z.is_special ? <StarIcon size={20} color={colors.paper} /> : <View style={styles.dot} />}
        </View>
        <View style={styles.flex}>
          <AppText variant="label" color={colors.ink} numberOfLines={1}>
            {lang === 'ar' ? z.name_ar : z.name_en}
          </AppText>
          <AppText variant="small" color={colors.inkSoft} numberOfLines={1}>
            {z.is_special ? t('hotspotSpecial') : t('hotspotPersonal')}
          </AppText>
          <AppText variant="small" color={colors.inkSoft} numberOfLines={1}>
            {z.is_special ? t('changesIn', { time: timeLeftText(z, t) }) : t('movesIn', { time: timeLeftText(z, t) })}
          </AppText>
          {z.is_special && (
            <View style={styles.odds}>
              <StarIcon size={12} color={colors.goldDeep} />
              <AppText variant="small" color={colors.goldDeep}>
                {t('bestOdds')}
              </AppText>
            </View>
          )}
        </View>
        <View style={styles.end}>
          <View style={styles.distRow}>
            <DirArrow deg={screenAngle(me, z, heading)} color={z.is_special ? colors.goldDeep : colors.teal} />
            <AppText variant="label" color={colors.teal}>
              {formatKm(hotspotDistance(me, z), lang)}
            </AppText>
          </View>
          {/* Always takes its space, only fades in, so the card never changes size. */}
          <Animated.View style={[styles.targetBadge, badge]}>
            <AppText variant="small" color={colors.paper}>
              {t('target')}
            </AppText>
          </Animated.View>
        </View>
      </Animated.View>
    </Pressable>
  );
}

/** Small pixel arrow pointing where the hotspot is, relative to the camera. */
function DirArrow({ deg, color }: { deg: number; color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 9 9" style={{ transform: [{ rotate: `${deg}deg` }] }}>
      {/* 9x9 pixel arrow pointing up */}
      <Rect x={4} y={0} width={1} height={1} fill={color} />
      <Rect x={3} y={1} width={3} height={1} fill={color} />
      <Rect x={2} y={2} width={5} height={1} fill={color} />
      <Rect x={1} y={3} width={7} height={1} fill={color} />
      <Rect x={3} y={4} width={3} height={5} fill={color} />
    </Svg>
  );
}

// ───────────────────────── radar ─────────────────────────

const CELL = 4; // one radar "pixel", in points
const RING_KM = [1, 2, 3];

/** Cells (pixel squares) on a circle of radius r around (0,0), each listed once. */
function pixelCircle(r: number): [number, number][] {
  const seen = new Set<string>();
  const out: [number, number][] = [];
  const steps = Math.max(24, Math.ceil((2 * Math.PI * r) / CELL) * 2);
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const x = Math.round((r * Math.cos(a)) / CELL), y = Math.round((r * Math.sin(a)) / CELL);
    const k = `${x},${y}`;
    if (!seen.has(k)) {
      seen.add(k);
      out.push([x, y]);
    }
  }
  return out;
}

/** A filled pixel disc as one rectangle per row. */
function pixelDisc(r: number, fill: string, key: string) {
  const rows = [];
  for (let y = -Math.floor(r / CELL); y < Math.ceil(r / CELL); y++) {
    const yc = (y + 0.5) * CELL;
    const half = Math.floor(Math.sqrt(Math.max(0, r * r - yc * yc)) / CELL) * CELL;
    if (half > 0) rows.push(<Rect key={`${key}${y}`} x={-half} y={y * CELL} width={half * 2} height={CELL} fill={fill} />);
  }
  return rows;
}

/** The radar's background (desert disc, pixel rings and labels); it never rotates, so it's drawn once. */
function RadarBase({ size, inner }: { size: number; inner: number }) {
  const { lang } = useI18n();
  const R = size / 2;
  return useMemo(
    () => (
      <Svg width={size} height={size}>
        <G transform={`translate(${R} ${R})`}>
          {pixelDisc(R, colors.tealDeep, 'b')}
          {pixelDisc(R - CELL, '#D8B97F', 'e')}
          {pixelDisc(inner + CELL * 2, colors.sand, 's')}
          {RING_KM.map((km) =>
            pixelCircle((inner * km) / 3).map(([x, y], i) => (
              <Rect key={`r${km}-${i}`} x={x * CELL - CELL / 2} y={y * CELL - CELL / 2} width={CELL} height={CELL} fill={km === 3 ? '#B38F57' : '#C9A872'} />
            )),
          )}
          {RING_KM.map((km) => (
            <SvgText
              key={`t${km}`}
              x={(inner * km) / 3 + 3}
              y={-3}
              fontSize={10}
              fontWeight="bold"
              fill={colors.inkSoft}>
              {formatKm(km * 1000, lang).replace('.0', '')}
            </SvgText>
          ))}
        </G>
      </Svg>
    ),
    [size, inner, R, lang],
  );
}

function Radar({
  zones,
  me,
  heading,
  highlightId,
  onPick,
}: {
  zones: Zone[];
  me: LatLng;
  heading: number;
  highlightId: string | null;
  onPick: (z: Zone) => void;
}) {
  const { lang } = useI18n();
  const { width } = useWindowDimensions();
  const size = Math.floor(Math.min(width - space.lg * 2, 300) / (CELL * 2)) * CELL * 2;
  const R = size / 2;
  const inner = R - 34; // the 3 km ring; the band outside it is for far-away specials
  const at = (deg: number, r: number) => {
    const a = (deg * Math.PI) / 180;
    return { x: R + r * Math.sin(a), y: R - r * Math.cos(a) };
  };

  const personal = zones.filter((z) => !z.is_special);
  const specials = zones.filter((z) => z.is_special);

  // Special labels sit just inside the edge; ones pointing the same way step inwards.
  const placed: { x: number; y: number }[] = [];
  const specialSpots: { z: Zone; star: { x: number; y: number }; lab: { x: number; y: number } }[] = [];
  let prevDeg = -999;
  for (const z of [...specials].sort((a, b) => screenAngle(me, a, heading) - screenAngle(me, b, heading))) {
    // Places in almost the same direction (e.g. Liwa and Mezaira'a) are spread a little
    // along the rim so both stars can be seen and tapped.
    const deg = Math.max(screenAngle(me, z, heading), prevDeg + 11);
    prevDeg = deg;
    const star = at(deg, R - 13);
    let lab = at(deg, R - 44);
    for (let i = 1; i <= 4 && placed.some((p) => Math.abs(p.y - lab.y) < 18 && Math.abs(p.x - lab.x) < 108); i++) {
      lab = at(deg, R - 44 - i * 18);
    }
    placed.push(lab);
    specialSpots.push({ z, star, lab });
  }

  const north = at(-heading, R - 13);

  return (
    <View style={[styles.radar, { width: size, height: size }]}>
      <RadarBase size={size} inner={inner} />

      {/* N marker on the rim */}
      <View pointerEvents="none" style={[styles.north, { left: north.x - 9, top: north.y - 9 }]}>
        <AppText variant="small" color={colors.paper} align="center" style={styles.northText}>
          {lang === 'ar' ? 'ش' : 'N'}
        </AppText>
      </View>

      {/* Personal hotspots: teal pixel dots at their real direction and distance. */}
      {personal.map((z) => {
        const p = at(screenAngle(me, z, heading), Math.min(hotspotDistance(me, z) / 3000, 1.12) * inner);
        return (
          <Marker key={z.id} x={p.x} y={p.y} pulse={z.id === highlightId} onPress={() => onPick(z)}>
            <View style={styles.pixelDot}>
              <View style={styles.pixelDotCore} />
            </View>
          </Marker>
        );
      })}

      {/* Al Dhafra specials: too far to fit, so gold stars on the rim pointing their way. */}
      {specialSpots.map(({ z, star, lab }) => (
        <View key={z.id} style={StyleSheet.absoluteFill} pointerEvents="box-none">
          <View
            pointerEvents="none"
            style={[styles.specialLabel, { left: Math.max(2, Math.min(size - 110, lab.x - 54)), top: lab.y - 9 }]}>
            <AppText variant="small" color={colors.goldDeep} align="center" numberOfLines={1} style={styles.specialText}>
              {`${(lang === 'ar' ? z.name_ar : z.name_en).split(' ')[0]} ${formatKm(hotspotDistance(me, z), lang).replace(/\.\d/, '')}`}
            </AppText>
          </View>
          <Marker x={star.x} y={star.y} pulse={z.id === highlightId} onPress={() => onPick(z)}>
            <PixelStar />
          </Marker>
        </View>
      ))}

      {/* Me, in the middle */}
      <View pointerEvents="none" style={[styles.me, { left: R - 9, top: R - 22 }]}>
        <GuardianFigure size={18} />
      </View>
    </View>
  );
}

/** A tappable radar icon; the target gets a pulsing ring. */
function Marker({ x, y, pulse, onPress, children }: { x: number; y: number; pulse: boolean; onPress: () => void; children: React.ReactNode }) {
  return (
    <View style={[styles.marker, { left: x - 15, top: y - 15 }]}>
      {pulse && <PulseRing />}
      <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={styles.markerHit}>
        {children}
      </Pressable>
    </View>
  );
}

function PulseRing() {
  const s = useSharedValue(0);
  useEffect(() => {
    s.value = withRepeat(withTiming(1, { duration: 900 }), -1, false);
  }, [s]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: 0.7 + s.value * 0.9 }], opacity: 1 - s.value }));
  return <Animated.View pointerEvents="none" style={[styles.pulse, style]} />;
}

/** 7x7 pixel star. */
function PixelStar() {
  const rows = ['...#...', '..###..', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'];
  return (
    <Svg width={21} height={21} viewBox="0 0 7 7">
      {rows.flatMap((row, y) =>
        [...row].map((c, x) =>
          c === '#' ? <Rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={y < 3 ? '#FFE49A' : colors.gold} /> : null,
        ),
      )}
    </Svg>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 30 },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(9, 40, 43, 0.38)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.sandLight,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    shadowColor: colors.tealDeep,
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -4 },
    elevation: 16,
  },
  grab: { paddingTop: space.sm },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: colors.sandDeep, marginBottom: space.sm },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg, paddingBottom: space.sm },
  close: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.sand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { paddingHorizontal: space.lg, gap: space.md },
  radar: { alignSelf: 'center' },
  north: {
    position: 'absolute',
    width: 18,
    height: 18,
    backgroundColor: colors.teal,
    borderWidth: 2,
    borderColor: colors.tealDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  northText: { fontSize: 10, lineHeight: 14, fontWeight: '800' },
  me: { position: 'absolute' },
  marker: { position: 'absolute', width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  markerHit: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  pulse: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 3,
    borderColor: colors.sunset,
  },
  pixelDot: {
    width: 14,
    height: 14,
    backgroundColor: colors.tealDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pixelDotCore: { width: 8, height: 8, backgroundColor: '#3FC1BC' },
  specialLabel: {
    position: 'absolute',
    width: 108,
    height: 18,
    borderRadius: 4,
    backgroundColor: 'rgba(255,249,236,0.92)',
    borderWidth: 1,
    borderColor: colors.gold,
    justifyContent: 'center',
  },
  specialText: { fontSize: 10, lineHeight: 16, fontWeight: '700' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: 2,
  },
  icon: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.paper },
  odds: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  end: { alignItems: 'flex-end', gap: 4, minWidth: 84 },
  distRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  targetBadge: { backgroundColor: colors.sunset, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 1 },
  test: {
    gap: space.sm,
    marginTop: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.gold,
    borderStyle: 'dashed',
  },
});
