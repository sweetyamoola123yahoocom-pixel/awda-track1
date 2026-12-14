// Web preview only: browsers already have localStorage, so no SQLite needed.

export function readSetting(key: string): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeSetting(key: string, value: string) {
  try {
    localStorage?.setItem(key, value);
  } catch {
    // ignore
  }
}
