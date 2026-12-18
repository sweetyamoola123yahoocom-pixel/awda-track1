// The 'pixel' map engine: a pixel-art city map (MapLibre GL JS + OpenFreeMap tiles) running
// inside a WebView, drawn at low resolution and enlarged with hard pixels.
// The page itself is built by scripts/build-pixel-map.mjs (see scripts/pixel-map/).
// Never import this file directly: game-map.tsx loads it only when WebView is available.
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type Ref } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { GuardianSprite } from '@/components/art/guardian';
import { useI18n } from '@/i18n';
import { isWalking, NAV_CAMERA, useNavCamera, type CameraTarget } from '@/lib/nav-camera';
import { hotspotSub } from '@/lib/zones';

import { LABEL_BOX, LABEL_NEAR_M, PLAYER_BOX, type GameMapProps } from './game-map-types';
import { GoogleGameMap } from './google-map';
import { PIXEL_MAP_HTML } from './pixel-map-html';
import { FLAG_SVG, GUARDIAN_SVG } from './web-art';

/** Size of one map pixel in real screen pixels (6 ≈ the map drawn at 1/6 resolution: clearly chunky). */
const PIXEL_SIZE = 6;
/** MapLibre uses 512 px tiles: its zoom 16.6 shows what Google shows at 17.6. */
const ZOOM_OFFSET = -1;
const SPRITE = 60;

type Props = GameMapProps & { onFatal: () => void };

// react-native-webview's own prop types merge iPhone/Android/Windows settings in a way newer
// TypeScript rejects, so we describe just the settings we use.
const Web = WebView as unknown as ComponentType<{
  ref?: Ref<WebView>;
  style?: StyleProp<ViewStyle>;
  source: { html: string; baseUrl?: string };
  originWhitelist?: string[];
  injectedJavaScriptBeforeContentLoaded?: string;
  onMessage?: (e: WebViewMessageEvent) => void;
  javaScriptEnabled?: boolean;
  domStorageEnabled?: boolean;
  scrollEnabled?: boolean;
  webviewDebuggingEnabled?: boolean;
  onError?: () => void;
  [platformOnly: string]: unknown;
}>;

// Settings that exist only on one platform (WebView's types don't allow mixing them).
const PLATFORM_PROPS = (onFatal: () => void): object =>
  Platform.OS === 'android'
    ? { overScrollMode: 'never', setSupportMultipleWindows: false, onRenderProcessGone: onFatal }
    : { bounces: false, onContentProcessDidTerminate: onFatal };

/** Pixel map, or the Google map if the pixel map can't start on this device. */
export function PixelGameMap(props: GameMapProps) {
  const [failed, setFailed] = useState(false);
  if (failed) return <GoogleGameMap {...props} />;
  return <PixelMap {...props} onFatal={() => setFailed(true)} />;
}

