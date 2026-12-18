import { Image } from 'expo-image';

import type { SpeciesId } from '@/lib/animals';
import { petSprite, type PetStage } from '@/lib/pets';

type Props = { species: SpeciesId; stage: PetStage; size?: number; silhouette?: boolean };

/** Pixel-art pet. silhouette = one dark tone, for animals not rescued yet. */
export function PetSprite({ species, stage, size = 120, silhouette }: Props) {
  return (
    <Image
      source={petSprite(species, silhouette ? 'adult' : stage)}
      style={{ width: size, height: size, opacity: silhouette ? 0.5 : 1 }}
      contentFit="contain"
      tintColor={silhouette ? '#2C4446' : undefined}
      accessibilityIgnoresInvertColors
    />
  );
}
