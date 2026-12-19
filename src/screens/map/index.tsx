import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle as SvgCircle, Path } from 'react-native-svg';

import { AppText } from '@/components/app-text';
import { DuneScene } from '@/components/art/dune-scene';
import { SpotGlyph } from '@/components/art/spot-pin';
import { GameButton } from '@/components/game-button';
import { CompassIcon, GearIcon, PawIcon } from '@/components/icons';
import { Screen } from '@/components/screen';
import { ACTIVE_MAP_ENGINE } from '@/config/map-engine';
import { useI18n } from '@/i18n';
import { NAV_CAMERA, type Motion } from '@/lib/nav-camera';
import { useTestMode } from '@/lib/settings';
import { loadHotspots, loadReports, msLeft, type Report, type Zone } from '@/lib/zones';
import { colors, radius, space } from '@/theme';
import { bearingDeg, type LatLng } from '@/utils/geo';

import { GameMap, type GameMapHandle } from './game-map';
import { HotspotsList } from './hotspots-list';
import { TargetNav } from './target-nav';
import { ZoneSheet, type Selection } from './zone-sheet';

// Web only: teachers on laptops (or who block location) can still play from Liwa.
const DEMO_LOCATION: LatLng = { latitude: 23.1285, longitude: 53.7815 };

export function MapScreen() {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const testMode = useTestMode();
  const screen = useWindowDimensions();
  const mapRef = useRef<GameMapHandle>(null);

  const [permission, requestPermission] = Location.useForegroundPermissions();
  const [me, setMe] = useState<LatLng | null>(null);
  const [motion, setMotion] = useState<Motion>({ speed: null, course: null });
  const [locFailed, setLocFailed] = useState(false);
  const [locAttempt, setLocAttempt] = useState(0);
  const [demo, setDemo] = useState(false);
  const [simWalk, setSimWalk] = useState(false);
  const [zones, setZones] = useState<Zone[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [selection, setSelection] = useState<Selection | null>(null);
  const loadedFor = useRef<LatLng | null>(null);
  const meRef = useRef<LatLng | null>(null);
  useEffect(() => {
    meRef.current = me;
  }, [me]);
  const [heading, setHeading] = useState(0);
  const [targetId, setTargetId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showList, setShowList] = useState(false);
  const [, setClock] = useState(0); // re-draw countdowns
  const targetRef = useRef<string | null>(null);
  useEffect(() => {
    targetRef.current = targetId;
  }, [targetId]);

  // Ask for location once, automatically, the first time.
  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain && permission.status === 'undetermined') {
      requestPermission();
    }
  }, [permission, requestPermission]);

  // Follow the player's position while the map is open.
  useEffect(() => {
    if (!permission?.granted || demo) return;
    let sub: Location.LocationSubscription | undefined;
    let cancelled = false;
    const toLatLng = (l: Location.LocationObject) => ({ latitude: l.coords.latitude, longitude: l.coords.longitude });
    const onFix = (l: Location.LocationObject) => {
      setMe(toLatLng(l));
      setMotion({ speed: l.coords.speed, course: l.coords.heading });
    };

    (async () => {
      try {
        const last = await Location.getLastKnownPositionAsync().catch(() => null);
        if (last && !cancelled) setMe(toLatLng(last));
        const now = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null);
        if (now && !cancelled) setMe(toLatLng(now));
        sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.High, distanceInterval: 2, timeInterval: 1000 },
          onFix,
        );
        if (cancelled) sub.remove();
      } catch {
        if (!cancelled) setLocFailed(true);
      }
    })();

    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [permission?.granted, locAttempt, demo]);

  const applyHotspots = useCallback(
    (z: Zone[]) => {
      setZones(z);
      // The target moved away (expired): say so and clear it.
      const tid = targetRef.current;
      if (tid && !z.some((x) => x.id === tid && msLeft(x) > 0)) {
        setTargetId(null);
        setNotice(t('targetMoved'));
      }
    },
    [t],
  );

  const load = useCallback(
    async (at: LatLng) => {
      loadedFor.current = at;
      setLoadError(false);
      try {
        const [z, r] = await Promise.all([loadHotspots(at), loadReports()]);
        applyHotspots(z);
        setReports(r);
      } catch {
        loadedFor.current = null;
        setLoadError(true);
      }
    },
    [applyHotspots],
  );

  // Countdowns tick; when a hotspot's time is up, fetch the new ones.
  useEffect(() => {
    const id = setInterval(() => setClock((c) => c + 1), 15_000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (zones.length === 0) return;
    const soonest = Math.min(...zones.map(msLeft));
    const id = setTimeout(() => meRef.current && load(meRef.current), soonest + 2000);
    return () => clearTimeout(id);
  }, [zones, load]);

  // Notices fade after a few seconds.
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(id);
  }, [notice]);

  // Load zones once we know where the player is.
  useEffect(() => {
    if (me && !loadedFor.current && !loadError) load(me);
  }, [me, load, loadError]);

  // Coming back from a cleanup or report: refresh reports (and hotspots, which may have moved).
  const focusCount = useRef(0);
  useFocusEffect(
    useCallback(() => {
      focusCount.current += 1;
      if (focusCount.current > 1 && meRef.current) load(meRef.current);
    }, [load]),
  );

  const personal = useMemo(() => zones.filter((z) => !z.is_special), [zones]);
  const selectedId =
    selection?.kind === 'zone' ? selection.zone.id : selection?.kind === 'report' ? selection.report.id : null;

  function selectZone(z: Zone) {
    Haptics.selectionAsync().catch(() => {});
    setSelection({ kind: 'zone', zone: z });
  }

  function chooseTarget(z: Zone) {
    Haptics.selectionAsync().catch(() => {});
    setTargetId(z.id);
    setShowList(false);
    setSelection(null);
    // The camera glides round to face the new target.
    if (me) mapRef.current?.turnTo(bearingDeg(me, { latitude: z.lat, longitude: z.lng }));
  }

  // ⚠️ TEST MODE: make hotspots move / rotate right now.
  async function testRespawn(kind: 'personal' | 'special'): Promise<string | null> {
    if (!me) return null;
    try {
      applyHotspots(await loadHotspots(me, kind));
      return null;
    } catch (e) {
      return e instanceof Error && e.message === 'test_mode_off' ? t('testModeServerOff') : t('zonesLoadFailed');
    }
  }

  const clearSelection = useCallback(() => setSelection(null), []);

  function selectReport(r: Report) {
    Haptics.selectionAsync().catch(() => {});
    setSelection({ kind: 'report', report: r });
  }


  const chooseDemo = () => {
    setDemo(true);
    setLocFailed(false);
    setMe(DEMO_LOCATION);
  };
  const demoButton =
    Platform.OS === 'web' ? <GameButton label={t('useDemoLocation')} tone="sand" size="md" onPress={chooseDemo} /> : null;

  function startClean(zoneId: string | null) {
    setSelection(null);
    router.push(zoneId ? { pathname: '/clean', params: { zoneId } } : '/clean');
  }

  // ── Location not allowed ──
  if (!demo && permission && !permission.granted && permission.status !== 'undetermined') {
    return (
      <Screen>
        <DuneScene height={300} />
        <View style={styles.centerPanel}>
          <AppText variant="title" color={colors.teal} align="center">
            {t('locationNeededTitle')}
          </AppText>
          <AppText align="center" color={colors.inkSoft}>
            {t('locationNeededBody')}
          </AppText>
          {permission.canAskAgain ? (
            <GameButton label={t('allowLocation')} onPress={requestPermission} />
          ) : (
            <GameButton label={t('openSettings')} onPress={() => Linking.openSettings()} />
          )}
          {demoButton}
        </View>
      </Screen>
    );
  }

  // ── Location services off / no fix ──
  if (!me && locFailed) {
    return (
      <Screen>
        <DuneScene height={300} />
        <View style={styles.centerPanel}>
          <AppText variant="title" color={colors.teal} align="center">
            {t('locationNeededTitle')}
          </AppText>
          <AppText align="center" color={colors.inkSoft}>
            {t('locationOffBody')}
          </AppText>
          <GameButton
            label={t('tryAgain')}
            onPress={() => {
              setLocFailed(false);
              setLocAttempt((n) => n + 1);
            }}
          />
          {demoButton}
        </View>
      </Screen>
    );
  }

  // ── Waiting for the first location fix ──
  if (!me) {
    return (
      <Screen style={styles.loading}>
        <ActivityIndicator size="large" color={colors.teal} />
        <AppText variant="heading" color={colors.teal} align="center">
          {t('findingSpots')}
        </AppText>
        {demoButton}
      </Screen>
    );
  }

  const target = zones.find((z) => z.id === targetId) ?? null;
  const top = Math.round(screen.height * NAV_CAMERA.playerFromTop);
  const playerY = top + (screen.height - top) / 2; // where the guardian stands on screen

  return (
    <Screen>
      <GameMap
        ref={mapRef}
        me={me}
        motion={motion}
        zones={zones}
        reports={reports}
        selectedId={selectedId}
        targetId={target?.id ?? null}
        onSelectZone={selectZone}
        onSelectReport={selectReport}
        onPressMap={clearSelection}
        onHeading={setHeading}
        simulateWalk={testMode && simWalk}
      />

      {/* Navigation to the chosen hotspot */}
      {target && !showList && (
        <TargetNav
          target={target}
          me={me}
          heading={heading}
          screen={{ w: screen.width, h: screen.height }}
          player={{ x: screen.width / 2, y: playerY - 30 }}
          bounds={{ top: insets.top + 130, bottom: screen.height - insets.bottom - 150 }}
          chipTop={insets.top + 64}
          onClear={() => setTargetId(null)}
        />
      )}

      {notice && (
        <View style={[styles.notice, { top: insets.top + (target ? 130 : 64) }]} pointerEvents="none">
          <AppText variant="label" color={colors.ink} align="center">
            {notice}
          </AppText>
        </View>
      )}

      {/* Top: hotspots near you + settings */}
      <View style={[styles.top, { paddingTop: insets.top + space.sm }]} pointerEvents="box-none">
        <View style={styles.statusChip}>
          <ZoneDot />
          <AppText variant="label" color={colors.paper}>
            {t('hotspotsNearYou', { count: personal.length })}
          </AppText>
        </View>
        <View style={styles.flex} />
        <RoundButton label={t('feedback')} onPress={() => router.push('/feedback')} tone="sand">
          <ChatGlyph />
        </RoundButton>
        <View style={{ width: space.sm }} />
        <RoundButton label={t('settings')} onPress={() => router.push('/settings')} tone="teal">
          <GearIcon color={colors.paper} />
        </RoundButton>
      </View>

      {(testMode || demo) && (
        <View style={[styles.testBadge, { top: insets.top + (target ? 124 : 64) }]} pointerEvents="none">
          <AppText variant="label" color={colors.ink} align="center">
            {[testMode && t('testModeOn'), demo && t('demoLocation')].filter(Boolean).join(' · ')}
          </AppText>
        </View>
      )}

      {loadError && (
        <View style={[styles.errorBanner, { top: insets.top + 64 }]}>
          <AppText variant="small" color={colors.danger} style={styles.flex}>
            {t('zonesLoadFailed')}
          </AppText>
          <GameButton label={t('tryAgain')} size="md" tone="sand" onPress={() => load(me)} />
        </View>
      )}

      {/* Side: the Hotspots list */}
      {!selection && (
        <View style={[styles.side, { bottom: insets.bottom + 132 }]} pointerEvents="box-none">
          {testMode && ACTIVE_MAP_ENGINE === 'pixel' && (
            <View style={styles.simWalk}>
              <GameButton
                label={simWalk ? t('stopSimulateWalk') : t('simulateWalk')}
                size="md"
                tone={simWalk ? 'gold' : 'sand'}
                onPress={() => setSimWalk((on) => !on)}
              />
            </View>
          )}
          <RoundButton label={t('hotspots')} onPress={() => setShowList(true)} tone="gold" bounce>
            <HotspotGlyph />
          </RoundButton>
          <AppText variant="small" color={colors.goldDeep} align="center" style={styles.sideLabel}>
            {t('hotspots')}
          </AppText>
          <View style={styles.sideGap} />
          <RoundButton label={t('recenter')} onPress={() => mapRef.current?.resetCamera()} tone="sand">
            <CompassIcon color={colors.teal} />
          </RoundButton>
        </View>
      )}

      {/* Bottom bar with the always-available Clean here button */}
      {!selection && (
        <View style={[styles.bar, { paddingBottom: insets.bottom + space.sm }]}>
          <BarButton label={t('collection')} onPress={() => router.push('/collection')}>
            <PawIcon color={colors.teal} />
          </BarButton>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('cleanHere')}
            onPress={() => startClean(null)}
            style={({ pressed }) => [styles.bigButton, pressed && styles.bigButtonPressed]}>
            <View style={styles.bigButtonFace}>
              <CameraGlyph />
              <AppText variant="label" color={colors.paper} align="center">
                {t('cleanHere')}
              </AppText>
            </View>
          </Pressable>
          <BarButton label={t('report')} onPress={() => router.push('/report')}>
            <SpotGlyph type="reported" color={colors.teal} size={24} />
          </BarButton>
        </View>
      )}

      {showList && (
        <HotspotsList
          zones={zones}
          me={me}
          heading={heading}
          targetId={target?.id ?? null}
          testMode={testMode}
          onChoose={chooseTarget}
          onClose={() => setShowList(false)}
          onTest={testRespawn}
        />
      )}

      {selection && !showList && (
        <ZoneSheet
          selection={selection}
          me={me}
          testMode={testMode}
          onClose={() => setSelection(null)}
          onClean={startClean}
        />
      )}
    </Screen>
  );
}

