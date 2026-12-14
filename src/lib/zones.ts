import * as Location from 'expo-location';

import { distanceMeters, type LatLng } from '@/utils/geo';

import { supabase } from './supabase';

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

const MIN_KM = 3;
const MAX_KM = 20;

/** This week's personal zones (creating them the first time) plus the special Al Dhafra zones. */
export async function loadZones(me: LatLng): Promise<Zone[]> {
  const { data, error } = await supabase
    .from('zones')
    .select('*')
    .or(`is_special.eq.true,expires_at.gt.${new Date().toISOString()}`);
  if (error) throw error;
  const zones = (data ?? []) as Zone[];
  if (zones.some((z) => !z.is_special)) return zones;

  const positions = await pickLandPositions(me, 3);
  const { data: created, error: e2 } = await supabase.rpc('create_my_zones', {
    p_lat: me.latitude,
    p_lng: me.longitude,
    p_zones: positions.map((p) => ({ lat: p.latitude, lng: p.longitude })),
  });
  if (e2) throw e2;
  return [...zones.filter((z) => z.is_special), ...((created ?? []) as Zone[])];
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

export function daysLeft(z: Zone): number | null {
  if (!z.expires_at) return null;
  return Math.max(0, Math.ceil((Date.parse(z.expires_at) - Date.now()) / 86_400_000));
}

export function isInside(me: LatLng | null, z: Zone): boolean {
  return !!me && distanceMeters(me, { latitude: z.lat, longitude: z.lng }) <= z.radius_m;
}

function offset(from: LatLng, meters: number, bearing: number): LatLng {
  const dLat = (meters * Math.cos(bearing)) / 111_320;
  const dLng = (meters * Math.sin(bearing)) / (111_320 * Math.max(Math.cos((from.latitude * Math.PI) / 180), 0.2));
  return { latitude: from.latitude + dLat, longitude: from.longitude + dLng };
}

/**
 * Random positions 3–20 km away, at least 4 km apart. Each is checked with the phone's own
 * map lookup; positions with no address (usually sea or empty desert) are skipped.
 */
async function pickLandPositions(me: LatLng, want: number): Promise<LatLng[]> {
  const picked: LatLng[] = [];
  const fallback: LatLng[] = [];
  let lookupFailures = 0;

  for (let tries = 0; tries < 14 && picked.length < want; tries++) {
    const km = MIN_KM + Math.sqrt(Math.random()) * (MAX_KM - MIN_KM);
    const c = offset(me, km * 1000, Math.random() * 2 * Math.PI);
    if ([...picked, ...fallback].some((p) => distanceMeters(p, c) < 4000)) continue;

    let onLand: boolean;
    try {
      const r = await Location.reverseGeocodeAsync(c);
      const a = r[0];
      onLand = !!a && !!(a.city || a.district || a.street || a.streetNumber);
    } catch {
      lookupFailures++;
      onLand = lookupFailures > 3; // lookup unavailable: accept random positions
    }
    if (onLand) picked.push(c);
    else if (fallback.length < want) fallback.push(c);
  }

  // Never leave a player with fewer than 2 zones.
  while (picked.length < 2 && fallback.length > 0) picked.push(fallback.shift()!);
  return picked;
}
