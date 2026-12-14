import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import MapView, { Marker, PROVIDER_DEFAULT } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle as SvgCircle, Path } from 'react-native-svg';

import { AppText } from '@/components/app-text';
import { DuneScene } from '@/components/art/dune-scene';
import { GuardianPin, GuardianSprite } from '@/components/art/guardian';
import { SpotGlyph } from '@/components/art/spot-pin';
import { GameButton } from '@/components/game-button';
import { CompassIcon, GearIcon, LocateIcon, PawIcon } from '@/components/icons';
import { desertMapStyle } from '@/components/map-style';
import { Screen } from '@/components/screen';
import { useI18n } from '@/i18n';
import { isWalking, NAV_CAMERA, useNavCamera, type Motion } from '@/lib/nav-camera';
import { useTestMode } from '@/lib/settings';
import { loadReports, loadZones, type Report, type Zone } from '@/lib/zones';
import { colors, radius, space } from '@/theme';
import type { LatLng } from '@/utils/geo';

import { ZoneLayer } from './zone-layer';
import { ZoneSheet, type Selection } from './zone-sheet';

const SPRITE = 60;

export function MapScreen() {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const testMode = useTestMode();
  const mapRef = useRef<MapView>(null);

  const [permission, requestPermission] = Location.useForegroundPermissions();
  const [me, setMe] = useState<LatLng | null>(null);
  const [motion, setMotion] = useState<Motion>({ speed: null, course: null });
  const [mapHeight, setMapHeight] = useState(0);
  const [locFailed, setLocFailed] = useState(false);
  const [locAttempt, setLocAttempt] = useState(0);
  const [zones, setZones] = useState<Zone[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [selection, setSelection] = useState<Selection | null>(null);
  const loadedFor = useRef<LatLng | null>(null);

  // Ask for location once, automatically, the first time.
  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain && permission.status === 'undetermined') {
      requestPermission();
    }
  }, [permission, requestPermission]);

  // Follow the player's position while the map is open.
  useEffect(() => {
    if (!permission?.granted) return;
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
  }, [permission?.granted, locAttempt]);

  const load = useCallback(async (at: LatLng) => {
    loadedFor.current = at;
    setLoadError(false);
    try {
      const [z, r] = await Promise.all([loadZones(at), loadReports()]);
      setZones(z);
      setReports(r);
    } catch {
      loadedFor.current = null;
      setLoadError(true);
    }
  }, []);

  // Load zones once we know where the player is.
  useEffect(() => {
    if (me && !loadedFor.current && !loadError) load(me);
  }, [me, load, loadError]);

  // Coming back from a cleanup or report: refresh reports (and zones, which may have expired).
  const meRef = useRef(me);
  useEffect(() => {
    meRef.current = me;
  }, [me]);
  const focusCount = useRef(0);
  useFocusEffect(
    useCallback(() => {
      focusCount.current += 1;
      if (focusCount.current > 1 && meRef.current) load(meRef.current);
    }, [load]),
  );

  const camera = useNavCamera(mapRef, me, motion);
  const following = camera.mode === 'follow';
  const padTop = following ? Math.round(mapHeight * NAV_CAMERA.playerFromTop) : 0;
  const playerY = padTop + (mapHeight - padTop) / 2; // screen point the camera centres on

  const personal = useMemo(() => zones.filter((z) => !z.is_special), [zones]);
  const selectedId =
    selection?.kind === 'zone' ? selection.zone.id : selection?.kind === 'report' ? selection.report.id : null;

  function selectZone(z: Zone) {
    Haptics.selectionAsync().catch(() => {});
    setSelection({ kind: 'zone', zone: z });
    camera.free();
    const span = (z.radius_m * 3) / 111_320;
    mapRef.current?.animateCamera({ heading: 0, pitch: 0 }, { duration: 200 });
    setTimeout(
      () =>
        mapRef.current?.animateToRegion(
          { latitude: z.lat - span * 0.2, longitude: z.lng, latitudeDelta: span, longitudeDelta: span },
          450,
        ),
      220,
    );
  }

  function selectReport(r: Report) {
    Haptics.selectionAsync().catch(() => {});
    setSelection({ kind: 'report', report: r });
  }

  function recenter() {
    setSelection(null);
    camera.follow();
  }

  function toggleFullMap() {
    const pts = zones.map((z) => ({ latitude: z.lat, longitude: z.lng }));
    if (me) pts.push(me);
    setSelection(null);
    camera.toggleOverview(pts);
  }

  function startClean(zoneId: string | null) {
    setSelection(null);
    router.push(zoneId ? { pathname: '/clean', params: { zoneId } } : '/clean');
  }

  // ── Location not allowed ──
  if (permission && !permission.granted && permission.status !== 'undetermined') {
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
      </Screen>
    );
  }

  return (
    <Screen>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        provider={PROVIDER_DEFAULT}
        initialCamera={{
          center: me,
          heading: 0,
          pitch: NAV_CAMERA.pitch,
          zoom: NAV_CAMERA.zoom,
          altitude: NAV_CAMERA.altitude,
        }}
        mapPadding={{ top: padTop, bottom: 0, left: 0, right: 0 }}
        onLayout={(e) => setMapHeight(e.nativeEvent.layout.height)}
        onPanDrag={camera.release}
        customMapStyle={Platform.OS === 'android' ? desertMapStyle : undefined}
        mapType={Platform.OS === 'ios' ? 'mutedStandard' : 'standard'}
        userInterfaceStyle="light"
        showsUserLocation={false}
        showsMyLocationButton={false}
        pitchEnabled
        rotateEnabled
        showsPointsOfInterests={false}
        showsBuildings
        showsTraffic={false}
        showsIndoors={false}
        toolbarEnabled={false}
        showsCompass={false}
        onPress={() => setSelection(null)}>
        <ZoneLayer
          zones={zones}
          reports={reports}
          selectedId={selectedId}
          onSelectZone={selectZone}
          onSelectReport={selectReport}
        />
        {!following && <PlayerMarker at={me} />}
      </MapView>

      {/* Follow mode: the guardian stands still on screen while the map moves under him. */}
      {following && mapHeight > 0 && (
        <View pointerEvents="none" style={[styles.player, { top: playerY - SPRITE * 1.5 }]}>
          <GuardianSprite size={SPRITE} walking={isWalking(motion)} />
        </View>
      )}

      {/* Top: zones this week + settings */}
      <View style={[styles.top, { paddingTop: insets.top + space.sm }]} pointerEvents="box-none">
        <View style={styles.statusChip}>
          <ZoneDot />
          <AppText variant="label" color={colors.paper}>
            {t('zonesThisWeek', { count: personal.length })}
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

      {testMode && (
        <View style={[styles.testBadge, { top: insets.top + 64 }]} pointerEvents="none">
          <AppText variant="label" color={colors.ink} align="center">
            {t('testModeOn')}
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

      {/* Side: all zones + my location */}
      {!selection && (
        <View style={[styles.side, { bottom: insets.bottom + 132 }]} pointerEvents="box-none">
          <RoundButton
            label={camera.mode === 'overview' ? t('backToFollow') : t('fullMap')}
            onPress={toggleFullMap}
            tone={camera.mode === 'overview' ? 'teal' : 'gold'}>
            <CompassIcon color={camera.mode === 'overview' ? colors.paper : colors.goldDeep} />
          </RoundButton>
          {!following && (
            <RoundButton label={t('recenter')} onPress={recenter} tone="sand">
              <LocateIcon color={colors.teal} />
            </RoundButton>
          )}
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

      {selection && (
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

/** The guardian as a normal map marker (free and full-map modes). */
function PlayerMarker({ at }: { at: LatLng }) {
  const [frozen, setFrozen] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setFrozen(true), 800);
    return () => clearTimeout(id);
  }, []);
  return (
    <Marker coordinate={at} anchor={{ x: 0.5, y: 0.92 }} tracksViewChanges={!frozen} zIndex={50}>
      <GuardianPin size={40} />
    </Marker>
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
  children,
}: {
  label: string;
  onPress: () => void;
  tone: 'teal' | 'sand' | 'gold';
  children: React.ReactNode;
}) {
  const bg = tone === 'teal' ? colors.teal : tone === 'gold' ? colors.goldGlow : colors.paper;
  const border = tone === 'teal' ? colors.tealDeep : tone === 'gold' ? colors.gold : colors.sandDeep;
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
  side: { position: 'absolute', end: space.lg, gap: space.md },
  player: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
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
