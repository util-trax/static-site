# ÜTIL // CLUB DEFENSE — Engineering Notes (`AGENTS.md`)

> Technical handoff guide for future Gemini / agent sessions working on `/club-defense` inside `/Users/outre/Code/util_site`.
> Keep this file updated whenever architecture, audio integration, visual pipeline, or gameplay invariants change.

---

## 1. Deployment & Repository Constraints

- **Hosting:** Pure static site deployed via Cloudflare Pages from repo root (`Framework preset: None`, **no build step**, output dir `/`).
- **Self-contained route:** Everything lives inside `club-defense/`. Do **not** import outside `club-defense/` except the shared favicon (`../favicon.*`) and back-link (`../`). Homepage `index.html` is intentionally untouched so `/club-defense` stays unlisted until Forest chooses to link it.
- **Zero CDN dependencies:** Three.js **r168** is vendored directly as a single self-contained ES module at `vendor/three.module.min.js` (MIT license, zero relative imports).
- **Cloudflare Pages 25 MiB per-file limit:** When wiring real audio for the full continuous ÜTIL mix, do **not** drop a >25 MiB WAV/MP3 into `club-defense/`. Stream chunked MP3 segments or host the mix on an external bucket (e.g., R2) with CORS enabled.
- **Brand assets:** Copied from `/Users/outre/UTIL/brand/epk/logos/` into `club-defense/assets/`:
  - `util_skull_bone.png` (main skull logo mark only — centered on far monolith banner without `"ÜTIL"` wordmark text; also used on title panel and ADS scope watermark)
  - `util_skull_mark.svg`, `util_skull_signal_orange.png`
- **Brand context:** Read `/Users/outre/UTIL/brand/brand_bible.md` and `/Users/outre/UTIL/catalog/tracks.csv` before changing copy, track order, BPMs, or visual palette. Never release or embed unreleased masters (check `tracks.csv` release dates; `Tank` is scheduled Dec 25, 2026).

---

## 2. File Map

