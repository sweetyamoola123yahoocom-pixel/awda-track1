// Which map the phone app draws.
//
//   'google' – the original react-native-maps map (Google Maps on Android, Apple Maps on iPhone).
//   'pixel'  – the pixel-art game map (MapLibre GL JS inside a WebView, see pixel-map.tsx).
//
// Change MAP_ENGINE below and save to switch. If the pixel map ever looks wrong or breaks,
// set it back to 'google' and everything returns to how it was.
import { Platform, TurboModuleRegistry } from 'react-native';

export type MapEngine = 'pixel' | 'google';

export const MAP_ENGINE = 'pixel' as MapEngine;

// The pixel map runs in a WebView. Expo Go includes WebView; an older development build
// may not, so we check for its native code and fall back to 'google' if it's missing.
// (The web version of the app always uses its own Leaflet map.)
export const PIXEL_MAP_AVAILABLE =
  Platform.OS !== 'web' && TurboModuleRegistry.get('RNCWebViewModule') != null;

/** The engine actually in use on this device right now. */
export const ACTIVE_MAP_ENGINE: MapEngine = MAP_ENGINE === 'pixel' && PIXEL_MAP_AVAILABLE ? 'pixel' : 'google';
