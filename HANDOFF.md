# Handoff — status for a new Claude Code session (2026-12-19)

## How the user works (follow every time)
- The user doesn't code: explain simply, then STOP after each phase with iPhone (Expo Go) test steps.
- Before each commit: `npx tsc --noEmit` and `npx expo lint` (Windows: `npx.cmd`).
- Commit and push to `main` with **hadouken as author** (`git config user.name hadouken`,
  `user.email hadouken@users.noreply.github.com`) and **NO Claude co-author line**.
- "Don't change anything else" beyond what's asked. If something looks bad, say so plainly and
  suggest switching `MAP_ENGINE` in `src/config/map-engine.ts` back to `'google'`.
- Art is made by scripts only (no paid or watermarked images). Arabic/English + RTL. Desert style.
- Supabase project ref `ahdhgvtrcrxrlmbabjpl`: remote CLI commands need `--remote`, and live changes need
  `--yes` (only when the user has approved live changes). EAS owner `locdoms-team`.

## Not in git: copy these from the old computer
`.env` (Supabase URL + publishable key), `secrets/` (DB password, test account).
Then run `npm install` and `npx supabase link --project-ref ahdhgvtrcrxrlmbabjpl`.

## Done (all on main)
- Tags: `working-apk-v1` (last good APK), `before-pixel-map`.
- Pixel map engine (MapLibre in a WebView). Source: `scripts/pixel-map/*`. After editing, rebuild with
  `node scripts/build-pixel-map.mjs`, which writes `src/screens/map/pixel-map-html.ts`.
  `--preview dist/pixel-preview` builds an offline test page.
- Retro parks, land types, 3D buildings. Pets Phase A + animations (XP awarded on the server).
- Phase 3: server-side hotspots (Edge Function `hotspots`, SQL `rotate_special_hotspots`, live and
  deployed), Hotspots list, target arrow and chip, test-mode buttons.
- Phase 3 fixes (128c5b3): orbit camera (one finger orbits, small pinch range, Re-center resets, no
  compass), guardian front/back view, pixel radar, card arrows, no layout jumps.
- Smooth Hotspots (3b483d2): bottom sheet (slide, dim, swipe down), button bounce, card press,
  700 ms camera glide to the target, one-time ring pulse, chip/arrow fades, Reduce Motion respected.

## Half-done / not verified
- Last two commits have NOT been confirmed by the user on the iPhone yet. Ask how they went.
- Never tested on a real device: Google-engine orbit/pinch gestures (react-native-gesture-handler v3
  wrapping MapView), sheet swipe-down, Google-map glide and pulse, Reduce Motion.

## Next (wait for the user's go-ahead)
1. Fix anything the user reports from the iPhone test of the last two commits.
2. Phase 4 of the pixel-map plan: preview Android APK (`npx eas-cli build -p android --profile preview`).
3. Pets Phase B milestones (confirm the order with the user first).
