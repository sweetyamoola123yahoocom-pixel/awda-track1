import { File } from 'expo-file-system';
import { FunctionsHttpError } from '@supabase/supabase-js';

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
    }
  | { status: 'failed'; code: string; reason_en: string; reason_ar: string; cleanup_id?: string }
  | { status: 'error'; code: string };

/** Uploads a photo into the player's own folder in the private bucket. Returns its path. */
export async function uploadPhoto(uri: string, folder: string, name: string): Promise<string> {
  const { data: auth } = await supabase.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) throw new Error('not signed in');
  const bytes = await new File(uri).bytes();
  const path = `${uid}/${folder}/${Date.now()}-${name}.jpg`;
  const { error } = await supabase.storage.from('photos').upload(path, bytes.slice().buffer as ArrayBuffer, {
    contentType: 'image/jpeg',
    upsert: false,
  });
  if (error) throw error;
  return path;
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
  | { status: 'passed'; reason_en: string; reason_ar: string; report_id: string; animal: { species: string; rarity: Rarity } }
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
