// Quest engine: moves the EQUIPPED pet's quest forward on the server.
// The quest lines themselves live in quest-lines.ts (the one config file).
// Real progress is in pet_quests; Demo mode uses demo_pet_quests (never mixed).
import { PLACE_APART_M, QUEST_LINES, QUEST_XP, type QuestText } from './quest-lines.ts';
import { admin, distanceMeters } from './server.ts';

export type QuestState = { step: number; progress: number; seen: string[]; times: number[] };

/** What happened, as checked by the server. */
export type QuestEvent = {
  kind: 'cleanup' | 'report';
  at: number; // ms
  litter: string[];
  scene: string;
  nearWater: boolean;
  /** The hotspot the cleanup counts for: a real hotspot, or a reported litter pin within
   *  PIN_HOTSPOT_M (id "pin:<id>"). Null when neither. */
  zone: { id: string; is_special: boolean } | null;
  cleanedReportedByOther: boolean;
  lat: number | null;
  lng: number | null;
  evening: boolean;
  sunriseSunset: boolean;
};

/** Sent to the app so it can show progress and celebrate. */
export type QuestOutcome = {
  species: string;
  line: QuestText;
  step_index: number; // the step this action counted toward
  step_count: number; // steps in the line
  step_text: QuestText;
  fact: QuestText;
  progress: number;
  count: number;
  step_done: boolean;
  line_done: boolean;
  bonus: boolean;
  xp: number; // growth XP from this action (only when a step completes; see QUEST_XP)
  title: QuestText | null; // earned when the line is complete
};

/** Pets stop at this level (same as public.pet_level in the database: level = 1 + xp / 10). */
export const MAX_PET_LEVEL = 10;
/** XP of a Level 10 pet. */
export const MAX_PET_XP = (MAX_PET_LEVEL - 1) * 10;

/** Growth XP for finishing step `stepIndex` (0-based): tops the pet up to that step's level,
 *  never above Level 10. A fresh pet gets exactly QUEST_XP.step per step. */
export const growthXp = (stepIndex: number, petXp: number) =>
  Math.max(0, Math.min(MAX_PET_XP, QUEST_XP.step * (stepIndex + 1)) - Math.max(0, petXp));

const WEEK_MS = 7 * 86_400_000;

export const emptyState = (): QuestState => ({ step: 0, progress: 0, seen: [], times: [] });

/** Pure: how one event changes the quest of `species`. Returns null when nothing changed. */
export function applyEvent(species: string, state: QuestState, ev: QuestEvent | 'force') {
  const line = QUEST_LINES[species];
  if (!line || state.step >= line.steps.length) return null;
  const step = line.steps[state.step];
  const cleanup = ev !== 'force' && ev.kind === 'cleanup';
  let seen = state.seen;
  let times = state.times;
  let amount = 0;

  if (ev === 'force') {
    amount = step.count; // demo only: complete the step
  } else {
    switch (step.kind) {
      case 'cleanups':
        if (cleanup) amount = 1;
        break;
      case 'litter':
        if (cleanup && (step.litter ?? []).some((l) => ev.litter.includes(l))) amount = 1;
        break;
      case 'places':
        if (cleanup && ev.lat != null && ev.lng != null) {
          const far = seen.every((p) => {
            const [a, b] = p.split(',').map(Number);
            return distanceMeters(ev.lat!, ev.lng!, a, b) >= (step.apart_m ?? PLACE_APART_M);
          });
          if (far) {
            amount = 1;
            seen = [...seen, `${ev.lat.toFixed(5)},${ev.lng.toFixed(5)}`];
          }
        }
        break;
      case 'hotspots':
        if (cleanup && ev.zone && !(step.distinct && seen.includes(ev.zone.id))) {
          amount = 1;
          seen = [...seen, ev.zone.id];
        }
        break;
      case 'reports':
        if (ev.kind === 'report') amount = 1;
        break;
      case 'clean_reported':
        if (cleanup && ev.cleanedReportedByOther) amount = 1;
        break;
      case 'evening':
        if (cleanup && ev.evening) amount = 1;
        break;
      case 'sunrise_sunset':
        if (cleanup && ev.sunriseSunset) amount = 1;
        break;
      case 'week':
        if (cleanup) {
          times = [...times.filter((t) => ev.at - t < WEEK_MS), ev.at];
          amount = 1;
        }
        break;
    }
  }
  if (amount === 0) return null;

  let bonus = false;
  let progress: number;
  if (ev !== 'force' && step.bonus) {
    const b = step.bonus;
    bonus =
      (b.when === 'beach' && ev.scene === 'beach') ||
      (b.when === 'desert' && ev.scene === 'desert') ||
      (b.when === 'near_water' && ev.nearWater) ||
      (b.when === 'hotspot' && !!ev.zone) ||
      (b.when === 'special_zone' && !!ev.zone?.is_special);
  }
  if (step.kind === 'week' && ev !== 'force') {
    progress = Math.min(step.count, times.length);
  } else if (bonus && step.bonus!.effect === 'instant') {
    progress = step.count;
  } else {
    progress = Math.min(step.count, state.progress + (bonus ? amount * 2 : amount));
  }

  const stepDone = progress >= step.count;
  const lineDone = stepDone && state.step === line.steps.length - 1;
  // Growth XP for a fresh pet; progressQuest tops it up from the pet's real XP. ("Counts double"
  // on a 1-step goal can't count twice: it is just a bonus star.)
  const xp = stepDone ? QUEST_XP.step : 0;

  const next: QuestState = stepDone
    ? { step: state.step + 1, progress: 0, seen: [], times: [] }
    : { step: state.step, progress, seen, times };
  const outcome: QuestOutcome = {
    species,
    line: line.name,
    step_index: state.step,
    step_count: line.steps.length,
    step_text: step.text,
    fact: step.fact,
    progress,
    count: step.count,
    step_done: stepDone,
    line_done: lineDone,
    bonus,
    xp,
    title: lineDone ? line.title : null,
  };
  return { next, outcome };
}

