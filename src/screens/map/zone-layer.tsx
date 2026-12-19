import { useEffect, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import { StyleSheet, View } from 'react-native';
import { Circle, Marker } from 'react-native-maps';

import { AppText } from '@/components/app-text';
import { SpotPin } from '@/components/art/spot-pin';
import { StarIcon } from '@/components/icons';
import { useI18n } from '@/i18n';
import { hotspotSub, type Report, type Zone } from '@/lib/zones';
import { colors, radius } from '@/theme';

type Props = {
  zones: Zone[];
  reports: Report[];
  selectedId: string | null;
  targetId: string | null;
  /** Hotspots whose label card fits on screen right now. */
  labelIds: Set<string>;
  onSelectZone: (z: Zone) => void;
  onSelectReport: (r: Report) => void;
};

/** Hotspots as coloured circles on the ground with a name label; reported litter as small flags. */
export function ZoneLayer({ zones, reports, selectedId, targetId, labelIds, onSelectZone, onSelectReport }: Props) {
  return (
    <>
      {zones.map((z) => {
        const selected = z.id === selectedId || z.id === targetId;
        const special = z.is_special;
        return (
          <Circle
            key={`c-${z.id}-${selected}`}
            center={{ latitude: z.lat, longitude: z.lng }}
            radius={z.radius_m}
            strokeWidth={selected ? 5 : 2.5}
            strokeColor={special ? colors.gold : colors.teal}
            fillColor={special ? 'rgba(232,185,49,0.22)' : selected ? 'rgba(43,163,160,0.28)' : 'rgba(43,163,160,0.16)'}
            zIndex={special ? 2 : 1}
          />
        );
      })}
      <TargetBurst zone={zones.find((z) => z.id === targetId) ?? null} />
      {zones
        .filter((z) => labelIds.has(z.id))
        .map((z) => (
          <ZoneLabel key={`l-${z.id}`} zone={z} target={z.id === targetId} onPress={() => onSelectZone(z)} />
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

/** When a new target is chosen, a ring grows out of it and fades, once (skipped with Reduce Motion). */
function TargetBurst({ zone }: { zone: Zone | null }) {
  const reduceMotion = useReducedMotion();
  const [k, setK] = useState<number | null>(null);
  const id = zone?.id ?? null;
  useEffect(() => {
    if (!id || reduceMotion) return;
    const start = Date.now();
    let raf = 0;
    const step = () => {
      const p = (Date.now() - start) / 1100;
      setK(p >= 1 ? null : p);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [id, reduceMotion]);
  if (!zone || k == null) return null;
  const e = 1 - (1 - k) ** 3;
  const special = zone.is_special;
  return (
    <Circle
      center={{ latitude: zone.lat, longitude: zone.lng }}
      radius={zone.radius_m * (1 + 0.45 * e)}
      strokeWidth={6}
      strokeColor={special ? `rgba(242,201,76,${(1 - k).toFixed(2)})` : `rgba(63,193,188,${(1 - k).toFixed(2)})`}
      fillColor="transparent"
      zIndex={3}
    />
  );
}

function ZoneLabel({ zone, target, onPress }: { zone: Zone; target: boolean; onPress: () => void }) {
  const { t, lang } = useI18n();
  const sub = hotspotSub(zone, t);
  return (
    <FrozenMarker
      coordinate={{ latitude: zone.lat, longitude: zone.lng }}
      anchor={{ x: 0.5, y: 0.5 }}
      selected={false}
      redrawKey={`${lang}-${sub}-${target}`}
      onPress={onPress}>
      <View style={[styles.label, zone.is_special ? styles.labelSpecial : styles.labelPersonal, target && styles.labelTarget]}>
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
  labelTarget: { borderWidth: 3, borderColor: colors.sunset },
});
