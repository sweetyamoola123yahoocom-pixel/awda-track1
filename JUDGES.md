# Dhafra Guardians: notes for judges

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

Dhafra Guardians (حُرّاس الظفرة) is a free, bilingual (English/Arabic, right-to-left) phone game:
players clean real litter outdoors, prove it with a BEFORE and AFTER photo that AI checks on our
server, and rescue Al Dhafra wildlife that grows up through litter-themed quest lines.

---

## 1. Quick start

1. **Install the Android APK:** [download dhafra-guardians-v1.0-final.apk](https://github.com/sweetyamoola123yahoocom-pixel/dhafra-guardians-track1/releases/download/v1.0-final/dhafra-guardians-v1.0-final.apk)
   (GitHub release v1.0-final; backup: [EAS build page](https://expo.dev/accounts/locdoms-team/projects/dhafra-guardians/builds/0aaae813-28f4-44c4-af64-e39f2f8b4bac)). Allow "install unknown apps"
   when Android asks.
2. **Sign in** with the demo account given in the submission form (or create an account: any
   email, password of 6+ characters, no confirmation email).
3. Allow **location** and **camera**.

**Test mode** (Settings → ⚙ → TEST MODE). Only works while our server allows it (the
`ALLOW_TEST_MODE` secret), so it can be switched off for everyone at once. With it on:

- a cleanup may be done **indoors** (e.g. litter on a table at home);
- on a hotspot card, **Clean here (test: pretend inside)** counts the cleanup as inside that hotspot;
- **Test: move my hotspots now** / **Test: change Al Dhafra hotspots now** rotate hotspots on demand;
- **Demo mode** becomes available.

Everything else stays real in test mode: the AI photo check, the time window, the photo re-use
check and the daily limit. (The 3-cleanups-per-spot limit is skipped so testers can repeat at home.)

**Demo mode** (Settings, needs test mode). A **separate demo pet collection on the server**
(`demo_pets`, `demo_pet_quests`) for presenting: *Unlock all animals*, *Rescue an animal*
(duplicates included), *Complete next quest step*, *Reset demo*. A **DEMO** band shows at the top.
It never changes the real animals, XP or quests; switch it off to see real progress again.

**Fastest way to see everything:** turn on test mode, put a bottle on the floor, tap **Clean here**,
take BEFORE, remove the bottle, take AFTER, **Check my cleanup**, then **Meet who you rescued**.
Then open **Collection** to see the pet, its quest line and (with Demo mode) every growth stage.

---

## 2. How it works

```mermaid
flowchart LR
  subgraph Phone["Phone app (Expo / React Native)"]
    CAM["In-app camera<br/>BEFORE + AFTER"]
    MAP["Pixel map (MapLibre in a WebView)<br/>3D guardian follows GPS"]
    UI["Collection · quests · reports · feedback"]
  end
  subgraph Supabase
    AUTH["Auth"]
    ST[("Private photo bucket")]
    VC["verify-cleanup"]
    VR["verify-report"]
    HS["hotspots"]
    DM["demo-mode (test mode only)"]
    DB[("Postgres + Row Level Security")]
  end
  GEM["Google Gemini"]
  OFM["OpenFreeMap tiles<br/>(OpenStreetMap data)"]

  CAM -- "upload photos" --> ST
  CAM -- "check my cleanup" --> VC
  VC -- "download photos" --> ST
  VC -- "time window, spot limit,<br/>exact + perceptual photo hash" --> DB
  VC -- "BEFORE + AFTER photos" --> GEM
  GEM -- "JSON verdict + litter types + scene" --> VC
  VC -- "cleanup, animal, quest step, pet XP" --> DB
  UI -- "report litter" --> VR
  VR --> GEM
  VR --> DB
  MAP -- "my hotspots" --> HS
  HS -- "land check" --> OFM
  HS --> DB
  MAP -- "map tiles" --> OFM
  UI -- "demo tools" --> DM
  DM --> DB
  Phone -- "sign in" --> AUTH
```

**A cleanup, step by step**

1. The app takes the BEFORE photo with its own camera (no gallery), the player cleans, and takes
   the AFTER photo within 15 minutes. Both upload to a private bucket, in the player's own folder.
2. `verify-cleanup` (server) checks, cheapest first: daily attempt limit → time window (phone times
   **and** Storage upload times) → 3-approved-cleanups-per-100 m-per-24 h → exact and perceptual
   photo re-use → **Gemini**.
3. Gemini answers in a strict JSON schema: litter in BEFORE, litter gone in AFTER, same place, not a
   photo of a screen/print, outdoors, litter types, scene (beach/desert/street/park…).
4. On a pass the server rolls an animal (better odds inside a hotspot), records everything, clears
   nearby litter reports, moves the equipped pet's quest step and grows the pet. The app only shows
   the result.

**Main tables** (all with Row Level Security)

| Table | What it holds |
|---|---|
| `profiles` | Guardian name |
| `cleanups` | Every cleanup attempt: photos, times, place, AI result, passed/failed, reason (EN/AR) |
| `photo_hashes` | SHA-256 + perceptual fingerprints of every judged photo (any player) |
| `rescued_animals` | Each animal rescued, with rarity and the cleanup/report it came from |
| `pets` | One per species owned: XP, level, equipped |
| `pet_quests` | Quest-line progress per pet (step, progress, completed) |
| `zones` | Personal hotspots (3 per player) and Al Dhafra special hotspots |
| `special_places`, `special_rotation` | The Al Dhafra places and their 3-day rotation |
| `cleanup_spots` | Litter reports shown as flags on the map |
| `feedback` | In-app stars + text |
| `demo_pets`, `demo_pet_quests` | Demo mode only, kept apart from real progress |

---

## 3. Technical notes

**Stack**

| Part | Tools |
|---|---|
| App | React Native + Expo SDK 58, TypeScript, Expo Router, React Compiler, Reanimated 4, react-native-svg |
| Map | MapLibre GL JS 5 in a WebView, drawn at low resolution and enlarged with hard pixels (fallback: Google/Apple map) |
| Backend | Supabase: Auth, Postgres 17 with RLS, private Storage bucket, Deno Edge Functions |
| AI | Google Gemini, called only from Edge Functions with a JSON schema; key and model are server secrets |
| Builds | EAS Build (Android APK), Expo Go for development |

**Key files**

| File | Purpose |
|---|---|
| `supabase/functions/verify-cleanup/index.ts` | The whole cleanup check, rewards, quests and XP |
| `supabase/functions/_shared/anti-cheat.ts` | Anti-cheat numbers in one place |
| `supabase/functions/_shared/photo-hash.ts` | Perceptual photo fingerprints (pHash + dHash) |
| `supabase/functions/_shared/quest-lines.ts` | All 8 quest lines (texts EN/AR, steps, facts) in one config |
| `supabase/functions/_shared/quest-engine.ts` | Server-side quest progress and pet growth |
| `supabase/functions/hotspots/index.ts` | Personal hotspots (never in water) and Al Dhafra rotation |
| `scripts/build-pixel-map.mjs`, `scripts/pixel-map/` | Pixel map page: textures, runtime, 3D guardian (`avatar.js`) |
| `scripts/generate-pet-sprites.mjs` | The 24 pixel pet sprites (8 animals × 3 growth stages) |
| `src/screens/map/`, `src/screens/clean/` | Map screen and the cleanup flow |
| `supabase/migrations/` | Tables, RLS, functions; `supabase/rollback/` has undo scripts |

**Anti-cheat**

- **In-app camera only:** no gallery upload; photos go straight from the camera to the player's
  private folder.
- **Timing:** AFTER within 15 minutes of BEFORE, checked against the phone's times **and** the
  server's upload times; photos older than 30 minutes are refused.
- **Exact photo hash:** SHA-256 of every judged photo; the same file is refused forever, for every
  player.
- **Perceptual photo hash:** pHash + dHash of the whole photo and of its centre, after trimming
  screenshot bars. Catches resized, re-saved, brightened, slightly cropped, screenshotted and
  re-photographed copies of **any** earlier photo by **any** player, and an AFTER that is a copy of
  the BEFORE. Message: "This photo was already used." Stays on in test mode. Our fast JPEG reader
  takes the image's built-in 1/8-size preview (30–80 ms for a 12-megapixel photo instead of ~2 s).
- **Same spot:** at most **3 approved cleanups within 100 m in any 24 hours**; the 4th is refused
  before Gemini is called.
- **Gemini checks:** real litter in BEFORE (natural debris doesn't count), gone in AFTER, same
  place, not a photo of a screen or printout, outdoors.
- **Server-side rewards:** animals, quest steps and pet XP are decided and written only by Edge
  Functions with the service key; the app can't award itself anything.
- **Daily limits:** 10 cleanup attempts and 10 litter reports per player per UAE day; Al Dhafra
  special-zone odds once per zone per 12 hours.
- **Row Level Security** on every table: players read only their own rows (plus guardian names,
  the special hotspots and active litter reports). Players can only rename themselves, send
  feedback and upload photos into their own folder; cleanups, animals, pets and quests are written
  only by the server.

**Run it locally**

1. `npm install`
2. Copy `.env.example` to `.env` and fill in the Supabase URL and **publishable** key.
3. `npx expo start`, then scan the QR code with Expo Go.
4. Server: apply `supabase/migrations`, deploy the Edge Functions (`verify-cleanup`,
   `verify-report`, `hotspots`, `demo-mode`, `test-pet-xp`), and set the secrets `GEMINI_API_KEY`,
   `GEMINI_MODEL` (and `ALLOW_TEST_MODE=true` for test mode).
5. After editing the map art or code: `node scripts/build-pixel-map.mjs`.

---

## 4. What's new here

- **AI-verified cleanups:** a BEFORE/AFTER photo pair judged by Gemini on the server, with
  friendly reasons in English and Arabic.
- **Al Dhafra wildlife:** 8 local animals (Arabian oryx, sand gazelle, houbara bustard, Arabian red
  fox, dhub lizard, green sea turtle, greater flamingo, ghost crab), each with litter facts.
- **Pixel-art 3D map:** a real city map (MapLibre + OpenStreetMap data) rendered at low resolution
  inside a WebView and enlarged with hard pixels, with 3D buildings, retro parks and pixel roads;
  every texture is drawn by our own script.
- **3D pixel guardian:** a low-poly chibi Emirati guardian (kandoora, ghutra, agal) drawn inside the
  map, so buildings hide him correctly. He walks smoothly between GPS fixes, faces the way you walk,
  ignores GPS drift and breathes and looks around when standing still.
- **Rotating hotspots:** 3 personal hotspots 2–3 km away that move every 2–3 hours (never in water),
  plus Al Dhafra special hotspots that rotate every 3 days for everyone.
- **Pet quest lines:** each animal has a 3-step line tied to its real threats (plastic bags for
  turtles, cans for foxes…). Gemini reports the litter types and scene, and the server checks
  them, plus sun times, hotspots and reports. Pets grow only through quests (Baby → Half-grown →
  Adult) and earn a title; rescuing a duplicate moves that animal's quest forward.

---

## 5. What is real and what is simulated

| | |
|---|---|
| **Real** | Accounts, GPS, camera, AI photo checks, anti-cheat, rewards, pets, quests, hotspots, litter reports, feedback; all stored in our live Supabase project |
| **Test mode** | Lets testers clean indoors and "pretend" to be inside a hotspot; switched off for everyone by removing one server secret |
| **Demo mode** | A separate demo collection for presenting (unlock all, rescue, complete a step); never touches real progress |
| **Map data** | OpenFreeMap vector tiles from OpenStreetMap contributors; art and styling are ours |
| **Not built yet** | Milestone rewards, leaderboards and player profiles, real AR |

---

## 6. Evidence from testing, and what we changed

**Our 2 Milestone 3 testers** (college friends; feedback given in person and shown in our
Milestone 3 video). Paraphrased, no names. It's only 2 people, so we treat it as direction,
not proof.

| Tester said | What we changed |
|---|---|
| **Tester 1:** rewards only for the top 10 players felt unfair; everyone should be able to win something, for example through progress milestones. | No top-10-only rewards. Every player's pets grow through their **own quest lines** (Baby → Half-grown → Adult, plus a title), so anyone who keeps cleaning progresses. |
| **Tester 2:** the map looked too much like Google Maps; they wanted a simpler, stylised look. | Our **own pixel-art 3D map**: pixel buildings, roads and parks drawn by our script, and a **3D pixel guardian** who walks with you. |

**Live data, 14–19 December** (from our database): 5 player accounts, 22 cleanup attempts
(7 normal, 15 in test mode), 6 passed and 16 refused, 20 litter reports, 6 animals rescued.

The refusals show the checks working on real photos, for example:

- "The plastic bottle was not removed in the after photo." / "The cardboard box is still there";
- "No litter was found in the before photo, only a natural stone" (natural debris isn't litter);
- "…it is a screen photo" (a photo of a screen);
- "Cleanups must be outdoors" (outside test mode).

**Problems found in testing and review, and the fixes**

| Found | What we changed |
|---|---|
| Cleanups had to be within 200 m of a fixed spot (one test was refused at "6447006 m away") | **Clean here, anywhere outdoors**, with better odds inside hotspots |
| Arabic and English text was clipped on iPhone | Line heights from the real font metrics (Baloo / Cairo) |
| Pet idle animation flickered between growth stages | Fixed sprite frames per stage |
| The DEMO badge covered screen titles | DEMO band that pushes screens down |
| Hotspot quest steps were impossible in towns with few players | Reported litter pins within 500 m also count (see trade-off below) |
| Fully grown (Level 10) pets kept earning XP that went nowhere | Pets grow only through quest steps (+30 XP each: Level 4, 7, 10); Adult pets' lines complete |
| Photo re-use was only caught for identical files | Perceptual fingerprints + 3-per-spot limit |

---

Built by our team using Claude Code as an AI coding assistant. Some early commits show Claude as a co-author because of how Claude Code labelled them; every commit was made and pushed by our team members (hadouken and our team's GitHub account).

---

## Known trade-offs

### Pet quests: a player's own litter pins count as hotspots

For quest steps, a cleanup within 500 m of a player-reported litter pin counts as a "hotspot"
(and for the Sand Gazelle line, a cleanup in a hotspot or near a pin counts double). This
includes pins the player reported themselves.

- **Why:** hotspot steps must be reachable in any city or town, including places with few or no
  other players. Without this, a player alone in their town could only use the personal
  hotspots, which are 2–3 km away.
- **The cost:** a player could report a litter spot and then clean right next to it to move a
  hotspot step forward.
- **What limits it:** every report needs a real litter photo that Gemini checks on the server,
  daily report and cleanup limits still apply, and each cleanup still needs verified
  before/after photos. The same pin counts only once for "different hotspots" steps. Pins only
  affect quests; animal rarity odds do not change.
