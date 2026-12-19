# Dhafra Guardians (حُرّاس الظفرة)

> ## ▶ Start here
>
> - **Android APK:** [download dhafra-guardians-v1.0-final.apk](https://github.com/sweetyamoola123yahoocom-pixel/dhafra-guardians-track1/releases/download/v1.0-final/dhafra-guardians-v1.0-final.apk) (GitHub release v1.0-final) · backup: [EAS build page](https://expo.dev/accounts/locdoms-team/projects/dhafra-guardians/builds/0aaae813-28f4-44c4-af64-e39f2f8b4bac)
> - **Demo video:** https://youtu.be/JRX32CEsjSo
> - **Demo login:** given in the submission form
>
> **Try it in 3 steps**
> 1. Install the APK (allow "install unknown apps" when Android asks).
> 2. Log in with the demo account.
> 3. Turn on **TEST MODE** in **Settings** (⚙), then do a cleanup with **Clean here** (BEFORE photo → pick up the litter → AFTER photo), and open **Collection** and **Hotspots**.

## How it works

**The idea:** clean up real litter to rescue Al Dhafra's wildlife. Every verified cleanup saves an animal and helps it grow.

1. **Walk:** the map is your real city in pixel art; your guardian walks with you.
2. **Pick a spot:** tap **Hotspots** for nearby places with better animal odds (or clean anywhere outdoors).
3. **Clean:** tap **Clean here** → BEFORE photo → pick up the litter → AFTER photo → **Check my cleanup**. AI checks it.
4. **Rescue:** a verified cleanup rescues a local animal (oryx, sea turtle, houbara…).
5. **Grow:** in **Collection**, tap **Equip** on an animal and complete its quest (real cleanup tasks) to grow it from Baby to Adult.

At home? Turn on **TEST MODE** in **Settings** to try a cleanup indoors.

**Team Hadouken · Tatweer Hackathon Edition 2 · Track 1 (Environment)**

📋 **Judges: start with [JUDGES.md](JUDGES.md)** (quick start, how it works, anti-cheat, what's real
and what's simulated).

## The problem

Litter in the UAE's desert, beaches and streets harms wildlife: turtles swallow plastic bags,
foxes get stuck in cans, and animals get tangled in rope. Clean-up campaigns happen a few times a
year, but there's little to make people pick up litter on an ordinary day, and no easy way to
prove a cleanup really happened.

## Our solution

**Dhafra Guardians** is a free, family-friendly phone game, fully bilingual (English and Arabic,
right-to-left):

- **Clean anywhere outdoors:** take a BEFORE photo with the in-app camera, pick up the litter,
  take an AFTER photo within 15 minutes. **AI (Google Gemini) checks the pair on our server.**
- **Rescue Al Dhafra wildlife:** every verified cleanup rescues one of 8 local animals (Arabian
  oryx, sand gazelle, houbara bustard, Arabian red fox, dhub lizard, green sea turtle, greater
  flamingo, ghost crab). Odds are better inside a hotspot.
- **Pets with quest lines:** each animal grows from Baby to Half-grown to Adult only through a
  3-step quest line tied to its real threats (plastic bags for turtles, cans for foxes…), checked
  on the server from the litter Gemini sees.
- **Rotating hotspots:** 3 personal hotspots 2–3 km away that move every 2–3 hours, plus Al Dhafra
  special hotspots that rotate every 3 days.
- **A pixel-art 3D map** of your real city, with a 3D pixel guardian in a kandoora and ghutra
  who walks with you using GPS.
- **Report litter** for other players, and send in-app feedback.
- **Hard to cheat:** in-app camera only, time checks, exact and perceptual photo fingerprints
  against every photo ever sent, at most 3 approved cleanups per 100 m per day, daily limits, and
  all rewards decided on the server.

Free forever. No purchases.

## How to try it

- **Android:** install the APK: [download dhafra-guardians-v1.0-final.apk](https://github.com/sweetyamoola123yahoocom-pixel/dhafra-guardians-track1/releases/download/v1.0-final/dhafra-guardians-v1.0-final.apk)
  (GitHub release v1.0-final; backup: [EAS build page](https://expo.dev/accounts/locdoms-team/projects/dhafra-guardians/builds/0aaae813-28f4-44c4-af64-e39f2f8b4bac)).
- **Sign in** with the demo account from the submission form, or create an account (any email,
  6+ character password).
- **At home?** Settings → **TEST MODE** lets you clean indoors and pretend to be inside a hotspot.
  **Demo mode** (needs test mode) shows every animal and quest without touching real progress.
- Details and a 2-minute walkthrough: [JUDGES.md](JUDGES.md). Tester guide (English + Arabic):
  [TESTERS.md](TESTERS.md).

## Changes since Milestone 3

Milestone 3 was our tester build (14 December). Since then:

- **Map:** replaced the flat map with a **pixel-art 3D city map** (MapLibre in a WebView, drawn at
  low resolution with hard pixels): 3D buildings, retro parks, desert land and pixel-art roads.
  All textures are drawn by our own script.
- **3D pixel guardian:** a low-poly chibi Emirati guardian drawn inside the map, walking smoothly
  with GPS, facing his walking direction, idle breathing and looking around, hidden correctly
  behind buildings. Game camera: always centred on him, one finger orbits.
- **Hotspots instead of fixed zones:** server-side rotating personal and Al Dhafra hotspots
  (never in water), a Hotspots list, and an arrow guiding you to the one you pick.
- **Pets:** levels from Baby to Adult with idle animations and pixel sprites for every stage.
- **Pet quest lines:** 8 lines × 3 steps in one config file, checked on the server (litter types,
  scene, sun times, hotspots, reports). Pets grow only through quests (+30 XP per step), earn a
  title, and duplicate rescues move that animal's quest forward.
- **Demo mode:** a separate server-side demo collection for presenting.
- **Stronger anti-cheat:** perceptual photo fingerprints (catch resized, cropped, screenshotted
  and re-photographed copies), at most 3 approved cleanups within 100 m in 24 h, daily limits.
- **Polish:** fixed clipped Arabic/English text, smoother animations, Reduce Motion respected.
- **Android APK** builds with EAS.

## Tech

| Part | Tools |
|---|---|
| App | React Native + Expo SDK 58 (TypeScript, Expo Router), runs in **Expo Go** or as an APK |
| Map | Two engines, switched in `src/config/map-engine.ts`: **pixel** (default) = MapLibre GL JS in a WebView, rendered at low resolution and enlarged with hard pixels, with the 3D guardian as a custom layer; **google** = `react-native-maps` (Google Maps on Android, Apple Maps on iPhone) |
| Backend | Supabase: Auth, Postgres with Row Level Security on every table, a private photo bucket, Edge Functions (`verify-cleanup`, `verify-report`, `hotspots`, `demo-mode`, `test-pet-xp`) |
| AI | Google Gemini, called **only** from Edge Functions. The key never ships in the app. |

```
src/app/              routes (Expo Router)
src/screens/          screen bodies: map, clean flow, collection, report, feedback, settings
src/components/       buttons, text, art (animals, guardian, pins)
src/lib/              Supabase client, hotspots, cleanup calls, quests, pets, map camera logic
src/i18n/             English + Arabic strings
scripts/              pixel map builder + 3D guardian, pet sprite generator
supabase/migrations   SQL: tables, RLS, functions (supabase/rollback: undo scripts)
supabase/functions    Edge Functions + shared helpers (anti-cheat, photo hash, quests)
index.html            our first web prototype (static page, no build step)
```

## Run it locally

1. `npm install`
2. Copy `.env.example` to `.env` and fill in your Supabase project URL and **publishable** key.
   Never put the secret key or the Gemini key there.
3. `npx expo start`, then scan the QR code with Expo Go.

**Server setup (Supabase):**

1. Apply `supabase/migrations`.
2. Deploy the functions: `verify-cleanup`, `verify-report`, `hotspots`, `demo-mode`, `test-pet-xp`.
3. Under Edge Functions → Secrets, set `GEMINI_API_KEY` and `GEMINI_MODEL`.
4. Optional, for testers: `ALLOW_TEST_MODE=true`.

> ⚠️ **Test mode** lets testers clean indoors, pretend to be inside a hotspot, move hotspots on
> demand, and use Demo mode. Turn it off for everyone by deleting the `ALLOW_TEST_MODE` secret.

**Pixel map art:** every map texture (sand, roads, water, parks with palms and ghaf trees, building
walls) and the 3D guardian's texture are drawn by our own script, `node scripts/build-pixel-map.mjs`,
which also packs the map page into the app. Map data © [OpenFreeMap](https://openfreemap.org),
© [OpenMapTiles](https://openmaptiles.org), © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

**Pet art:** the 24 pixel-art pet sprites in `assets/pets/` are drawn by our own script,
`node scripts/generate-pet-sprites.mjs` (no outside images).

Built by our team using Claude Code as an AI coding assistant.
