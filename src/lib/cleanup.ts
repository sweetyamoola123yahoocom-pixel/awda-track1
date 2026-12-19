import { FunctionsHttpError } from '@supabase/supabase-js';

import type { PetXp } from './pets';
import type { QuestOutcome, RescueExtras } from './quests';
import { photoBytes } from './photo-bytes';
import { supabase } from './supabase';

export type Rarity = 'common' | 'rare' | 'legendary';

export type CleanupResult =
  | {
      status: 'passed';
      reason_en: string;
      reason_ar: string;
      cleanup_id?: string;
      tier: 'normal' | 'zone' | 'special';
      zone: { id: string; name_en: string; name_ar: string; is_special: boolean } | null;
      litter_items?: number;
      litter_types?: string[];
      animal: { species: string; rarity: Rarity };
      /** XP given to the equipped pet (null if the player has none). */
      pet?: PetXp | null;
      /** How this cleanup moved the equipped pet's quest (null if it didn't). */
      quest?: QuestOutcome | null;
    } & RescueExtras
  | { status: 'failed'; code: string; reason_en: string; reason_ar: string; cleanup_id?: string }
  | { status: 'error'; code: string };

/** Uploads a photo into the player's own folder in the private bucket. Returns its path. */
export async function uploadPhoto(uri: string, folder: string, name: string): Promise<string> {
  const { data: auth } = await supabase.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) throw new Error('not signed in');
  const bytes = await photoBytes(uri);
  const path = `${uid}/${folder}/${Date.now()}-${name}.jpg`;
  const { error } = await supabase.storage.from('photos').upload(path, bytes, {
    contentType: 'image/jpeg',
    upsert: false,
  });
  if (error) throw error;
  return path;
}

/** Must match DAILY_ATTEMPT_LIMIT in supabase/functions/verify-cleanup. The server enforces it. */
export const DAILY_CLEANUP_LIMIT = 10;

/** Cleanup attempts recorded today (UAE time), to warn before the player starts. */
export async function cleanupAttemptsToday(): Promise<number> {
  const day = 24 * 60 * 60 * 1000;
  const uae = 4 * 60 * 60 * 1000;
  const since = new Date(Math.floor((Date.now() + uae) / day) * day - uae).toISOString();
  const { count, error } = await supabase
    .from('cleanups')
    .select('id', { count: 'exact', head: true })
    .gte('created_at', since);
  if (error) return 0; // can't tell: let the server decide
  return count ?? 0;
}

type VerifyInput = {
  zone_id: string | null;
  before_path: string;
  after_path: string;
  before_taken_at: string;
  after_taken_at: string;
  lat: number | null;
  lng: number | null;
  test_mode: boolean;
};

export async function verifyCleanup(input: VerifyInput): Promise<CleanupResult> {
  const { data, error } = await supabase.functions.invoke('verify-cleanup', { body: input });
  if (error) {
    let code = 'network';
    if (error instanceof FunctionsHttpError) {
      const body = await error.context.json().catch(() => null);
      code = body?.error ?? `http_${error.context.status}`;
    }
    return { status: 'error', code };
  }
  return data as CleanupResult;
}

export type ReportResult =
  | {
      status: 'passed';
      reason_en: string;
      reason_ar: string;
      report_id: string;
      animal: { species: string; rarity: Rarity };
      /** Quest XP for the equipped pet, if the report finished a quest step. */
      pet?: PetXp | null;
      quest?: QuestOutcome | null;
    } & RescueExtras
  | { status: 'failed'; code: string; reason_en: string; reason_ar: string }
  | { status: 'error'; code: string };

export async function verifyReport(input: {
  photo_path: string;
  lat: number;
  lng: number;
  test_mode: boolean;
}): Promise<ReportResult> {
  const { data, error } = await supabase.functions.invoke('verify-report', { body: input });
  if (error) {
    let code = 'network';
    if (error instanceof FunctionsHttpError) {
      const body = await error.context.json().catch(() => null);
      code = body?.error ?? `http_${error.context.status}`;
    }
    return { status: 'error', code };
  }
  return data as ReportResult;
}
