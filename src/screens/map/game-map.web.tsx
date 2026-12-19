// The map widget in web browsers: Leaflet + free OpenStreetMap tiles.
// Flat and north-up (browsers have no tilt); same props as the phone version in game-map.tsx.
import 'leaflet/dist/leaflet.css';
import './web-map.css';

import L from 'leaflet';
import { useEffect, useImperativeHandle, useMemo, useState } from 'react';
import { Circle, MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet';

import { useI18n } from '@/i18n';
import { isWalking } from '@/lib/nav-camera';
import { hotspotDistance, hotspotSub } from '@/lib/zones';
import { colors } from '@/theme';

import { pickLabels, type GameMapProps } from './game-map-types';
import { FLAG_SVG, GUARDIAN_SVG } from './web-art';

export type { GameMapHandle, GameMapProps } from './game-map-types';

const FOLLOW_ZOOM = 16;

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);


export function GameMap({
  ref,
  me,
  motion,
  zones,
  reports,
  selectedId,
  targetId,
  onSelectZone,
  onSelectReport,
  onPressMap,
  onHeading,
}: GameMapProps) {
  const { t, lang } = useI18n();
  const [map, setMap] = useState<L.Map | null>(null);

  // In browsers the map is flat, north-up and locked on the player: nothing to reset.
  useImperativeHandle(ref, () => ({ resetCamera: () => {}, turnTo: () => {} }), []);
  useEffect(() => onHeading(0), [onHeading]);
  useEffect(() => {
    if (map) map.setView([me.latitude, me.longitude], FOLLOW_ZOOM);
  }, [map, me]);

  // Labels only for nearby hotspots, never overlapping each other or the guardian.
  const labelIds = useMemo(() => {
    if (!map) return new Set<string>();
    const size = map.getSize();
    const items = zones.map((z) => {
      const p = map.latLngToContainerPoint([z.lat, z.lng]);
      return { id: z.id, x: p.x, y: p.y, dist: hotspotDistance(me, z), target: z.id === targetId };
    });
    const pp = map.latLngToContainerPoint([me.latitude, me.longitude]);
    return pickLabels(items, { x: pp.x, y: pp.y }, { w: size.x, h: size.y });
  }, [map, zones, me, targetId]);

  const playerIcon = useMemo(
    () =>
      L.divIcon({
        className: `dg-player${isWalking(motion) ? ' dg-walking' : ''}`,
        html: `<div class="dg-ring"></div><div class="dg-body">${GUARDIAN_SVG}</div>`,
        iconSize: [60, 72],
        iconAnchor: [30, 66],
      }),
    [motion],
  );
  const flagIcon = useMemo(() => L.divIcon({ className: 'dg-flag', html: FLAG_SVG, iconSize: [30, 37], iconAnchor: [15, 35] }), []);

  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 0, isolation: 'isolate' }}>
      <MapContainer
        ref={setMap}
        center={[me.latitude, me.longitude]}
        zoom={FOLLOW_ZOOM}
        zoomControl={false}
        dragging={false}
        scrollWheelZoom={false}
        doubleClickZoom={false}
        touchZoom={false}
        boxZoom={false}
        keyboard={false}
        attributionControl
        style={{ width: '100%', height: '100%', background: colors.sand }}>
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          maxZoom={19}
          className="dg-tiles"
        />
        <MapEvents onClick={onPressMap} />

        {zones.map((z) => {
          const selected = z.id === selectedId || z.id === targetId;
          return (
            <Circle
              key={`c-${z.id}`}
              center={[z.lat, z.lng]}
              radius={z.radius_m}
              pathOptions={{
                color: z.is_special ? colors.gold : colors.teal,
                weight: selected ? 4 : 2.5,
                fillColor: z.is_special ? colors.gold : colors.shore,
                fillOpacity: z.is_special ? 0.22 : selected ? 0.28 : 0.16,
              }}
              eventHandlers={{ click: (e) => (L.DomEvent.stopPropagation(e), onSelectZone(z)) }}
            />
          );
        })}

        {zones.filter((z) => labelIds.has(z.id)).map((z) => {
          const sub = hotspotSub(z, t);
          const icon = L.divIcon({
            className: `dg-label ${z.is_special ? 'dg-label-special' : 'dg-label-personal'}`,
            html: `<b>${z.is_special ? '★ ' : ''}${esc(lang === 'ar' ? z.name_ar : z.name_en)}</b><span>${esc(sub)}</span>`,
            iconSize: undefined,
          });
          return (
            <Marker
              key={`l-${z.id}-${lang}`}
              position={[z.lat, z.lng]}
              icon={icon}
              eventHandlers={{ click: () => onSelectZone(z) }}
            />
          );
        })}

        {reports.map((r) => (
          <Marker
            key={r.id}
            position={[r.lat, r.lng]}
            icon={flagIcon}
            eventHandlers={{ click: () => onSelectReport(r) }}
          />
        ))}

        <Marker position={[me.latitude, me.longitude]} icon={playerIcon} interactive={false} zIndexOffset={1000} />
      </MapContainer>
    </div>
  );
}

function MapEvents({ onClick }: { onClick: () => void }) {
  useMapEvents({ click: onClick });
  return null;
}