type Tables = { pets: 'pets' | 'demo_pets'; quests: 'pet_quests' | 'demo_pet_quests' };
export const REAL: Tables = { pets: 'pets', quests: 'pet_quests' };
export const DEMO: Tables = { pets: 'demo_pets', quests: 'demo_pet_quests' };

/** Moves the quest of the player's equipped pet (or of `onlySpecies`, for a duplicate rescue)
 *  forward and saves it. Never throws. */
export async function progressQuest(
  t: Tables,
  userId: string,
  ev: QuestEvent | 'force',
  onlySpecies?: string,
): Promise<QuestOutcome | null> {
  try {
    const query = admin.from(t.pets).select('species, level, xp').eq('user_id', userId);
    const { data: pet } = await (onlySpecies ? query.eq('species', onlySpecies) : query.eq('equipped', true)).maybeSingle();
    if (!pet) return null;
    const species = pet.species as string;
    // An Adult pet is fully grown: its line counts as complete (title earned) and never moves again.
    if ((pet.level ?? 0) >= MAX_PET_LEVEL) {
      await completeLineIfAdult(t, userId, species, pet.level);
      return null;
    }
    const { data: row } = await admin
      .from(t.quests)
      .select('step, progress, state')
      .eq('user_id', userId)
      .eq('species', species)
      .maybeSingle();
    const state: QuestState = row
      ? {
          step: row.step,
          progress: row.progress,
          seen: Array.isArray(row.state?.seen) ? row.state.seen : [],
          times: Array.isArray(row.state?.times) ? row.state.times : [],
        }
      : emptyState();
    const result = applyEvent(species, state, ev);
    if (!result) return null;
    const { next } = result;
    // The only way pets grow: a finished step tops the pet up to that step's level.
    const outcome: QuestOutcome = {
      ...result.outcome,
      xp: result.outcome.step_done ? growthXp(result.outcome.step_index, pet.xp ?? 0) : 0,
    };
    const now = new Date().toISOString();
    const { error } = await admin.from(t.quests).upsert(
      {
        user_id: userId,
        species,
        step: next.step,
        progress: next.progress,
        state: { seen: next.seen, times: next.times },
        completed_at: outcome.line_done ? now : null,
        updated_at: now,
      },
      { onConflict: 'user_id,species' },
    );
    if (error) {
      console.error('saving quest failed', error);
      return null;
    }
    return outcome;
  } catch (e) {
    console.error('quest progress failed', e);
    return null;
  }
}

/** Marks the line of an Adult (Level 10) pet as complete, so it shows fully completed with its title.
 *  Does nothing for younger pets or lines already complete. Never throws. */