function HotspotGlyph() {
  return (
    <Svg width={26} height={26} viewBox="0 0 26 26">
      <SvgCircle cx={13} cy={13} r={11} fill="none" stroke={colors.goldDeep} strokeWidth={2.5} />
      <SvgCircle cx={13} cy={13} r={6.5} fill="none" stroke={colors.goldDeep} strokeWidth={2.5} />
      <SvgCircle cx={13} cy={13} r={2.6} fill={colors.sunset} />
    </Svg>
  );
}

function ZoneDot() {
  return (
    <Svg width={18} height={18} viewBox="0 0 18 18">
      <SvgCircle cx={9} cy={9} r={7.5} fill="rgba(43,163,160,0.5)" stroke={colors.paper} strokeWidth={2} />
      <SvgCircle cx={9} cy={9} r={2.5} fill={colors.paper} />
    </Svg>
  );
}

function ChatGlyph() {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      <Path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4h0A2.5 2.5 0 0 1 4 13.5z" fill={colors.teal} />
      <SvgCircle cx={8.5} cy={9.5} r={1.3} fill={colors.paper} />
      <SvgCircle cx={12} cy={9.5} r={1.3} fill={colors.paper} />
      <SvgCircle cx={15.5} cy={9.5} r={1.3} fill={colors.paper} />
    </Svg>
  );
}