function PixelMap({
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
  onFatal,
}: Props) {
  const { t, lang } = useI18n();
  const web = useRef<WebView>(null);
  const ready = useRef(false);
  const queue = useRef<object[]>([]);
  const padTop = useRef(0);
  const [mapHeight, setMapHeight] = useState(0);

  // Messages to the page wait until the map inside it has loaded.
  const send = useCallback((msg: object) => {
    if (!ready.current || !web.current) {
      queue.current.push(msg);
      return;
    }
    web.current.injectJavaScript(`window.DG && window.DG.receive(${JSON.stringify(msg)}); true;`);
  }, []);

  // The shared navigation camera drives this map through the same two actions as Google's.
  const target = useMemo<CameraTarget>(
    () => ({
      animateCamera(cam, opts) {
        send({
          type: 'camera',
          center: cam.center ? [cam.center.longitude, cam.center.latitude] : undefined,
          bearing: cam.heading,
          pitch: cam.pitch,
          zoom: cam.zoom != null ? cam.zoom + ZOOM_OFFSET : undefined,
          padTop: padTop.current,
          duration: opts?.duration ?? 300,
        });
      },
      fitToCoordinates(points, opts) {
        send({ type: 'fit', points: points.map((p) => [p.longitude, p.latitude]), padding: opts?.edgePadding ?? 60 });
      },
    }),
    [send],
  );
  const targetRef = useRef<CameraTarget | null>(target);
  useNavCamera(targetRef, me, motion, onHeading);
  const top = Math.round(mapHeight * NAV_CAMERA.playerFromTop);
  const playerY = top + (mapHeight - top) / 2; // screen point the camera centres on

  useEffect(() => {
    padTop.current = top;
  }, [top]);

  // The "moves in …" text changes every minute.
  const [minute, setMinute] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setMinute((m) => m + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  // Hotspots, labels and litter pins (label text in the current language).
  useEffect(() => {
    send({
      type: 'data',
      selectedId,
      targetId,
      rules: { nearM: LABEL_NEAR_M, box: LABEL_BOX, playerBox: PLAYER_BOX },
      zones: zones.map((z) => ({
        id: z.id,
        is_special: z.is_special,
        lat: z.lat,
        lng: z.lng,
        radius_m: z.radius_m,
        title: lang === 'ar' ? z.name_ar : z.name_en,
        sub: hotspotSub(z, t),
      })),
      reports: reports.map((r) => ({ id: r.id, lat: r.lat, lng: r.lng })),
      minute,
    });
  }, [zones, reports, selectedId, targetId, lang, t, send, minute]);

  // The app draws the guardian (sharp sprite); the page only needs where he stands.
  const walking = isWalking(motion);
  useEffect(() => {
    send({ type: 'player', at: [me.longitude, me.latitude] });
  }, [me.latitude, me.longitude, send]);

  const onMessage = (e: WebViewMessageEvent) => {
    let m: { type?: string; id?: string; message?: string };
    try {
      m = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    switch (m.type) {
      case 'ready': {
        ready.current = true;
        const pending = queue.current;
        queue.current = [];
        pending.forEach(send);
        break;
      }
      case 'press':
        onPressMap();
        break;
      case 'zone': {
        const z = zones.find((x) => x.id === m.id);
        if (z) onSelectZone(z);
        break;
      }
      case 'report': {
        const r = reports.find((x) => x.id === m.id);
        if (r) onSelectReport(r);
        break;
      }
      case 'fatal':
        onFatal();
        break;
      case 'error':
        if (__DEV__) console.warn('pixel map:', m.message);
        break;
    }
  };

  // Starting position, passed in before the page runs (computed once so the page never reloads).
  const [init] = useState(
    () =>
      `window.DG_INIT = ${JSON.stringify({
        center: [me.longitude, me.latitude],
        zoom: NAV_CAMERA.zoom + ZOOM_OFFSET,
        pitch: NAV_CAMERA.pitch,
        pixelSize: PIXEL_SIZE,
        locked: true,
        guardianSvg: GUARDIAN_SVG,
        flagSvg: FLAG_SVG,
      })}; true;`,
  );

  return (
    <View style={StyleSheet.absoluteFill} onLayout={(e) => setMapHeight(e.nativeEvent.layout.height)}>
      <Web
        ref={web}
        style={styles.web}
        source={{ html: PIXEL_MAP_HTML, baseUrl: 'https://dhafra-guardians.local/' }}
        originWhitelist={['*']}
        injectedJavaScriptBeforeContentLoaded={init}
        onMessage={onMessage}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        webviewDebuggingEnabled={__DEV__}
        onError={onFatal}
        {...PLATFORM_PROPS(onFatal)}
      />

      {/* The guardian stands still on screen while the map moves under him. */}
      {mapHeight > 0 && (
        <View pointerEvents="none" style={[styles.player, { top: playerY - SPRITE * 1.5 }]}>
          <GuardianSprite size={SPRITE} walking={walking} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  web: { flex: 1, backgroundColor: '#E6CC98' },
  player: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
});
