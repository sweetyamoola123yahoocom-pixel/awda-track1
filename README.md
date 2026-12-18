# Dhafra Guardians (حُرّاس الظفرة)

**Team Hadouken · Tatweer Hackathon Edition 2 · Track 1 (Environment)**

A free, family-friendly cleanup game for phones. Players clean litter outdoors, prove it with a BEFORE and AFTER photo checked by AI, and rescue Al Dhafra wildlife. Each player gets weekly zones near them with better animal odds; the special Al Dhafra zones (Liwa, Tal Moreeb, Al Mirfa beach, Ruwais) give the best odds. Fully bilingual: English and Arabic, with right-to-left layout.

> This repo started as **Awda (عودة)**, our first web prototype. It is still here: see [The first prototype](#the-first-prototype-awda) below.

## What the app does

- **Sign up / sign in** (email + password).
- **Navigation-style map:** the player is a guardian in a white kandoora and ghutra, seen from behind. The map is tilted, follows the player and turns with their walking direction (compass when standing still, GPS course when walking). Buttons: *Re-center* and *Full map*.
- **Zones:** 2–3 personal zones within 20 km of each player, refreshed every week, plus 4 permanent gold Al Dhafra zones.
- **Clean here, anywhere outdoors:** in-app camera only (no gallery). BEFORE photo → clean → AFTER photo within 15 minutes → AI check.
- **AI photo check** (Gemini, server-side only) looks for: real litter in BEFORE, litter gone in AFTER, same place, outdoors, and not a photo of a screen or print. The server also blocks reused photos and enforces the time window.
- **Rewards:** an animated animal reveal. Odds are normal anywhere, better inside your zone, best in an Al Dhafra zone.
- **Collection:** all 8 Al Dhafra animals, with silhouettes for ones not found yet and a litter fact for each.
- **Pet levels:** every rescued animal grows from Baby (levels 1–4) to Half-grown (5–9) to Adult (10). Equip one in the Collection; each verified cleanup gives it 10 XP (x2 in your zones, x3 in Al Dhafra zones), awarded by the server. Max 10 cleanup tries per player per day.
- **Report litter:** one photo → it becomes a public marker on the map → a small reward.
- **In-app feedback:** 1–5 stars plus text.

## Tech

| Part | Tools |
|---|---|
| App | React Native + Expo SDK 58 (TypeScript, Expo Router), runs in **Expo Go** |
| Map | Two engines, switched in `src/config/map-engine.ts`: **pixel** (default) = a semi-3D pixel-art city map, MapLibre GL JS in a WebView drawn at 1/4 resolution and enlarged with hard pixels; **google** = `react-native-maps` (Google Maps on Android, Apple Maps on iPhone). |
| Backend | Supabase: Auth, Postgres with Row Level Security on every table, a private photo bucket, and Edge Functions |
| AI | Google Gemini, called **only** from Supabase Edge Functions (`verify-cleanup`, `verify-report`). The key never ships in the app. |

```
src/app/            routes (Expo Router)
src/screens/        screen bodies: map, clean flow, collection, report, feedback, settings
src/components/     buttons, text, art (animals, guardian, pins)
src/lib/            Supabase client, zones, cleanup calls, nav-camera (all map camera logic)
src/i18n/           English + Arabic strings
supabase/migrations SQL: tables, RLS, zones, storage bucket
supabase/functions  Edge Functions + shared helpers
index.html          the first prototype (Awda), kept for its live demo
```

## Run it locally

1. `npm install`
2. Copy `.env.example` to `.env` and fill in your Supabase project URL and **publishable** key. Never put the secret key or the Gemini key there.
3. `npx expo start`, then scan the QR code with Expo Go.

**Server setup (Supabase):**

1. Apply `supabase/migrations`.
2. Deploy the functions: `verify-cleanup`, `verify-report`, `test-pet-xp`.
3. Under Edge Functions → Secrets, set `GEMINI_API_KEY` and `GEMINI_MODEL`.
4. Optional, for testers: `ALLOW_TEST_MODE=true`.

> ⚠️ **Test mode** lets testers clean indoors, pretend to be inside a zone, and give their equipped pet +50 XP (the `test-pet-xp` function). Remove it before the finals: delete the `ALLOW_TEST_MODE` secret, the `test-pet-xp` function and the code marked `TEST MODE`.

**Pixel map art:** every map texture (sand, paving, water, grass with palms, ghaf trees and flowerbeds, five building wall styles) is drawn by our own script, `node scripts/build-pixel-map.mjs`, which also packs the map page into the app. Map data © [OpenFreeMap](https://openfreemap.org), © [OpenMapTiles](https://openmaptiles.org), © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

**Pet art:** the 24 pixel-art pet sprites in `assets/pets/` are drawn by our own script, `node scripts/generate-pet-sprites.mjs` (no outside images).

Tester instructions (English + Arabic): [TESTERS.md](TESTERS.md).

## The first prototype: Awda

**🌍 Live demo: https://awda-track1.onrender.com**

A single static web page (`index.html`): a Leaflet/OpenStreetMap map of sample spots, before/after photos with simulated verification (hash checks against reused photos), habitat card packs and 10 animals, with everything saved in the browser. Open `index.html` in a browser or serve the folder with any static host; it has no build step and no keys.

Free forever. No purchases.
