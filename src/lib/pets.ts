// Pet levels: every rescued species is a pet with XP and a level (1–10).
// XP is only ever given by the server (verify-cleanup); the app just reads and equips.

import type { StringKey } from '@/i18n/strings';

import type { SpeciesId } from './animals';
import { supabase } from './supabase';

export type PetStage = 'baby' | 'half' | 'adult';

export type Pet = { species: SpeciesId; xp: number; level: number; equipped: boolean };

/** What the server returns after giving XP. */
export type PetXp = {
  species: SpeciesId;
  xp_gained: number;
  multiplier: number;
  xp: number;
  level: number;
  level_before: number;
  stage: PetStage;
  stage_before: PetStage;
  grew: boolean;
};

export const XP_PER_LEVEL = 10;
export const MAX_LEVEL = 10;

export const stageOf = (level: number): PetStage => (level >= 10 ? 'adult' : level >= 5 ? 'half' : 'baby');

export const STAGE_LABEL: Record<PetStage, StringKey> = {
  baby: 'stageBaby',
  half: 'stageHalf',
  adult: 'stageAdult',
};

/** XP gathered inside the current level (0–9), or null at max level. */
export function levelProgress(pet: Pick<Pet, 'xp' | 'level'>): number | null {
  if (pet.level >= MAX_LEVEL) return null;
  return pet.xp - (pet.level - 1) * XP_PER_LEVEL;
}

// Pixel-art sprites made by scripts/generate-pet-sprites.mjs.
const SPRITES: Record<SpeciesId, Record<PetStage, number>> = {
  arabian_oryx: {
    baby: require('@/assets/pets/arabian_oryx-baby.png'),
    half: require('@/assets/pets/arabian_oryx-half.png'),
    adult: require('@/assets/pets/arabian_oryx-adult.png'),
  },
  houbara_bustard: {
    baby: require('@/assets/pets/houbara_bustard-baby.png'),
    half: require('@/assets/pets/houbara_bustard-half.png'),
    adult: require('@/assets/pets/houbara_bustard-adult.png'),
  },
  sand_gazelle: {
    baby: require('@/assets/pets/sand_gazelle-baby.png'),
    half: require('@/assets/pets/sand_gazelle-half.png'),
    adult: require('@/assets/pets/sand_gazelle-adult.png'),
  },
  arabian_red_fox: {
    baby: require('@/assets/pets/arabian_red_fox-baby.png'),
    half: require('@/assets/pets/arabian_red_fox-half.png'),
    adult: require('@/assets/pets/arabian_red_fox-adult.png'),
  },
  dhub_lizard: {
    baby: require('@/assets/pets/dhub_lizard-baby.png'),
    half: require('@/assets/pets/dhub_lizard-half.png'),
    adult: require('@/assets/pets/dhub_lizard-adult.png'),
  },
  green_sea_turtle: {
    baby: require('@/assets/pets/green_sea_turtle-baby.png'),
    half: require('@/assets/pets/green_sea_turtle-half.png'),
    adult: require('@/assets/pets/green_sea_turtle-adult.png'),
  },
  greater_flamingo: {
    baby: require('@/assets/pets/greater_flamingo-baby.png'),
    half: require('@/assets/pets/greater_flamingo-half.png'),
    adult: require('@/assets/pets/greater_flamingo-adult.png'),
  },
  ghost_crab: {
    baby: require('@/assets/pets/ghost_crab-baby.png'),
    half: require('@/assets/pets/ghost_crab-half.png'),
    adult: require('@/assets/pets/ghost_crab-adult.png'),
  },
};

export const petSprite = (species: SpeciesId, stage: PetStage) => SPRITES[species][stage];

export async function loadPets(): Promise<Pet[]> {
  const { data, error } = await supabase.from('pets').select('species, xp, level, equipped');
  if (error) throw error;
  return (data ?? []) as Pet[];
}

export async function equipPet(species: SpeciesId): Promise<void> {
  const { error } = await supabase.rpc('equip_pet', { p_species: species });
  if (error) throw error;
}

// ⚠️ TEST MODE — remove before finals together with the test-pet-xp function.
/** Asks the server whether test tools may be shown (ALLOW_TEST_MODE). */
export async function serverAllowsTestMode(): Promise<boolean> {
  const { data, error } = await supabase.functions.invoke('test-pet-xp', { body: { check: true } });
  return !error && data?.allowed === true;
}

/** Test mode only: +50 XP for the equipped pet. */
export async function addTestXp(): Promise<PetXp | null> {
  const { data, error } = await supabase.functions.invoke('test-pet-xp', { body: {} });
  if (error || data?.status !== 'ok') return null;
  return data.pet as PetXp;
}
