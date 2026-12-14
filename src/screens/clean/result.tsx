import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { AppText } from '@/components/app-text';
import { GameButton } from '@/components/game-button';
import { Screen } from '@/components/screen';
import { useI18n } from '@/i18n';
import type { CleanupResult } from '@/lib/cleanup';
import { colors, radius, space } from '@/theme';

type Props = {
  result: Exclude<CleanupResult, { status: 'error' }>;
  onPrimary: () => void;
  onRetry: () => void;
  onDone: () => void;
};

export function Result({ result, onPrimary, onRetry, onDone }: Props) {
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const passed = result.status === 'passed';
  const reason = lang === 'ar' ? result.reason_ar : result.reason_en;

  const pop = useSharedValue(0);
  const spin = useSharedValue(0);
  useEffect(() => {
    Haptics.notificationAsync(
      passed ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning,
    ).catch(() => {});
    pop.value = withSpring(1, { damping: 9, stiffness: 140 });
    if (passed) spin.value = withDelay(200, withRepeat(withTiming(1, { duration: 9000, easing: Easing.linear }), -1));
  }, [passed, pop, spin]);

  const badgeStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const raysStyle = useAnimatedStyle(() => ({
    opacity: pop.value,
    transform: [{ rotate: `${spin.value * 360}deg` }, { scale: 0.6 + pop.value * 0.4 }],
  }));

  return (
    <Screen style={[styles.root, { paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.xl }]}>
      <View style={styles.hero}>
        {passed && (
          <Animated.View style={[styles.rays, raysStyle]}>
            <Rays />
          </Animated.View>
        )}
        <Animated.View style={badgeStyle}>{passed ? <PassBadge /> : <FailBadge />}</Animated.View>
      </View>

      <Animated.View entering={FadeInDown.delay(250).springify()} style={styles.text}>
        <AppText variant="display" color={passed ? colors.teal : colors.sunsetDeep} align="center">
          {passed ? t('passTitle') : t('failTitle')}
        </AppText>
        {passed && !!result.litter_items && (
          <AppText variant="heading" color={colors.ink} align="center">
            {t('litterCount', { count: result.litter_items })}
          </AppText>
        )}
        {!!reason && (
          <View style={styles.reason}>
            <AppText color={colors.ink} align="center">
              {reason}
            </AppText>
          </View>
        )}
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(450).springify()} style={styles.actions}>
        {passed ? (
          <GameButton label={t('meetAnimal')} tone="gold" onPress={onPrimary} />
        ) : (
          <>
            <GameButton label={t('tryAgainClean')} onPress={onRetry} />
            <GameButton label={t('backToMap')} tone="sand" onPress={onDone} />
          </>
        )}
      </Animated.View>
    </Screen>
  );
}

function Rays() {
  const rays = Array.from({ length: 12 }, (_, i) => i * 30);
  return (
    <Svg width={320} height={320} viewBox="-160 -160 320 320">
      <G>
        {rays.map((deg) => (
          <Path key={deg} d="M-14 -60 L0 -158 L14 -60 Z" fill={colors.goldGlow} opacity={0.85} transform={`rotate(${deg})`} />
        ))}
      </G>
      <Circle r={86} fill={colors.goldGlow} opacity={0.5} />
    </Svg>
  );
}

function PassBadge() {
  return (
    <Svg width={150} height={150} viewBox="0 0 150 150">
      <Circle cx={75} cy={79} r={66} fill={colors.tealDeep} />
      <Circle cx={75} cy={73} r={66} fill={colors.teal} />
      <Circle cx={75} cy={73} r={54} fill={colors.shore} />
      <Path d="M48 74 L67 93 L104 55" stroke={colors.paper} strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

function FailBadge() {
  return (
    <Svg width={130} height={130} viewBox="0 0 130 130">
      <Circle cx={65} cy={69} r={58} fill={colors.sunsetDeep} />
      <Circle cx={65} cy={63} r={58} fill={colors.sunset} />
      <Path d="M65 35 V72" stroke={colors.paper} strokeWidth={13} strokeLinecap="round" />
      <Circle cx={65} cy={94} r={7.5} fill={colors.paper} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.xl },
  hero: { height: 300, alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch' },
  rays: { position: 'absolute' },
  text: { gap: space.md, alignSelf: 'stretch', alignItems: 'center' },
  reason: { backgroundColor: colors.sandLight, borderRadius: radius.lg, padding: space.lg, alignSelf: 'stretch' },
  actions: { alignSelf: 'stretch', gap: space.md },
});
