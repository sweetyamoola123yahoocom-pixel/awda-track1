// Sunrise and sunset for a place and moment (standard "sunrise equation"), so time-of-day quest
// steps use the real sky at the cleanup spot, not the phone's clock.

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
const J1970 = 2440587.5;
const J2000 = 2451545.0;

const toJulian = (ms: number) => ms / DAY_MS + J1970;
const fromJulian = (j: number) => (j - J1970) * DAY_MS;

function sunForDay(n: number, lat: number, lng: number) {
  const jStar = n - lng / 360;
  const m = (357.5291 + 0.98560028 * jStar) % 360;
  const c = 1.9148 * Math.sin(m * RAD) + 0.02 * Math.sin(2 * m * RAD) + 0.0003 * Math.sin(3 * m * RAD);
  const lambda = (m + c + 180 + 102.9372) % 360;
  const transit = J2000 + jStar + 0.0053 * Math.sin(m * RAD) - 0.0069 * Math.sin(2 * lambda * RAD);
  const sinDec = Math.sin(lambda * RAD) * Math.sin(23.4397 * RAD);
  const cosDec = Math.cos(Math.asin(sinDec));
  const cosW = (Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * sinDec) / (Math.cos(lat * RAD) * cosDec);
  if (cosW < -1 || cosW > 1) return null; // polar day/night: not needed in the UAE
  const w = Math.acos(cosW) / RAD;
  return { transit: fromJulian(transit), sunrise: fromJulian(transit - w / 360), sunset: fromJulian(transit + w / 360) };
}

/** Sunrise/sunset (ms, UTC) of the local day that contains `at`. */
export function sunTimes(lat: number, lng: number, at: number): { sunrise: number; sunset: number } | null {
  const n0 = Math.round(toJulian(at) - J2000);
  let best: ReturnType<typeof sunForDay> = null;
  for (const n of [n0 - 1, n0, n0 + 1]) {
    const s = sunForDay(n, lat, lng);
    if (s && (!best || Math.abs(s.transit - at) < Math.abs(best.transit - at))) best = s;
  }
  return best ? { sunrise: best.sunrise, sunset: best.sunset } : null;
}

const MIN = 60_000;

/**
 * Quest time windows (all while it is still light):
 *  evening:        2.5 h before sunset → 15 min after sunset (twilight, before dark)
 *  sunrise_sunset: 15 min before → 60 min after sunrise, or 60 min before → 15 min after sunset
 */
export function dayWindows(lat: number, lng: number, at: number) {
  const s = sunTimes(lat, lng, at);
  if (!s) return { evening: false, sunriseSunset: false };
  const evening = at >= s.sunset - 150 * MIN && at <= s.sunset + 15 * MIN;
  const sunrise = at >= s.sunrise - 15 * MIN && at <= s.sunrise + 60 * MIN;
  const sunset = at >= s.sunset - 60 * MIN && at <= s.sunset + 15 * MIN;
  return { evening, sunriseSunset: sunrise || sunset };
}
