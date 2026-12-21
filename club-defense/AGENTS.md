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
    ├── dances.js       # 16 tempo-locked grounded techno dances + rigid/erratic non-dancing yapper & enemy poses
    ├── entities.js     # Crowd deck shuffle, 5 enemy AIs (zero markers on yappers!), shaming ripple, Bouncer escort, spills
    └── weapon.js       # First-person ghillie nest + MGS2 PSG1/M24 Phong Strobe Light Rifle viewmodel, ray/cone hit detection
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
  - All 16 techno moves drop **down into the kick** using a **left-foot / right-foot in-place weight-transfer stepping pattern (`applyStep`)** with FK supporting-foot ground clamping at `y = 0` (`applyPose`). **No dancer raises hands above shoulder/chest height** (all arms `>= -0.92 rad`) so overhead hands are reserved exclusively as the visual tell for `pic_taker` (phone camera) and `attention_seeker`.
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

- **Controls:** Pointer Lock mouse look (graceful drag/cursor fallback when Pointer Lock is blocked), `LMB` fire, `RMB` hold or `F`/`Space` ADS scope toggle, `Shift` hold breath, `1`/`2`/`3` or scroll wheel aperture width, `A`/`D` lateral scaffold shift, `R` vent/reload, `M` mute, `P`/`Esc` pause.
- **Beam aperture (`BEAM_MODES` in `levels.js`):**
  - `NARROW [1]`: 1 cell, tight ray hit radius (`0.52m`), strictly hits closest target only, `1.25×` precision bonus.
  - `STD [2]`: 2 cells, medium radius (`0.98m`), multi-target cone sweep.
  - `FLOOD [3]`: 3 cells, wide radius (`1.75m`), high friendly-fire risk, heavy fog halo bloom.
- **Enemy archetypes (`ENEMY_TYPES` in `levels.js`):** `yapper` (spawns in face-to-face pairs), `pic_taker` (phone glow + camera flash penalty), `attention_seeker` (jumping/spinning), `drink_spiller` (cup + persistent floor puddles), `deck_rusher` (pushes through front barrier gaps toward the DJ desk; triggers deck breach alarm).
- **Resolution:** Hitting an offender either triggers crowd **shaming** (adjacent dancers turn & point them toward an exit) or queues the **bouncer** to rush over and escort them out. Hitting an innocent dancer drains vibe, resets combo, deducts `120` pts, and blinds them briefly.
- **Note on vibe balance:** Initial tuning drained `FLOOR INTEGRITY` too fast (~15s from idle 2–4 enemies). Current active drain uses `def.vibeDrain * 0.28` (`0.2` for rushers) with `+4.5` recovery per neutralized offender.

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
6. `PLAY SET` → scope ADS (`F`) → aperture switch (`1`/`2`/`3`) → fire (`LMB`) → pause (`P`) → `TRK 03` jump all work without stalling.
