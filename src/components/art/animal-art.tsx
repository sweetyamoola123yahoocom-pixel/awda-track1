import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';

import type { SpeciesId } from '@/lib/animals';

type Props = { species: SpeciesId; size?: number; silhouette?: boolean };

/**
 * Flat placeholder illustrations of the 8 Al Dhafra animals (100×100).
 * silhouette = every shape in one dark tone, for animals not rescued yet.
 */
export function AnimalArt({ species, size = 120, silhouette }: Props) {
  const Draw = DRAWINGS[species];
  const c = (hex: string) => (silhouette ? '#2C4446' : hex);
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Ellipse cx={50} cy={90} rx={30} ry={5} fill="#000" opacity={silhouette ? 0.08 : 0.15} />
      <G opacity={silhouette ? 0.55 : 1}>
        <Draw c={c} />
      </G>
    </Svg>
  );
}

type DrawProps = { c: (hex: string) => string };

const DRAWINGS: Record<SpeciesId, (p: DrawProps) => React.ReactElement> = {
  arabian_oryx: ({ c }) => (
    <G>
      {/* long straight horns */}
      <Path d="M62 30 L80 2" stroke={c('#3A2A1E')} strokeWidth={3} strokeLinecap="round" />
      <Path d="M66 31 L86 6" stroke={c('#3A2A1E')} strokeWidth={3} strokeLinecap="round" />
      {/* body */}
      <Path d="M18 52 Q20 40 36 40 L62 40 Q70 40 70 50 L70 60 Q66 66 58 64 L28 64 Q18 62 18 52 Z" fill={c('#F7F1E3')} />
      {/* legs with dark socks */}
      <Path d="M26 62 L24 86 M34 62 L33 86 M56 62 L57 86 M64 60 L66 86" stroke={c('#F7F1E3')} strokeWidth={5} strokeLinecap="round" />
      <Path d="M24 78 L24 86 M33 78 L33 86 M57 78 L57 86 M66 78 L66 86" stroke={c('#3A2A1E')} strokeWidth={5} strokeLinecap="round" />
      {/* neck + head with face mask */}
      <Path d="M60 44 L66 28 Q70 24 76 28 L78 38 Q76 44 70 44 Z" fill={c('#F7F1E3')} />
      <Path d="M68 28 Q72 26 76 30 L77 38 L72 36 Z" fill={c('#3A2A1E')} />
      <Circle cx={71} cy={31} r={1.6} fill={c('#FFFFFF')} />
      <Path d="M18 50 Q10 54 12 64" stroke={c('#3A2A1E')} strokeWidth={3} strokeLinecap="round" fill="none" />
    </G>
  ),
  houbara_bustard: ({ c }) => (
    <G>
      <Path d="M20 56 Q22 38 46 38 Q70 38 74 56 Q70 70 48 72 Q26 70 20 56 Z" fill={c('#C9A36A')} />
      <Path d="M30 50 Q46 44 66 52" stroke={c('#8A6A3C')} strokeWidth={3} fill="none" strokeDasharray="3 4" />
      <Path d="M62 44 Q64 26 70 20 Q78 16 80 24 Q78 30 72 34 L70 46 Z" fill={c('#E9DDC3')} />
      <Path d="M66 36 Q60 44 64 54" stroke={c('#2A2A2A')} strokeWidth={4} fill="none" strokeLinecap="round" />
      <Path d="M80 22 L88 24 L80 26 Z" fill={c('#5A4A3A')} />
      <Circle cx={75} cy={22} r={1.8} fill={c('#2A2A2A')} />
      <Path d="M72 18 Q70 10 76 12" stroke={c('#FFFFFF')} strokeWidth={2} fill="none" />
      <Path d="M40 70 L38 88 M52 70 L54 88" stroke={c('#B8925A')} strokeWidth={3.5} strokeLinecap="round" />
    </G>
  ),
  sand_gazelle: ({ c }) => (
    <G>
      <Path d="M64 26 Q62 10 70 4" stroke={c('#4A3A2A')} strokeWidth={3} fill="none" strokeLinecap="round" />
      <Path d="M68 27 Q68 12 76 7" stroke={c('#4A3A2A')} strokeWidth={3} fill="none" strokeLinecap="round" />
      <Path d="M20 52 Q22 42 34 42 L58 42 Q66 42 66 52 Q64 62 54 62 L30 62 Q20 60 20 52 Z" fill={c('#E3C28E')} />
      <Path d="M24 58 L58 58" stroke={c('#FFF6E3')} strokeWidth={5} strokeLinecap="round" />
      <Path d="M28 60 L26 86 M36 60 L36 86 M54 60 L55 86 M60 58 L62 86" stroke={c('#E3C28E')} strokeWidth={4} strokeLinecap="round" />
      <Path d="M58 46 L64 30 Q68 24 74 28 L78 36 Q74 42 68 42 Z" fill={c('#E3C28E')} />
      <Circle cx={70} cy={31} r={1.6} fill={c('#2A2A2A')} />
      <Path d="M20 48 L14 44" stroke={c('#4A3A2A')} strokeWidth={3} strokeLinecap="round" />
    </G>
  ),
  arabian_red_fox: ({ c }) => (
    <G>
      <Path d="M14 70 Q4 52 20 46 Q30 48 30 60" fill={c('#D9733A')} />
      <Path d="M8 58 Q6 52 12 50" stroke={c('#FFF6E3')} strokeWidth={4} fill="none" strokeLinecap="round" />
      <Path d="M24 60 Q26 46 44 46 L58 46 Q66 50 64 62 Q60 70 48 70 L32 70 Q24 68 24 60 Z" fill={c('#D9733A')} />
      <Path d="M32 68 L32 86 M42 70 L42 86 M54 68 L55 86 M60 64 L62 86" stroke={c('#8A3F1C')} strokeWidth={4} strokeLinecap="round" />
      <Path d="M56 50 L58 28 L66 38 L74 28 L76 50 Q66 60 56 50 Z" fill={c('#D9733A')} />
      <Path d="M60 50 Q66 58 72 50 L66 62 Z" fill={c('#FFF6E3')} />
      <Circle cx={62} cy={44} r={1.6} fill={c('#2A2A2A')} />
      <Circle cx={70} cy={44} r={1.6} fill={c('#2A2A2A')} />
      <Circle cx={66} cy={56} r={2} fill={c('#2A2A2A')} />
    </G>
  ),
  dhub_lizard: ({ c }) => (
    <G>
      <Path d="M14 74 Q30 60 40 64" stroke={c('#B5A04A')} strokeWidth={9} fill="none" strokeLinecap="round" />
      <Ellipse cx={54} cy={62} rx={20} ry={12} fill={c('#C7B25A')} />
      <Path d="M40 60 Q54 54 68 60" stroke={c('#8C7A30')} strokeWidth={2.5} fill="none" strokeDasharray="2 3" />
      <Ellipse cx={78} cy={56} rx={10} ry={8} fill={c('#C7B25A')} />
      <Circle cx={82} cy={53} r={1.8} fill={c('#2A2A2A')} />
      <Path d="M40 70 L34 80 M48 72 L48 82 M62 72 L66 82 M68 68 L74 78" stroke={c('#A8923E')} strokeWidth={4} strokeLinecap="round" />
    </G>
  ),
  green_sea_turtle: ({ c }) => (
    <G>
      <Path d="M24 48 L8 36 Q6 44 16 54 Z" fill={c('#4E8F5C')} />
      <Path d="M24 66 L10 80 Q20 82 28 72 Z" fill={c('#4E8F5C')} />
      <Path d="M70 46 L88 34 Q90 44 80 54 Z" fill={c('#4E8F5C')} />
      <Path d="M70 66 L84 80 Q74 82 66 72 Z" fill={c('#4E8F5C')} />
      <Ellipse cx={47} cy={57} rx={28} ry={21} fill={c('#5E7F3A')} />
      <Path d="M47 38 L47 76 M24 52 L70 52 M28 64 L66 64" stroke={c('#3E5A24')} strokeWidth={2.5} />
      <Ellipse cx={47} cy={57} rx={28} ry={21} fill="none" stroke={c('#C9B46A')} strokeWidth={3} />
      <Ellipse cx={82} cy={58} rx={10} ry={8} fill={c('#6FA66C')} />
      <Circle cx={86} cy={55} r={1.8} fill={c('#2A2A2A')} />
    </G>
  ),
  greater_flamingo: ({ c }) => (
    <G>
      <Path d="M48 64 L46 92 M54 64 L62 78 L56 92" stroke={c('#E07A8F')} strokeWidth={3} fill="none" strokeLinecap="round" />
      <Ellipse cx={46} cy={54} rx={20} ry={13} fill={c('#F4A3B5')} />
      <Path d="M28 50 Q40 46 50 52" stroke={c('#2A2A2A')} strokeWidth={3} fill="none" strokeLinecap="round" />
      <Path d="M62 50 Q74 40 66 26 Q60 14 70 10" stroke={c('#F4A3B5')} strokeWidth={6} fill="none" strokeLinecap="round" />
      <Circle cx={72} cy={11} r={6} fill={c('#F4A3B5')} />
      <Path d="M76 10 Q84 12 82 20 L78 16 Z" fill={c('#2A2A2A')} />
      <Circle cx={72} cy={9} r={1.4} fill={c('#2A2A2A')} />
    </G>
  ),
  ghost_crab: ({ c }) => (
    <G>
      <Path d="M26 64 L12 74 M28 70 L16 82 M74 64 L88 74 M72 70 L84 82" stroke={c('#E6D3AE')} strokeWidth={4} strokeLinecap="round" />
      <Ellipse cx={50} cy={60} rx={26} ry={16} fill={c('#EFE0C2')} />
      <Path d="M28 52 L18 38 Q12 32 18 28 Q26 30 26 40 Z" fill={c('#EFE0C2')} />
      <Path d="M72 52 L82 38 Q88 32 82 28 Q74 30 74 40 Z" fill={c('#EFE0C2')} />
      <Path d="M42 46 L40 32 M58 46 L60 32" stroke={c('#E6D3AE')} strokeWidth={3} strokeLinecap="round" />
      <Circle cx={40} cy={30} r={4} fill={c('#2A2A2A')} />
      <Circle cx={60} cy={30} r={4} fill={c('#2A2A2A')} />
      <Circle cx={41} cy={29} r={1.2} fill={c('#FFFFFF')} />
      <Circle cx={61} cy={29} r={1.2} fill={c('#FFFFFF')} />
    </G>
  ),
};
