import { useSyncExternalStore } from 'react';

import { readSetting, writeSetting } from './storage';

// ⚠️ TEST MODE — lets testers play from home by skipping the 200 m distance check.
// REMOVE BEFORE THE FINALS (search the code for "TEST MODE").
const TEST_MODE_KEY = 'dg.testMode';

const listeners = new Set<() => void>();
let testMode = readSetting(TEST_MODE_KEY) === '1';

export function setTestMode(on: boolean) {
  testMode = on;
  writeSetting(TEST_MODE_KEY, on ? '1' : '0');
  listeners.forEach((l) => l());
}

export function getTestMode() {
  return testMode;
}

export function useTestMode(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => testMode,
  );
}
