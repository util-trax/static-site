# ÜTIL // CLUB DEFENSE — Engineering Notes (`AGENTS.md`)

> Technical handoff guide for future Gemini / agent sessions working on `/club-defense` inside `/Users/outre/Code/util_site`.
> Keep this file updated whenever architecture, audio integration, visual pipeline, or gameplay invariants change.

---

## 1. Deployment & Repository Constraints

- **Hosting:** Pure static site deployed via Cloudflare Pages from repo root (`Framework preset: None`, **no build step**, output dir `/`).
- **Self-contained route:** Everything lives inside `club-defense/`. Do **not** import outside `club-defense/` except the shared favicon (`../favicon.*`) and back-link (`../`). Homepage `index.html` is intentionally untouched so `/club-defense` stays unlisted until Forest chooses to link it.
- **Zero CDN dependencies:** Three.js **r168** is vendored directly as a single self-contained ES module at `vendor/three.module.min.js` (MIT license, zero relative imports).
- **Cloudflare Pages Functions vault:** Unreleased preview tracks (`tank`, `corroded`) are **never** stored in `club-defense/audio/` or git. They stream strictly from private R2 (`VAULT_BUCKET`) via `functions/_vault.js`, `functions/api/vault-unlock.js`, and `functions/api/vault-audio.js` using HMAC-SHA256 signed tokens (`VAULT_SECRET`) and automatic rolling `releaseAt` flips. See [VAULT_SETUP.md](./VAULT_SETUP.md).
- **Brand assets:** Copied from `/Users/outre/UTIL/brand/epk/logos/` into `club-defense/assets/`:
  - `util_skull_bone.png` (main skull logo mark only — centered on far monolith banner without `"ÜTIL"` wordmark text; also used on title panel and ADS scope watermark)
  - `util_skull_mark.svg`, `util_skull_signal_orange.png`
- **Brand context:** Read `/Users/outre/UTIL/brand/brand_bible.md` and `/Users/outre/UTIL/catalog/tracks.csv` before changing copy, track order, BPMs, or visual palette. Never release or embed unreleased masters (check `tracks.csv` release dates; `Tank` is scheduled Dec 25, 2026).

---

## 2. File Map

```text
club-defense/
├── index.html          # Shell HTML, overlays (title/pause/summary/vault/game-over), HUD, ADS scope
├── guide.html          # Standalone Field Guide page (all 13 enemy tells/counters, crew abilities, Night Set rules)
├── styles.css          # Brutalist ÜTIL UI (#000 / #f4efe8 / #b6b6b6 / #6e6e6e / #ff3614, Impact / Arial Narrow)
├── AGENTS.md           # This file (symlinked as GEMINI.md)
├── vendor/
│   └── three.module.min.js   # Three.js r168 self-contained ESM
├── assets/             # Approved ÜTIL skull marks
├── audio/              # 10 released master tracks encoded as 160 kbps CBR MP3 (45.93 MB total; Tank excluded)
├── data/
│   └── beatmaps.json   # Sample-aligned piecewise BPM maps, lead-ins, and detected drop windows
└── src/
    ├── main.js         # Entry point, state machine, FPS Pointer Lock + fallback aim, loop, HUD binding
    ├── levels.js       # Flagship 6-track Night Set (Geiger, Cargo, Razor Wire, Trench, Tank [vault], Corroded [vault]) + Free Play catalog
    ├── vault.js        # Client helper for /api/vault-unlock signed R2 previews + local unlock badge state
    ├── audio.js        # Dual-deck MP3 AudioBufferSourceNode engine + crossfade + HPF/LPF DJ filters + live FFT analyser
    ├── textures.js     # Bilinear-filtered MGS2 (PS2) CanvasTextures (256–512px concrete, wet-floor specular, brushed gunmetal, CDJs)
    ├── ps2.js          # 854px bilinear PS2 framebuffer -> 9-tap soft highlight bloom, MGS2 steel-teal grading, subtle grain/dither
    ├── club.js         # Brutalist warehouse: open lattice trusses, wet concrete Phong floor, CDJ booth, Fresnel volumetric cones
    ├── wardrobe.js     # 70 seeded MGS2 looks (~69% female), 512×512 painted texture atlases (bold faces, ~8% shades)
    ├── avatars.js      # Matte Lambert 17-bone SkinnedMesh humanoids (2 draw calls/dancer): Forest DJ, Bouncer, Crowd + FK clamp
    ├── dances.js       # 20 fluid tempo-locked techno dances (overlapping action, 3-axis) + rigid yapper/enemy poses
    ├── entities.js     # Crowd deck shuffle, yapper contagion rings, spotlight pins, Bouncer escort, hazardous spills
    └── weapon.js       # First-person ghillie nest + MGS2 PSG1/M24 Phong Strobe Light Rifle, core/depth hit picking
```