function CameraGlyph() {
  return (
    <Svg width={30} height={30} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 8.5A2 2 0 0 1 6 6.5h1.6l1.2-2h6.4l1.2 2H18a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"
        fill={colors.paper}
      />
      <SvgCircle cx={12} cy={12.6} r={3.6} fill={colors.sunset} />
      <SvgCircle cx={12} cy={12.6} r={1.6} fill={colors.paper} />
    </Svg>
  );
}

function RoundButton({
  label,
  onPress,
  tone,
  bounce = false,
  children,
}: {
  label: string;
  onPress: () => void;
  tone: 'teal' | 'sand' | 'gold';
  /** Squash on press and bounce back (runs on the UI thread). */
  bounce?: boolean;
  children: React.ReactNode;
}) {
  const bg = tone === 'teal' ? colors.teal : tone === 'gold' ? colors.goldGlow : colors.paper;
  const border = tone === 'teal' ? colors.tealDeep : tone === 'gold' ? colors.gold : colors.sandDeep;
  const scale = useSharedValue(1);
  const bounceStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  if (bounce) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        onPressIn={() => scale.set(withTiming(0.86, { duration: 90 }))}
        onPressOut={() =>
          scale.set(withSequence(withSpring(1.08, { damping: 6, stiffness: 420 }), withSpring(1, { damping: 12, stiffness: 300 })))
        }
        hitSlop={6}>
        <Animated.View style={[styles.round, { backgroundColor: bg, borderColor: border }, bounceStyle]}>{children}</Animated.View>
      </Pressable>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.round, { backgroundColor: bg, borderColor: border }, pressed && styles.pressed]}>
      {children}
    </Pressable>
  );
}

