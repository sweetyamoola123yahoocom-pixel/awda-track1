// ⚠️ TEST MODE ONLY — DEMO MODE. Remove before finals together with the demo-mode function.
// A sandbox pet collection stored on the server (table demo_pets), separate from real progress.
// Demo mode counts as on only when: the player switched it on, test mode is on in the app,
// AND the server allows test mode (ALLOW_TEST_MODE). Every demo action runs on the server.

import { useSyncExternalStore } from 'react';

import type { Rarity } from '@/theme';

import type { SpeciesId } from './animals';
import type { Pet, PetXp } from './pets';
import type { QuestOutcome, QuestProgress, RescueExtras } from './quests';
import { getTestMode, subscribeTestMode } from './settings';
import { readSetting, writeSetting } from './storage';
import { supabase } from './supabase';

/** A demo pet also knows how many times it was rescued in the demo. */
export type DemoPet = Pet & { rescued?: number };

/** What the demo "Rescue an animal" tool rolled (shown on the same reveal screen as a real rescue). */
export type DemoRescue = { animal: { species: SpeciesId; rarity: Rarity } } & RescueExtras;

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
  pets?: DemoPet[];
  quests?: QuestProgress[];
  pet?: PetXp | null;
  quest?: QuestOutcome;
} & Partial<DemoRescue>;

async function demoCall(body: Record<string, unknown>): Promise<DemoReply> {
  const { data, error } = await supabase.functions.invoke('demo-mode', { body });
  if (error || data?.status !== 'ok') throw error ?? new Error(data?.error ?? 'demo_failed');
  return data as DemoReply;
}

/** The demo collection and its demo quest progress (never the real ones). */
export async function loadDemo(): Promise<{ pets: DemoPet[]; quests: QuestProgress[] }> {
  const reply = await demoCall({ action: 'load' });
  return { pets: reply.pets ?? [], quests: reply.quests ?? [] };
}

export async function equipDemoPet(species: SpeciesId): Promise<void> {
  await demoCall({ action: 'equip', species });
}

export async function demoUnlockAll(): Promise<void> {
  await demoCall({ action: 'unlock_all' });
}

/** Completes the next quest step of the equipped demo pet (for presentations). */
export async function demoCompleteStep(): Promise<{ quest: QuestOutcome; pet: PetXp | null } | null> {
  const reply = await demoCall({ action: 'complete_step' });
  return reply.quest ? { quest: reply.quest, pet: reply.pet ?? null } : null;
}

/** Rescues a random animal into the demo collection; a duplicate moves that animal's quest. */
export async function demoRescue(): Promise<DemoRescue | null> {
  const reply = await demoCall({ action: 'rescue' });
  return reply.animal
    ? { animal: reply.animal, duplicate: reply.duplicate ?? null, animal_stage: reply.animal_stage ?? null }
    : null;
}

export async function demoReset(): Promise<void> {
  await demoCall({ action: 'reset' });
}