---

## 3. World Coordinates & Camera Sightlines

Right-handed Y-up (meters, floor `y = 0`):

| Landmark | Coordinates | Notes |
| --- | --- | --- |
| Room interior | `X [-13, 13]`, `Z [-13, 18]`, `Y [0, 10.6]` | Far wall banner sits at `z = 17.42` facing `-Z`. |
| Sniper scaffold | `Y = 4.6` deck, `Z = -12.1..-9.3` | Sniper eye sits at `(railX, 5.42, -9.85)`. Low curb lip (`y = 4.72, z = -9.38`) stays below bottom edge so DJ sightline is unobstructed. |
| DJ booth riser | `Y = 1.0`, `X [-3.6, 3.6]`, `Z [-8.0, -5.0]` | Front desk fascia at `z = -5.28`, top at `y = 2.075`. |
| DJ avatar (Forest) | `(0, 1.0, -6.35)` facing `+Z` | Centered behind glowing CDJ-1000 jog wheels & mixer EQ LEDs. |
| Front crowd rail | `Z = -3.45` | 3 breach gaps (`X = -2.05, 0, +2.05`) used by `deck_rusher` enemies. |
| Dancefloor | `X [-10.4, 10.4]`, `Z [-2.8, 15.0]` | Pillars at `(±7.8, 3.5)` and `(±7.8, 11.2)`. |
| Exit doors | `(±12.2, 0, 10.0)` | Where shamed offenders stumble and the bouncer drags escorted targets. |
| Lighting trusses | `Y = 8.65` | High enough to never clip the sniper's view across the club. |

**Camera rotation convention (`camera.rotation.order = "YXZ"`):**
- `BASE_YAW = Math.PI` looks along `+Z` (toward dancefloor & skull banner).
- Because Three.js cameras look down local `-Z`, when facing `+Z`, **`+X` is screen-left (`KeyA`)** and **`-X` is screen-right (`KeyD`)**.
- Moving mouse right (`movementX > 0`) **decreases** `yaw`.
- `BASE_PITCH = -0.32` tilts slightly down to frame Forest, CDJs, barrier, full crowd, and far skull banner simultaneously.

---

## 4. Aesthetic Rules (MGS2 / PS2 Tanker Era — NOT Minecraft / Voxel)

The user requested **PS2 *Metal Gear Solid 2* (Tanker / Big Shell)** 3D modeling, texturing, and lighting quality with a richly varied Berlin/warehouse techno crowd:

