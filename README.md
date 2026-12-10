**🌍 Live demo: https://awda-track1.onrender.com**

# Awda (عودة) – Clean a place. Bring its wildlife back.

**Team Hadouken · Tatweer Hackathon Edition 2 · Track 1 (Environment)**

Awda is a free, family-friendly cleanup game. Players find places that rarely get cleaned, clean up the litter, prove it with before/after photos, and earn card packs of Al Dhafra (UAE) wildlife.

## What the demo does
- **Automatic GPS**: asks for your location on load. If denied or unavailable it uses Moreeb Dune, Liwa (22.9750, 53.7854) and says "Demo location: Moreeb Dune".
- **Map of rarely cleaned spots** (Leaflet + OpenStreetMap): sample spots around you coloured red (30+ days), orange (7–30 days) or green (recently cleaned), plus the three Al Dhafra habitats: Moreeb Dune (desert), Al Mirfa Beach (coast), Dalma Island (sea). Spot data is generated **sample data**.
- **Before/after photos**: opens the camera on phones, a file picker on desktop. Enter the pieces of trash collected and tap *Verify cleanup*.
- **Verification is simulated**, with real basic checks: before and after must differ (SHA-256 hash), and photos can't be reused (hashes kept in localStorage).
- **Packs**: Desert, Coast, Sea (by habitat), Big Clean (15+ pieces → 3 cards), Rescue (red spot → better rare/legendary odds), Guardian (every 5th cleanup → an animal you don't have yet). Cleaning inside Al Dhafra boosts drops.
- **10 animals** with English + Arabic names, rarity (common → legendary) and a fact about how litter harms them.
- **Progress bar** at the bottom: cleanups, pieces removed, animals collected and cleanups left to the Guardian Pack. Saved in localStorage.

Free forever. No purchases. Every 5 cleanups guarantees a new animal.

## Run it
It is one static file: open `index.html` in a browser, or serve the folder with any static host. No build step, no API keys. GPS needs HTTPS (or localhost).
