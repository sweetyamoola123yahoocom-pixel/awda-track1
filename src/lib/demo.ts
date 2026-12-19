// ⚠️ TEST MODE ONLY — DEMO MODE. Remove before finals together with the demo-mode function.
// A sandbox pet collection stored on the server (table demo_pets), separate from real progress.
// Demo mode counts as on only when: the player switched it on, test mode is on in the app,
// AND the server allows test mode (ALLOW_TEST_MODE). Every demo action runs on the server.

import { useSyncExternalStore } from 'react';

import type { SpeciesId } from './animals';
import type { Pet, PetXp } from './pets';
import type { QuestOutcome, QuestProgress } from './quests';
import { getTestMode, subscribeTestMode } from './settings';
import { readSetting, writeSetting } from './storage';
import { supabase } from './supabase';

const DEMO_KEY = 'dg.demoMode';

let wanted = readSetting(DEMO_KEY) === '1';
let serverAllows = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

function subscribe(l: () => void) {
  listeners.add(l);
  const off = subscribeTestMode(l);
  return () => {
    listeners.delete(l);
    off();
  };
}

export function setDemoWanted(on: boolean) {
  wanted = on;
  writeSetting(DEMO_KEY, on ? '1' : '0');
  notify();
}

/** Remembers the server's answer to "is test mode allowed?" (from serverAllowsTestMode). */
export function setServerAllowsTestMode(ok: boolean) {
  if (serverAllows === ok) return;
  serverAllows = ok;
  notify();
}

/** The player's own Demo mode switch (may be on while Demo mode is not active). */
export function useDemoWanted(): boolean {
  return useSyncExternalStore(subscribe, () => wanted);
}

/** True when the server allows test mode (last known answer). */
export function useServerAllowsTestMode(): boolean {
  return useSyncExternalStore(subscribe, () => serverAllows);
}

/** True when Demo mode is really on: switched on + test mode on here + allowed by the server. */
export function useDemoMode(): boolean {
  return useSyncExternalStore(subscribe, () => wanted && serverAllows && getTestMode());
}

type DemoReply = {
  status?: string;
  error?: string;
  pets?: Pet[];
  quests?: QuestProgress[];
  pet?: PetXp | null;
  quest?: QuestOutcome;
};

async function demoCall(body: Record<string, unknown>): Promise<DemoReply> {
  const { data, error } = await supabase.functions.invoke('demo-mode', { body });
  if (error || data?.status !== 'ok') throw error ?? new Error(data?.error ?? 'demo_failed');
  return data as DemoReply;
}

/** The demo collection and its demo quest progress (never the real ones). */
export async function loadDemo(): Promise<{ pets: Pet[]; quests: QuestProgress[] }> {
  const reply = await demoCall({ action: 'load' });
  return { pets: reply.pets ?? [], quests: reply.quests ?? [] };
}

export async function equipDemoPet(species: SpeciesId): Promise<void> {
  await demoCall({ action: 'equip', species });
}

export async function demoUnlockAll(): Promise<void> {
  await demoCall({ action: 'unlock_all' });
}

/** +50 XP for the equipped demo pet. */
export async function demoAddXp(): Promise<PetXp | null> {
  return (await demoCall({ action: 'add_xp' })).pet ?? null;
}

/** Completes the next quest step of the equipped demo pet (for presentations). */
export async function demoCompleteStep(): Promise<{ quest: QuestOutcome; pet: PetXp | null } | null> {
  const reply = await demoCall({ action: 'complete_step' });
  return reply.quest ? { quest: reply.quest, pet: reply.pet ?? null } : null;
}

export async function demoReset(): Promise<void> {
  await demoCall({ action: 'reset' });
}
