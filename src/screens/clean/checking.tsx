import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { AppText } from '@/components/app-text';
import { Screen } from '@/components/screen';
import { useI18n } from '@/i18n';
import type { StringKey } from '@/i18n/strings';
import { colors, radius, space } from '@/theme';

const MESSAGES: StringKey[] = ['checking1', 'checking2', 'checking3', 'checking4'];
const THUMB_H = 200;

/** Shown while photos upload and the AI checks them: a scan line sweeps both photos. */
export function Checking({ beforeUri, afterUri }: { beforeUri: string; afterUri: string }) {
  const { t } = useI18n();
  const [msg, setMsg] = useState(0);
  const scan = useSharedValue(0);

  useEffect(() => {
    scan.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 1100, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
    );
    const timer = setInterval(() => setMsg((m) => Math.min(m + 1, MESSAGES.length - 1)), 2600);
    return () => clearInterval(timer);
  }, [scan]);

  const lineStyle = useAnimatedStyle(() => ({ transform: [{ translateY: scan.value * (THUMB_H - 6) }] }));

  return (
    <Screen style={styles.root}>
      <View style={styles.thumbs}>
        {[beforeUri, afterUri].map((uri, i) => (
          <View key={uri} style={styles.thumb}>
            <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
            <Animated.View style={[styles.scanLine, lineStyle]} />
            <View style={[styles.tag, { backgroundColor: i === 0 ? colors.sunset : colors.shore }]}>
              <AppText variant="small" color={colors.paper}>
                {i === 0 ? t('labelBefore') : t('labelAfter')}
              </AppText>
            </View>
          </View>
        ))}
      </View>
      <AppText variant="title" color={colors.teal} align="center" accessibilityLiveRegion="polite">
        {t(MESSAGES[msg])}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', gap: space.xxl, padding: space.xl },
  thumbs: { flexDirection: 'row', gap: space.md },
  thumb: {
    width: 150,
    height: THUMB_H,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.sandDeep,
    borderWidth: 4,
    borderColor: colors.paper,
  },
  scanLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 6,
    backgroundColor: colors.goldGlow,
    shadowColor: colors.gold,
    shadowOpacity: 1,
    shadowRadius: 10,
    elevation: 4,
  },
  tag: { position: 'absolute', bottom: 8, start: 8, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 2 },
});
