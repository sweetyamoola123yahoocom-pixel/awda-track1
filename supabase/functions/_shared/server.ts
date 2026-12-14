// Shared helpers for Edge Functions: clients, the calling user, JSON replies, photo hashing.
import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2';

const URL = Deno.env.get('SUPABASE_URL')!;

function namedKey(envName: string, legacyName: string): string {
  try {
    const keys = JSON.parse(Deno.env.get(envName) ?? '{}');
    if (keys.default) return keys.default as string;
  } catch {
    // fall through to the legacy key
  }
  return Deno.env.get(legacyName)!;
}

const PUBLISHABLE = namedKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');
const SECRET = namedKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY');

/** Admin client: bypasses Row Level Security. Server-only. */
export const admin: SupabaseClient = createClient(URL, SECRET, {
  auth: { persistSession: false, autoRefreshToken: false },
});

/** Returns the signed-in user who called this function, or null. */
export async function getCaller(req: Request): Promise<User | null> {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const client = createClient(URL, PUBLISHABLE, { auth: { persistSession: false } });
  const { data, error } = await client.auth.getUser(token);
  return error ? null : data.user;
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
  });
}

export function preflight(req: Request): Response | null {
  if (req.method !== 'OPTIONS') return null;
  return new Response('ok', {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    },
  });
}

/** Downloads a photo from the private bucket. */
export async function downloadPhoto(path: string): Promise<Uint8Array> {
  const { data, error } = await admin.storage.from('photos').download(path);
  if (error || !data) throw new Error(`photo missing: ${path}`);
  return new Uint8Array(await data.arrayBuffer());
}

/** Upload time of a photo, as recorded by Storage (not by the phone). */
export async function uploadedAt(path: string): Promise<Date | null> {
  const slash = path.lastIndexOf('/');
  const folder = path.slice(0, slash);
  const name = path.slice(slash + 1);
  const { data } = await admin.storage.from('photos').list(folder, { search: name, limit: 5 });
  const hit = data?.find((o) => o.name === name);
  return hit?.created_at ? new Date(hit.created_at) : null;
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function distanceMeters(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
