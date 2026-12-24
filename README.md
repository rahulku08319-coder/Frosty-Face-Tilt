<div align="center">

<!-- Header Banner -->
<h1>🧊 FROSTY FACE TILT 🐧</h1>

<p><strong>3D Arctic Ice-Floe Balance, Webcam Head-Tilt Controls, Penguin Raids &amp; 60-Level Campaign — Built for YouTube Playables &amp; the Open Web</strong></p>

<p>
  <a href="https://rahulku08319-coder.github.io/Frosty-Face-Tilt/">
    <img src="https://img.shields.io/badge/PLAY%20LIVE-GitHub%20Pages-0ea5e9?style=for-the-badge&logo=githubpages&logoColor=white" alt="Play Live on GitHub Pages" />
  </a>
  <img src="https://img.shields.io/badge/YouTube%20Playables-SDK%20v1-ff0033?style=for-the-badge&logo=youtube&logoColor=white" alt="YouTube Playables SDK v1" />
  <img src="https://img.shields.io/badge/Three.js-0.186.1-049ef4?style=for-the-badge&logo=threedotjs&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178c6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Howler.js-3D%20Spatial%20Audio-f59e0b?style=for-the-badge" alt="Howler.js" />
</p>

<p>
  <em>Balance on a cracking arctic ice floe using live webcam head-tilt tracking or classic keyboard, mouse, touch, and gamepad controls. Survive crosswinds, slippery wet-ice glazes, clumsy penguin raiders, and frost crystal freeze-ups while entertaining your live stream reaction cam!</em>
</p>

<p>
  <a href="#-features">Features</a> •
  <a href="#-game-modes">Game Modes</a> •
  <a href="#-arctic-campaign-chapters">60-Level Campaign</a> •
  <a href="#-controls">Controls</a> •
  <a href="#-youtube-playables-sdk-v1">Playables SDK</a> •
  <a href="#-project-architecture">Architecture</a> •
  <a href="#-local-development">Local Setup</a>
</p>

</div>

---

## ✨ Features

- **Webcam Head-Tilt + Multi-Input Steering** — Tilt your head using the zero-CDN local webcam tracker (`FaceTiltTracker` with `FaceDetector` + skin/foreground roll fallback), or steer effortlessly with **Keyboard**, **Mouse**, **Touch Drag / Lean Buttons**, or **Gamepad**.
- **4 Distinct Game Modes** — Conquer the **60-Level Arctic Campaign**, test your endurance in **Endless Arcade**, brave the shrinking ice floe in **Endless Blizzard**, or compete on today's deterministic **Daily Chill** seed.
- **Chaotic Arctic Hazards** — Brace against telegraphed **Wind Gusts** &amp; **Extreme Windstorms**, recover from **Ice Fractures**, survive **Slippery Wet-Ice Patches**, fend off weight-shifting **Penguin Raiders**, and shatter freezing crystals during **Frost Shake-Off** mini-games.
- **Live Reaction Cam, Stream Chat &amp; Meme FX** — Built-in **LIVE CAM** picture-in-picture overlay with dynamic mood reactions, toggleable **Meme Filters** (*Floating Tears*, *Laser Eyes*, *Epic Sunglasses*), **Viral Meme Soundboard** (`1` Airhorn, `2` Bruh, `3` Vine Boom), and scrolling **Live Stream Chat**.
- **0.35x Slow-Motion Instant Replay** — Rewatch your dramatic final wipeout and ice shatter plunge in cinematic slow motion from a rolling 2.6-second replay buffer.
- **Hat Unlock Shop &amp; Achievement Badges** — Earn **Ice Crystals (💎)** from scores, new bests, and level clears to unlock 5 wobbling hats (*Frozen Icicle Crown*, *Warm Wool Beanie*, *Viking Helmet*, *Fancy Top Hat*, *Propeller Cap*) and collect **8 Achievement Badges** + **Daily Streaks**.
- **3 Switchable Soundpacks &amp; 3D Spatial Audio** — Toggle between **Classic Winter**, **Retro 8-Bit Arcade**, and **Goofy Cartoon** soundpacks with HRTF 3D spatialized SFX, expressive voice taunts, and automatic **Canvas 2D** fallback if WebGL2 context is lost.
- **Offline-Bundled &amp; CSP-Clean** — Local TTF fonts (`LilitaOne`, `VarelaRound`), GLB models (`ice_floe.glb`, `ice_mountain.glb`, `penguin.glb`, `pine_tree.glb`), PBR textures, and audio assets bundled into `dist/bundle.js` via `esbuild` with zero external CDN dependencies beyond the official YouTube Playables SDK script.

---

## 🧊 Game Modes

