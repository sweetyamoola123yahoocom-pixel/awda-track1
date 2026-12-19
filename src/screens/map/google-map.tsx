// The 'google' map engine on phones: react-native-maps + locked navigation camera + guardian sprite.
// game-map.tsx chooses between this and the pixel map; the web version is game-map.web.tsx.
import { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
} from 'react-native-gesture-handler';
import MapView, { PROVIDER_DEFAULT } from 'react-native-maps';
import { useReducedMotion } from 'react-native-reanimated';

import { GuardianSprite } from '@/components/art/guardian';
import { desertMapStyle } from '@/components/map-style';
import { isWalking, NAV_CAMERA, orbitDelta, useFacing, useOrbitCamera } from '@/lib/nav-camera';
import { hotspotDistance } from '@/lib/zones';

import { LABEL_NEAR_M, pickLabels, TURN_MS, type GameMapProps } from './game-map-types';
import { ZoneLayer } from './zone-layer';

const SPRITE = 60;

export function GoogleGameMap({
  ref,
  me,
  motion,
  zones,
  reports,
  selectedId,
  targetId,
  onSelectZone,
  onSelectReport,
  onPressMap,
  onHeading,
}: GameMapProps) {
  const mapRef = useRef<MapView>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [bearing, setBearing] = useState<number>(NAV_CAMERA.bearing);
  const heading = useCallback(
    (deg: number) => {
      setBearing(deg);
      onHeading(deg);
    },
    [onHeading],
  );
  const camera = useOrbitCamera(mapRef, me, heading);
  const facing = useFacing(motion, bearing);
  const padTop = Math.round(size.h * NAV_CAMERA.playerFromTop);
  const playerY = padTop + (size.h - padTop) / 2; // screen point the camera centres on
  const reduceMotion = useReducedMotion();
  useImperativeHandle(
    ref,
    () => ({ resetCamera: camera.reset, turnTo: (deg: number) => camera.turnTo(deg, reduceMotion ? 0 : TURN_MS) }),
    [camera, reduceMotion],
  );

  // One finger turns the camera around the guardian; two fingers zoom a little. The map itself
  // never pans, so the guardian always stays in the middle.
  const finger = useRef({ x: 0, y: 0 });
  const centre = useRef({ x: 0, y: 0 });
  useEffect(() => {
    centre.current = { x: size.w / 2, y: playerY };
  }, [size.w, playerY]);
  const pan = usePanGesture({
    minDistance: 8,
    maxPointers: 1,
    runOnJS: true,
    onBegin: (e) => {
      finger.current = { x: e.x, y: e.y };
      camera.setGesturing(true);
    },
    onUpdate: (e) => {
      const now = { x: e.x, y: e.y };
      camera.rotateBy(orbitDelta(finger.current, now, centre.current));
      finger.current = now;
    },
    onFinalize: () => camera.setGesturing(false),
  });
  const pinch = usePinchGesture({
    runOnJS: true,
    onBegin: () => camera.setGesturing(true),
    onUpdate: (e) => {
      if (e.scaleChange > 0) camera.zoomBy(Math.log2(e.scaleChange));
    },
    onFinalize: () => camera.setGesturing(false),
  });
  const gestures = useSimultaneousGestures(pan, pinch);

  // Which hotspot labels fit on screen without overlapping each other or the guardian.
  const [labelIds, setLabelIds] = useState<Set<string>>(new Set());
  const latest = useRef({ zones, me, targetId, size, playerY });
  useEffect(() => {
    latest.current = { zones, me, targetId, size, playerY };
  }, [zones, me, targetId, size, playerY]);
  useEffect(() => {
    let alive = true;
    const update = async () => {
      const { zones: zs, me: at, targetId: tid, size: s, playerY: py } = latest.current;
      const map = mapRef.current;
      if (!map || s.w === 0) return;
      const near = zs.filter((z) => z.id === tid || hotspotDistance(at, z) <= LABEL_NEAR_M);
      const items = await Promise.all(
        near.map(async (z) => {
          const p = await map.pointForCoordinate({ latitude: z.lat, longitude: z.lng }).catch(() => null);
          return p
            ? {
                id: z.id,
                x: p.x,
                y: p.y,
                dist: hotspotDistance(at, z),
                target: z.id === tid,
              }
            : null;
        }),
      );
      const keep = pickLabels(
        items.filter((i) => i != null),
        { x: s.w / 2, y: py },
        s,
      );
      if (alive) setLabelIds((prev) => (sameSet(prev, keep) ? prev : keep));
    };
    update();
    const id = setInterval(update, 700);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  return (
    <GestureHandlerRootView style={StyleSheet.absoluteFill}>
      <GestureDetector gesture={gestures}>
        <View style={StyleSheet.absoluteFill} collapsable={false}>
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
            onLayout={(e) =>
              setSize({
                w: e.nativeEvent.layout.width,
                h: e.nativeEvent.layout.height,
              })
            }
            customMapStyle={Platform.OS === 'android' ? desertMapStyle : undefined}
            mapType={Platform.OS === 'ios' ? 'mutedStandard' : 'standard'}
            userInterfaceStyle="light"
            showsUserLocation={false}
            showsMyLocationButton={false}
            // Locked camera: no dragging, zooming, rotating or tilting by hand.
            scrollEnabled={false}
            zoomEnabled={false}
            zoomTapEnabled={false}
            rotateEnabled={false}
            pitchEnabled={false}
            showsPointsOfInterests={false}
            showsBuildings
            showsTraffic={false}
            showsIndoors={false}
            toolbarEnabled={false}
            showsCompass={false}
            onPress={onPressMap}
          >
            <ZoneLayer
              zones={zones}
              reports={reports}
              selectedId={selectedId}
              targetId={targetId}
              labelIds={labelIds}
              onSelectZone={onSelectZone}
              onSelectReport={onSelectReport}
            />
          </MapView>
        </View>
      </GestureDetector>

      {/* The guardian stands still on screen while the map moves under him. */}
      {size.h > 0 && (
        <View pointerEvents="none" style={[styles.player, { top: playerY - SPRITE * 1.5 }]}>
          <GuardianSprite size={SPRITE} walking={isWalking(motion)} dir={facing} />
        </View>
      )}
    </GestureHandlerRootView>
  );
}

function sameSet(a: Set<string>, b: Set<string>) {
  return a.size === b.size && [...a].every((x) => b.has(x));
}

const styles = StyleSheet.create({
  player: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
});
