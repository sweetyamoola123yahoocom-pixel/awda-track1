// The 8 animals of Al Dhafra. Keep species ids and rarities in sync with
// supabase/functions/_shared/animals.ts (server decides what you rescue).
import type { Rarity } from '@/theme';

export type SpeciesId =
  | 'arabian_oryx'
  | 'houbara_bustard'
  | 'sand_gazelle'
  | 'arabian_red_fox'
  | 'dhub_lizard'
  | 'green_sea_turtle'
  | 'greater_flamingo'
  | 'ghost_crab';

export type Animal = {
  id: SpeciesId;
  habitat: 'camp' | 'shore';
  rarity: Rarity;
  name_en: string;
  name_ar: string;
  fact_en: string;
  fact_ar: string;
};

export const ANIMALS: Animal[] = [
  {
    id: 'arabian_oryx',
    habitat: 'camp',
    rarity: 'legendary',
    name_en: 'Arabian Oryx',
    name_ar: 'المها العربي',
    fact_en: 'Oryx graze near camps and can swallow plastic bags, which block their stomachs.',
    fact_ar: 'يرعى المها قرب المخيمات وقد يبتلع الأكياس البلاستيكية التي تسدّ معدته.',
  },
  {
    id: 'houbara_bustard',
    habitat: 'camp',
    rarity: 'rare',
    name_en: 'Houbara Bustard',
    name_ar: 'الحبارى',
    fact_en: 'Houbara peck at shiny litter thinking it is food, and get tangled in string and wire.',
    fact_ar: 'تنقر الحبارى النفايات اللامعة ظناً أنها طعام، وتعلق في الخيوط والأسلاك.',
  },
  {
    id: 'sand_gazelle',
    habitat: 'camp',
    rarity: 'rare',
    name_en: 'Sand Gazelle',
    name_ar: 'غزال الرمل',
    fact_en: 'Broken glass cuts gazelle hooves, and plastic eaten with plants makes them sick.',
    fact_ar: 'الزجاج المكسور يجرح حوافر الغزلان، والبلاستيك الذي تأكله مع النباتات يمرضها.',
  },
  {
    id: 'arabian_red_fox',
    habitat: 'camp',
    rarity: 'common',
    name_en: 'Arabian Red Fox',
    name_ar: 'الثعلب الأحمر العربي',
    fact_en: 'Foxes search camps for scraps and can get their heads stuck in cans and jars.',
    fact_ar: 'تبحث الثعالب في المخيمات عن بقايا الطعام وقد تعلق رؤوسها في العلب والبرطمانات.',
  },
  {
    id: 'dhub_lizard',
    habitat: 'camp',
    rarity: 'common',
    name_en: 'Dhub Lizard',
    name_ar: 'الضب',
    fact_en: 'Dhub crawl into bottles and cans for shade and get trapped in the heat.',
    fact_ar: 'يزحف الضب داخل القوارير والعلب بحثاً عن الظل فيعلق فيها تحت الحرارة.',
  },
  {
    id: 'green_sea_turtle',
    habitat: 'shore',
    rarity: 'legendary',
    name_en: 'Green Sea Turtle',
    name_ar: 'السلحفاة الخضراء',
    fact_en: 'Turtles mistake floating plastic bags for jellyfish and swallow them.',
    fact_ar: 'تظن السلاحف أن الأكياس البلاستيكية الطافية قناديل بحر فتبتلعها.',
  },
  {
    id: 'greater_flamingo',
    habitat: 'shore',
    rarity: 'rare',
    name_en: 'Greater Flamingo',
    name_ar: 'النحام الكبير',
    fact_en: 'Flamingos filter shallow water for food and swallow tiny pieces of plastic with it.',
    fact_ar: 'يصفّي النحام المياه الضحلة بحثاً عن الطعام فيبتلع معه قطع البلاستيك الصغيرة.',
  },
  {
    id: 'ghost_crab',
    habitat: 'shore',
    rarity: 'common',
    name_en: 'Ghost Crab',
    name_ar: 'سلطعون الشبح',
    fact_en: 'Ghost crabs hide under beach litter and get trapped inside bottles and cups.',
    fact_ar: 'يختبئ سلطعون الشبح تحت نفايات الشاطئ ويعلق داخل القوارير والأكواب.',
  },
];

export const animalById = (id: string) => ANIMALS.find((a) => a.id === id);
