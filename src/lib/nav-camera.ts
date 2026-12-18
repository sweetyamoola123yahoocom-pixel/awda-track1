// Navigation-style map camera (like driving mode): follows the player, tilted, heading-up.
// All camera logic lives here so phase 2 (Mapbox + 3D character) can reuse or replace it.
import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

import { distanceMeters, type LatLng } from '@/utils/geo';

export type CameraMode = 'follow' | 'free' | 'overview';
export type Motion = { speed: number | null; course: number | null };

export const NAV_CAMERA = {
  pitch: 60, // degrees of tilt in follow mode
  zoom: 17.6, // Google Maps (Android): ~250–350 m visible ahead
  altitude: 380, // Apple Maps (iPhone) uses altitude in metres instead of zoom
  updateMs: 250, // how often the camera is nudged
  smoothing: 0.22, // 0..1 — how fast the map turns towards the new heading
  minTurnDeg: 1.5, // ignore smaller heading changes (no jitter)
  walkingSpeed: 0.8, // m/s — above this, use the GPS course instead of the compass
  playerFromTop: 0.4, // map padding: the player sits in the lower-middle of the screen
};

/** What the camera needs from a map: react-native-maps' MapView has these, and the pixel map imitates them. */
export type CameraTarget = {
  animateCamera(
    camera: { center?: LatLng; heading?: number; pitch?: number; zoom?: number; altitude?: number },
    opts?: { duration?: number },
  ): void;
  fitToCoordinates(
    points: LatLng[],
    opts?: { edgePadding?: { top: number; bottom: number; left: number; right: number }; animated?: boolean },
  ): void;
};

/** Shortest signed difference between two angles, in degrees (-180..180). */
export function angleDiff(a: number, b: number) {
  return ((a - b + 540) % 360) - 180;
}

/** Move `from` a fraction of the way towards `to`, taking the short way round. */
export function smoothAngle(from: number, to: number, k: number) {
  return (from + angleDiff(to, from) * k + 360) % 360;
}

export function isWalking(m: Motion) {
  return (m.speed ?? 0) > NAV_CAMERA.walkingSpeed;
}

/**
 * Drives `mapRef` while in follow mode. Returns the current mode and the actions for the
 * Re-center / Full map buttons and for "the player dragged the map".
 */
export function useNavCamera(mapRef: RefObject<CameraTarget | null>, me: LatLng | null, motion: Motion) {
  const [mode, setMode] = useState<CameraMode>('follow');
  const meRef = useRef(me);
  const motionRef = useRef(motion);
  const compass = useRef<number | null>(null);
  const heading = useRef<number | null>(null);
  const last = useRef<{ center: LatLng; heading: number } | null>(null);

  useEffect(() => {
    meRef.current = me;
    motionRef.current = motion;
  }, [me, motion]);

  // Compass heading (used while standing still).
  useEffect(() => {
    let sub: Location.LocationSubscription | undefined;
    let cancelled = false;
    Location.watchHeadingAsync((h) => {
      const v = h.trueHeading >= 0 ? h.trueHeading : h.magHeading;
      if (Number.isFinite(v) && v >= 0) compass.current = v;
    })
      .then((s) => (cancelled ? s.remove() : (sub = s)))
      .catch(() => {});
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, []);

  const tick = useCallback(
    (duration: number) => {
      const map = mapRef.current;
      const at = meRef.current;
      if (!map || !at) return;
      const m = motionRef.current;
      const course = m.course != null && m.course >= 0 ? m.course : null;
      const target = isWalking(m) && course != null ? course : (compass.current ?? heading.current ?? 0);
      const h = heading.current == null ? target : smoothAngle(heading.current, target, NAV_CAMERA.smoothing);
      heading.current = h;

      const prev = last.current;
      if (prev && Math.abs(angleDiff(h, prev.heading)) < NAV_CAMERA.minTurnDeg && distanceMeters(prev.center, at) < 0.8) {
        return;
      }
      last.current = { center: at, heading: h };
      map.animateCamera(
        { center: at, heading: h, pitch: NAV_CAMERA.pitch, zoom: NAV_CAMERA.zoom, altitude: NAV_CAMERA.altitude },
        { duration },
      );
    },
    [mapRef],
  );

  // While following: nudge the camera a few times a second.
  useEffect(() => {
    if (mode !== 'follow') return;
    last.current = null;
    tick(600); // first move: glide into position
    const id = setInterval(() => tick(NAV_CAMERA.updateMs + 80), NAV_CAMERA.updateMs);
    return () => clearInterval(id);
  }, [mode, tick]);

  const follow = useCallback(() => setMode('follow'), []);
  const release = useCallback(() => setMode((m) => (m === 'follow' ? 'free' : m)), []);
  const free = useCallback(() => setMode('free'), []);

  /** Flat, north-up view that fits all the given points; calling again goes back to follow. */
  const toggleOverview = useCallback(
    (points: LatLng[]) => {
      if (mode === 'overview') return setMode('follow');
      setMode('overview');
      const map = mapRef.current;
      if (!map || points.length === 0) return;
      map.animateCamera({ heading: 0, pitch: 0 }, { duration: 250 });
      setTimeout(
        () =>
          map.fitToCoordinates(points, {
            edgePadding: { top: 160, bottom: 240, left: 60, right: 60 },
            animated: true,
          }),
        280,
      );
    },
    [mode, mapRef],
  );

  return { mode, follow, release, free, toggleOverview };
}
