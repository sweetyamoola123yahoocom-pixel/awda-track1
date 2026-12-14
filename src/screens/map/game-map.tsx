// The map widget on phones: react-native-maps + navigation camera + guardian sprite.
// The web version lives in game-map.web.tsx (Leaflet); both share these props.
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import MapView, { Marker, PROVIDER_DEFAULT } from 'react-native-maps';

import { GuardianPin, GuardianSprite } from '@/components/art/guardian';
import { desertMapStyle } from '@/components/map-style';
import { isWalking, NAV_CAMERA, useNavCamera, type CameraMode, type Motion } from '@/lib/nav-camera';
import type { Report, Zone } from '@/lib/zones';
import type { LatLng } from '@/utils/geo';

import { ZoneLayer } from './zone-layer';

export type GameMapHandle = {
  focusZone: (z: Zone) => void;
  recenter: () => void;
  toggleOverview: (points: LatLng[]) => void;
};

export type GameMapProps = {
  ref?: Ref<GameMapHandle>;
  me: LatLng;
  motion: Motion;
  zones: Zone[];
  reports: Report[];
  selectedId: string | null;
  onSelectZone: (z: Zone) => void;
  onSelectReport: (r: Report) => void;
  onPressMap: () => void;
  onModeChange: (mode: CameraMode) => void;
};

const SPRITE = 60;

export function GameMap({
  ref,
  me,
  motion,
  zones,
  reports,
  selectedId,
  onSelectZone,
  onSelectReport,
  onPressMap,
  onModeChange,
}: GameMapProps) {
  const mapRef = useRef<MapView>(null);
  const [mapHeight, setMapHeight] = useState(0);
  const camera = useNavCamera(mapRef, me, motion);
  const following = camera.mode === 'follow';
  const padTop = following ? Math.round(mapHeight * NAV_CAMERA.playerFromTop) : 0;
  const playerY = padTop + (mapHeight - padTop) / 2; // screen point the camera centres on

  useEffect(() => onModeChange(camera.mode), [camera.mode, onModeChange]);

  useImperativeHandle(
    ref,
    () => ({
      focusZone(z) {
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
      },
      recenter: camera.follow,
      toggleOverview: camera.toggleOverview,
    }),
    [camera],
  );

  return (
    <>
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
        onPress={onPressMap}>
        <ZoneLayer
          zones={zones}
          reports={reports}
          selectedId={selectedId}
          onSelectZone={onSelectZone}
          onSelectReport={onSelectReport}
        />
        {!following && <PlayerMarker at={me} />}
      </MapView>

      {/* Follow mode: the guardian stands still on screen while the map moves under him. */}
      {following && mapHeight > 0 && (
        <View pointerEvents="none" style={[styles.player, { top: playerY - SPRITE * 1.5 }]}>
          <GuardianSprite size={SPRITE} walking={isWalking(motion)} />
        </View>
      )}
    </>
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

const styles = StyleSheet.create({
  player: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
});
