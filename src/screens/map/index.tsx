import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import MapView, { PROVIDER_DEFAULT } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { DuneScene } from '@/components/art/dune-scene';
import { SpotGlyph } from '@/components/art/spot-pin';
import { GameButton } from '@/components/game-button';
import { CompassIcon, GearIcon, LocateIcon, PawIcon, StarIcon } from '@/components/icons';
import { desertMapStyle } from '@/components/map-style';
import { Screen } from '@/components/screen';
import { useI18n } from '@/i18n';
import { useTestMode } from '@/lib/settings';
import { loadSpotsNear, type Spot } from '@/lib/spots';
import { colors, radius, space } from '@/theme';
import { distanceMeters, type LatLng } from '@/utils/geo';

import { SpotMarker } from './spot-marker';
import { SpotSheet } from './spot-sheet';

const REFETCH_AFTER_M = 800;
const CLOSE_ZOOM = { latitudeDelta: 0.012, longitudeDelta: 0.012 };

export function MapScreen() {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const testMode = useTestMode();
  const mapRef = useRef<MapView>(null);

  const [permission, requestPermission] = Location.useForegroundPermissions();
  const [me, setMe] = useState<LatLng | null>(null);
  const [locFailed, setLocFailed] = useState(false);
  const [locAttempt, setLocAttempt] = useState(0);
  const [spots, setSpots] = useState<Spot[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const lastFetchAt = useRef<LatLng | null>(null);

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

    (async () => {
      try {
      const last = await Location.getLastKnownPositionAsync().catch(() => null);
      if (last && !cancelled) setMe(toLatLng(last));
      const now = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null);
      if (now && !cancelled) setMe(toLatLng(now));
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, distanceInterval: 15 },
        (l) => setMe(toLatLng(l)),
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

  const fetchSpots = useCallback(async (at: LatLng) => {
    lastFetchAt.current = at;
    setLoadError(false);
    try {
      setSpots(await loadSpotsNear(at.latitude, at.longitude));
    } catch {
      lastFetchAt.current = null;
      setLoadError(true);
    }
  }, []);

  // Load spots on first fix, and again after walking a fair distance.
  useEffect(() => {
    if (!me) return;
    const last = lastFetchAt.current;
    if (!last || distanceMeters(last, me) > REFETCH_AFTER_M) fetchSpots(me);
  }, [me, fetchSpots]);

  // Coming back from a cleanup: refresh, so cleaned spots disappear and new ones appear.
  const meRef = useRef(me);
  useEffect(() => {
    meRef.current = me;
  }, [me]);
  const focusCount = useRef(0);
  useFocusEffect(
    useCallback(() => {
      focusCount.current += 1;
      if (focusCount.current > 1 && meRef.current) fetchSpots(meRef.current);
    }, [fetchSpots]),
  );

  const active = useMemo(() => spots.filter((s) => s.status === 'active'), [spots]);
  const nearby = useMemo(() => active.filter((s) => !s.is_bonus), [active]);
  const selected = active.find((s) => s.id === selectedId) ?? null;
  const distanceTo = (s: Spot) => (me ? distanceMeters(me, { latitude: s.lat, longitude: s.lng }) : null);

  function select(s: Spot) {
    Haptics.selectionAsync().catch(() => {});
    setSelectedId(s.id);
    mapRef.current?.animateToRegion({ latitude: s.lat - 0.0015, longitude: s.lng, ...CLOSE_ZOOM }, 450);
  }

  function goNearest() {
    if (!me || nearby.length === 0) return;
    const best = nearby.reduce((a, b) => ((distanceTo(a) ?? Infinity) <= (distanceTo(b) ?? Infinity) ? a : b));
    select(best);
  }

  function goMe() {
    if (!me) return;
    setSelectedId(null);
    mapRef.current?.animateToRegion({ ...me, ...CLOSE_ZOOM }, 450);
  }

  function goBonus() {
    const bonus = active.filter((s) => s.is_bonus);
    if (bonus.length === 0) return;
    setSelectedId(null);
    mapRef.current?.fitToCoordinates(
      bonus.map((s) => ({ latitude: s.lat, longitude: s.lng })),
      { edgePadding: { top: 160, bottom: 200, left: 60, right: 60 }, animated: true },
    );
  }

  const comingSoon = (title: string) => Alert.alert(title, t('comingSoon'));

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
        initialRegion={{ ...me, ...CLOSE_ZOOM }}
        customMapStyle={Platform.OS === 'android' ? desertMapStyle : undefined}
        mapType={Platform.OS === 'ios' ? 'mutedStandard' : 'standard'}
        userInterfaceStyle="light"
        showsUserLocation
        showsMyLocationButton={false}
        showsPointsOfInterests={false}
        toolbarEnabled={false}
        showsCompass={false}
        onPress={() => setSelectedId(null)}>
        {active.map((s) => (
          <SpotMarker key={s.id} spot={s} selected={s.id === selectedId} onPress={() => select(s)} />
        ))}
      </MapView>

      {/* Top: player status + settings */}
      <View style={[styles.top, { paddingTop: insets.top + space.sm }]} pointerEvents="box-none">
        <View style={styles.statusChip}>
          <SpotGlyph type="camp" color={colors.sunset} size={20} />
          <AppText variant="label" color={colors.paper}>
            {t('spotsCount', { count: nearby.length })}
          </AppText>
        </View>
        <View style={styles.flex} />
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
            {t('spotsLoadFailed')}
          </AppText>
          <GameButton label={t('tryAgain')} size="md" tone="sand" onPress={() => fetchSpots(me)} />
        </View>
      )}

      {/* Side: my location + jump to Al Dhafra bonus spots */}
      {!selected && (
        <View style={[styles.side, { bottom: insets.bottom + 132 }]} pointerEvents="box-none">
          <RoundButton label={t('bonusSpots')} onPress={goBonus} tone="gold">
            <StarIcon color={colors.goldDeep} />
          </RoundButton>
          <RoundButton label={t('myLocation')} onPress={goMe} tone="sand">
            <LocateIcon color={colors.teal} />
          </RoundButton>
        </View>
      )}

      {/* Bottom bar */}
      {!selected && (
        <View style={[styles.bar, { paddingBottom: insets.bottom + space.sm }]}>
          <BarButton label={t('collection')} onPress={() => comingSoon(t('collection'))}>
            <PawIcon color={colors.teal} />
          </BarButton>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('nearest')}
            onPress={goNearest}
            style={({ pressed }) => [styles.bigButton, pressed && styles.bigButtonPressed]}>
            <View style={styles.bigButtonFace}>
              <CompassIcon size={30} color={colors.paper} />
              <AppText variant="label" color={colors.paper} align="center">
                {t('nearest')}
              </AppText>
            </View>
          </Pressable>
          <BarButton label={t('report')} onPress={() => comingSoon(t('report'))}>
            <SpotGlyph type="reported" color={colors.teal} size={24} />
          </BarButton>
        </View>
      )}

      {selected && (
        <SpotSheet
          spot={selected}
          distance={distanceTo(selected)}
          testMode={testMode}
          onClose={() => setSelectedId(null)}
          onClean={() => {
            const id = selected.id;
            setSelectedId(null);
            router.push({ pathname: '/clean/[spotId]', params: { spotId: id } });
          }}
        />
      )}
    </Screen>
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
    width: 84,
    height: 84,
    marginTop: -36,
    borderRadius: radius.pill,
    backgroundColor: colors.sunsetDeep,
    paddingBottom: 6,
    ...shadow,
  },
  bigButtonPressed: { paddingBottom: 1, marginTop: -31 },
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
