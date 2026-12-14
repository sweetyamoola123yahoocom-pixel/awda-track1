import Svg, { Circle, G, Path } from 'react-native-svg';

import { colors } from '@/theme';

export type SpotType = 'camp' | 'shore' | 'reported';

const fills: Record<SpotType, { body: string; deep: string }> = {
  camp: { body: colors.sunset, deep: colors.sunsetDeep },
  shore: { body: colors.shore, deep: colors.shoreDeep },
  reported: { body: colors.teal, deep: colors.tealDeep },
};

/** The glyph for a spot type, drawn in a 24×24 box. */
export function SpotGlyph({ type, color, size = 24 }: { type: SpotType; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <SpotGlyphPaths type={type} color={color} />
    </Svg>
  );
}

function SpotGlyphPaths({ type, color }: { type: SpotType; color: string }) {
  if (type === 'camp') {
    // Bedouin-style tent
    return (
      <G>
        <Path d="M3 19 L12 5 L21 19 Z" fill={color} />
        <Path d="M12 19 L9.5 19 L12 12 L14.5 19 Z" fill="#ffffff" opacity={0.9} />
        <Path d="M2 19.5 H22" stroke={color} strokeWidth={2} strokeLinecap="round" />
      </G>
    );
  }
  if (type === 'shore') {
    // Two waves
    return (
      <G stroke={color} strokeWidth={2.6} strokeLinecap="round" fill="none">
        <Path d="M3 10 q2.25 -3 4.5 0 t4.5 0 t4.5 0 t4.5 0" />
        <Path d="M3 16 q2.25 -3 4.5 0 t4.5 0 t4.5 0 t4.5 0" />
      </G>
    );
  }
  // Reported: a marker flag
  return (
    <G>
      <Path d="M6 3 V21" stroke={color} strokeWidth={2.4} strokeLinecap="round" />
      <Path d="M7 4 H18 L15.5 8 L18 12 H7 Z" fill={color} />
    </G>
  );
}

/** Map pin: a teardrop in the spot colour, white disc, glyph; gold ring + star for bonus spots. */
export function SpotPin({ type, bonus, selected, size = 1 }: { type: SpotType; bonus?: boolean; selected?: boolean; size?: number }) {
  const f = fills[type];
  const scale = (selected ? 1.18 : 1) * size;
  const w = 52 * scale;
  const h = 64 * scale;
  return (
    <Svg width={w} height={h} viewBox="0 0 52 64">
      {/* soft ground shadow */}
      <Path d="M18 60 a8 3 0 1 0 16 0 a8 3 0 1 0 -16 0" fill="#000" opacity={0.18} />
      {bonus && <Circle cx={26} cy={24} r={23} fill={colors.goldGlow} opacity={0.9} />}
      <Path
        d="M26 59 C26 59 8 39 8 25 A18 18 0 1 1 44 25 C44 39 26 59 26 59 Z"
        fill={f.body}
        stroke={bonus ? colors.gold : f.deep}
        strokeWidth={bonus ? 4 : 2}
      />
      <Circle cx={26} cy={24} r={12.5} fill={colors.paper} />
      <G transform="translate(16 14) scale(0.8333)">
        <SpotGlyphPaths type={type} color={f.deep} />
      </G>
      {bonus && (
        <G transform="translate(34 0)">
          <Circle cx={8} cy={8} r={8} fill={colors.gold} stroke={colors.paper} strokeWidth={2} />
          <Path d="M8 3.2 L9.4 6.4 L12.8 6.6 L10.2 8.8 L11 12.2 L8 10.4 L5 12.2 L5.8 8.8 L3.2 6.6 L6.6 6.4 Z" fill={colors.paper} />
        </G>
      )}
    </Svg>
  );
}
