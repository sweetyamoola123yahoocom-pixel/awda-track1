import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { SpotGlyph } from '@/components/art/spot-pin';
import { GameButton } from '@/components/game-button';
import { CloseIcon, StarIcon } from '@/components/icons';
import { useI18n } from '@/i18n';
import { isInside, timeLeftText, type Report, type Zone } from '@/lib/zones';
import { colors, radius, space } from '@/theme';
import { distanceMeters, formatDistance, type LatLng } from '@/utils/geo';

export type Selection = { kind: 'zone'; zone: Zone } | { kind: 'report'; report: Report };

type Props = {
  selection: Selection;
  me: LatLng | null;
  testMode: boolean;
  onClean: (zoneId: string | null) => void;
  onClose: () => void;
};

export function ZoneSheet({ selection, me, testMode, onClean, onClose }: Props) {
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();

  let title: string;
  let lines: string[] = [];
  let chip: { text: string; gold: boolean } | null = null;
  let button: { label: string; zoneId: string | null } = { label: t('cleanHere'), zoneId: null };
  let accent: string = colors.teal;
  let glyph: 'camp' | 'reported' = 'camp';

  if (selection.kind === 'zone') {
    const z = selection.zone;
    const inside = isInside(me, z);
    title = lang === 'ar' ? z.name_ar : z.name_en;
    accent = z.is_special ? colors.gold : colors.shore;
    chip = { text: z.is_special ? t('bestOdds') : t('betterOdds'), gold: z.is_special };
    lines.push(
      z.is_special
        ? `${t('specialZone')} · ${t('changesIn', { time: timeLeftText(z, t) })}`
        : t('movesIn', { time: timeLeftText(z, t) }),
    );
    if (inside) {
      lines.push(t('youreInside'));
      button = { label: t('cleanInZone'), zoneId: z.id };
    } else {
      if (me) {
        const edge = Math.max(0, distanceMeters(me, { latitude: z.lat, longitude: z.lng }) - z.radius_m);
        lines.push(t('toZone', { distance: formatDistance(edge, lang) }));
      }
      // ⚠️ TEST MODE: lets testers pretend to be inside this zone.
      button = testMode ? { label: t('cleanPretend'), zoneId: z.id } : { label: t('cleanHere'), zoneId: null };
      if (!testMode) lines.push(t('goInside'));
    }
  } else {
    const r = selection.report;
    title = t('reportedLitter');
    glyph = 'reported';
    if (me) lines.push(t('away', { distance: formatDistance(distanceMeters(me, { latitude: r.lat, longitude: r.lng }), lang) }));
    lines.push(t('reportedBody'));
  }

  return (
    <Animated.View
      entering={SlideInDown.springify().damping(18)}
      exiting={SlideOutDown.duration(180)}
      style={[styles.sheet, { paddingBottom: insets.bottom + space.lg }]}>
      <View style={styles.handle} />
      <View style={styles.row}>
        <View style={[styles.disc, { backgroundColor: accent }]}>
          {selection.kind === 'zone' && selection.zone.is_special ? (
            <StarIcon size={30} color={colors.paper} />
          ) : (
            <SpotGlyph type={glyph} color={colors.paper} size={30} />
          )}
        </View>
        <View style={styles.flex}>
          <AppText variant="title" color={colors.ink} numberOfLines={1}>
            {title}
          </AppText>
          {lines[0] && (
            <AppText variant="label" color={colors.inkSoft}>
              {lines[0]}
            </AppText>
          )}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t('close')} onPress={onClose} hitSlop={12} style={styles.close}>
          <CloseIcon size={18} color={colors.teal} />
        </Pressable>
      </View>

      {(chip || lines.length > 1) && (
        <View style={styles.chips}>
          {chip && (
            <View style={[styles.chip, chip.gold && styles.goldChip]}>
              <StarIcon size={14} color={chip.gold ? colors.goldDeep : colors.teal} />
              <AppText variant="label" color={chip.gold ? colors.goldDeep : colors.teal}>
                {chip.text}
              </AppText>
            </View>
          )}
          {lines.slice(1).map((l) => (
            <AppText key={l} variant="small" color={colors.ink}>
              {l}
            </AppText>
          ))}
        </View>
      )}

      <GameButton label={button.label} onPress={() => onClean(button.zoneId)} />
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
  chips: { gap: space.sm },
  chip: {
    alignSelf: 'flex-start',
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
