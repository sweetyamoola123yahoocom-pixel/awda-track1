import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { PetSprite } from '@/components/art/pet-sprite';
import { GameButton } from '@/components/game-button';
import { BackIcon, StarIcon } from '@/components/icons';
import { PetGrew } from '@/components/pet-grew';
import { QuestCelebrate } from '@/components/quest-celebrate';
import { QuestPanel } from '@/components/quest-panel';
import { Screen } from '@/components/screen';
import { useI18n } from '@/i18n';
import type { StringKey } from '@/i18n/strings';
import { ANIMALS, animalById, type Animal, type SpeciesId } from '@/lib/animals';
import {
  demoAddXp,
  demoCompleteStep,
  demoReset,
  demoUnlockAll,
  equipDemoPet,
  loadDemo,
  useDemoMode,
} from '@/lib/demo';
import {
  addTestXp,
  equipPet,
  levelProgress,
  loadPets,
  MAX_LEVEL,
  serverAllowsTestMode,
  STAGE_LABEL,
  stageOf,
  XP_PER_LEVEL,
  type Pet,
  type PetXp,
} from '@/lib/pets';
import {
  loadQuests,
  questLine,
  QUEST_XP,
  stepsDone,
  type QuestOutcome,
  type QuestProgress,
} from '@/lib/quests';
import { useTestMode } from '@/lib/settings';
import { supabase } from '@/lib/supabase';
import { colors, radius, rarityColors, space, type Rarity } from '@/theme';

type Stats = {
  counts: Record<string, number>;
  rescued: number;
  cleanups: number;
  pets: Record<string, Pet>;
  quests: Record<string, QuestProgress>;
};

const RARITY_LABEL: Record<Rarity, StringKey> = {
  common: 'rarityCommon',
  rare: 'rarityRare',
  legendary: 'rarityLegendary',
};
const ORDER: Rarity[] = ['legendary', 'rare', 'common'];
const SORTED = [...ANIMALS].sort(
  (a, b) => a.habitat.localeCompare(b.habitat) || ORDER.indexOf(a.rarity) - ORDER.indexOf(b.rarity),
);

async function loadStats(demo: boolean): Promise<Stats> {
  // ⚠️ DEMO MODE — show only the separate demo collection; real data is not loaded or changed.
  if (demo) {
    const { pets, quests } = await loadDemo();
    return {
      counts: Object.fromEntries(pets.map((p) => [p.species, 1])),
      rescued: pets.length,
      cleanups: 0,
      pets: Object.fromEntries(pets.map((p) => [p.species, p])),
      quests: Object.fromEntries(quests.map((q) => [q.species, q])),
    };
  }
  const [animals, cleanups, pets, quests] = await Promise.all([
    supabase.from('rescued_animals').select('species'),
    supabase.from('cleanups').select('id', { count: 'exact', head: true }).eq('status', 'passed'),
    loadPets(),
    loadQuests().catch(() => [] as QuestProgress[]), // quests are extra: never block the collection
  ]);
  if (animals.error) throw animals.error;
  if (cleanups.error) throw cleanups.error;
  const counts: Record<string, number> = {};
  for (const r of animals.data ?? []) counts[r.species] = (counts[r.species] ?? 0) + 1;
  return {
    counts,
    rescued: animals.data?.length ?? 0,
    cleanups: cleanups.count ?? 0,
    pets: Object.fromEntries(pets.map((p) => [p.species, p])),
    quests: Object.fromEntries(quests.map((q) => [q.species, q])),
  };
}

