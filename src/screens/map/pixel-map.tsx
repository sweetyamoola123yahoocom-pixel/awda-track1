// The 'pixel' map engine: a pixel-art city map (MapLibre GL JS + OpenFreeMap tiles) running
// inside a WebView, drawn at low resolution and enlarged with hard pixels.
// The page itself is built by scripts/build-pixel-map.mjs (see scripts/pixel-map/).
// Never import this file directly: game-map.tsx loads it only when WebView is available.
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type ComponentType, type Ref } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { GuardianSprite } from '@/components/art/guardian';
import { useI18n } from '@/i18n';
import { isWalking, NAV_CAMERA, useFacing } from '@/lib/nav-camera';
import { hotspotSub } from '@/lib/zones';

import { LABEL_BOX, LABEL_NEAR_M, PLAYER_BOX, TURN_MS, type GameMapProps } from './game-map-types';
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
  simulateWalk,
  onFatal,
}: Props) {
  const { t, lang } = useI18n();
  const web = useRef<WebView>(null);
  const ready = useRef(false);
  const queue = useRef<object[]>([]);
  const [mapHeight, setMapHeight] = useState(0);

  // Messages to the page wait until the map inside it has loaded.
  const send = useCallback((msg: object) => {
    if (!ready.current || !web.current) {
      queue.current.push(msg);
      return;
    }
    web.current.injectJavaScript(`window.DG && window.DG.receive(${JSON.stringify(msg)}); true;`);
  }, []);

  // The page owns the camera (finger orbit + pinch) and tells us its bearing.
  const [bearing, setBearing] = useState<number>(NAV_CAMERA.bearing);
  const reduceMotion = useReducedMotion();
  useImperativeHandle(
    ref,
    () => ({
      resetCamera: () => send({ type: 'reset' }),
      turnTo: (deg: number) => send({ type: 'turn', bearing: deg, duration: reduceMotion ? 0 : TURN_MS }),
    }),
    [send, reduceMotion],
  );

  const top = Math.round(mapHeight * NAV_CAMERA.playerFromTop);
  const playerY = top + (mapHeight - top) / 2; // screen point the camera centres on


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
      reduceMotion,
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
  }, [zones, reports, selectedId, targetId, reduceMotion, lang, t, send, minute]);

  // The page smooths the GPS fixes into walking and draws the 3D guardian; the camera follows him.
  // Until the 3D guardian has really been drawn (or if he can't be), the app shows the 2D sprite.
  const [guardian3d, setGuardian3d] = useState(false);
  const walking = isWalking(motion);
  const facing = useFacing(motion, bearing);
  useEffect(() => {
    send({ type: 'follow', center: [me.longitude, me.latitude], speed: motion.speed, padTop: top });
  }, [me.latitude, me.longitude, motion.speed, top, send]);
  useEffect(() => {
    send({ type: 'simulate', on: !!simulateWalk });
  }, [simulateWalk, send]);

  const onMessage = (e: WebViewMessageEvent) => {
    let m: { type?: string; id?: string; message?: string; ok?: boolean };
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
      case 'bearing':
        if (typeof (m as { deg?: unknown }).deg === 'number') {
          const deg = (m as { deg: number }).deg;
          setBearing(deg);
          onHeading(deg);
        }
        break;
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
      case 'avatar':
        setGuardian3d(m.ok === true);
        if (__DEV__ && !m.ok) console.warn('3D guardian:', m.message);
        break;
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
        zoomRange: NAV_CAMERA.zoomRange,
        bearing: NAV_CAMERA.bearing,
        degPerPoint: NAV_CAMERA.degPerPoint,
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
      {mapHeight > 0 && !guardian3d && (
        <View pointerEvents="none" style={[styles.player, { top: playerY - SPRITE * 1.5 }]}>
          <GuardianSprite size={SPRITE} walking={walking} dir={facing} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  web: { flex: 1, backgroundColor: '#E6CC98' },
  player: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
});
