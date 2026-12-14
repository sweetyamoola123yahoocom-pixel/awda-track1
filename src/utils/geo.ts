export type LatLng = { latitude: number; longitude: number };

/** Distance in metres between two points (haversine). */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** "320 m" or "4.2 km". Uses Western digits in both languages (common on UAE signage). */
export function formatDistance(m: number, lang: 'en' | 'ar'): string {
  if (m < 1000) return lang === 'ar' ? `${Math.round(m)} م` : `${Math.round(m)} m`;
  const km = m < 10000 ? (m / 1000).toFixed(1) : String(Math.round(m / 1000));
  return lang === 'ar' ? `${km} كم` : `${km} km`;
}