export function CollectionScreen() {
  const { t, isRTL } = useI18n();
  const insets = useSafeAreaInsets();
  const [loaded, setStats] = useState<(Stats & { demo: boolean }) | null>(null);
  const [failed, setFailed] = useState(false);
  const [grew, setGrew] = useState<PetXp | null>(null);
  const [celebrate, setCelebrate] = useState<{ quest: QuestOutcome; pet: PetXp | null } | null>(null);
  const [questFor, setQuestFor] = useState<SpeciesId | null>(null);
  const [busy, setBusy] = useState(false);
  const [hop, setHop] = useState(0);
  // ⚠️ TEST MODE — the +50 XP button exists only when test mode is on here AND on the server.
  const testModeOn = useTestMode();
  const [serverTestMode, setServerTestMode] = useState(false);
  const demo = useDemoMode();
  const testAllowed = testModeOn && serverTestMode && !demo;
  useEffect(() => {
    if (!testModeOn) return;
    let live = true;
    serverAllowsTestMode().then((ok) => live && setServerTestMode(ok));
    return () => {
      live = false;
    };
  }, [testModeOn]);

  // Each loaded collection remembers whether it is the demo one, so real and demo never mix on screen.
  const refresh = useCallback(async () => {
    const next = await loadStats(demo);
    setStats({ ...next, demo });
  }, [demo]);
  const load = useCallback(() => {
    let live = true;
    setFailed(false);
    loadStats(demo)
      .then((next) => live && setStats({ ...next, demo }))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [demo]);
  useFocusEffect(load);
  const retry = useCallback(() => {
    load();
  }, [load]);

  const stats = loaded && loaded.demo === demo ? loaded : null;
  const found = stats ? ANIMALS.filter((a) => (stats.counts[a.id] ?? 0) > 0).length : 0;
  const equippedPet = stats ? Object.values(stats.pets).find((p) => p.equipped) ?? null : null;
  const equippedQuestDone =
    !!stats && !!equippedPet &&
    stepsDone(equippedPet.species, stats.quests[equippedPet.species], equippedPet.level >= MAX_LEVEL) >=
      (questLine(equippedPet.species)?.steps.length ?? 0);

  async function onEquip(species: SpeciesId) {
    if (busy) return;
    setBusy(true);
    try {
      if (demo) await equipDemoPet(species);
      else await equipPet(species);
      await refresh();
    } catch {
      // keep the old state; the next visit reloads
    } finally {
      setBusy(false);
    }
  }

  async function onTestXp() {
    if (busy) return;
    setBusy(true);
    const result = await addTestXp();
    if (result) setHop((h) => h + 1);
    if (result?.grew) setGrew(result);
    await refresh().catch(() => {});
    setBusy(false);
  }

  // ⚠️ DEMO MODE tools — every action runs on the server, on the demo collection only.
  async function runDemo(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } catch {
      // keep the old state; the reload below shows what the server has
    }
    await refresh().catch(() => {});
    setBusy(false);
  }

  function onDemoXp() {
    runDemo(async () => {
      const result = await demoAddXp();
      if (result) setHop((h) => h + 1);
      if (result?.grew) setGrew(result);
    });
  }

  function onDemoStep() {
    runDemo(async () => {
      const result = await demoCompleteStep();
      if (!result) return;
      if (result.pet) setHop((h) => h + 1);
      setCelebrate(result);
    });
  }

  // After the quest celebration, show "your pet grew" if the XP made it grow.
  function closeCelebrate() {
    const pet = celebrate?.pet;
    setCelebrate(null);
    if (pet?.grew) setGrew(pet);
  }

  function onDemoReset() {
    const go = () => runDemo(demoReset);
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(`${t('demoResetConfirmTitle')}\n${t('demoResetConfirmBody')}`)) go();
      return;
    }
    Alert.alert(t('demoResetConfirmTitle'), t('demoResetConfirmBody'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('demoReset'), style: 'destructive', onPress: go },
    ]);
  }

  return (
    <Screen>
      <View style={[styles.header, { paddingTop: insets.top + space.sm }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('back')}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          hitSlop={10}
          style={styles.back}>
          <BackIcon color={colors.teal} rtl={isRTL} />
        </Pressable>
        <AppText variant="title" color={colors.teal} style={styles.flex}>
          {t('collectionTitle')}
        </AppText>
      </View>

      {!stats && !failed && <ActivityIndicator style={styles.flex} size="large" color={colors.teal} />}
      {failed && (
        <View style={styles.failed}>
          <AppText align="center" color={colors.danger}>
            {t('loadFailed')}
          </AppText>
          <GameButton label={t('tryAgain')} size="md" onPress={retry} />
        </View>
      )}

      {stats && (
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xl }]}>
          <View style={styles.statsCard}>
            <AppText variant="heading" color={colors.paper} align="center">
              {t('speciesFound', { found, total: ANIMALS.length })}
            </AppText>
            <View style={styles.progress}>
              <View style={[styles.progressFill, { width: `${(found / ANIMALS.length) * 100}%` }]} />
            </View>
            <View style={styles.statsRow}>
              <Stat value={stats.rescued} label={t('rescuedTotal')} />
              <View style={styles.statDivider} />
              <Stat value={stats.cleanups} label={t('cleanupsTotal')} />
            </View>
          </View>

          {demo && (
            <View style={styles.demoCard}>
              <AppText variant="heading" color={colors.danger}>
                {t('demoToolsTitle')}
              </AppText>
              <AppText variant="small" color={colors.ink}>
                {t('demoToolsBody')}
              </AppText>
              <GameButton
                label={t('demoUnlockAll')}
                tone="teal"
                size="md"
                disabled={busy}
                onPress={() => runDemo(demoUnlockAll)}
              />
              <GameButton
                label={t('demoAddXp')}
                tone="gold"
                size="md"
                disabled={busy || !equippedPet}
                onPress={onDemoXp}
              />
              <GameButton
                label={t('demoCompleteStep')}
                tone="sunset"
                size="md"
                disabled={busy || !equippedPet || equippedQuestDone}
                onPress={onDemoStep}
              />
              <GameButton label={t('demoReset')} tone="sand" size="md" disabled={busy} onPress={onDemoReset} />
            </View>
          )}

          {equippedPet && (
            <EquippedCard
              pet={equippedPet}
              quest={stats.quests[equippedPet.species]}
              hop={hop}
              showTestButton={testAllowed}
              busy={busy}
              onTestXp={onTestXp}
            />
          )}

          {stats.rescued === 0 && (
            <AppText variant="small" color={colors.inkSoft} align="center">
              {t('collectionHint')}
            </AppText>
          )}

          <View style={styles.grid}>
            {SORTED.map((a, i) => (
              <AnimalCard
                key={a.id}
                animal={a}
                count={stats.counts[a.id] ?? 0}
                pet={stats.pets[a.id] ?? null}
                quest={stats.quests[a.id]}
                index={i}
                busy={busy}
                onEquip={() => onEquip(a.id)}
                onQuest={() => setQuestFor(a.id)}
              />
            ))}
          </View>
        </ScrollView>
      )}
      {questFor && stats && (
        <QuestSheet
          species={questFor}
          quest={stats.quests[questFor]}
          grown={(stats.pets[questFor]?.level ?? 0) >= MAX_LEVEL}
          onClose={() => setQuestFor(null)}
        />
      )}
      {celebrate && <QuestCelebrate quest={celebrate.quest} stage={celebrate.pet?.stage} onClose={closeCelebrate} />}
      {grew && <PetGrew species={grew.species} from={grew.stage_before} to={grew.stage} onClose={() => setGrew(null)} />}
    </Screen>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.stat}>
      <AppText variant="display" color={colors.goldGlow} align="center">
        {value}
      </AppText>
      <AppText variant="small" color={colors.sandLight} align="center">
        {label}
      </AppText>
    </View>
  );
}

