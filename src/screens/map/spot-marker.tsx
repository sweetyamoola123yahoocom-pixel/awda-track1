import { useEffect, useState } from 'react';
import { Marker } from 'react-native-maps';

import { SpotPin } from '@/components/art/spot-pin';
import type { Spot } from '@/lib/spots';

type Props = { spot: Spot; selected: boolean; onPress: () => void };

export function SpotMarker({ spot, selected, onPress }: Props) {
  // Android draws custom markers once and caches them. Let it redraw briefly
  // when the pin changes (selected/unselected), then freeze it for smooth panning.
  const [frozenFor, setFrozenFor] = useState<boolean | null>(null);
  const redraw = frozenFor !== selected;
  useEffect(() => {
    const timer = setTimeout(() => setFrozenFor(selected), 600);
    return () => clearTimeout(timer);
  }, [selected]);

  return (
    <Marker
      coordinate={{ latitude: spot.lat, longitude: spot.lng }}
      anchor={{ x: 0.5, y: 0.93 }}
      tracksViewChanges={redraw}
      zIndex={selected ? 10 : spot.is_bonus ? 5 : 1}
      onPress={(e) => {
        e.stopPropagation();
        onPress();
      }}>
      <SpotPin type={spot.type} bonus={spot.is_bonus} selected={selected} />
    </Marker>
  );
}
