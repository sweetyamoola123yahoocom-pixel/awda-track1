import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  ZoomIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, G, Path, RadialGradient, Stop } from 'react-native-svg';

import { AppText } from '@/components/app-text';
import { PetSprite } from '@/components/art/pet-sprite';
import { GameButton } from '@/components/game-button';
import { StarIcon } from '@/components/icons';
import { PetGrew } from '@/components/pet-grew';
import { QuestCelebrate } from '@/components/quest-celebrate';
import { Screen } from '@/components/screen';
import { useI18n } from '@/i18n';
import type { StringKey } from '@/i18n/strings';
import { animalById } from '@/lib/animals';
import type { PetStage, PetXp } from '@/lib/pets';
import { pick, type Duplicate, type QuestOutcome } from '@/lib/quests';
import { colors, radius, rarityColors, space, type Rarity } from '@/theme';

type Props = {
  species: string;
  rarity: Rarity;
  /** Shown as a small chip, e.g. "Zone bonus". */
  bonusLabel?: string | null;
  /** XP the equipped pet got for this cleanup. */
  pet?: PetXp | null;
  /** How this action moved the equipped pet's quest. */
  quest?: QuestOutcome | null;
  /** The rescued animal's growth stage now (older servers don't send it: Baby). */
  stage?: PetStage | null;
  /** Set when the rescued animal was already owned. */
  duplicate?: Duplicate | null;
  onCollection: () => void;
  onDone: () => void;
};

const RARITY_LABEL: Record<Rarity, StringKey> = {
  common: 'rarityCommon',
  rare: 'rarityRare',
  legendary: 'rarityLegendary',
};

const SHAKE_MS = 1500;

/** Three beats: a sand orb wobbles → bursts into rays in the rarity colour → the animal springs in. */
/** One celebration after the reveal: a quest step, or "your pet grew". */
type Beat = { kind: 'quest'; quest: QuestOutcome; pet: PetXp | null } | { kind: 'grew'; pet: PetXp };

