// The Hotspots panel: a small overview map (icons only, so nothing overlaps) and the list of all
// hotspots sorted by distance. Tapping one makes it the target and closes the panel.
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';

import { AppText } from '@/components/app-text';
import { GameButton } from '@/components/game-button';
import { CloseIcon, StarIcon } from '@/components/icons';
import { useI18n } from '@/i18n';
import { hotspotDistance, timeLeftText, type Zone } from '@/lib/zones';
import { colors, radius, space } from '@/theme';
import { bearingDeg, formatKm, type LatLng } from '@/utils/geo';

type Props = {
  zones: Zone[];
  me: LatLng;
  targetId: string | null;
  testMode: boolean;
  onChoose: (z: Zone) => void;
  onClose: () => void;
  /** ⚠️ TEST MODE: move personal hotspots / rotate Al Dhafra ones now. Resolves to an error text or null. */
  onTest: (kind: 'personal' | 'special') => Promise<string | null>;
};

export function HotspotsList({ zones, me, targetId, testMode, onChoose, onClose, onTest }: Props) {
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState<'personal' | 'special' | null>(null);
  const [testError, setTestError] = useState<string | null>(null);
  const sorted = [...zones].sort((a, b) => hotspotDistance(me, a) - hotspotDistance(me, b));

  async function test(kind: 'personal' | 'special') {
    setBusy(kind);
    setTestError(await onTest(kind));
    setBusy(null);
  }

  return (
    <Animated.View
      entering={SlideInDown.springify().damping(18)}
      exiting={SlideOutDown.duration(180)}
      style={[styles.panel, { paddingTop: insets.top + space.md }]}>
      <View style={styles.header}>
        <AppText variant="title" color={colors.teal} style={styles.flex}>
          {t('hotspots')}
        </AppText>
        <Pressable accessibilityRole="button" accessibilityLabel={t('close')} onPress={onClose} hitSlop={12} style={styles.close}>
          <CloseIcon size={18} color={colors.teal} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + space.xl }]}>
        <Overview zones={sorted} me={me} targetId={targetId} onChoose={onChoose} />
        <AppText variant="small" color={colors.inkSoft}>
          {t('pickTarget')}
        </AppText>

        {sorted.map((z) => {
          const target = z.id === targetId;
          return (
            <Pressable
              key={z.id}
              accessibilityRole="button"
              onPress={() => onChoose(z)}
              style={({ pressed }) => [
                styles.row,
                z.is_special ? styles.rowSpecial : styles.rowPersonal,
                target && styles.rowTarget,
                pressed && styles.pressed,
              ]}>
              <View style={[styles.icon, { backgroundColor: z.is_special ? colors.gold : colors.teal }]}>
                {z.is_special ? <StarIcon size={20} color={colors.paper} /> : <View style={styles.dot} />}
              </View>
              <View style={styles.flex}>
                <AppText variant="label" color={colors.ink} numberOfLines={1}>
                  {lang === 'ar' ? z.name_ar : z.name_en}
                </AppText>
                <AppText variant="small" color={colors.inkSoft}>
                  {z.is_special ? t('hotspotSpecial') : t('hotspotPersonal')}
                  {' · '}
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
                <AppText variant="label" color={colors.teal}>
                  {formatKm(hotspotDistance(me, z), lang)}
                </AppText>
                {target && (
                  <View style={styles.targetBadge}>
                    <AppText variant="small" color={colors.paper}>
                      {t('target')}
                    </AppText>
                  </View>
                )}
              </View>
            </Pressable>
          );
        })}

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
  );
}

/**
 * Small overview map, north up, with me in the middle. Distances use a log scale so hotspots
 * 2 km and 200 km away both fit. Icons only (no labels), so nothing can overlap text.
 */
