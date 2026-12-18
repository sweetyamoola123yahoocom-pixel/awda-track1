import { FunctionsHttpError } from '@supabase/supabase-js';

import type { StringKey } from '@/i18n/strings';
import { distanceMeters, type LatLng } from '@/utils/geo';

import { supabase } from './supabase';

/** A hotspot: personal (owner_id = me, moves every 2–3 h) or Al Dhafra special (rotates every 3 days). */
export type Zone = {
  id: string;
  owner_id: string | null;
  is_special: boolean;
  name_en: string;
  name_ar: string;
  lat: number;
  lng: number;
  radius_m: number;
  expires_at: string | null;
};

export type Report = { id: string; lat: number; lng: number; created_at: string };

/** Phone clock minus server clock, so countdowns match the server even if the phone's clock is off. */
let clockSkewMs = 0;
export function serverNow(): number {
  return Date.now() - clockSkewMs;
}

/**
 * My 3 personal hotspots + the active Al Dhafra specials. The server makes, moves and rotates
 * them. `force` (test mode only) makes them move right now.
 */
export async function loadHotspots(me: LatLng, force?: 'personal' | 'special' | 'all'): Promise<Zone[]> {
  const { data, error } = await supabase.functions.invoke('hotspots', {
    body: { lat: me.latitude, lng: me.longitude, ...(force ? { force } : {}) },
  });
  if (error) {
    let code = 'network';
    if (error instanceof FunctionsHttpError) {
      const body = await error.context.json().catch(() => null);
      code = body?.error ?? `http_${error.context.status}`;
    }
    throw new Error(code);
  }
  if (typeof data?.now === 'string') clockSkewMs = Date.now() - Date.parse(data.now);
  return (data?.hotspots ?? []) as Zone[];
}

/** Active litter reports from all players (shown as small markers). */
export async function loadReports(): Promise<Report[]> {
  const { data, error } = await supabase
    .from('cleanup_spots')
    .select('id, lat, lng, created_at')
    .eq('type', 'reported')
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as Report[];
}

/** Milliseconds until the hotspot moves (0 when it already has). */
export function msLeft(z: Zone): number {
  return z.expires_at ? Math.max(0, Date.parse(z.expires_at) - serverNow()) : 0;
}

type T = (key: StringKey, vars?: Record<string, string | number>) => string;

/** "2d 5h", "1h 24m" or "7m" (Arabic: "2ي 5س", "1س 24د", "7د"). */
export function timeLeftText(z: Zone, t: T): string {
  const mins = Math.max(1, Math.ceil(msLeft(z) / 60_000));
  const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
  if (d > 0) return t('timeDH', { d, h });
  if (h > 0) return t('timeHM', { h, m });
  return t('timeM', { m });
}

/** Label under a hotspot's name: "Best animal odds" or "Moves in 1h 24m". */
export function hotspotSub(z: Zone, t: T): string {
  return z.is_special ? t('bestOdds') : t('movesIn', { time: timeLeftText(z, t) });
}

export function hotspotDistance(me: LatLng, z: Zone): number {
  return distanceMeters(me, { latitude: z.lat, longitude: z.lng });
}

export function isInside(me: LatLng | null, z: Zone): boolean {
  return !!me && hotspotDistance(me, z) <= z.radius_m;
}