export function AnimalReveal({
  species,
  rarity,
  bonusLabel,
  pet,
  quest,
  stage,
  duplicate,
  onCollection,
  onDone,
}: Props) {
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const animal = animalById(species);
  const tint = rarityColors[rarity].main;
  const [revealed, setRevealed] = useState(false);
  const [beat, setBeat] = useState(-1);

  // A moment after the reveal, one after another: the equipped pet's quest step and growth, then
  // the duplicate's quest step and growth.
  const beats: Beat[] = [];
  if (quest?.step_done) beats.push({ kind: 'quest', quest, pet: pet ?? null });
  if (pet?.grew) beats.push({ kind: 'grew', pet });
  if (duplicate?.quest?.step_done) beats.push({ kind: 'quest', quest: duplicate.quest, pet: duplicate.pet });
  if (duplicate?.pet?.grew) beats.push({ kind: 'grew', pet: duplicate.pet });
  const current = beat >= 0 ? beats[beat] : undefined;
  const hasBeats = beats.length > 0;
  useEffect(() => {
    if (!revealed || !hasBeats) return;
    const id = setTimeout(() => setBeat(0), 1800);
    return () => clearTimeout(id);
  }, [revealed, hasBeats]);

  const wobble = useSharedValue(0);
  const orb = useSharedValue(1);
  const burst = useSharedValue(0);
  const spin = useSharedValue(0);

  useEffect(() => {
    // Beat 1: wobble, faster and faster, with little haptic ticks.
    wobble.value = withSequence(
      withRepeat(withSequence(withTiming(-1, { duration: 110 }), withTiming(1, { duration: 110 })), 3, true),
      withRepeat(withSequence(withTiming(-1, { duration: 60 }), withTiming(1, { duration: 60 })), 5, true),
      withTiming(0, { duration: 60 }),
    );
    const ticks = [0, 450, 900, 1200].map((ms) =>
      setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}), ms),
    );
    // Beat 2: burst.
    const pop = setTimeout(() => {
      orb.value = withTiming(0, { duration: 220 });
      burst.value = withSpring(1, { damping: 10, stiffness: 120 });
      spin.value = withRepeat(withTiming(1, { duration: 14000, easing: Easing.linear }), -1);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      if (rarity === 'legendary') {
        setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {}), 180);
      }
      setRevealed(true);
    }, SHAKE_MS);
    return () => {
      ticks.forEach(clearTimeout);
      clearTimeout(pop);
    };
  }, [rarity, wobble, orb, burst, spin]);

  const orbStyle = useAnimatedStyle(() => ({
    opacity: orb.value,
    transform: [{ rotate: `${wobble.value * 9}deg` }, { scale: 0.6 + orb.value * 0.4 + (1 - orb.value) * 0.9 }],
  }));
  const raysStyle = useAnimatedStyle(() => ({
    opacity: burst.value,
    transform: [{ rotate: `${spin.value * 360}deg` }, { scale: 0.3 + burst.value * 0.7 }],
  }));

  const name = animal ? (lang === 'ar' ? animal.name_ar : animal.name_en) : species;
  const fact = animal ? (lang === 'ar' ? animal.fact_ar : animal.fact_en) : '';

  return (
    <Screen style={[styles.root, { paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.lg }]}>
      <View style={styles.stage}>
        <Animated.View style={[styles.layer, raysStyle]} pointerEvents="none">
          <Rays color={tint} />
        </Animated.View>
        {!revealed && (
          <Animated.View style={[styles.layer, orbStyle]}>
            <Orb />
          </Animated.View>
        )}
        {revealed && animal && (
          <Animated.View entering={ZoomIn.springify().damping(9).stiffness(130)}>
            <PetSprite species={animal.id} stage={stage ?? 'baby'} size={210} />
          </Animated.View>
        )}
      </View>

      {!revealed ? (
        <Animated.View entering={FadeIn.delay(200)} style={styles.text}>
          <AppText variant="heading" color={colors.sandLight} align="center">
            {t('stirring')}
          </AppText>
        </Animated.View>
      ) : (
        <>
          <View style={styles.text}>
            <Animated.View entering={FadeInDown.delay(150).springify()} style={[styles.rarity, { backgroundColor: tint }]}>
              {rarity !== 'common' && <StarIcon size={16} color={colors.paper} />}
              <AppText variant="label" color={colors.paper}>
                {t(RARITY_LABEL[rarity])}
              </AppText>
              {rarity === 'legendary' && <StarIcon size={16} color={colors.paper} />}
            </Animated.View>
            <Animated.View entering={FadeInDown.delay(250).springify()}>
              <AppText variant="label" color={colors.sandDeep} align="center">
                {t('youRescued')}
              </AppText>
              <AppText variant="display" color={colors.paper} align="center">
                {name}
              </AppText>
            </Animated.View>
            {!!bonusLabel && (
              <Animated.View entering={FadeInDown.delay(320).springify()} style={styles.bonus}>
                <StarIcon size={14} color={colors.goldDeep} />
                <AppText variant="small" color={colors.goldDeep}>
                  {bonusLabel}
                </AppText>
              </Animated.View>
            )}
            {!!duplicate && <DuplicateChip duplicate={duplicate} name={name} />}
            {!!pet && <XpChip pet={pet} />}
            {!!quest && <QuestChip quest={quest} />}
            {!!fact && (
              <Animated.View entering={FadeInDown.delay(400).springify()} style={styles.fact}>
                <AppText variant="label" color={colors.teal}>
                  {t('whyLitter')}
                </AppText>
                <AppText color={colors.ink}>{fact}</AppText>
              </Animated.View>
            )}
          </View>
          <Animated.View entering={FadeInDown.delay(600).springify()} style={styles.actions}>
            <GameButton label={t('seeCollection')} tone="gold" onPress={onCollection} />
            <GameButton label={t('backToMap')} tone="sand" onPress={onDone} />
          </Animated.View>
        </>
      )}
      {current?.kind === 'quest' && (
        <QuestCelebrate
          key={beat}
          quest={current.quest}
          stage={current.pet?.stage}
          level={current.pet?.level}
          onClose={() => setBeat((b) => b + 1)}
        />
      )}
      {current?.kind === 'grew' && (
        <PetGrew
          key={beat}
          species={current.pet.species}
          from={current.pet.stage_before}
          to={current.pet.stage}
          onClose={() => setBeat((b) => b + 1)}
        />
      )}
    </Screen>
  );
}

function XpChip({ pet }: { pet: PetXp }) {
  const { t, lang } = useI18n();
  // Happy hop once the chip has popped in.
  const [hop, setHop] = useState(0);
  useEffect(() => {
    const id = setTimeout(() => setHop(1), 750);
    return () => clearTimeout(id);
  }, []);
  const animal = animalById(pet.species);
  const name = animal ? (lang === 'ar' ? animal.name_ar : animal.name_en) : pet.species;
  return (
    <Animated.View entering={ZoomIn.delay(350).springify().damping(10)} style={styles.xp}>
      <PetSprite species={pet.species} stage={pet.stage} size={56} hop={hop} />
      <View>
        <AppText variant="heading" color={colors.goldDeep}>
          {t('xpGained', { xp: pet.xp_gained })}
        </AppText>
        <AppText variant="small" color={colors.ink}>
          {t('xpFor', { animal: name, level: pet.level })}
          {pet.multiplier === 3 ? ` · ${t('xpBonusSpecial')}` : pet.multiplier === 2 ? ` · ${t('xpBonusZone')}` : ''}
        </AppText>
      </View>
    </Animated.View>
  );
}