| Mode | Focus | Highlights |
| :--- | :--- | :--- |
| **🏔️ 60 Levels** | Progressive Campaign | 60 handcrafted trials across 6 arctic chapters with 180 collectible ★ |
| **♾️ Endless Arcade** | Pure Endurance | Scaling wind gusts, cracks, and clutch-save multiplier streaks (`x1`–`x4`) |
| **❄️ Endless Blizzard** | Shrinking Floe | Escalating whiteout storms, shrinking ice floe, and local Top-5 leaderboard |
| **☀️ Daily Chill** | 24h Seeded Seed | Deterministic daily wind modifiers (*Double Gusts*, *Reversal Wind*, *Slippery Squalls*, *Hyper Gales*) + rival leaderboard |

---

## 🗺️ Arctic Campaign Chapters

Voyage through **60 campaign levels** across **6 themed chapters** (10 levels each, capped by a Chapter Boss on every 10th level):

| Levels | Chapter | Atmosphere | Highlights |
| :---: | :--- | :--- | :--- |
| `1–10` | **Chapter 1 · Sunlit Glacier Cove** | Sunny | Gentle breezes, forgiving balance zone, first penguin spectators |
| `11–20` | **Chapter 2 · Frostbite Fjord** | Crisp | Brisk crosswinds, faster ice fractures, tighter recovery windows |
| `21–30` | **Chapter 3 · Whispering Ice Ridge** | Twilight | Double gusts, slippery wet-ice glazes, dusk glacial lighting |
| `31–40` | **Chapter 4 · Aurora Gale Pass** | Aurora | Emerald polar ribbons, reversal gusts, slick high-speed recovery |
| `41–50` | **Chapter 5 · Polar Vortex Basin** | Blizzard | Heavy snowstorms, rapid structural cracks, dense whiteout gusts |
| `51–60` | **Chapter 6 · Absolute Zero Summit** | Vortex | Master tempests, razor-thin `80%` balance limit, extreme frost trials |

---

## 🎮 Controls

| Action | Desktop | Touch / Mobile | Webcam / Gamepad |
| :--- | :--- | :--- | :--- |
| **Steer / Balance** | `A` / `D` or `←` / `→` or Mouse X | Drag anywhere or hold `◀ LEAN` / `LEAN ▶` | Head Tilt (Webcam) or Left Stick / D-Pad |
| **Frost Shake-Off** | Rapidly tap `A`/`D`, `←`/`→`, `Space`, or shake mouse | Shake device, swipe rapidly, or tap `◀` / `▶` | Rapidly tilt head side-to-side |
| **Meme Soundboard** | `1` (Airhorn) • `2` (Bruh) • `3` (Vine Boom) | Tap soundboard buttons | — |
| **Toggle Mute / Voice** | `M` (Audio) • `V` (Voice Taunts) | Tap HUD `SOUND` / `VOICE` buttons | — |

---

## 📺 YouTube Playables SDK (v1)

Frosty Face Tilt integrates the official **YouTube Playables SDK** (`https://www.youtube.com/game_api/v1`), loaded in [index.html](index.html) strictly **before** any game code, with full Content Security Policy (CSP) compliance and local no-op fallbacks.

| API | Status | Purpose in Frosty Face Tilt |
| :--- | :---: | :--- |
| `ytgame.IN_PLAYABLES_ENV` | ✅ Required | Switches authoritative cloud save handling &amp; ad notices inside YouTube Playables |
| `ytgame.SDK_VERSION` | ✅ Exposed | Read safely via `ytPlayables.getSdkVersion()` (never overrides `ytgame`) |
| `ytgame.game.firstFrameReady()` | ✅ Required | Fired immediately after rendering the first live frame (strictly before `gameReady`) |
| `ytgame.game.gameReady()` | ✅ Required | Fired once cloud save &amp; language hydration finish and the UI is interactable |
| `ytgame.system.isAudioEnabled()` | ✅ Required | Applied at startup; layered cleanly with user mute state |
| `ytgame.system.onAudioEnabledChange()` | ✅ Required | Dynamically mutes/unmutes Howler BGM, SFX &amp; Web Audio synths |
| `ytgame.system.onPause()` / `onResume()` | ✅ Required | Pauses simulation, suspends audio context, and flushes cloud save immediately on pause |
| `ytgame.game.loadData()` / `saveData()` | ✅ Required | Unified UTF-16 well-formed JSON save (`<= 3 MiB`) for scores, levels, hats, crystals &amp; streaks |
| `ytgame.system.getLanguage()` | ✅ Recommended | Reads YouTube BCP-47 locale tag onto `<html lang>` (never stored in cloud save) |
| `ytgame.engagement.sendScore()` | ✅ Recommended | Reports integer scores aligned with in-game `bestScore` |
| `ytgame.engagement.openYTContent()` | ✅ Recommended | Wrapped safely for `VIDEO` &amp; `PLAYABLE` content links |
| `ytgame.health.logError()` / `logWarning()` | ✅ Recommended | Rate-limited hooks for `error`, `unhandledrejection`, WebGL fallback &amp; SDK errors |
| `ytgame.ads.requestInterstitialAd()` | ✅ Recommended | Cooldown-guarded natural breaks between runs (`Play Again`, `Next Level`, `Replay`) |
| `ytgame.ads.requestRewardedAd(id)` | ✅ Recommended | Static IDs: `frosty-second-wind-v1` (Revive) &amp; `frosty-crystal-boost-v1` (`+50 💎 Crystals`) |

