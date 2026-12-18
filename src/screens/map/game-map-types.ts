// Props shared by every map engine (Google, pixel/MapLibre, and the web Leaflet map).
import type { Ref } from 'react';

import type { CameraMode, Motion } from '@/lib/nav-camera';
import type { Report, Zone } from '@/lib/zones';
import type { LatLng } from '@/utils/geo';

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
