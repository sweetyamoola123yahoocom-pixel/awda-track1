import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { SpotGlyph } from '@/components/art/spot-pin';
import { GameButton } from '@/components/game-button';
import { CloseIcon, StarIcon } from '@/components/icons';
import { useI18n } from '@/i18n';
import type { StringKey } from '@/i18n/strings';
import type { Spot } from '@/lib/spots';
import { colors, radius, space } from '@/theme';
import { formatDistance } from '@/utils/geo';

export const MAX_CLEAN_DISTANCE_M = 200;

const typeTitle: Record<Spot['type'], StringKey> = {
  camp: 'spotCamp',
  shore: 'spotShore',
  reported: 'spotReported',
};
const typeColor: Record<Spot['type'], string> = {
  camp: colors.sunset,
  shore: colors.shore,
  reported: colors.teal,
};

type Props = {
  spot: Spot;
  distance: number | null;
  testMode: boolean;
  onClean: () => void;
  onClose: () => void;
};

export function SpotSheet({ spot, distance, testMode, onClean, onClose }: Props) {
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const title = spot.is_bonus ? ((lang === 'ar' ? spot.name_ar : spot.name_en) ?? t(typeTitle[spot.type])) : t(typeTitle[spot.type]);
  const closeEnough = distance !== null && distance <= MAX_CLEAN_DISTANCE_M;
  const canClean = closeEnough || testMode;

  return (
    <Animated.View
      entering={SlideInDown.springify().damping(18)}
      exiting={SlideOutDown.duration(180)}
      style={[styles.sheet, { paddingBottom: insets.bottom + space.lg }]}>
      <View style={styles.handle} />
      <View style={styles.row}>
        <View style={[styles.disc, { backgroundColor: typeColor[spot.type] }]}>
          <SpotGlyph type={spot.type} color={colors.paper} size={30} />
        </View>
        <View style={styles.flex}>
          <AppText variant="title" color={colors.ink} numberOfLines={1}>
            {title}
          </AppText>
          {distance !== null && (
            <AppText variant="label" color={colors.inkSoft}>
              {t('away', { distance: formatDistance(distance, lang) })}
            </AppText>
          )}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t('close')} onPress={onClose} hitSlop={12} style={styles.close}>
          <CloseIcon size={18} color={colors.teal} />
        </Pressable>
      </View>

      <View style={styles.chips}>
        {spot.is_bonus && (
          <View style={[styles.chip, styles.goldChip]}>
            <StarIcon size={16} color={colors.goldDeep} />
            <AppText variant="label" color={colors.goldDeep}>
              {t('rareBonus')}
            </AppText>
          </View>
        )}
        <View style={styles.chip}>
          <AppText variant="label" color={colors.teal}>
            {spot.habitat === 'shore' ? t('habitatShore') : t('habitatCamp')}
          </AppText>
        </View>
      </View>

      <GameButton label={canClean ? t('cleanThisSpot') : t('getCloser')} onPress={onClean} disabled={!canClean} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.sandLight,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: space.xl,
    paddingTop: space.sm,
    gap: space.md,
    shadowColor: colors.tealDeep,
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -4 },
    elevation: 16,
  },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: colors.sandDeep },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  disc: { width: 56, height: 56, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  close: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.sand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space.md,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.sand,
  },
  goldChip: { backgroundColor: colors.goldGlow },
});