export async function completeLineIfAdult(t: Tables, userId: string, species: string, level: number) {
  try {
    const line = QUEST_LINES[species];
    if (!line || level < MAX_PET_LEVEL) return;
    const { data: row } = await admin
      .from(t.quests)
      .select('step, completed_at')
      .eq('user_id', userId)
      .eq('species', species)
      .maybeSingle();
    if (row && row.step >= line.steps.length && row.completed_at) return;
    const now = new Date().toISOString();
    const { error } = await admin.from(t.quests).upsert(
      { user_id: userId, species, step: line.steps.length, progress: 0, state: {}, completed_at: now, updated_at: now },
      { onConflict: 'user_id,species' },
    );
    if (error) console.error('completing quest line failed', error);
  } catch (e) {
    console.error('completing quest line failed', e);
  }
}

/** Gives the equipped pet (or `onlySpecies`) XP, unless it is already max level (then nothing, and null).
 *  Returns the XP reply from the database, or null. Never throws. */
export async function awardPetXp(t: Tables, userId: string, amount: number, onlySpecies?: string) {
  try {
    if (amount <= 0) return null;
    const query = admin.from(t.pets).select('level').eq('user_id', userId);
    const { data: pet } = await (onlySpecies ? query.eq('species', onlySpecies) : query.eq('equipped', true)).maybeSingle();
    if (!pet || (pet.level ?? 0) >= MAX_PET_LEVEL) return null;
    const demo = t.pets !== 'pets';
    const { data, error } = onlySpecies
      ? await admin.rpc(demo ? 'demo_award_species_xp' : 'award_species_xp', {
          p_user: userId,
          p_species: onlySpecies,
          p_amount: amount,
        })
      : await admin.rpc(demo ? 'demo_award_pet_xp' : 'award_pet_xp', { p_user: userId, p_amount: amount });
    if (error) {
      console.error('awarding pet XP failed', error);
      return null;
    }
    return data;
  } catch (e) {
    console.error('awarding pet XP failed', e);
    return null;
  }
}

/** What a duplicate rescue did (sent to the app). */
export type Duplicate = {
  species: string;
  /** Already fully grown (quest line complete): just rescued again. */
  grown: boolean;
  /** Times this animal has been rescued, this one included. */
  rescued: number;
  /** The quest step this duplicate completed (null when grown). */
  quest: QuestOutcome | null;
  /** Growth XP from that step (null when none). */
  pet: Record<string, unknown> | null;
};

/** A rescued animal the player already owned: complete ITS next quest step (same growth as a
 *  normal step), or, if it is fully grown, just count the rescue. Never throws. */
export async function rescueDuplicate(t: Tables, userId: string, species: string, rescued: number): Promise<Duplicate> {
  try {
    const [{ data: pet }, { data: row }] = await Promise.all([
      admin.from(t.pets).select('level').eq('user_id', userId).eq('species', species).maybeSingle(),
      admin.from(t.quests).select('step').eq('user_id', userId).eq('species', species).maybeSingle(),
    ]);
    const steps = QUEST_LINES[species]?.steps.length ?? 0;
    const level = pet?.level ?? 0;
    if (level >= MAX_PET_LEVEL || (row && row.step >= steps)) {
      await completeLineIfAdult(t, userId, species, level);
      return { species, grown: true, rescued, quest: null, pet: null };
    }
    const quest = await progressQuest(t, userId, 'force', species);
    if (!quest) return { species, grown: false, rescued, quest: null, pet: null }; // could not save: no step
    const xp = await awardPetXp(t, userId, quest.xp, species);
    return { species, grown: false, rescued, quest, pet: xp ? { ...xp, multiplier: 1 } : null };
  } catch (e) {
    console.error('duplicate rescue failed', e);
    return { species, grown: false, rescued, quest: null, pet: null };
  }
}

/** The current growth stage of one of the player's pets (for the reveal screen). */
export async function petStage(t: Tables, userId: string, species: string): Promise<'baby' | 'half' | 'adult'> {
  try {
    const { data } = await admin.from(t.pets).select('level').eq('user_id', userId).eq('species', species).maybeSingle();
    const level = data?.level ?? 1;
    return level >= MAX_PET_LEVEL ? 'adult' : level >= 5 ? 'half' : 'baby';
  } catch {
    return 'baby';
  }
}