```text
club-defense/
├── index.html          # Shell HTML, overlays (title/pause/summary/game-over), HUD, ADS scope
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
    ├── levels.js       # 10-track setlist (TRK 01-05 showcase: Geiger, Cargo, Cult, Trench, ICBM; TRK 06-10 full catalog)
    ├── audio.js        # Real MP3 AudioBufferSourceNode engine + piecewise beatmap clock + live FFT analyser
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
  - **Yappers have zero floating chevron or floor ring:** their stillness (knees locked dead straight, zero stepping or beat bounce), close face-to-face stance (`~0.82m`), loud off-beat arm/head gesturing (`yapper_talk` / `yapper_listen` / `yapper_lost`), dark-haloed pulsing `)))` sound-wave sprites (`textures.yapWave`, `fog: false`, elevated slightly above heads so dark clothes never hide them), and quiet filtered vocal formant blips (`audio.playYapBurst()`) are the primary cues.
- **Darker club & tempo-synced lighting (`club.js`, `ps2.js`):** Dimmer underground ambience (`hemiLight 0.92`, `archFill 0.50`, `crowdRim 0.44`, `floorFill 0.48`, `ps2.js` `pow 0.84`) lets BPM-locked moving heads, alternating L/R washes (beats 1+3 vs. 2+4), rear monolith chase strips, drop/fill strobes, and mixer EQ bars drive the room on every beat. All `PointLight` / `SpotLight` instances keep `decay = 0`.
- **Post-processing (`ps2.js`):** `854px` bilinear internal framebuffer, 9-tap soft highlight bloom, lifted cool steel-teal shadow grading (`pow 0.76`), gentle 64-level quantization/Bayer dither, light grain/scanlines, strobe flash, and red breach pulse. Canvas uses `image-rendering: auto`.

---

## 5. Audio Engine & Beatmaps (`audio.js` + `data/beatmaps.json`)

All **10 released ÜTIL tracks** (unreleased `Tank` intentionally excluded until Dec 25, 2026) are encoded to **160 kbps CBR MP3 (44.1 kHz stereo)** inside `club-defense/audio/` (`45.93 MB` total, each file `3.53–5.83 MB`, well under Cloudflare Pages' 25 MiB per-file limit).

- **Showcase set (`TRK 01–05`):** `Geiger` (`120 BPM`), `Cargo` (`110 BPM`), `Cult` (`130 BPM`), `Trench` (`85→110 BPM` shift at `129.12s`, beat `183`), `ICBM` (`100 BPM`).
- **Full released catalog (`TRK 06–10`):** `Wirehead` (WAV-verified `136 BPM` — note `tracks.csv` listed `128`), `Ambush` (`140 BPM`), `Razor Wire` (`100 BPM`), `Carcinophrenic` (`160/80 BPM` half-time groove), `IQ Shredder` (`140 BPM`).
- **`ClubAudioEngine`** fetches & decodes tracks via `AudioBufferSourceNode`, preloads the next track on track summary, tracks exact sample-locked `elapsedSec = ctx.currentTime - trackStartCtxTime`, evaluates piecewise `segments[]` (instant tempo jumps & optional `endBpm` ramps), and blends live Web Audio `AnalyserNode` sub-bass (`<= 175 Hz`) / high-hat (`4.5–12.5 kHz`) FFT energy with the beat grid so lights, strobes, EQ bars, and subwoofers follow the real kicks and breakdowns.
- Still exposes the exact same `this.state` contract: `{ beat, beatPhase, bar, barPhase, isDrop, energy, kickEnv, hatEnv, elapsedSec, durationSec, bpm, progress, loading, audioMode }`.

---

## 6. Gameplay Systems & Tuning

- **Controls:** Pointer Lock mouse look (graceful drag/cursor fallback when Pointer Lock is blocked), `LMB` fire, `RMB` hold or `F`/`Space` ADS scope toggle, `Shift` hold breath, `A`/`D` lateral scaffold shift, `R` vent/reload, `M` mute, `P`/`Esc` pause.
- **Fixed strobe beam & on-beat combat (`STROBE_BEAM` in `levels.js`, `weapon.js`, `main.js`):** Single tight beam (`1` cell per shot, `0.58m` ray hit radius, `0.26m` cone radius, `0.22s` cooldown, core-first depth-aware picking against chest/head, `8` vibe friendly-fire damage). Firing within `±17%` of the kick transient triggers an **ON BEAT** super-strobe (`1.5×` score, refunds `1` cell & cuts cooldown on hit); dead-center offender hits trigger **PINNED** (`1.25×`). Beat pulse rings sit on both hip-fire reticle and ADS scope.
- **Enemy archetypes & contagion (`ENEMY_TYPES` in `levels.js`, `entities.js`):**
  - `yapper`: spawns in face-to-face pairs that persist until broken up and recruit nearby dancers every `~10–12s` into dead circles up to `4` people; hitting **any** member breaks the whole ring (`RING ×N` bonus, zero vibe drain during orphaned `1.45s` `yapper_lost` recovery).
  - `pic_taker`: phone glow with `1.35s` rising charge-up telegraph (`onPhoneCharge`); shooting mid-charge triggers **FLASH DENIED** (`+120` + refunds `1` cell).
  - `attention_seeker`: jumping/spinning flailer.
  - `drink_spiller`: leaves hazardous puddles (active puddles drain vibe up to `1.15/s` and make dancers slip briefly); catching the spiller accelerates fading of the 2 newest puddles.
  - `deck_rusher`: pushes through front barrier gaps toward the DJ desk; shooting triggers knockback impulse + **DECK SAVED** (`+100`) if stopped before `z <= 0.6`.
- **Drop-driven pacing & hit juice:** `isDrop` windows tighten spawn intervals (`×0.66`), bias action threats, show `DROP // 2× SCORE`, and trigger `2×` hit multipliers. Offender hits spawn a pooled overhead spotlight pin + ground shock ring, 3D-projected floating score pops, micro hitstop (`28–42ms`, audio clock stays live), camera recoil kick, crowd swell/ring-break/whistle/charge SFX.
- **Note on vibe balance:** Solo active drain uses `def.vibeDrain * 0.19` (`0.16` for rushers pre-breach); yapper rings are capped (`2` simultaneous rings, `3` when `maxConcurrent >= 7`) and drain per ring (`0.25×` pair, `0.42×` trio, `0.62×` quad) rather than per head so contagion escalates fairly without draining 100% in 15–20s. Puddle drain is capped at `1.15/s`, with `+5.0` recovery per hit (plus ring-break bonus vibe).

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
