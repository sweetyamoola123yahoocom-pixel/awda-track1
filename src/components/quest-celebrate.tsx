// "Quest step complete!" / "Quest line complete!": golden rays spin, the pet springs in,
// then the step, XP, new title (if any) and a fact.
import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  ZoomIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { AppText } from '@/components/app-text';
import { AnimalArt } from '@/components/art/animal-art';
import { PetSprite } from '@/components/art/pet-sprite';
import { GameButton } from '@/components/game-button';
import { CheckIcon, StarIcon } from '@/components/icons';
import { useI18n } from '@/i18n';
import type { PetStage } from '@/lib/pets';
import { pick, QUEST_LINES, type QuestOutcome } from '@/lib/quests';
import { colors, radius, space } from '@/theme';

type Props = {
  quest: QuestOutcome;
  /** The pet's growth stage now (from the XP reply); without it the animal's picture is shown. */
  stage?: PetStage | null;
  onClose: () => void;
};

export function QuestCelebrate({ quest, stage, onClose }: Props) {
  const { t, lang, isRTL } = useI18n();
  // A fully grown pet gets no XP reply, but we know it is an adult.
  const shownStage = stage ?? (quest.max_level ? 'adult' : null);
  const burst = useSharedValue(0);
  const spin = useSharedValue(0);

  useEffect(() => {
    burst.value = withSpring(1, { damping: 10, stiffness: 110 });
    spin.value = withRepeat(withTiming(1, { duration: 12000, easing: Easing.linear }), -1);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (quest.line_done) {
      const id = setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {}), 250);
      return () => clearTimeout(id);
    }
  }, [burst, spin, quest.line_done]);

  const raysStyle = useAnimatedStyle(() => ({
    opacity: burst.value,
    transform: [{ rotate: `${spin.value * 360}deg` }, { scale: 0.3 + burst.value * 0.7 }],
  }));

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      {/* Modals sit outside <Screen>, so set the reading direction here too (Arabic = right-to-left). */}
      <View style={[styles.backdrop, { direction: isRTL ? 'rtl' : 'ltr' }]}>
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.stage}>
            <Animated.View style={[styles.layer, raysStyle]} pointerEvents="none">
              <Rays big={quest.line_done} />
            </Animated.View>
            <Animated.View entering={ZoomIn.delay(150).springify().damping(9).stiffness(130)}>
              {shownStage ? (
                <PetSprite species={quest.species} stage={shownStage} size={170} hop={1} />
              ) : (
                <AnimalArt species={quest.species} size={170} />
              )}
            </Animated.View>
          </View>

          <Animated.View entering={FadeInDown.delay(250).springify()} style={styles.text}>
            <AppText variant="display" color={colors.goldGlow} align="center">
              {quest.line_done ? t('questLineDone') : t('questStepDone')}
            </AppText>
            <AppText variant="label" color={colors.sandLight} align="center">
              {t('questStepOf', { line: pick(quest.line, lang), n: quest.step_index + 1, total: quest.step_count })}
            </AppText>
            <View style={styles.stepRow}>
              <View style={styles.check}>
                <CheckIcon size={16} color={colors.paper} />
              </View>
              <AppText variant="label" color={colors.ink} style={styles.flex}>
                {pick(quest.step_text, lang)}
              </AppText>
            </View>
            <View style={styles.chips}>
              {quest.max_level
                ? !quest.line_done && (
                    // Fully grown pet: no XP, so show how close the title is instead.
                    <View style={styles.xpChip}>
                      <AppText variant="label" color={colors.ink} align="center">
                        {t('questTitleProgress', {
                          title: pick(QUEST_LINES[quest.species]?.title ?? quest.line, lang),
                          done: quest.step_index + 1,
                          total: quest.step_count,
                        })}
                      </AppText>
                    </View>
                  )
                : quest.xp > 0 && (
                    <View style={styles.xpChip}>
                      <AppText variant="heading" color={colors.ink}>
                        {t('xpGained', { xp: quest.xp })}
                      </AppText>
                    </View>
                  )}
              {quest.bonus && (
                <View style={styles.bonusChip}>
                  <StarIcon size={14} color={colors.goldDeep} />
                  <AppText variant="label" color={colors.goldDeep}>
                    {t('questBonusUsed')}
                  </AppText>
                </View>
              )}
            </View>
            {quest.title && (
              <Animated.View entering={ZoomIn.delay(500).springify()} style={styles.titleChip}>
                <StarIcon size={18} color={colors.paper} />
                <AppText variant="heading" color={colors.paper}>
                  {t('questNewTitle', { title: pick(quest.title, lang) })}
                </AppText>
                <StarIcon size={18} color={colors.paper} />
              </Animated.View>
            )}
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(450).springify()} style={styles.fact}>
            <AppText variant="label" color={colors.teal}>
              {t('questFact')}
            </AppText>
            <AppText variant="small" color={colors.ink}>
              {pick(quest.fact, lang)}
            </AppText>
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(650).springify()} style={styles.actions}>
            <GameButton label={t('continue')} tone="gold" onPress={onClose} />
          </Animated.View>
        </ScrollView>
      </View>
    </Modal>
  );
}

function Rays({ big }: { big: boolean }) {
  const n = big ? 18 : 12;
  const rays = Array.from({ length: n }, (_, i) => (i * 360) / n);
  return (
    <Svg width={300} height={300} viewBox="-150 -150 300 300">
      <G>
        {rays.map((deg) => (
          <Path key={deg} d="M-12 -55 L0 -148 L12 -55 Z" fill={colors.gold} opacity={0.55} transform={`rotate(${deg})`} />
        ))}
      </G>
      <Circle r={80} fill={colors.goldGlow} opacity={0.3} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(9,59,63,0.95)' },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: space.xl, gap: space.lg },
  stage: { height: 240, alignItems: 'center', justifyContent: 'center' },
  layer: { position: 'absolute' },
  text: { alignItems: 'center', gap: space.sm },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    alignSelf: 'stretch',
    backgroundColor: colors.sandLight,
    borderRadius: radius.lg,
    padding: space.md,
  },
  check: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm },
  xpChip: { backgroundColor: colors.gold, borderRadius: radius.pill, paddingHorizontal: space.lg },
  bonusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.goldGlow,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
  },
  titleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.sunset,
    borderRadius: radius.pill,
    paddingHorizontal: space.lg,
    paddingVertical: 2,
    borderBottomWidth: 4,
    borderBottomColor: colors.sunsetDeep,
  },
  fact: { backgroundColor: colors.sandLight, borderRadius: radius.lg, padding: space.md, gap: 2 },
  actions: { alignSelf: 'stretch' },
});
