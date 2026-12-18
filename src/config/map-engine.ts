// Which map the phone app draws.
//
//   'google' – the original react-native-maps map (Google Maps on Android, Apple Maps on iPhone).
//   'pixel'  – the MapLibre pixel-art game map.
//
// Change MAP_ENGINE below and save to switch. If the pixel map ever looks wrong or breaks,
// set it back to 'google' and everything returns to how it was.
import { Platform, TurboModuleRegistry } from 'react-native';

export type MapEngine = 'pixel' | 'google';

export const MAP_ENGINE = 'google' as MapEngine;

// MapLibre needs its own native code, which Expo Go (and the web version) don't have.
// We check for that code directly, so Expo Go automatically falls back to 'google'.
export const MAPLIBRE_AVAILABLE =
  Platform.OS !== 'web' && TurboModuleRegistry.get('MLRNMapViewModule') != null;

/** The engine actually in use on this device right now. */
export const ACTIVE_MAP_ENGINE: MapEngine = MAP_ENGINE === 'pixel' && MAPLIBRE_AVAILABLE ? 'pixel' : 'google';
