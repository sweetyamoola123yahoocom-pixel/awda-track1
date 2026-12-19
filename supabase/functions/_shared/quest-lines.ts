// ─────────────────────────────────────────────────────────────────────────────
// PET QUEST LINES — the ONE place to edit quests. Used by the server (Edge Functions check
// every step) AND by the app (it shows the texts), so keep this file free of imports.
//
// Rules for every step:
// - Doable in any city or town. Beaches, deserts and Al Dhafra zones are only OPTIONAL bonuses.
// - Never at night (evening steps end before dark), never in water, never near roads.
// - Only the EQUIPPED pet's quest moves forward.
//
// Step kinds (checked on the server, see quest-engine.ts):
//   cleanups        any verified cleanup
//   litter          a verified cleanup where Gemini saw one of `litter` picked up
//   places          cleanups in different places (at least `apart_m`, default PLACE_APART_M, apart)
//   hotspots        cleanups inside a hotspot OR within PIN_HOTSPOT_M of a player-reported litter pin
//                   (distinct: each one a different hotspot/pin)
//   reports         verified litter reports
//   clean_reported  a cleanup that clears a spot ANOTHER player reported
//   evening         a cleanup in the evening, before dark (from real sun times at the place)
//   sunrise_sunset  a cleanup around sunrise or sunset, while it is light
//   week            `count` cleanups within 7 days
// Bonuses (optional): when the cleanup/report is on a beach, in the desert, near water, in a hotspot
// (or near a reported pin, as above) or in an Al Dhafra special zone. "double" = counts twice (on a
// step that needs only 1, it is just a bonus star: growth XP is fixed, see QUEST_XP);
// "instant" = completes the step at once.
//
// GROWTH: pets grow ONLY through their quest line. Cleanups give no XP by themselves; they count
// toward steps. Each completed step gives QUEST_XP.step: step 1 -> Level 4, step 2 -> Level 7,
// step 3 -> Level 10 (Adult) and the title. An Adult pet's line counts as complete.
// ─────────────────────────────────────────────────────────────────────────────

export type QuestText = { en: string; ar: string };

/** Litter kinds Gemini reports for quests. */
export const QUEST_LITTER = [
  'plastic_bags',
  'plastic_bottles',
  'cans',
  'rope_string',
  'small_plastic_pieces',
  'cardboard',
  'other',
] as const;
export type QuestLitter = (typeof QUEST_LITTER)[number];

/** Scene types Gemini reports. */
export const QUEST_SCENES = ['beach', 'desert', 'park', 'street', 'other'] as const;
export type QuestScene = (typeof QUEST_SCENES)[number];

export type QuestBonus = {
  when: 'beach' | 'desert' | 'near_water' | 'hotspot' | 'special_zone';
  effect: 'double' | 'instant';
  text: QuestText;
};

export type QuestStep = {
  kind:
    | 'cleanups'
    | 'litter'
    | 'places'
    | 'hotspots'
    | 'reports'
    | 'clean_reported'
    | 'evening'
    | 'sunrise_sunset'
    | 'week';
  count: number;
  /** For kind 'litter': any of these counts. */
  litter?: QuestLitter[];
  /** For kind 'hotspots': each cleanup must be in a different hotspot. */
  distinct?: boolean;
  /** For kind 'places': minimum distance between places (default PLACE_APART_M). */
  apart_m?: number;
  text: QuestText;
  fact: QuestText;
  bonus?: QuestBonus;
  safety?: QuestText;
};

export type QuestLine = {
  species: string;
  name: QuestText;
  /** Earned when the whole line is complete. */
  title: QuestText;
  steps: QuestStep[];
};

export const QUEST_XP = {
  /** Each completed step (10 XP = 1 level, so 3 steps take a pet from Level 1 to Level 10).
   *  A pet that already had XP from older rules is topped up to the step's level instead
   *  (after step n it has at least n x 30 XP), so steps never skip ahead. */
  step: 30,
};

/** "Different places" must be at least this far apart (unless a step sets apart_m). */
export const PLACE_APART_M = 200;

/** A cleanup this close to a player-reported litter pin also counts as a hotspot for quests.
 *  (If you change it, change "500 m" in the step texts below too.) */
export const PIN_HOTSPOT_M = 500;