function XpBar({ pet, height = 8 }: { pet: Pet; height?: number }) {
  const p = levelProgress(pet);
  return (
    <View style={[styles.xpTrack, { height }]}>
      <View style={[styles.xpFill, { width: `${p == null ? 100 : (p / XP_PER_LEVEL) * 100}%` }]} />
    </View>
  );
}

/** A pet's quest line, opened from its card in the grid. */
function QuestSheet({
  species,
  quest,
  grown,
  onClose,
}: {
  species: SpeciesId;
  quest: QuestProgress | undefined;
  grown: boolean;
  onClose: () => void;
}) {
  const { t, isRTL } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.sheetDim} onPress={onClose} accessibilityLabel={t('close')} />
      <View
        style={[
          styles.sheet,
          { paddingBottom: insets.bottom + space.lg, direction: isRTL ? 'rtl' : 'ltr' },
        ]}>
        <ScrollView contentContainerStyle={styles.sheetContent}>
          <QuestPanel species={species} progress={quest} grown={grown} />
        </ScrollView>
        <GameButton label={t('close')} tone="sand" size="md" onPress={onClose} />
      </View>
    </Modal>
  );
}

function EquippedCard({
  pet,
  quest,
  hop,
  showTestButton,
  busy,
  onTestXp,
}: {
  pet: Pet;
  quest: QuestProgress | undefined;
  hop: number;
  showTestButton: boolean;
  busy: boolean;
  onTestXp: () => void;
}) {
  const { t, lang } = useI18n();
  const animal = animalById(pet.species);
  const stage = stageOf(pet.level);
  const p = levelProgress(pet);
  const maxed = pet.level >= MAX_LEVEL;
  return (
    <View style={styles.equippedCard}>
      <View style={styles.equippedRow}>
        <View style={styles.equippedArt}>
          <PetSprite species={pet.species} stage={stage} size={112} hop={hop} />
        </View>
        <View style={styles.flex}>
          <AppText variant="label" color={colors.goldDeep}>
            {t('equipped')}
          </AppText>
          <AppText variant="heading" color={colors.ink} numberOfLines={1}>
            {animal ? (lang === 'ar' ? animal.name_ar : animal.name_en) : pet.species}
          </AppText>
          <AppText variant="small" color={colors.inkSoft}>
            {t('petLevel', { level: pet.level })} · {t(STAGE_LABEL[stage])}
          </AppText>
          <XpBar pet={pet} height={12} />
          <AppText variant="small" color={colors.inkSoft}>
            {p == null ? t('petMaxLevel') : t('petXp', { xp: p, next: XP_PER_LEVEL })}
          </AppText>
        </View>
      </View>
      {maxed ? (
        <AppText variant="label" color={colors.goldDeep}>
          {t('petFullyGrown')}
        </AppText>
      ) : (
        <AppText variant="small" color={colors.inkSoft}>
          {t('equippedHint', { step: QUEST_XP.step })}
        </AppText>
      )}
      <View style={styles.questBox}>
        <QuestPanel species={pet.species} progress={quest} grown={maxed} />
      </View>
      {showTestButton && (
        <GameButton label={t('testAddXp')} tone="sand" size="md" loading={busy} onPress={onTestXp} />
      )}
    </View>
  );
}

