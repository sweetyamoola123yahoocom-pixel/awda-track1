// Dhafra Guardians design tokens. One source of truth for colour, type and shape.

export const colors = {
  // Warm sand — backgrounds and cards
  sand: '#E9CF9E',
  sandLight: '#F6E7C6',
  sandDeep: '#D9B77A',
  sandShadow: '#B8925A',

  // Sunset orange — main actions, "rare"
  sunset: '#F2762E',
  sunsetDeep: '#C4531B',
  sunsetGlow: '#FFB27A',

  // Deep teal — bars, pins, text on sand
  teal: '#0F5257',
  tealDeep: '#093B3F',
  tealSoft: '#2E7378',

  // Desert gold — legendary, rewards
  gold: '#E8B931',
  goldDeep: '#A97D0C',
  goldGlow: '#FFE49A',

  // Shore turquoise — shore spots
  shore: '#2BA3A0',
  shoreDeep: '#1B7471',

  ink: '#1C2B2D',
  inkSoft: '#56686A',
  paper: '#FFF9EC',
  danger: '#B83A26',
  success: '#2F8A4C',
} as const;

export const fonts = {
  display: 'BalooBhaijaan2_800ExtraBold',
  title: 'BalooBhaijaan2_700Bold',
  body: 'Cairo_400Regular',
  bodySemi: 'Cairo_600SemiBold',
  bodyBold: 'Cairo_700Bold',
} as const;

export const radius = {
  sm: 10,
  md: 16,
  lg: 24,
  xl: 32,
  pill: 999,
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export type Rarity = 'common' | 'rare' | 'legendary';

export const rarityColors: Record<Rarity, { main: string; deep: string; glow: string }> = {
  common: { main: colors.shore, deep: colors.shoreDeep, glow: '#9FE3DF' },
  rare: { main: colors.sunset, deep: colors.sunsetDeep, glow: colors.sunsetGlow },
  legendary: { main: colors.gold, deep: colors.goldDeep, glow: colors.goldGlow },
};
