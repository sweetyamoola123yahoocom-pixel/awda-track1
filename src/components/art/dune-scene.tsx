import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { colors } from '@/theme';

/** Sunset over Al Dhafra dunes, with a lone ghaf tree. Fills its container. */
export function DuneScene({ height }: { height: number }) {
  return (
    <Svg width="100%" height={height} viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice">
      <Defs>
        <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#E9603A" />
          <Stop offset="0.55" stopColor="#F59A4E" />
          <Stop offset="1" stopColor="#F8C98A" />
        </LinearGradient>
        <RadialGradient id="sunGlow" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor={colors.goldGlow} stopOpacity="0.9" />
          <Stop offset="1" stopColor={colors.goldGlow} stopOpacity="0" />
        </RadialGradient>
        <LinearGradient id="front" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#EFD5A3" />
          <Stop offset="1" stopColor={colors.sand} />
        </LinearGradient>
      </Defs>

      <Rect x="0" y="0" width="400" height="300" fill="url(#sky)" />
      <Circle cx="268" cy="150" r="90" fill="url(#sunGlow)" />
      <Circle cx="268" cy="150" r="44" fill={colors.gold} />
      <Circle cx="268" cy="150" r="44" fill={colors.goldGlow} opacity="0.35" />

      {/* Birds */}
      <G stroke={colors.tealDeep} strokeWidth="2.4" strokeLinecap="round" fill="none" opacity="0.75">
        <Path d="M70 70 q7 -7 14 0 q7 -7 14 0" />
        <Path d="M108 92 q5 -5 10 0 q5 -5 10 0" />
      </G>

      {/* Far dunes */}
      <Path d="M0 190 C60 150 120 160 170 178 C230 200 290 140 400 165 L400 300 L0 300 Z" fill="#D98A4E" />
      {/* Mid dunes */}
      <Path d="M0 225 C70 185 140 195 205 215 C265 233 330 190 400 205 L400 300 L0 300 Z" fill={colors.sandDeep} />
      <Path d="M205 215 C265 233 330 190 400 205 L400 300 L300 300 C320 260 280 230 205 215 Z" fill={colors.sandShadow} opacity="0.35" />

      {/* Ghaf tree on the mid dune */}
      {/* Ghaf tree: wide flat umbrella canopy, slim leaning trunk */}
      <G fill={colors.tealDeep}>
        <Path d="M50 208 L54 184 Q56 178 60 176 L62 178 Q58 186 58 208 Z" />
        <Path d="M57 182 L46 176 L48 174 L58 179 Z" />
        <Path d="M22 172 C24 162 40 156 56 158 C70 152 92 156 96 166 C98 174 84 177 60 176 C40 178 20 180 22 172 Z" />
      </G>
      <G stroke={colors.tealDeep} strokeWidth="1.6" strokeLinecap="round" opacity="0.8">
        <Path d="M30 176 L29 182" />
        <Path d="M44 177 L44 184" />
        <Path d="M74 176 L75 183" />
        <Path d="M88 173 L90 179" />
      </G>

      {/* Front dune — blends into the sand card below */}
      <Path d="M0 262 C90 236 170 244 240 258 C300 270 350 250 400 246 L400 300 L0 300 Z" fill="url(#front)" />
    </Svg>
  );
}
