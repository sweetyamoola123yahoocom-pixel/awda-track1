// The map widget in web browsers: Leaflet + free OpenStreetMap tiles.
// Flat and north-up (browsers have no tilt); same props as the phone version in game-map.tsx.
import 'leaflet/dist/leaflet.css';
import './web-map.css';

import L from 'leaflet';
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Circle, MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet';

import { useI18n } from '@/i18n';
import { isWalking, type CameraMode } from '@/lib/nav-camera';
import { daysLeft } from '@/lib/zones';
import { colors } from '@/theme';

import type { GameMapProps } from './game-map';
import { GUARDIAN_SVG } from './web-art';

export type { GameMapHandle, GameMapProps } from './game-map';

const FOLLOW_ZOOM = 16;

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const FLAG_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="30" height="37" viewBox="0 0 52 64"><path d="M18 60 a8 3 0 1 0 16 0 a8 3 0 1 0 -16 0" fill="#000" opacity=".18"/><path d="M26 59 C26 59 8 39 8 25 A18 18 0 1 1 44 25 C44 39 26 59 26 59 Z" fill="${colors.teal}" stroke="${colors.tealDeep}" stroke-width="2"/><circle cx="26" cy="24" r="12.5" fill="${colors.paper}"/><g transform="translate(16 14) scale(.8333)"><path d="M6 3 V21" stroke="${colors.tealDeep}" stroke-width="2.4" stroke-linecap="round"/><path d="M7 4 H18 L15.5 8 L18 12 H7 Z" fill="${colors.tealDeep}"/></g></svg>`;

export function GameMap({
  ref,
  me,
  motion,
  zones,
  reports,
  selectedId,
  onSelectZone,
  onSelectReport,
  onPressMap,
  onModeChange,
}: GameMapProps) {
  const { t, lang } = useI18n();
  const [map, setMap] = useState<L.Map | null>(null);
  const [mode, setMode] = useState<CameraMode>('follow');
  const modeRef = useRef(mode);

  useEffect(() => {
    modeRef.current = mode;
    onModeChange(mode);
  }, [mode, onModeChange]);

  // Follow mode: keep the player centred.
  useEffect(() => {
    if (map && mode === 'follow') map.setView([me.latitude, me.longitude], Math.max(map.getZoom(), FOLLOW_ZOOM));
  }, [map, mode, me]);

  useImperativeHandle(
    ref,
    () => ({
      focusZone(z) {
        setMode('free');
        map?.fitBounds(L.latLng(z.lat, z.lng).toBounds(z.radius_m * 2.6), { animate: true });
      },
      recenter() {
        setMode('follow');
      },
      toggleOverview(points) {
        if (modeRef.current === 'overview') return setMode('follow');
        setMode('overview');
        if (map && points.length > 0) {
          map.fitBounds(L.latLngBounds(points.map((p) => [p.latitude, p.longitude])), {
            paddingTopLeft: [40, 120],
            paddingBottomRight: [40, 200],
            animate: true,
          });
        }
      },
    }),
    [map],
  );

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
        attributionControl
        style={{ width: '100%', height: '100%', background: colors.sand }}>
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          maxZoom={19}
          className="dg-tiles"
        />
        <MapEvents onDrag={() => setMode((m) => (m === 'follow' ? 'free' : m))} onClick={onPressMap} />

        {zones.map((z) => {
          const selected = z.id === selectedId;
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

        {zones.map((z) => {
          const d = daysLeft(z);
          const sub = z.is_special ? t('bestOdds') : d === 0 || d === 1 ? t('lastDay') : t('daysLeft', { days: d ?? 0 });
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

function MapEvents({ onDrag, onClick }: { onDrag: () => void; onClick: () => void }) {
  useMapEvents({ dragstart: onDrag, click: onClick });
  return null;
}
