// Pet levels: every rescued species is a pet with XP and a level (1–10).
// XP is only ever given by the server (verify-cleanup); the app just reads and equips.

import type { StringKey } from '@/i18n/strings';

import type { SpeciesId } from './animals';
import { setServerAllowsTestMode } from './demo';
import { PET_FRAMES, type PetStage } from './pet-sprites';
import { supabase } from './supabase';

export type { PetStage };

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

/** The 4 idle-animation frames of a pet (made by scripts/generate-pet-sprites.mjs). */
export const petFrames = (species: SpeciesId, stage: PetStage) => PET_FRAMES[species][stage];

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
  const allowed = !error && data?.allowed === true;
  setServerAllowsTestMode(allowed); // Demo mode needs this too
  return allowed;
}

/** Test mode only: +50 XP for the equipped pet. */
export async function addTestXp(): Promise<PetXp | null> {
  const { data, error } = await supabase.functions.invoke('test-pet-xp', { body: {} });
  if (error || data?.status !== 'ok') return null;
  return data.pet as PetXp;
}