- **Continuous 17-bone `SkinnedMesh` humanoids (`avatars.js` + `wardrobe.js`):** Each character renders in **2 draw calls** (`bodyMesh` + double-sided `extrasMesh` for open-face hair shells, skirts, hats, shades) using **matte `MeshLambertMaterial`** (zero plastic specular sheen) mapped to a **`512×512` bilinear-filtered painted atlas** (`head` region = `256×256` with bold eyes/irises/brows/nose shadows/lips, ~8% sunglasses). DJ Forest's `swept` hair stops right above the collar with feathered nape ends matching `UTIL_press_concrete_color.jpg`. Skeleton uses `hips`, `spine`, `chest`, `neck`, `head`, `l/rShoulder`, `l/rElbow`, `l/rWrist`, `l/rHip`, `l/rKnee`, `l/rAnkle`.
- **Winding & UV convention:** In lofted tubes (`x = -sin(theta) * rx`, `z = -cos(theta) * rz`), side quads use `(a, b, c)` / `(b, d, c)`, bottom cap `(bc, s+1, s)`, top cap `(tc, topStart+s, topStart+s+1)` so normals face outward. `u = 0/1` maps to `-Z` (back center); `u = 0.5` maps to `+Z` (front: eyes, nose, zipper, laces); right limbs mirror U so pockets/stripes sit on the outside of both sides.
- **Crowd wardrobe mix:** `getCrowdLooks()` yields 70 seeded looks (**48 female / 22 male, ~69% female**), shuffled per track via `resetCrowdLookDeck()`. Female outfits include `crop_top`, `halter`, `tube_top`, `cutout_top`, `cropped_jacket`, `mesh_top`, `corset`, `bodysuit`, `slip_dress`, `sports_bra`, `pleated_skirt`, `cargo_skirt`, `mini_skirt`, `midi_skirt`, `hot_shorts`, `parachute`, `latex_pants`, chokers, arm warmers, crossbody sling bags, hoop earrings, and sculpted hairstyles (`long`, `wolf_cut`, `bob`, `high_pony`, `ponytail`, `space_buns`, `braids`, `bun`, `pixie`, `curly`).
- **Tempo-locked choreography & yapper readability (`audio.js`, `dances.js`, `entities.js`):**
  - `audio.js` anchors `elapsedSec` directly to `AudioContext.currentTime` (`trackStartCtxTime`) when running so dances never drift from the audible kick drum.
  - All **20 real underground techno styles** (Berghain stomp, Berlin jack, Melbourne shuffle, cutting shapes, hakken, Detroit glide, industrial piston, liquid wave, Boiler Room bob, skank step, minimal iso, acid roll, knee-drop bounce, back groove, two-step pocket, arm-cross sway, footwork box, hat-tick pump, sub melt, double-drop surge) use **overlapping action / phase lag** (hips → spine → chest → neck → head → arms), full 3-axis hip/elbow/wrist/neck articulation, per-dancer groove energy / damping / mirror sign, and FK supporting-foot ground clamping at `y = 0` (`applyPose`, including `cos(hipRz)` splay). **No dancer raises hands above shoulder/chest height** (`ShRx >= -0.90 rad`) so overhead hands remain reserved exclusively as the visual tell for `pic_taker` (phone camera) and `attention_seeker`.