function AnimalCard({
  animal,
  count,
  pet,
  quest,
  index,
  busy,
  onEquip,
  onQuest,
}: {
  animal: Animal;
  count: number;
  pet: Pet | null;
  quest: QuestProgress | undefined;
  index: number;
  busy: boolean;
  onEquip: () => void;
  onQuest: () => void;
}) {
  const { t, lang } = useI18n();
  const owned = count > 0;
  const level = pet?.level ?? 1;
  const stage = stageOf(level);
  const tint = rarityColors[animal.rarity].main;
  return (
    <Animated.View
      entering={FadeInDown.delay(60 * index).springify()}
      style={[styles.card, owned ? { borderColor: tint } : styles.cardLocked]}>
      <View style={[styles.cardArt, { backgroundColor: owned ? colors.paper : colors.sandDeep }]}>
        <PetSprite species={animal.id} stage={stage} size={104} silhouette={!owned} />
        {owned && (
          <View style={[styles.count, { backgroundColor: tint }]}>
            <AppText variant="label" color={colors.paper}>
              ×{count}
            </AppText>
          </View>
        )}
      </View>
      <AppText variant="label" color={owned ? colors.ink : colors.inkSoft} align="center" numberOfLines={1}>
        {owned ? (lang === 'ar' ? animal.name_ar : animal.name_en) : '???'}
      </AppText>
      <View style={styles.cardFoot}>
        {animal.rarity !== 'common' && <StarIcon size={12} color={tint} />}
        <AppText variant="small" color={owned ? tint : colors.inkSoft}>
          {owned ? t(RARITY_LABEL[animal.rarity]) : t('notFoundYet')}
        </AppText>
      </View>
      <AppText variant="small" color={colors.inkSoft} align="center">
        {animal.habitat === 'shore' ? t('habitatShoreShort') : t('habitatDesert')}
      </AppText>
      {owned && pet && (
        <View style={styles.petInfo}>
          <AppText variant="small" color={colors.teal} align="center">
            {t('petLevel', { level })} · {t(STAGE_LABEL[stage])}
          </AppText>
          <XpBar pet={pet} />
          {questLine(animal.id) && (
            <Pressable
              accessibilityRole="button"
              onPress={onQuest}
              style={({ pressed }) => [styles.questChip, pressed && styles.pressed]}>
              {stepsDone(animal.id, quest, level >= MAX_LEVEL) >= (questLine(animal.id)?.steps.length ?? 0) && (
                <StarIcon size={12} color={colors.goldDeep} />
              )}
              <AppText variant="label" color={colors.teal}>
                {t('questChip', {
                  done: stepsDone(animal.id, quest, level >= MAX_LEVEL),
                  total: questLine(animal.id)?.steps.length ?? 0,
                })}
              </AppText>
            </Pressable>
          )}
          {pet.equipped ? (
            <View style={styles.equippedBadge}>
              <StarIcon size={12} color={colors.goldDeep} />
              <AppText variant="label" color={colors.goldDeep}>
                {t('equipped')}
              </AppText>
            </View>
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={onEquip}
              disabled={busy}
              style={({ pressed }) => [styles.equipButton, (pressed || busy) && styles.pressed]}>
              <AppText variant="label" color={colors.paper}>
                {t('equip')}
              </AppText>
            </Pressable>
          )}
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingBottom: space.sm,
  },
  back: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  failed: { flex: 1, justifyContent: 'center', gap: space.lg, padding: space.xl },
  content: { padding: space.lg, gap: space.lg },
  statsCard: {
    backgroundColor: colors.teal,
    borderRadius: radius.xl,
    padding: space.lg,
    gap: space.md,
    borderBottomWidth: 5,
    borderBottomColor: colors.tealDeep,
  },
  progress: { height: 12, borderRadius: radius.pill, backgroundColor: colors.tealDeep, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.gold },
  statsRow: { flexDirection: 'row', alignItems: 'center', marginTop: space.sm },
  stat: { flex: 1 },
  statDivider: { width: 2, height: 40, backgroundColor: colors.tealSoft },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: space.md },
  card: {
    width: '48.5%',
    backgroundColor: colors.sandLight,
    borderRadius: radius.lg,
    borderWidth: 3,
    padding: space.sm,
    gap: 2,
  },
  cardLocked: { borderColor: colors.sandDeep, borderStyle: 'dashed' },
  cardArt: { borderRadius: radius.md, alignItems: 'center', paddingVertical: space.xs, marginBottom: space.xs },
  count: {
    position: 'absolute',
    top: 6,
    end: 6,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
  },
  cardFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  petInfo: { gap: 4, marginTop: space.xs },
  questChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.teal,
    paddingVertical: 2,
  },
  questBox: { backgroundColor: colors.sand, borderRadius: radius.lg, padding: space.sm },
  sheetDim: { flex: 1, backgroundColor: 'rgba(9,59,63,0.5)' },
  sheet: {
    maxHeight: '85%',
    backgroundColor: colors.sandLight,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: space.lg,
    gap: space.md,
  },
  sheetContent: { paddingBottom: space.sm },
  xpTrack: { borderRadius: radius.pill, backgroundColor: colors.sandDeep, overflow: 'hidden' },
  xpFill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.gold },
  equipButton: {
    backgroundColor: colors.teal,
    borderRadius: radius.pill,
    paddingVertical: 4,
    alignItems: 'center',
    borderBottomWidth: 3,
    borderBottomColor: colors.tealDeep,
  },
  pressed: { opacity: 0.6 },
  equippedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: colors.goldGlow,
    borderRadius: radius.pill,
    paddingVertical: 4,
  },
  equippedCard: {
    backgroundColor: colors.sandLight,
    borderRadius: radius.xl,
    borderWidth: 3,
    borderColor: colors.gold,
    padding: space.md,
    gap: space.sm,
  },
  equippedRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  demoCard: {
    backgroundColor: colors.sandLight,
    borderRadius: radius.xl,
    borderWidth: 3,
    borderStyle: 'dashed',
    borderColor: colors.danger,
    padding: space.md,
    gap: space.sm,
  },
  equippedArt: { backgroundColor: colors.paper, borderRadius: radius.lg, padding: space.xs },
});
