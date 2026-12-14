import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { AnimalArt } from '@/components/art/animal-art';
import { GameButton } from '@/components/game-button';
import { BackIcon, StarIcon } from '@/components/icons';
import { Screen } from '@/components/screen';
import { useI18n } from '@/i18n';
import type { StringKey } from '@/i18n/strings';
import { ANIMALS, type Animal } from '@/lib/animals';
import { supabase } from '@/lib/supabase';
import { colors, radius, rarityColors, space, type Rarity } from '@/theme';

type Stats = { counts: Record<string, number>; rescued: number; cleanups: number };

const RARITY_LABEL: Record<Rarity, StringKey> = {
  common: 'rarityCommon',
  rare: 'rarityRare',
  legendary: 'rarityLegendary',
};
const ORDER: Rarity[] = ['legendary', 'rare', 'common'];
const SORTED = [...ANIMALS].sort(
  (a, b) => a.habitat.localeCompare(b.habitat) || ORDER.indexOf(a.rarity) - ORDER.indexOf(b.rarity),
);

async function loadStats(): Promise<Stats> {
  const [animals, cleanups] = await Promise.all([
    supabase.from('rescued_animals').select('species'),
    supabase.from('cleanups').select('id', { count: 'exact', head: true }).eq('status', 'passed'),
  ]);
  if (animals.error) throw animals.error;
  if (cleanups.error) throw cleanups.error;
  const counts: Record<string, number> = {};
  for (const r of animals.data ?? []) counts[r.species] = (counts[r.species] ?? 0) + 1;
  return { counts, rescued: animals.data?.length ?? 0, cleanups: cleanups.count ?? 0 };
}

export function CollectionScreen() {
  const { t, isRTL } = useI18n();
  const insets = useSafeAreaInsets();
  const [stats, setStats] = useState<Stats | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    loadStats()
      .then(setStats)
      .catch(() => setFailed(true));
  }, []);
  useFocusEffect(load);

  const found = stats ? ANIMALS.filter((a) => (stats.counts[a.id] ?? 0) > 0).length : 0;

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
          <GameButton label={t('tryAgain')} size="md" onPress={load} />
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

          {stats.rescued === 0 && (
            <AppText variant="small" color={colors.inkSoft} align="center">
              {t('collectionHint')}
            </AppText>
          )}

          <View style={styles.grid}>
            {SORTED.map((a, i) => (
              <AnimalCard key={a.id} animal={a} count={stats.counts[a.id] ?? 0} index={i} />
            ))}
          </View>
        </ScrollView>
      )}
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

function AnimalCard({ animal, count, index }: { animal: Animal; count: number; index: number }) {
  const { t, lang } = useI18n();
  const owned = count > 0;
  const tint = rarityColors[animal.rarity].main;
  return (
    <Animated.View
      entering={FadeInDown.delay(60 * index).springify()}
      style={[styles.card, owned ? { borderColor: tint } : styles.cardLocked]}>
      <View style={[styles.cardArt, { backgroundColor: owned ? colors.paper : colors.sandDeep }]}>
        <AnimalArt species={animal.id} size={104} silhouette={!owned} />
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
  statsRow: { flexDirection: 'row', alignItems: 'center' },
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
});