function BarButton({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.barButton, pressed && styles.pressed]}>
      {children}
      <AppText variant="label" color={colors.teal} align="center">
        {label}
      </AppText>
    </Pressable>
  );
}

const shadow = {
  shadowColor: colors.tealDeep,
  shadowOpacity: 0.22,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 3 },
  elevation: 6,
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loading: { alignItems: 'center', justifyContent: 'center', gap: space.lg, padding: space.xl },
  centerPanel: { flex: 1, padding: space.xl, gap: space.lg, justifyContent: 'center' },
  top: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    paddingHorizontal: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.teal,
    borderRadius: radius.pill,
    paddingHorizontal: space.lg,
    height: 44,
    borderWidth: 2,
    borderColor: colors.tealDeep,
    ...shadow,
  },
  testBadge: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: colors.gold,
    borderRadius: radius.pill,
    paddingHorizontal: space.lg,
    paddingVertical: 4,
    borderWidth: 2,
    borderColor: colors.goldDeep,
    borderStyle: 'dashed',
  },
  errorBanner: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    padding: space.md,
    ...shadow,
  },
  side: { position: 'absolute', end: space.lg, alignItems: 'center', gap: 2 },
  simWalk: { marginBottom: space.md },
  sideGap: { height: space.sm },
  sideLabel: {
    backgroundColor: colors.goldGlow,
    borderRadius: radius.pill,
    paddingHorizontal: 6,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.gold,
  },
  notice: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    backgroundColor: colors.goldGlow,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.gold,
    padding: space.md,
  },
  round: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
  pressed: { transform: [{ scale: 0.94 }] },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    backgroundColor: colors.sandLight,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: space.sm,
    paddingHorizontal: space.lg,
    ...shadow,
  },
  barButton: { alignItems: 'center', gap: 2, minWidth: 88, paddingVertical: space.sm },
  bigButton: {
    width: 92,
    height: 92,
    marginTop: -40,
    borderRadius: radius.pill,
    backgroundColor: colors.sunsetDeep,
    paddingBottom: 6,
    ...shadow,
  },
  bigButtonPressed: { paddingBottom: 1, marginTop: -35 },
  bigButtonFace: {
    flex: 1,
    borderRadius: radius.pill,
    backgroundColor: colors.sunset,
    borderWidth: 4,
    borderColor: colors.sandLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