/** "Duplicate! Your X's quest moved forward" or "Already fully grown, rescued again!" + rescue count. */
function DuplicateChip({ duplicate, name }: { duplicate: Duplicate; name: string }) {
  const { t } = useI18n();
  return (
    <Animated.View entering={ZoomIn.delay(350).springify().damping(10)} style={styles.duplicate}>
      <AppText variant="label" color={colors.paper} align="center">
        {duplicate.grown
          ? t('dupGrown')
          : duplicate.quest
            ? t('dupQuest', { animal: name })
            : t('dupAgain')}
      </AppText>
      <AppText variant="small" color={colors.sandLight} align="center">
        {t('rescuedTimes', { count: duplicate.rescued })}
      </AppText>
    </Animated.View>
  );
}

function QuestChip({ quest }: { quest: QuestOutcome }) {
  const { t, lang } = useI18n();
  return (
    <Animated.View entering={ZoomIn.delay(420).springify().damping(10)} style={styles.quest}>
      <StarIcon size={14} color={colors.goldDeep} />
      <AppText variant="small" color={colors.ink} style={styles.questText}>
        {quest.step_done
          ? `${quest.line_done ? t('questLineDone') : t('questStepDone')} · ${pick(quest.step_text, lang)}`
          : t('questProgressChip', { have: quest.progress, count: quest.count, step: pick(quest.step_text, lang) })}
      </AppText>
    </Animated.View>
  );
}

function Orb() {
  return (
    <Svg width={170} height={170} viewBox="0 0 170 170">
      <Defs>
        <RadialGradient id="orb" cx="40%" cy="35%" r="70%">
          <Stop offset="0" stopColor={colors.goldGlow} />
          <Stop offset="0.55" stopColor={colors.sand} />
          <Stop offset="1" stopColor={colors.sandShadow} />
        </RadialGradient>
        <RadialGradient id="halo" cx="50%" cy="50%" r="50%">
          <Stop offset="0.6" stopColor={colors.goldGlow} stopOpacity={0.5} />
          <Stop offset="1" stopColor={colors.goldGlow} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={85} cy={85} r={84} fill="url(#halo)" />
      <Circle cx={85} cy={85} r={56} fill="url(#orb)" />
      <Path d="M58 94 Q85 80 112 94" stroke={colors.sandShadow} strokeWidth={3} fill="none" opacity={0.6} />
      <Path d="M62 108 Q85 98 108 108" stroke={colors.sandShadow} strokeWidth={3} fill="none" opacity={0.45} />
      <Circle cx={68} cy={66} r={9} fill={colors.paper} opacity={0.7} />
    </Svg>
  );
}

function Rays({ color }: { color: string }) {
  const rays = Array.from({ length: 14 }, (_, i) => (i * 360) / 14);
  return (
    <Svg width={380} height={380} viewBox="-190 -190 380 380">
      <G>
        {rays.map((deg) => (
          <Path key={deg} d="M-16 -70 L0 -188 L16 -70 Z" fill={color} opacity={0.55} transform={`rotate(${deg})`} />
        ))}
      </G>
      <Circle r={104} fill={color} opacity={0.35} />
      <Circle r={84} fill={colors.paper} opacity={0.18} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.tealDeep, paddingHorizontal: space.xl, justifyContent: 'space-between' },
  stage: { height: 300, alignItems: 'center', justifyContent: 'center' },
  layer: { position: 'absolute' },
  text: { gap: space.md, alignItems: 'center' },
  rarity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space.lg,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  bonus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space.md,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.goldGlow,
  },
  fact: {
    alignSelf: 'stretch',
    backgroundColor: colors.sandLight,
    borderRadius: radius.lg,
    padding: space.lg,
    gap: space.xs,
  },
  actions: { gap: space.md },
  xp: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.goldGlow,
    borderRadius: radius.lg,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  quest: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    backgroundColor: colors.sandLight,
    borderRadius: radius.lg,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    maxWidth: '100%',
  },
  questText: { flexShrink: 1 },
  duplicate: {
    alignItems: 'center',
    backgroundColor: colors.teal,
    borderRadius: radius.lg,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    maxWidth: '100%',
  },
});
