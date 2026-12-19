// The game camera (like Pokémon Go): always centred on the guardian, tilted, close up.
// The player turns it by dragging one finger around the guardian and can pinch-zoom a little.
// The phone's compass does NOT turn it. All camera numbers live here; every map engine uses them.
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

import { distanceMeters, type LatLng } from '@/utils/geo';

export type Motion = { speed: number | null; course: number | null };

export const NAV_CAMERA = {
  pitch: 55, // degrees of tilt (fixed)
  zoom: 17.2, // Google zoom at the start (about half the distance of before)
  altitude: 550, // Apple Maps (iPhone) uses altitude in metres instead of zoom
  zoomRange: 0.5, // pinch: at most this much closer or further than the start
  bearing: 0, // start / reset: north up
  updateMs: 250, // how often the camera follows the player's position
  walkingSpeed: 0.8, // m/s — above this the guardian faces his walking direction
  playerFromTop: 0.4, // map padding: the player sits in the lower-middle of the screen
  degPerPoint: 0.35, // rotating by dragging close to the guardian (points → degrees)
};

/** What the camera needs from a map: react-native-maps' MapView has it, the pixel map imitates it. */
export type CameraTarget = {
  animateCamera(
    camera: { center?: LatLng; heading?: number; pitch?: number; zoom?: number; altitude?: number },
    opts?: { duration?: number },
  ): void;
};

/** Shortest signed difference between two angles, in degrees (-180..180). */
export function angleDiff(a: number, b: number) {
  return ((a - b + 540) % 360) - 180;
}

export function isWalking(m: Motion) {
  return (m.speed ?? 0) > NAV_CAMERA.walkingSpeed;
}

export const clampZoom = (offset: number) => Math.max(-NAV_CAMERA.zoomRange, Math.min(NAV_CAMERA.zoomRange, offset));

/**
 * How much a one-finger drag turns the camera: the change of the finger's angle around the
 * guardian (so circling him feels like turning the world), or a sideways drag when the finger
 * is right next to him. Returns degrees to add to the camera's bearing.
 */
export function orbitDelta(
  prev: { x: number; y: number },
  now: { x: number; y: number },
  center: { x: number; y: number },
): number {
  const r = Math.hypot(now.x - center.x, now.y - center.y);
  if (r < 60) return -(now.x - prev.x) * NAV_CAMERA.degPerPoint;
  const a0 = Math.atan2(prev.y - center.y, prev.x - center.x);
  const a1 = Math.atan2(now.y - center.y, now.x - center.x);
  return -angleDiff((a1 * 180) / Math.PI, (a0 * 180) / Math.PI);
}

/**
 * Which way the guardian faces on screen (degrees, 0 = away from the camera), or null when we
 * don't know yet. Keeps the last walking direction while standing still.
 */
export function useFacing(motion: Motion, bearing: number): number | null {
  const [course, setCourse] = useState<number | null>(null);
  const live = isWalking(motion) && motion.course != null && motion.course >= 0 ? motion.course : null;
  if (live != null && live !== course) setCourse(live); // remember the last walking direction
  const c = live ?? course;
  return c == null ? null : (c - bearing + 360) % 360;
}

/**
 * Drives a map that accepts animated camera moves (the Google/Apple map): follows the player,
 * with bearing and zoom from the player's own gestures. `onHeading` hears the bearing.
 */
export function useOrbitCamera(mapRef: RefObject<CameraTarget | null>, me: LatLng | null, onHeading?: (deg: number) => void) {
  const meRef = useRef(me);
  const onHeadingRef = useRef(onHeading);
  const bearing = useRef<number>(NAV_CAMERA.bearing);
  const zoomOffset = useRef(0);
  const gesturing = useRef(false);
  const busyUntil = useRef(0); // a timed camera move is playing until then
  const last = useRef<{ center: LatLng; bearing: number; zoom: number } | null>(null);

  useEffect(() => {
    meRef.current = me;
    onHeadingRef.current = onHeading;
  }, [me, onHeading]);

  const apply = useCallback(
    (duration: number, force = false) => {
      const map = mapRef.current;
      const at = meRef.current;
      if (!map || !at) return;
      const b = bearing.current, z = zoomOffset.current;
      const prev = last.current;
      if (!force && prev && prev.bearing === b && prev.zoom === z && distanceMeters(prev.center, at) < 0.5) return;
      last.current = { center: at, bearing: b, zoom: z };
      map.animateCamera(
        {
          center: at,
          heading: b,
          pitch: NAV_CAMERA.pitch,
          zoom: NAV_CAMERA.zoom + z,
          altitude: NAV_CAMERA.altitude * 2 ** -z,
        },
        { duration },
      );
    },
    [mapRef],
  );

  // Follow the player a few times a second (not while a finger is turning the camera).
  useEffect(() => {
    last.current = null;
    apply(600);
    const id = setInterval(
      () => !gesturing.current && Date.now() > busyUntil.current && apply(NAV_CAMERA.updateMs + 80),
      NAV_CAMERA.updateMs,
    );
    return () => clearInterval(id);
  }, [apply]);

  const report = () => onHeadingRef.current?.(bearing.current);

  return {
    /** A finger is on the map (stop the follow animation so it doesn't fight the finger). */
    setGesturing(on: boolean) {
      gesturing.current = on;
    },
    rotateBy(deg: number) {
      bearing.current = (bearing.current + deg + 360) % 360;
      apply(0, true);
      report();
    },
    zoomBy(dz: number) {
      zoomOffset.current = clampZoom(zoomOffset.current + dz);
      apply(0, true);
    },
    reset() {
      bearing.current = NAV_CAMERA.bearing;
      zoomOffset.current = 0;
      busyUntil.current = Date.now() + 500;
      apply(500, true);
      report();
    },
    /** Glide round to face a compass bearing over `ms` (0 = jump). */
    turnTo(deg: number, ms: number) {
      bearing.current = ((deg % 360) + 360) % 360;
      busyUntil.current = Date.now() + ms;
      apply(ms, true);
      report();
    },
  };
}
