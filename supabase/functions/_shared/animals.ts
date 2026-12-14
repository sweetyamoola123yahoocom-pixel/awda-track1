// Which animals live where, and how rare each one is. Keep in sync with src/lib/animals.ts in the app.
export type Rarity = 'common' | 'rare' | 'legendary';
export type Habitat = 'camp' | 'shore';

const SPECIES: Record<Habitat, Record<Rarity, string[]>> = {
  camp: {
    common: ['dhub_lizard', 'arabian_red_fox'],
    rare: ['sand_gazelle', 'houbara_bustard'],
    legendary: ['arabian_oryx'],
  },
  shore: {
    common: ['ghost_crab'],
    rare: ['greater_flamingo'],
    legendary: ['green_sea_turtle'],
  },
};

// Chance of each rarity (out of 100). Al Dhafra bonus spots give much better odds.
const ODDS: Record<'normal' | 'bonus', [number, number, number]> = {
  normal: [65, 28, 7],
  bonus: [35, 45, 20],
};

export function rollAnimal(habitat: Habitat, bonus: boolean): { species: string; rarity: Rarity } {
  const [common, rare] = ODDS[bonus ? 'bonus' : 'normal'];
  const r = Math.random() * 100;
  const rarity: Rarity = r < common ? 'common' : r < common + rare ? 'rare' : 'legendary';
  const pool = SPECIES[habitat][rarity];
  return { species: pool[Math.floor(Math.random() * pool.length)], rarity };
}
