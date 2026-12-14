// Gives the app a synchronous `localStorage` (backed by SQLite on the phone).
// Supabase keeps the login session here; we keep small settings here too.
import 'expo-sqlite/localStorage/install';

export function readSetting(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeSetting(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage is a nice-to-have; never crash the game over it.
  }
}
