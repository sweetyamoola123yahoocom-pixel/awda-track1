// The map widget on phones. Picks the engine set in src/config/map-engine.ts.
// The web version lives in game-map.web.tsx (Leaflet); all share the props in game-map-types.ts.
import type { ComponentType } from 'react';

import { ACTIVE_MAP_ENGINE } from '@/config/map-engine';

import type { GameMapProps } from './game-map-types';
import { GoogleGameMap } from './google-map';

export type { GameMapHandle, GameMapProps } from './game-map-types';

// MapLibre's code is only loaded when the pixel engine is really usable: loading it inside
// Expo Go would crash, because Expo Go doesn't contain MapLibre's native part.
const Engine: ComponentType<GameMapProps> =
  ACTIVE_MAP_ENGINE === 'pixel'
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require('./pixel-map') as typeof import('./pixel-map')).PixelGameMap
    : GoogleGameMap;

export function GameMap(props: GameMapProps) {
  return <Engine {...props} />;
}