- **Dark-club threat readability (`avatars.js`, `entities.js`):** The room stays moody and dark, while active offenders pop via strong per-archetype silhouette emissive lifts (`1.35–1.85`, reset to `0x0b0f13` when returning to dancing) and `fog: false` props/rings/markers. Innocent dancers hit with friendly fire alternate stark white (`0xf4f8ff`) / error magenta-red (`0xff2052`) across their full 3D body and ring for `2.4s` (`6 Hz` if `lowStrobe`).
- **Enemy roster (13 archetypes + multi-shot armor/HP pips):**
  - Classic 7: `yapper`, `pic_taker`, `attention_seeker`, `drink_spiller`, `deck_rusher`, `creep`, `wannabe_dj`.
  - New 6: `doomscroller` (1 HP, cold white, lowered glowing phone, no flash), `wired` (2 HP, acid lime, shades armor popped on hit #1 + speed burst), `plur_raver` (2 HP, cycling rainbow glow, goggles armor popped on hit #1, cached deadpan speech bubble sprite cycling blunt lines like `"THAT DROP SUCKED!"`, `"WHO HAS MOLLY?"`, `"WHERE'S THE EDM STAGE?"`, `"WHO IS THIS GUY?"`), `fan_clacker` (1 HP, hot magenta, giant folding fan + `playFanClack()` double clack), `the_plow` (3 HP / 2 dmg on-beat, `1.28×` tall steel-white tank marching back→rail shoving crowd sideways, max 1 active), `mosh_bro` (2 HP, `1.12×` fiery-orange spinner opening a dead pit around him).
  - Multi-shot hits decrement `hp` first (`onEnemyArmorHit` -> `playArmorCrack()`, white flash, stagger/knockback, shades pop, chip pts + on-beat cell refund) without triggering kill stats or shaming until `hp === 0`. `[E] DISPATCH` removes even multi-shot heavies instantly.
  - `hpGroup` shows 2–3 centered floating `fog: false` pips overhead facing the camera.
- **Darker club & choreographed DMX strobe rig (`club.js`, `ps2.js`):** High-contrast dark warehouse (`hemiLight 0.44`, `archFill 0.24`, `crowdRim 0.38`, `floorFill 0.16`) so strobes slash cleanly out of darkness. The 6 moving heads run symmetrical mirrored L/R DMX presets (*FAN_HOLD*, step-snapped *X_SNAP*, binary 8th-note *BLINDER_CUT*, 16th-note *STROBE_FRENZY* on drops/bar-4 fills), plus `EQ_KILL` hush, `STROBE_FLOOD` (fog temporarily halved), and booth-locked red/cyan breach alarm. Pause menu includes a persistent **`LOW STROBE`** safety toggle (`localStorage: util_cd_low_strobe`). All `PointLight` / `SpotLight` instances keep `decay = 0`.
- **Post-processing (`ps2.js`):** `854px` bilinear internal framebuffer, 9-tap soft highlight bloom, lifted cool steel-teal shadow grading (`pow 0.76`), gentle 64-level quantization/Bayer dither, light grain/scanlines, strobe flash, and red breach pulse. Canvas uses `image-rendering: auto`.

---

## 5. Audio Engine & Beatmaps (`audio.js` + `data/beatmaps.json`)

All **10 released ÜTIL tracks** (unreleased `Tank` intentionally excluded until Dec 25, 2026) are encoded to **160 kbps CBR MP3 (44.1 kHz stereo)** inside `club-defense/audio/` (`45.93 MB` total, each file `3.53–5.83 MB`, well under Cloudflare Pages' 25 MiB per-file limit).

- **Showcase set (`TRK 01–05`):** `Geiger` (`120 BPM`), `Cargo` (`110 BPM`), `Cult` (`130 BPM`), `Trench` (`85→110 BPM` shift at `129.12s`, beat `183`), `ICBM` (`100 BPM`).
- **Full released catalog (`TRK 06–10`):** `Wirehead` (WAV-verified `136 BPM` — note `tracks.csv` listed `128`), `Ambush` (`140 BPM`), `Razor Wire` (`100 BPM`), `Carcinophrenic` (`160/80 BPM` half-time groove), `IQ Shredder` (`140 BPM`).
- **`ClubAudioEngine`** fetches & decodes tracks via `AudioBufferSourceNode`, sets `navigator.audioSession.type = "playback"` (with a legacy pre-16.4 iOS silent `<audio>` keepalive fallback) to bypass the iOS Ring/Silent switch, synchronously resumes & primes the context with a 1-sample silent buffer on user gesture, handles `"interrupted"` state transitions, deduplicates/bounds decoded buffers (`2` mobile / `3` desktop) with deferred next-track preloading, tracks exact sample-locked `elapsedSec = ctx.currentTime - trackStartCtxTime`, evaluates piecewise `segments[]` (instant tempo jumps & optional `endBpm` ramps), and blends live Web Audio `AnalyserNode` sub-bass (`<= 175 Hz`) / high-hat (`4.5–12.5 kHz`) FFT energy with the beat grid so lights, strobes, EQ bars, and subwoofers follow the real kicks and breakdowns.
- Still exposes the exact same `this.state` contract: `{ beat, beatPhase, bar, barPhase, isDrop, energy, kickEnv, hatEnv, elapsedSec, durationSec, bpm, progress, loading, audioMode, needsUnlock }`.

---

## 6. Gameplay Systems & Tuning

- **Controls:**
  - Desktop: Pointer Lock mouse look (drag/cursor fallback when Pointer Lock is blocked), `LMB` fire, `RMB` hold or `F`/`Space` ADS scope toggle, `Shift` hold breath, `Q` EQ Bass Kill, `E` Security Dispatch, `C` Shutter Strobe Flood, `A`/`D` lateral scaffold shift, `R` vent/reload, `M` mute, `P`/`Esc` pause.
  - Mobile / Touch (`html.has-touch` / `(pointer: coarse), (hover: none)`): Full-screen multitouch drag-to-aim + quick-tap fire on canvas, dedicated on-beat `FIRE`, `SCOPE` toggle (auto-steadied sway), `VENT` reload, `<` / `>` catwalk shift hold buttons, directly tappable `EQ KILL` / `DISPATCH` / `FLOOD` ability pills, top-right `SND` / `II` utility buttons, and clickable `TAP AUDIO` / `AUDIO ERR` status badge. Responsive portrait/landscape HUD (`100dvh`, safe-area insets, scrollable overlays, portrait FOV widening).
- **Game modes (`PLAY NIGHT` vs. Free Play):**
  - `PLAY NIGHT (6-TRK MIX)`: Continuous ~60s bar-aligned slices (`NIGHT_SET_IDS` in `levels.js`: `Geiger → Cargo → Razor Wire → Trench → Tank [vault/Dec 25] → Corroded [vault]`), per-deck DJ filter-wash transition (`4.0s`: outgoing HPF sweep `20 → 2600 Hz` cuts old kick before incoming LPF `420 → 20000 Hz` enters cleanly, preventing mismatched-BPM trainwrecks). Progressive threat & ability unlocks (`TRK 02`: `+SPILLERS` / `[Q] EQ KILL`, `TRK 03`: `+CREEPS` / `[E] DISPATCH`, `TRK 04`: `+USB WANNABE` / `[C] FLOOD`, `TRK 05`: `+DECK RUSHERS` / `TANK`, `TRK 06`: `CORRODED` requires `>= 65%` floor on `TANK`).
  - Free Play (catalog buttons): Full-length standalone track with all abilities unlocked; vaulted tracks display their unlock requirement overlay instead of leaking static URLs.
- **Crew abilities (`ABILITIES` in `levels.js`, `audio.js`, `entities.js`):**
  - `EQ KILL [Q]`: Sweeps series high-pass filter (`musicHighpass`) to `1420 Hz` for `2.8s`, drops room into hushed dark silence, amplifies yapper `)))` waves & vocal chatter; hitting a yapper during EQ Kill adds **CAUGHT IN 4K** (`+100`).
  - `DISPATCH [E]`: Targets the offender closest to crosshair (or highest-priority threat) and sprints the bouncer directly to drag them straight out (`+140`).
  - `FLOOD [C]`: `2.6s` rapid xenon shutter strobe burst (or steady wash under `LOW STROBE`), suppressing fog (`×0.42`) and highlighting every active offender.
- **Enemy archetypes (`ENEMY_TYPES` in `levels.js`, `entities.js` — 13 total):**
  - `yapper`: persistent face-to-face pairs recruiting into dead circles up to `4`; hitting any member breaks the whole ring (`RING ×N` bonus, zero vibe drain during `1.45s` `yapper_lost`).
  - `pic_taker`: phone glow + `1.35s` charge telegraph; shooting mid-charge triggers **FLASH DENIED** (`+120` + refunds `1` cell).
  - `attention_seeker`: jumping/spinning flailer.
  - `drink_spiller`: leaves hazardous puddles draining vibe (capped `0.65/s`, `0.10/s` each) and making dancers briefly slip.
  - `deck_rusher`: pushes toward left/right barrier gaps (`x = ±2.05`, stopping at `z = -3.10` clear of the booth desk blind spot — never ducks behind Forest or the desk fascia!), raised red chevron (`y = 2.52`), `1.32 m/s`, max `1` early / `2` peak, breach drain `3.4/s`; knockback + **DECK SAVED** (`+100`) before `z <= 0.6`.
  - `creep`: slinks beside a dancing victim (`harassed_victim` stiffens & glances back); if ignored for `9.5s`, victim flees (`-5%` vibe); catching the creep frees the victim (**PROTECTED** `+120`).
  - `wannabe_dj`: flanks outer walls toward the booth side steps (`x = ±3.95, z = -6.6`) holding a blinking cyan USB stick; parks clearly on riser flanks (`x = ±2.35, z = -6.0`), triggering deck scratch/BPM wobble until knocked off (**NOT ON LINEUP** `+140`).
  - `doomscroller` (`1 HP`), `wired` (`2 HP` shades armor), `plur_raver` (`2 HP` goggles armor + speech bubble), `fan_clacker` (`1 HP` fan + double clack), `the_plow` (`3 HP`, `1.28×` tank, on-beat deals `2`), `mosh_bro` (`2 HP`, `1.12×` pit spinner) — see Section 4.
- **Drop-driven pacing & hit juice:** `isDrop` windows tighten spawn intervals (`×0.66`), bias action threats, show `DROP // 2× SCORE`, and trigger `2×` hit multipliers. Offender hits spawn a pooled overhead spotlight pin + ground shock ring, 3D-projected floating score pops, micro hitstop (`28–42ms`, audio clock stays live), camera recoil kick, crowd swell/ring-break/whistle/charge SFX.
- **Note on vibe balance:** Solo active drain uses `def.vibeDrain * 0.15`; yapper rings are capped (`2` simultaneous rings, `3` when `maxConcurrent >= 7`) and drain per ring (`0.25×` pair, `0.42×` trio, `0.62×` quad) rather than per head. Puddle drain is capped at `0.65/s` (`0.10/s` each), with `+6.5` recovery per hit (plus ring-break bonus vibe). `TRK 03 Razor Wire` starts at bar 54 (`129.604s`) with `maxConcurrent: 4`, `[5.0, 3.8]`, `fog: 0.036+0.008`, `deck_rusher: 0.0`.

---

## 7. Quick Verification Checklist

```bash
# Syntax check every ES module
for f in /Users/outre/Code/util_site/club-defense/src/*.js; do node --check "$f" || exit 1; done

# Local preview server
python3 -m http.server 8765 --bind 127.0.0.1 --directory /Users/outre/Code/util_site
# Open http://127.0.0.1:8765/club-defense/
```

When verifying visually in a browser at `1280×720`, check:
1. Zero console errors or JS exceptions.
2. Sculpted character silhouettes & outward normals (no inside-out heads/torsos/limbs!).
3. Forest DJ avatar reads clearly in front of the glowing CDJs/mixer (swept hair, beard, headphones, bomber jacket).
4. Strobe rifle viewmodel reads as one cohesive PSG1/M24-style light rifle with scope, barrel shroud, ghillie wrap, and recessed battery pips.
5. `ÜTIL` skull monolith banner reads cleanly through fog at `TRK 01` (`32%`) and dims properly at `TRK 03` (`56%`).
6. `PLAY SET` → scope ADS (`F`) → fire (`LMB`) → pause (`P`) → `TRK 03` jump all work without stalling.
