import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Circle, Marker } from 'react-native-maps';

import { AppText } from '@/components/app-text';
import { SpotPin } from '@/components/art/spot-pin';
import { StarIcon } from '@/components/icons';
import { useI18n } from '@/i18n';
import { daysLeft, type Report, type Zone } from '@/lib/zones';
import { colors, radius } from '@/theme';

type Props = {
  zones: Zone[];
  reports: Report[];
  selectedId: string | null;
  onSelectZone: (z: Zone) => void;
  onSelectReport: (r: Report) => void;
};

/** Zones as coloured circles on the ground with a name label; reported litter as small flags. */
export function ZoneLayer({ zones, reports, selectedId, onSelectZone, onSelectReport }: Props) {
  return (
    <>
      {zones.map((z) => {
        const selected = z.id === selectedId;
        const special = z.is_special;
        return (
          <Circle
            key={`c-${z.id}-${selected}`}
            center={{ latitude: z.lat, longitude: z.lng }}
            radius={z.radius_m}
            strokeWidth={selected ? 4 : 2.5}
            strokeColor={special ? colors.gold : colors.teal}
            fillColor={special ? 'rgba(232,185,49,0.22)' : selected ? 'rgba(43,163,160,0.28)' : 'rgba(43,163,160,0.16)'}
            zIndex={special ? 2 : 1}
          />
        );
      })}
      {zones.map((z) => (
        <ZoneLabel key={`l-${z.id}`} zone={z} onPress={() => onSelectZone(z)} />
      ))}
      {reports.map((r) => (
        <FrozenMarker
          key={r.id}
          coordinate={{ latitude: r.lat, longitude: r.lng }}
          anchor={{ x: 0.5, y: 0.93 }}
          selected={r.id === selectedId}
          onPress={() => onSelectReport(r)}>
          <SpotPin type="reported" size={0.7} selected={r.id === selectedId} />
        </FrozenMarker>
      ))}
    </>
  );
}

function ZoneLabel({ zone, onPress }: { zone: Zone; onPress: () => void }) {
  const { t, lang } = useI18n();
  const d = daysLeft(zone);
  const sub = zone.is_special ? t('bestOdds') : d === 0 || d === 1 ? t('lastDay') : t('daysLeft', { days: d ?? 0 });
  return (
    <FrozenMarker
      coordinate={{ latitude: zone.lat, longitude: zone.lng }}
      anchor={{ x: 0.5, y: 0.5 }}
      selected={false}
      redrawKey={lang}
      onPress={onPress}>
      <View style={[styles.label, zone.is_special ? styles.labelSpecial : styles.labelPersonal]}>
        {zone.is_special && <StarIcon size={14} color={colors.goldDeep} />}
        <View>
          <AppText variant="label" color={zone.is_special ? colors.goldDeep : colors.paper} align="center">
            {lang === 'ar' ? zone.name_ar : zone.name_en}
          </AppText>
          <AppText variant="small" color={zone.is_special ? colors.ink : colors.sandLight} align="center">
            {sub}
          </AppText>
        </View>
      </View>
    </FrozenMarker>
  );
}

/** Android caches custom markers: let them redraw briefly after a change, then freeze them. */
function FrozenMarker({
  selected,
  redrawKey,
  children,
  onPress,
  ...rest
}: React.ComponentProps<typeof Marker> & { selected: boolean; redrawKey?: string }) {
  const key = `${selected}-${redrawKey ?? ''}`;
  const [frozenFor, setFrozenFor] = useState<string | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setFrozenFor(key), 700);
    return () => clearTimeout(timer);
  }, [key]);
  return (
    <Marker
      {...rest}
      tracksViewChanges={frozenFor !== key}
      zIndex={selected ? 20 : 5}
      onPress={(e) => {
        e.stopPropagation();
        onPress?.(e);
      }}>
      {children}
    </Marker>
  );
}

const styles = StyleSheet.create({
  label: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderWidth: 2,
  },
  labelPersonal: { backgroundColor: colors.teal, borderColor: colors.tealDeep },
  labelSpecial: { backgroundColor: colors.goldGlow, borderColor: colors.gold },
});
