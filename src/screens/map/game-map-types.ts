// Props shared by every map engine (Google, pixel/MapLibre, and the web Leaflet map).
import type { Ref } from 'react';

import type { Motion } from '@/lib/nav-camera';
import type { Report, Zone } from '@/lib/zones';
import type { LatLng } from '@/utils/geo';

/** The camera stays on the player; these turn it (gliding, or instantly with Reduce Motion). */
export type GameMapHandle = {
  /** Back to the start angle and zoom. */
  resetCamera: () => void;
  /** Glide round (~700 ms) to face this compass bearing. */
  turnTo: (bearing: number) => void;
};

/** How long the camera takes to glide round to a new target. */
export const TURN_MS = 700;

export type GameMapProps = {
  ref?: Ref<GameMapHandle>;
  me: LatLng;
  motion: Motion;
  zones: Zone[];
  reports: Report[];
  selectedId: string | null;
  /** The hotspot the player chose to walk to (drawn brighter / pulsing). */
  targetId: string | null;
  onSelectZone: (z: Zone) => void;
  onSelectReport: (r: Report) => void;
  onPressMap: () => void;
  /** The camera's bearing in degrees (0 = north up) whenever the player turns it. */
  onHeading: (deg: number) => void;
  /** Test mode: the guardian walks slowly in a small circle (pixel map only). */
  simulateWalk?: boolean;
};

/** Full label cards only for hotspots this close (metres from the player to the centre). */
export const LABEL_NEAR_M = 4000;
/** Size of a label card on screen (for keeping cards apart), in points. */
export const LABEL_BOX = { w: 168, h: 46 };
/** Area kept clear around the guardian (points), measured from his feet. */
export const PLAYER_BOX = { w: 80, h: 110 };

type Box = { x: number; y: number; w: number; h: number };
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Which labels to show: nearest first (the target before all), skipping any card that would
 * overlap a card already placed or cover the guardian. `points` are label centres on screen.
 */
export function pickLabels(
  items: { id: string; x: number; y: number; dist: number; target: boolean }[],
  player: { x: number; y: number } | null,
  screen: { w: number; h: number },
): Set<string> {
  const keep = new Set<string>();
  const placed: Box[] = [];
  const guard = player ? { x: player.x - PLAYER_BOX.w / 2, y: player.y - PLAYER_BOX.h, w: PLAYER_BOX.w, h: PLAYER_BOX.h } : null;
  [...items]
    .sort((a, b) => Number(b.target) - Number(a.target) || a.dist - b.dist)
    .forEach((it) => {
      if (it.dist > LABEL_NEAR_M && !it.target) return;
      const box = { x: it.x - LABEL_BOX.w / 2, y: it.y - LABEL_BOX.h / 2, w: LABEL_BOX.w, h: LABEL_BOX.h };
      if (box.x + box.w < 0 || box.y + box.h < 0 || box.x > screen.w || box.y > screen.h) return;
      if (guard && overlaps(box, guard)) return;
      if (placed.some((p) => overlaps(p, box))) return;
      placed.push(box);
      keep.add(it.id);
    });
  return keep;
}