function Overview({ zones, me, targetId, onChoose }: { zones: Zone[]; me: LatLng; targetId: string | null; onChoose: (z: Zone) => void }) {
  const { lang } = useI18n();
  const { width } = useWindowDimensions();
  const W = Math.min(width - space.lg * 2, 420);
  const H = 210;
  const R = H / 2 - 18;
  const maxKm = Math.max(10, ...zones.map((z) => hotspotDistance(me, z) / 1000));
  const scale = (km: number) => (R * Math.log10(1 + km)) / Math.log10(1 + maxKm);
  const at = (z: Zone) => {
    const r = scale(hotspotDistance(me, z) / 1000);
    const a = (bearingDeg(me, { latitude: z.lat, longitude: z.lng }) * Math.PI) / 180;
    return { x: W / 2 + r * Math.sin(a), y: H / 2 - r * Math.cos(a) };
  };
  const rings = [1, 10, 100].filter((km) => km <= maxKm * 1.05);

  return (
    <View style={styles.overview}>
      <Svg width={W} height={H}>
        <Rect x={0} y={0} width={W} height={H} rx={16} fill={colors.sand} />
        {/* dunes */}
        <Path d={`M0 ${H * 0.78} Q ${W * 0.25} ${H * 0.68} ${W * 0.5} ${H * 0.8} T ${W} ${H * 0.74} V ${H} H 0 Z`} fill={colors.sandDeep} opacity={0.35} />
        {rings.map((km) => (
          <G key={km}>
            <Circle cx={W / 2} cy={H / 2} r={scale(km)} stroke={colors.sandDeep} strokeWidth={1.5} strokeDasharray="4 5" fill="none" />
            <SvgText x={W / 2 + 4} y={H / 2 - scale(km) - 3} fontSize={10} fill={colors.inkSoft}>
              {formatKm(km * 1000, lang).replace('.0', '')}
            </SvgText>
          </G>
        ))}
        <SvgText x={W / 2} y={13} fontSize={11} fontWeight="bold" fill={colors.teal} textAnchor="middle">
          N
        </SvgText>
        {zones.map((z) => {
          const p = at(z);
          const target = z.id === targetId;
          return (
            <G key={z.id} onPress={() => onChoose(z)}>
              {target && <Circle cx={p.x} cy={p.y} r={14} fill="none" stroke={colors.sunset} strokeWidth={3} />}
              {z.is_special ? (
                <Path
                  d={star(p.x, p.y, 9, 4)}
                  fill={colors.gold}
                  stroke={colors.goldDeep}
                  strokeWidth={1.5}
                />
              ) : (
                <Circle cx={p.x} cy={p.y} r={7} fill={colors.teal} stroke={colors.paper} strokeWidth={2} />
              )}
              <Circle cx={p.x} cy={p.y} r={18} fill="transparent" />
            </G>
          );
        })}
        {/* me */}
        <Circle cx={W / 2} cy={H / 2} r={8} fill={colors.sunset} stroke={colors.paper} strokeWidth={2.5} />
      </Svg>
    </View>
  );
}

function star(cx: number, cy: number, outer: number, inner: number) {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? inner : outer;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    d += `${i ? 'L' : 'M'}${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`;
  }
  return `${d}Z`;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  panel: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.sandLight, zIndex: 30 },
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
  overview: { alignItems: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: 2,
  },
  rowPersonal: { backgroundColor: colors.paper, borderColor: colors.sandDeep },
  rowSpecial: { backgroundColor: colors.goldGlow, borderColor: colors.gold },
  rowTarget: { borderColor: colors.sunset, borderWidth: 3 },
  pressed: { transform: [{ scale: 0.98 }] },
  icon: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.paper },
  odds: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  end: { alignItems: 'flex-end', gap: 4 },
  targetBadge: { backgroundColor: colors.sunset, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 1 },
  test: { gap: space.sm, marginTop: space.md, padding: space.md, borderRadius: radius.lg, borderWidth: 2, borderColor: colors.gold, borderStyle: 'dashed' },
});