```mermaid
flowchart LR
  A["index.html loads\nyoutube.com/game_api/v1"] --> B["Install Health Hooks\n& Read Audio State"]
  B --> C["Render Frame 1\nfirstFrameReady()"]
  C --> D["Parallel Hydrate:\nCloud Save + Language"]
  D --> E["Title UI Interactive\ngameReady()"]
  E --> F["Gameplay Loop\n(Pause / Resume / Audio Sync)"]
  F --> G["Run End / Hat Shop\nSave Data + sendScore() + Ads"]
```

---

## 🗂 Project Architecture

```text
Frosty-Face-Tilt/
├── index.html               # Root entry (loads YT Playables SDK before dist/bundle.js)
├── dist/
│   └── bundle.js            # Minified ES module bundle (Three.js + Howler.js + game via esbuild)
├── assets/
│   ├── audio/               # Winter BGM, sampled ice/wind/splash SFX & voice taunts (.mp3 / .wav)
│   ├── fonts/               # Offline LilitaOne & VarelaRound fonts (.ttf)
│   ├── models/              # GLB ice floe, mountain, penguin & pine tree models
│   └── textures/            # PBR ice surface, normal, roughness & snow ground textures
├── src/
│   ├── main.ts              # Core simulation loop, physics, hazards, lifecycle & ads
│   ├── ytgame.d.ts          # Official YouTube Playables SDK v1 TypeScript definitions
│   ├── ytPlayables.ts       # Safe ytgame wrapper, UTF-16 & 3 MiB guards, ads & health
│   ├── platform.ts          # Cloud save (YT Playables) + localStorage/memory fallback
│   ├── audio.ts             # Howler 3D spatial audio, voice taunts & Web Audio DSP
│   ├── soundpacks.ts        # Retro 8-Bit & Goofy Cartoon procedural soundpack synths
│   ├── world.ts             # Three.js WebGL2 arctic world, EffectComposer & replay rig
│   ├── worldFallback2d.ts   # Software 2D canvas fallback when WebGL is unavailable
│   ├── proceduralTextures.ts# Procedural environment maps, snow PBR & crack textures
│   ├── frostOverlay.ts      # Screen-edge frost vignette & crystal shake-off overlay
│   ├── reactionCam.ts       # LIVE PiP reaction cam canvas with meme filters & hats
│   ├── faceTracker.ts       # Zero-CDN webcam head-tilt tracker
│   ├── liveChat.ts          # Scrolling Twitch/TikTok-style live stream chat feed
│   ├── levels.ts            # 60 campaign levels across 6 themed arctic chapters
│   ├── dailyChill.ts        # Deterministic 24h Daily Chill seeds, modifiers & rivals
│   ├── progression.ts       # Daily streaks, daily challenges & achievement badges
│   ├── ui.ts                # HUD, modals, hat shop, level selector & replay UI sync
│   └── types.ts             # Shared TypeScript interfaces
├── package.json
├── tsconfig.json
└── LICENSES.txt
```

---

## 🛠 Local Development

```bash
# Install dependencies
npm install

# Type-check with TypeScript
npm run typecheck

# Rebuild dist/bundle.js
npm run build
```

Serve the root directory with any static HTTP server (e.g., `npx serve .` or `python -m http.server 8080`). When running locally, the YouTube Playables SDK acts as a no-op and saves fall back to `localStorage` / in-memory storage.

### Testing with Playables CSP Header

To test strict YouTube Playables Content Security Policy compliance locally, override the `Content-Security-Policy` response header on `index.html` in Chrome DevTools with:

```text
default-src 'none'; script-src 'report-sample' 'self' 'unsafe-eval' 'unsafe-inline' blob: https://www.youtube.com/game_api/v0 https://www.youtube.com/game_api/v0/ https://www.youtube.com/game_api/v1 https://www.youtube.com/game_api/v1/; object-src 'none'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self' data: https://fonts.googleapis.com https://fonts.gstatic.com; connect-src 'self' blob: data:; sandbox allow-pointer-lock allow-same-origin allow-scripts; base-uri 'self'; manifest-src 'self'; worker-src 'self' blob:
```

---

## 📜 Licenses & Credits

See [LICENSES.txt](LICENSES.txt) and [assets/fonts/OFL.txt](assets/fonts/OFL.txt) for third-party asset, font, and library licenses.

<div align="center">
  <br />
  <sub>Made with 🧊 Three.js, TypeScript &amp; YouTube Playables SDK</sub>
</div>
