import * as Haptics from 'expo-haptics';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius } from '@/theme';

import { AppText } from './app-text';

type Tone = 'sunset' | 'teal' | 'gold' | 'sand';

const tones: Record<Tone, { face: string; lip: string; text: string }> = {
  sunset: { face: colors.sunset, lip: colors.sunsetDeep, text: colors.paper },
  teal: { face: colors.teal, lip: colors.tealDeep, text: colors.paper },
  gold: { face: colors.gold, lip: colors.goldDeep, text: colors.ink },
  sand: { face: colors.sandLight, lip: colors.sandShadow, text: colors.teal },
};

const LIP = 6;

type Props = {
  label: string;
  onPress?: () => void;
  tone?: Tone;
  size?: 'md' | 'lg';
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** Chunky game button: a coloured face sitting on a darker "lip" that sinks when pressed. */
export function GameButton({ label, onPress, tone = 'sunset', size = 'lg', loading, disabled, icon, style }: Props) {
  const [down, setDown] = useState(false);
  const c = tones[tone];
  const inactive = disabled || loading;
  const height = size === 'lg' ? 60 : 48;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPressIn={() => {
        setDown(true);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }}
      onPressOut={() => setDown(false)}
      onPress={onPress}
      style={[{ height: height + LIP, opacity: disabled ? 0.55 : 1 }, style]}>
      <View style={[styles.lip, { backgroundColor: c.lip, top: LIP, height }]} />
      <View
        style={[
          styles.face,
          { backgroundColor: c.face, height, transform: [{ translateY: down ? LIP - 1 : 0 }] },
        ]}>
        <View style={styles.shine} />
        {loading ? (
          <ActivityIndicator color={c.text} />
        ) : (
          <View style={styles.row}>
            {icon}
            <AppText variant={size === 'lg' ? 'heading' : 'label'} color={c.text} align="center">
              {label}
            </AppText>
          </View>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  lip: { position: 'absolute', left: 0, right: 0, borderRadius: radius.lg },
  face: {
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    overflow: 'hidden',
  },
  shine: {
    position: 'absolute',
    top: 4,
    left: 14,
    right: 14,
    height: 10,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
