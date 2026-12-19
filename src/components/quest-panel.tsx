// A pet's quest line: steps with checkmarks and progress, bonus, safety tip and a fact.
// The texts come from the shared config (supabase/functions/_shared/quest-lines.ts).
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { CheckIcon, StarIcon } from '@/components/icons';
import { useI18n } from '@/i18n';
import type { SpeciesId } from '@/lib/animals';
import { levelAfterStep, pick, questLine, QUEST_XP, stepsDone, type QuestProgress } from '@/lib/quests';
import { colors, radius, space } from '@/theme';

export function QuestPanel({
  species,
  progress,
  grown = false,
}: {
  species: SpeciesId;
  progress: QuestProgress | undefined;
  /** The pet is an Adult (Level 10): its line shows as fully completed, title earned. */
  grown?: boolean;
}) {
  const { t, lang } = useI18n();
  const line = questLine(species);
  if (!line) return null;
  const done = stepsDone(species, progress, grown);
  const complete = done >= line.steps.length;
  const factStep = line.steps[Math.min(done, line.steps.length - 1)];

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <AppText variant="heading" color={colors.teal} style={styles.flex}>
          {t('questTitle', { name: pick(line.name, lang) })}
        </AppText>
        <AppText variant="label" color={colors.goldDeep}>
          {t('questCount', { done, total: line.steps.length })}
        </AppText>
      </View>

      {complete ? (
        <View style={styles.titleBadge}>
          <StarIcon size={14} color={colors.goldDeep} />
          <AppText variant="label" color={colors.goldDeep} style={styles.flex}>
            {t('questCompleteGrown')} · {t('questTitleEarned', { title: pick(line.title, lang) })}
          </AppText>
        </View>
      ) : (
        <AppText variant="small" color={colors.inkSoft}>
          {t('questRewards', { step: QUEST_XP.step, title: pick(line.title, lang) })}
        </AppText>
      )}

      {line.steps.map((step, i) => {
        const isDone = i < done;
        const isCurrent = i === done && !complete;
        const have = isCurrent ? Math.min(progress?.progress ?? 0, step.count) : 0;
        return (
          <View key={i} style={[styles.step, isCurrent && styles.stepCurrent]}>
            <View style={[styles.dot, isDone ? styles.dotDone : isCurrent ? styles.dotCurrent : styles.dotLater]}>
              {isDone ? (
                <CheckIcon size={16} color={colors.paper} />
              ) : (
                <AppText variant="label" color={isCurrent ? colors.paper : colors.inkSoft} align="center">
                  {i + 1}
                </AppText>
              )}
            </View>
            <View style={styles.flex}>
              <AppText variant="label" color={isDone ? colors.inkSoft : colors.ink}>
                {pick(step.text, lang)}
              </AppText>
              <AppText variant="small" color={isDone ? colors.inkSoft : colors.goldDeep}>
                {t('questStepGrow', { xp: QUEST_XP.step, level: levelAfterStep(i) })}
              </AppText>
              {isCurrent && step.count > 1 && (
                <View style={styles.barRow}>
                  <View style={styles.bar}>
                    <View style={[styles.barFill, { width: `${(have / step.count) * 100}%` }]} />
                  </View>
                  <AppText variant="small" color={colors.teal}>
                    {t('questProgress', { have, count: step.count })}
                  </AppText>
                </View>
              )}
              {isCurrent && step.bonus && (
                <View style={styles.note}>
                  <StarIcon size={12} color={colors.goldDeep} />
                  <AppText variant="small" color={colors.goldDeep} style={styles.flex}>
                    {t('questBonus', { text: pick(step.bonus.text, lang) })}
                  </AppText>
                </View>
              )}
              {isCurrent && step.safety && (
                <AppText variant="small" color={colors.sunsetDeep}>
                  {t('questSafety', { text: pick(step.safety, lang) })}
                </AppText>
              )}
            </View>
          </View>
        );
      })}

      <View style={styles.fact}>
        <AppText variant="label" color={colors.teal}>
          {t('questFact')}
        </AppText>
        <AppText variant="small" color={colors.ink}>
          {pick(factStep.fact, lang)}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  titleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    backgroundColor: colors.goldGlow,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
  },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, padding: space.xs, borderRadius: radius.md },
  stepCurrent: { backgroundColor: colors.paper },
  dot: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  dotDone: { backgroundColor: colors.success },
  dotCurrent: { backgroundColor: colors.teal },
  dotLater: { backgroundColor: colors.sandDeep },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  bar: { flex: 1, height: 8, borderRadius: radius.pill, backgroundColor: colors.sandDeep, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.gold },
  note: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  fact: { backgroundColor: colors.paper, borderRadius: radius.md, padding: space.sm, gap: 2 },
});
