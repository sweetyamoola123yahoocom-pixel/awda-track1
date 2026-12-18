// The 'pixel' map engine (MapLibre + free OpenFreeMap tiles).
// PHASE 1 PLACEHOLDER: a plain street map that only proves MapLibre runs in the development
// build. The pixel-art style, zones and litter pins arrive in Phase 2.
// Never import this file directly: game-map.tsx loads it only when MapLibre is available.
import { Camera, Map, Marker, type CameraRef } from '@maplibre/maplibre-react-native';
import { useEffect, useImperativeHandle, useRef } from 'react';
import { StyleSheet } from 'react-native';

import { GuardianPin } from '@/components/art/guardian';
import { NAV_CAMERA } from '@/lib/nav-camera';

import type { GameMapProps } from './game-map-types';

const OPENFREEMAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

export function PixelGameMap({ ref, me, onPressMap, onModeChange }: GameMapProps) {
  const cameraRef = useRef<CameraRef>(null);
  const center: [number, number] = [me.longitude, me.latitude];

  useEffect(() => onModeChange('follow'), [onModeChange]);

  // Keep following the player.
  useEffect(() => {
    cameraRef.current?.easeTo({ center: [me.longitude, me.latitude], duration: 600 });
  }, [me.latitude, me.longitude]);

  useImperativeHandle(
    ref,
    () => ({
      focusZone(z) {
        cameraRef.current?.easeTo({ center: [z.lng, z.lat], zoom: 15, duration: 450 });
      },
      recenter() {
        cameraRef.current?.easeTo({ center: [me.longitude, me.latitude], zoom: NAV_CAMERA.zoom, duration: 450 });
      },
      toggleOverview() {
        cameraRef.current?.zoomTo(12, { duration: 450 });
      },
    }),
    [me.latitude, me.longitude],
  );

  return (
    <Map style={StyleSheet.absoluteFill} mapStyle={OPENFREEMAP_STYLE} compass={false} onPress={onPressMap}>
      <Camera
        ref={cameraRef}
        initialViewState={{ center, zoom: NAV_CAMERA.zoom, pitch: NAV_CAMERA.pitch }}
      />
      <Marker id="player" lngLat={center} anchor="bottom">
        <GuardianPin size={40} />
      </Marker>
    </Map>
  );
}