const BEACH_SAFETY: QuestText = {
  en: 'On a beach, stay on dry sand. Never go into the water.',
  ar: 'على الشاطئ، ابقَ على الرمل الجاف. لا تدخل الماء أبداً.',
};

export const QUEST_LINES: Record<string, QuestLine> = {
  green_sea_turtle: {
    species: 'green_sea_turtle',
    name: { en: 'Clear Waters', ar: 'مياه صافية' },
    title: { en: 'Turtle Guardian', ar: 'حارس السلاحف' },
    steps: [
      {
        kind: 'litter',
        litter: ['plastic_bags'],
        count: 2,
        text: { en: 'Pick up plastic bags in 2 cleanups', ar: 'التقط أكياساً بلاستيكية في عمليتَي تنظيف' },
        fact: {
          en: 'Turtles can mistake floating plastic bags for jellyfish and swallow them.',
          ar: 'قد تظن السلاحف أن الأكياس البلاستيكية الطافية قناديلُ بحر فتبتلعها.',
        },
      },
      {
        kind: 'litter',
        litter: ['plastic_bottles'],
        count: 2,
        text: { en: 'Pick up plastic bottles in 2 cleanups', ar: 'التقط زجاجات بلاستيكية في عمليتَي تنظيف' },
        fact: {
          en: "85% of juvenile sea turtles stranded on Abu Dhabi's shoreline had plastics in their gut (UAE University).",
          ar: '٨٥٪ من صغار السلاحف البحرية الجانحة على شواطئ أبوظبي كان في أمعائها بلاستيك (جامعة الإمارات).',
        },
      },
      {
        kind: 'hotspots',
        count: 1,
        text: {
          en: 'Do 1 cleanup in any hotspot or within 500 m of a reported litter pin',
          ar: 'نفّذ تنظيفاً واحداً في أي نقطة ساخنة أو على بُعد ٥٠٠ م من دبوس نفايات مُبلّغ عنها',
        },
        bonus: {
          when: 'beach',
          effect: 'double',
          text: { en: 'On a beach: bonus star', ar: 'على الشاطئ: نجمة مكافأة' },
        },
        safety: BEACH_SAFETY,
        fact: {
          en: 'Green sea turtles come back to nest on the beaches where they hatched. Litter on the sand can block hatchlings on their way to the sea.',
          ar: 'تعود السلاحف الخضراء لتضع بيضها على الشواطئ التي فقست فيها. والنفايات على الرمل قد تعيق الصغار في طريقها إلى البحر.',
        },
      },
    ],
  },

  greater_flamingo: {
    species: 'greater_flamingo',
    name: { en: 'Pink Shoreline', ar: 'الشاطئ الوردي' },
    title: { en: 'Shoreline Keeper', ar: 'حارس الشاطئ' },
    steps: [
      {
        kind: 'places',
        count: 2,
        text: { en: 'Clean in 2 different places', ar: 'نظّف في مكانين مختلفين' },
        fact: {
          en: 'Greater flamingos get their pink colour from natural pigments in the algae and tiny shrimp they eat.',
          ar: 'يكتسب طائر الفلامنجو الكبير لونه الوردي من صبغات طبيعية في الطحالب والروبيان الصغير الذي يأكله.',
        },
      },
      {
        kind: 'litter',
        litter: ['plastic_bottles'],
        count: 1,
        text: { en: 'Pick up plastic bottles', ar: 'التقط زجاجات بلاستيكية' },
        fact: {
          en: 'Flamingos feed by filtering water and mud through their beaks, so small bits of plastic in shallow water can be swallowed.',
          ar: 'يتغذى الفلامنجو بتصفية الماء والطين بمنقاره، لذلك قد يبتلع قطع البلاستيك الصغيرة في المياه الضحلة.',
        },
      },
      {
        kind: 'reports',
        count: 1,
        text: { en: 'Report a litter spot for other players', ar: 'أبلغ عن مكان فيه نفايات لبقية اللاعبين' },
        bonus: {
          when: 'near_water',
          effect: 'double',
          text: { en: 'Near water: bonus star', ar: 'قرب الماء: نجمة مكافأة' },
        },
        safety: {
          en: 'Take the photo from a safe spot. No need to go near the water’s edge.',
          ar: 'التقط الصورة من مكان آمن. لا حاجة للاقتراب من حافة الماء.',
        },
        fact: {
          en: 'Greater flamingos gather at UAE wetlands such as Ras Al Khor in Dubai and Al Wathba in Abu Dhabi.',
          ar: 'تتجمع طيور الفلامنجو في أراضي الإمارات الرطبة مثل رأس الخور في دبي والوثبة في أبوظبي.',
        },
      },
    ],
  },

  arabian_oryx: {
    species: 'arabian_oryx',
    name: { en: 'Desert Return', ar: 'العودة إلى الصحراء' },
    title: { en: 'Oryx Ranger', ar: 'حارس المها' },
    steps: [
      {
        kind: 'cleanups',
        count: 3,
        text: { en: 'Do 3 cleanups', ar: 'نفّذ ٣ عمليات تنظيف' },
        fact: {
          en: 'The Arabian oryx was declared extinct in the wild in 1972 and was brought back by breeding programmes, including in the UAE.',
          ar: 'أُعلن انقراض المها العربي في البرية عام ١٩٧٢، ثم أُعيد بفضل برامج الإكثار، ومنها برامج في الإمارات.',
        },
      },
      {
        kind: 'litter',
        litter: ['rope_string', 'plastic_bags'],
        count: 1,
        text: { en: 'Pick up rope, string or plastic bags', ar: 'التقط حبالاً أو خيوطاً أو أكياساً بلاستيكية' },
        fact: {
          en: 'Animals can get tangled in rope, string and plastic bags, which can hurt them and stop them moving freely.',
          ar: 'قد تعلق الحيوانات في الحبال والخيوط والأكياس البلاستيكية، فتؤذيها وتمنعها من الحركة بحرية.',
        },
      },
      {
        kind: 'hotspots',
        distinct: true,
        count: 2,
        text: {
          en: 'Clean in 2 different hotspots or near 2 different reported litter pins (within 500 m)',
          ar: 'نظّف في نقطتين ساخنتين مختلفتين أو قرب دبوسَي نفايات مُبلّغ عنها مختلفين (ضمن ٥٠٠ م)',
        },
        bonus: {
          when: 'special_zone',
          effect: 'instant',
          text: {
            en: 'An Al Dhafra special zone completes this step at once',
            ar: 'منطقة الظفرة الخاصة تُكمل هذه الخطوة فوراً',
          },
        },
        fact: {
          en: 'Arabian oryx can go a long time without drinking, getting water from the plants and dew they eat.',
          ar: 'يستطيع المها العربي البقاء مدة طويلة دون شرب، إذ يحصل على الماء من النباتات والندى.',
        },
      },
    ],
  },

  arabian_red_fox: {
    species: 'arabian_red_fox',
    name: { en: 'Evening Patrol', ar: 'دورية المساء' },
    title: { en: 'Fox Patrol', ar: 'دورية الثعلب' },
    steps: [
      {
        kind: 'evening',
        count: 1,
        text: { en: 'Do an evening cleanup before dark', ar: 'نفّذ تنظيفاً مسائياً قبل حلول الظلام' },
        safety: {
          en: 'Go with someone, stay away from roads, and finish before it gets dark.',
          ar: 'اذهب مع شخص آخر، وابتعد عن الطرق، وأنهِ التنظيف قبل حلول الظلام.',
        },
        fact: {
          en: 'Arabian red foxes are most active from dusk, when it is cooler, which is when they search for food.',
          ar: 'يكون الثعلب الأحمر العربي أكثر نشاطاً منذ الغروب حين يبرد الجو، وهو وقت بحثه عن الطعام.',
        },
      },
      {
        kind: 'litter',
        litter: ['cans'],
        count: 1,
        text: { en: 'Pick up cans', ar: 'التقط علب المشروبات المعدنية' },
        fact: {
          en: 'Wild animals can get their heads or paws stuck in cans while looking for leftover food.',
          ar: 'قد تعلق رؤوس الحيوانات البرية أو أقدامها في العلب أثناء بحثها عن بقايا الطعام.',
        },
      },
      {
        kind: 'week',
        count: 2,
        text: { en: 'Do 2 cleanups within one week', ar: 'نفّذ عمليتَي تنظيف خلال أسبوع واحد' },
        fact: {
          en: 'Arabian red foxes have large ears that help them lose heat in the desert.',
          ar: 'للثعلب الأحمر العربي أذنان كبيرتان تساعدانه على التخلص من الحرارة في الصحراء.',
        },
      },
    ],
  },

  houbara_bustard: {
    species: 'houbara_bustard',
    name: { en: 'Watchful Eye', ar: 'العين الساهرة' },
    title: { en: 'Houbara Watcher', ar: 'راعي الحبارى' },
    steps: [
      {
        kind: 'reports',
        count: 2,
        text: { en: 'Report 2 litter spots', ar: 'أبلغ عن مكانين فيهما نفايات' },
        fact: {
          en: 'The houbara is a symbol of Emirati heritage and falconry, and the UAE runs large programmes to protect it.',
          ar: 'الحبارى رمز من رموز التراث الإماراتي والصقارة، وتدير الإمارات برامج كبيرة لحمايتها.',
        },
      },
      {
        kind: 'clean_reported',
        count: 1,
        text: { en: 'Clean a spot another player reported', ar: 'نظّف مكاناً أبلغ عنه لاعب آخر' },
        fact: {
          en: 'Houbara bustards nest on the ground in open country, so a clean desert floor helps keep their eggs and chicks safe.',
          ar: 'تبني الحبارى أعشاشها على الأرض في المناطق المفتوحة، لذلك تساعد الأرض النظيفة على حماية بيضها وصغارها.',
        },
      },
      {
        kind: 'hotspots',
        count: 1,
        text: {
          en: 'Do 1 cleanup in a hotspot or within 500 m of a reported litter pin',
          ar: 'نفّذ تنظيفاً واحداً في نقطة ساخنة أو على بُعد ٥٠٠ م من دبوس نفايات مُبلّغ عنها',
        },
        fact: {
          en: 'The International Fund for Houbara Conservation, set up by the UAE, breeds houbaras and releases them into the wild.',
          ar: 'يُكثّر الصندوق الدولي للحفاظ على الحبارى، الذي أسسته الإمارات، طيور الحبارى ويطلقها في البرية.',
        },
      },
    ],
  },

  sand_gazelle: {
    species: 'sand_gazelle',
    name: { en: 'Swift Explorer', ar: 'المستكشف السريع' },
    title: { en: 'Gazelle Explorer', ar: 'مستكشف الغزلان' },
    steps: [
      {
        kind: 'places',
        apart_m: 300,
        count: 1,
        text: { en: 'Clean in 1 place', ar: 'نظّف في مكان واحد' },
        bonus: {
          when: 'hotspot',
          effect: 'double',
          text: {
            en: 'In a hotspot (or within 500 m of a reported litter pin): bonus star',
            ar: 'في نقطة ساخنة (أو على بُعد ٥٠٠ م من دبوس نفايات مُبلّغ عنها): نجمة مكافأة',
          },
        },
        fact: {
          en: 'Sand gazelles are built for desert life and get much of the water they need from the plants they eat.',
          ar: 'غزال الريم مهيّأ لحياة الصحراء، ويحصل على كثير من الماء الذي يحتاجه من النباتات التي يأكلها.',
        },
      },
      {
        kind: 'places',
        apart_m: 300,
        count: 2,
        text: {
          en: 'Clean in 2 different places at least 300 m apart',
          ar: 'نظّف في مكانين مختلفين يبعد كل منهما ٣٠٠ م على الأقل عن الآخر',
        },
        bonus: {
          when: 'hotspot',
          effect: 'double',
          text: {
            en: 'In a hotspot (or within 500 m of a reported litter pin): counts double',
            ar: 'في نقطة ساخنة (أو على بُعد ٥٠٠ م من دبوس نفايات مُبلّغ عنها): تُحسب مرتين',
          },
        },
        fact: {
          en: 'Sand gazelles have pale, sandy coats that help them blend into the desert.',
          ar: 'لغزال الريم فراء فاتح بلون الرمل يساعده على الاختفاء في الصحراء.',
        },
      },
      {
        kind: 'places',
        apart_m: 300,
        count: 3,
        text: {
          en: 'Clean in 3 different places at least 300 m apart',
          ar: 'نظّف في ٣ أماكن مختلفة يبعد كل منها ٣٠٠ م على الأقل عن الآخر',
        },
        bonus: {
          when: 'hotspot',
          effect: 'double',
          text: {
            en: 'In a hotspot (or within 500 m of a reported litter pin): counts double',
            ar: 'في نقطة ساخنة (أو على بُعد ٥٠٠ م من دبوس نفايات مُبلّغ عنها): تُحسب مرتين',
          },
        },
        fact: {
          en: 'Grazing animals like gazelles can swallow plastic bags and other litter while feeding on plants.',
          ar: 'قد تبتلع الحيوانات الراعية مثل الغزلان الأكياس البلاستيكية وغيرها من النفايات أثناء أكلها للنباتات.',
        },
      },
    ],
  },

  dhub_lizard: {
    species: 'dhub_lizard',
    name: { en: 'Sand Keeper', ar: 'حارس الرمال' },
    title: { en: 'Dhub Defender', ar: 'حامي الضب' },
    steps: [
      {
        kind: 'cleanups',
        count: 2,
        text: { en: 'Do 2 cleanups', ar: 'نفّذ عمليتَي تنظيف' },
        fact: {
          en: 'The dhub, or spiny-tailed lizard, mostly eats plants and lives in burrows it digs in the sand.',
          ar: 'الضب سحلية شوكية الذيل تأكل النباتات غالباً وتعيش في جحور تحفرها في الرمل.',
        },
      },
      {
        kind: 'litter',
        litter: ['plastic_bags'],
        count: 1,
        text: { en: 'Pick up plastic bags', ar: 'التقط أكياساً بلاستيكية' },
        fact: {
          en: 'About 1% of camel deaths in the UAE are linked to plastic; the largest plastic mass found was almost 64 kg, mainly bags and rope (Journal of Arid Environments, 2021).',
          ar: 'نحو ١٪ من نفوق الإبل في الإمارات مرتبط بالبلاستيك، وأكبر كتلة بلاستيك وُجدت بلغت قرابة ٦٤ كغ، معظمها أكياس وحبال (مجلة البيئات الجافة، ٢٠٢١).',
        },
      },
      {
        kind: 'cleanups',
        count: 1,
        text: { en: 'Do 1 more cleanup', ar: 'نفّذ تنظيفاً واحداً آخر' },
        bonus: {
          when: 'desert',
          effect: 'double',
          text: { en: 'In the desert: bonus star', ar: 'في الصحراء: نجمة مكافأة' },
        },
        fact: {
          en: 'Dhubs warm up in the morning sun and shelter in their burrows during the hottest hours.',
          ar: 'يتشمس الضب في الصباح ليدفأ، ويحتمي في جحره خلال أشد ساعات الحر.',
        },
      },
    ],
  },

  ghost_crab: {
    species: 'ghost_crab',
    name: { en: 'Tide Line', ar: 'خط المد' },
    title: { en: 'Tide Keeper', ar: 'حارس المد' },
    steps: [
      {
        kind: 'litter',
        litter: ['small_plastic_pieces'],
        count: 1,
        text: { en: 'Pick up small plastic pieces', ar: 'التقط قطع البلاستيك الصغيرة' },
        fact: {
          en: 'Small plastic pieces can be mistaken for food by crabs, birds and fish.',
          ar: 'قد تظن السرطانات والطيور والأسماك أن قطع البلاستيك الصغيرة طعام.',
        },
      },
      {
        kind: 'sunrise_sunset',
        count: 1,
        text: { en: 'Do a cleanup at sunrise or sunset', ar: 'نفّذ تنظيفاً عند الشروق أو الغروب' },
        safety: {
          en: 'Only while it is light. Go with someone and stay away from roads.',
          ar: 'فقط والجو مضيء. اذهب مع شخص آخر وابتعد عن الطرق.',
        },
        fact: {
          en: 'Ghost crabs mostly come out of their burrows around dusk and at night to feed.',
          ar: 'تخرج السرطانات الشبحية من جحورها غالباً عند الغروب وفي الليل لتتغذى.',
        },
      },
      {
        kind: 'cleanups',
        count: 1,
        text: { en: 'Do 1 more cleanup', ar: 'نفّذ تنظيفاً واحداً آخر' },
        bonus: {
          when: 'beach',
          effect: 'double',
          text: { en: 'On a beach: bonus star', ar: 'على الشاطئ: نجمة مكافأة' },
        },
        safety: BEACH_SAFETY,
        fact: {
          en: 'Ghost crabs are pale and fast, and seem to vanish on the sand, which is how they got their name.',
          ar: 'السرطانات الشبحية فاتحة اللون وسريعة، وتبدو كأنها تختفي على الرمل، ومن هنا جاء اسمها.',
        },
      },
    ],
  },
};
