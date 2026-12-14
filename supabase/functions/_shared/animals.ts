// Which animals live where, and how rare each one is. Keep in sync with src/lib/animals.ts in the app.
export type Rarity = 'common' | 'rare' | 'legendary';
export type Habitat = 'camp' | 'shore';
/** normal = anywhere outdoors; zone = inside your zone; special = inside an Al Dhafra zone; report = litter report */
export type Tier = 'normal' | 'zone' | 'special' | 'report';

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

// Chance of each rarity [common, rare, legendary] out of 100.
const ODDS: Record<Tier, [number, number, number]> = {
  normal: [70, 25, 5],
  zone: [45, 40, 15],
  special: [25, 45, 30],
  report: [100, 0, 0], // small reward: a common animal
};

export function rollAnimal(habitat: Habitat, tier: Tier): { species: string; rarity: Rarity } {
  const [common, rare] = ODDS[tier];
  const r = Math.random() * 100;
  const rarity: Rarity = r < common ? 'common' : r < common + rare ? 'rare' : 'legendary';
  const pool = SPECIES[habitat][rarity];
  return { species: pool[Math.floor(Math.random() * pool.length)], rarity };
}
