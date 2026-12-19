import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { readSetting, writeSetting } from './storage';

// ⚠️ TEST MODE — lets testers clean indoors at home and pretend to be inside a zone.
// REMOVE BEFORE THE FINALS (search the code for "TEST MODE").
const TEST_MODE_KEY = 'dg.testMode';

const listeners = new Set<() => void>();
// Starts ON in the web test link (teachers test at home); OFF on phones until switched on.
const stored = readSetting(TEST_MODE_KEY);
let testMode = stored == null ? Platform.OS === 'web' : stored === '1';

export function setTestMode(on: boolean) {
  testMode = on;
  writeSetting(TEST_MODE_KEY, on ? '1' : '0');
  listeners.forEach((l) => l());
}

export function getTestMode() {
  return testMode;
}

export function subscribeTestMode(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useTestMode(): boolean {
  return useSyncExternalStore(subscribeTestMode, () => testMode);
}
