// Pet quest lines in the app. The quest lines come from the ONE config file shared with the server:
// supabase/functions/_shared/quest-lines.ts. Progress is only ever changed by the server.

import {
  QUEST_LINES,
  QUEST_XP,
  type QuestLine,
  type QuestStep,
  type QuestText,
} from '../../supabase/functions/_shared/quest-lines';

import type { SpeciesId } from './animals';
import type { PetXp, PetStage } from './pets';
import { supabase } from './supabase';

export { QUEST_LINES, QUEST_XP, type QuestLine, type QuestStep, type QuestText };

/** Saved progress of one pet's quest line (no row yet = nothing done). */
/** Extra fields a rescue reply can carry (newer servers only). */
export type RescueExtras = {
  /** Set when the rescued animal was already owned. */
  duplicate?: Duplicate | null;
  /** The rescued animal's growth stage now, for the reveal screen. */
  animal_stage?: PetStage | null;
};

export type QuestProgress = { species: SpeciesId; step: number; progress: number; completed_at: string | null };

/** What the server says after a cleanup, report or demo step (see quest-engine.ts). */
export type QuestOutcome = {
  species: SpeciesId;
  line: QuestText;
  step_index: number;
  step_count: number;
  step_text: QuestText;
  fact: QuestText;
  progress: number;
  count: number;
  step_done: boolean;
  line_done: boolean;
  bonus: boolean;
  xp: number;
  title: QuestText | null;
};

/** A rescued animal the player already owned (see rescueDuplicate in quest-engine.ts). */
export type Duplicate = {
  species: SpeciesId;
  /** Already fully grown: just rescued again. */
  grown: boolean;
  /** Times this animal has been rescued, this one included. */
  rescued: number;
  /** The quest step this duplicate completed for that animal (null when grown). */
  quest: QuestOutcome | null;
  /** That animal's growth XP from the step. */
  pet: PetXp | null;
};

export const questLine = (species: SpeciesId): QuestLine | undefined => QUEST_LINES[species];

export const pick = (text: QuestText, lang: string) => (lang === 'ar' ? text.ar : text.en);

/** Steps done so far (0 … number of steps). An Adult (fully grown) pet's line counts as complete. */
export function stepsDone(species: SpeciesId, p: QuestProgress | undefined, grown = false): number {
  const line = questLine(species);
  if (!line) return 0;
  return grown ? line.steps.length : Math.min(p?.step ?? 0, line.steps.length);
}

/** The level a fresh pet reaches by finishing step `i` (0-based): 4, 7, 10 (10 XP per level). */
export const levelAfterStep = (i: number) => Math.min(10, 1 + (QUEST_XP.step * (i + 1)) / 10);

export async function loadQuests(): Promise<QuestProgress[]> {
  const { data, error } = await supabase.from('pet_quests').select('species, step, progress, completed_at');
  if (error) throw error;
  return (data ?? []) as QuestProgress[];
}
