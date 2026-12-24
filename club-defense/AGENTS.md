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
├── styles.css          # Brutalist ÜTIL UI (#000 / #f4efe8 / #b6b6b6 / #6e6e6e / #ff3614, compressed Impact + tall Arial Narrow + SVG #ink-bleed filter)
├── AGENTS.md           # This file (symlinked as GEMINI.md)
├── vendor/
│   └── three.module.min.js   # Three.js r168 self-contained ESM
├── assets/             # Approved ÜTIL skull marks
├── audio/              # 10 released master tracks encoded as 160 kbps CBR MP3 (45.93 MB total; Tank excluded)
├── data/
│   └── beatmaps.json   # Sample-aligned piecewise BPM maps, lead-ins, and detected drop windows
└── src/
    ├── main.js         # Entry point, state machine, venue tour, custom mixtape builder, FPS aim, loop, HUD
    ├── venues.js       # 4 playable club descriptors (warehouse -> bunker -> mutator -> friedkreuz [Final]) + default sets
    ├── progress.js     # localStorage progression store (cleared venues, custom unlock, CORRODED all-clear bonus)
    ├── leaderboard.js  # LocalStorage + Cloudflare Pages /api/leaderboard global score store & saved callsigns
    ├── custom-audio.js # Client-side uploaded audio decoder, ~60s RMS energy-peak extractor, 48-bar preview, BPM estimator
    ├── levels.js       # Track definitions, beatmaps-derived section presets, set escalation builder, vault metadata
    ├── vault.js        # Client helper for /api/vault-unlock signed R2 previews + local unlock badge state
    ├── audio.js        # Dual-deck MP3/custom AudioBufferSourceNode engine + crossfade + HPF/LPF DJ filters + live FFT
    ├── textures.js     # Silent Hill 2 (PS2) 512×512 grimy CanvasTextures (decayed concrete, rust/cracks, wet floor, raw brick, turbine concrete, weathered cockpit panels/HUD/CDJs, horizontally stretched ÜTIL skull monolith)
    ├── ps2.js          # Silent Hill 2 PS2 film-grain post-processing (880px bilinear, DepthTexture silhouette cue for fogged NPCs)
    ├── club.js         # Multi-venue brutalist builder (WAREHOUSE, BÜNKER, MUTATOR, FRIEDKREUZ) + military fighter-jet cockpit DJ console & throttle lever + dark warehouse DMX rig & front chiaroscuro crowd fill
    ├── wardrobe.js     # 72 seeded EBM/techno/JSR looks (~61% female / ~39% male), 512×512 grainy SH2 atlases + matte specularMaps (painterly sculpted faces, weathered cloth, DJ standard black bomber)
    ├── avatars.js      # 17-bone SkinnedMesh humanoids (2 draw calls/dancer, gritty MeshPhongMaterial): DJ Forest in matte black MA-1 bomber pacing in a circle with arm-pumping + head-bobbing dance, sculpted 3D heads with ears, full-size hands with 3D thumbs
    ├── dances.js       # 20 authentic tempo-weighted EBM/darkwave/techno dances (overlapping action, 3-axis) + rigid yapper/enemy poses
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

## 4. Aesthetic Rules (Silent Hill 2 Dark Warehouse Rave)

The game targets an oppressive **3AM underground warehouse rave** grounded in **Silent Hill 2 (PS2)** gritty textures, chiaroscuro lighting, and heavy 35mm analog film grain. A faint depth-based silhouette cue keeps NPCs readable through fog.

- **Continuous 17-bone `SkinnedMesh` humanoids (`avatars.js` + `wardrobe.js`):** Each character renders in **2 draw calls** (`bodyMesh` + double-sided `extrasMesh`), shaded with **gritty low-gloss `MeshPhongMaterial` + per-look `specularMap`** (replacing flat cel-shaded `MeshToonMaterial` so skin and cotton stay deeply matte while worn leather/boots/chains catch restrained club light) mapped to a **`512×512` film-grained painterly atlas**. Heads use 11-ring × 18-segment cranial sculpting (recessed orbital sockets, brow ridge, projecting nose bridge/tip, cheekbones, jawline taper, subtle 3D ears) paired with chiaroscuro Silent Hill 2 painted faces (clear eyes, brows, nose shadows, sculpted lips, skin grain) and slim wraparound frames (rare). Hands are full adult human proportions (~17 cm length, broad palm/knuckles, curled 4-finger block, distinct sculpted 3D thumbs, and painted knuckle/finger creases). DJ Forest wears a **standard matte-black MA-1 bomber jacket** (zero gray sheen bands or orange/red trim), brushed-back `swept` hair, full beard, and all-black matte studio headphones. Skeleton uses `hips`, `spine`, `chest`, `neck`, `head`, `l/rShoulder`, `l/rElbow`, `l/rWrist`, `l/rHip`, `l/rKnee`, `l/rAnkle`.
- **Winding & UV convention:** In lofted tubes (`x = -sin(theta) * rx`, `z = -cos(theta) * rz`), side quads use `(a, b, c)` / `(b, d, c)`, bottom cap `(bc, s+1, s)`, top cap `(tc, topStart+s, topStart+s+1)` so normals face outward. `u = 0/1` maps to `-Z` (back center); `u = 0.5` maps to `+Z` (front: eyes, nose, zipper, laces); right limbs mirror U so pockets/stripes sit on the outside of both sides.
- **Crowd wardrobe & Jet Set Radio / EBM silhouettes:** `getCrowdLooks()` yields 72 seeded looks (**44 female / 28 male, ~61% female**), shuffled per track via `resetCrowdLookDeck()`. High-contrast big/small silhouettes pair fitted/sleeveless tops (`shirtless` bare-chested + blackwork chest tattoos or leather harnesses, ribbed `tank`, deep-cut `muscle_tank`, `mesh_tank`, `cropped_vest`, `crop_top`, `halter`, `tube_top`, `cutout_top`, `cropped_jacket`, `mesh_top`, `corset`, `bodysuit`, `slip_dress`, `sports_bra`) with dramatic **Jet Set Radio wide-flare `baggy_camo` & `jsr_cargo` pants** (4 camo variants: M81 woodland, Berlin urban, tiger-stripe, desert), billowing cinched `parachute` pants, 3D sculpted outer-thigh cargo pockets, chunky stomper platform boots / oversized JSR sneakers, **3D sculpted silver chain necklaces** (`cuban`, `layered`, `dogtag`), 3D pant chains, forehead visor goggles, neck headphones, crossbody sling pouches, and stylized hairstyles (`spiky`, `mullet`, `mohawk_fade`, `twin_tails`, `wolf_cut`, `long`, `bob`, `high_pony`, `space_buns`, `braids`, `bun`, `pixie`, `curly`).
- **Tempo-weighted EBM & Techno choreography + DJ behavior (`audio.js`, `dances.js`, `avatars.js`, `entities.js`):**
  - `audio.js` anchors `elapsedSec` directly to `AudioContext.currentTime` (`trackStartCtxTime`) when running so dances never drift from the audible kick drum.
  - All **20 authentic underground EBM & Techno styles** carry BPM affinity curves in `DANCE_META`: lower tempos (`80–115 BPM`) probabilistically favor grounded heavy EBM/Industrial/Darkwave styles (`ebm_stomp`, `ebm_shoulder_snap`, `ebm_torso_pump`, `darkwave_sway`, `industrial_piston`, `bunker_nod`, `cold_two_step`, `heavy_sub_grind`), mid tempos (`115–130 BPM`) bridge with `berlin_jack`, `boiler_room_bob`, `minimal_iso`, `detroit_glide`, and `arm_cross_sway`, and higher tempos (`130–160 BPM`) favor driving Techno/Hardgroove (`berghain_stomp`, `techno_stride`, `hakken_step`, `hat_tick_pump`, `acid_roll`, `techno_pivot`, `double_drop_surge`). When track BPM shifts by `>= 8 BPM` (e.g. `Trench` `85→110 BPM` or track crossfades), `entities.js` staggers crowd re-rolls organically over 1–3 bars. **No dancer raises hands above shoulder/chest height** (`ShRx >= -0.90 rad`) so overhead hands remain reserved exclusively as the visual tell for `pic_taker` and `attention_seeker`.
  - **DJ Forest live behavior & Fighter-Jet Cockpit Booth (`avatars.js`, `club.js`, `textures.js`):** Whenever no transition (`crossfadeActive`, `eqKill`, or `usbHijack`) is active, Forest actively **paces in a smooth circular/oval loop** behind the decks (`radX = 0.72m`, `radZ = 0.18m`, framed cleanly above the HUD) favoring an **arm-pumping dance style** (rotating between double-arm chest fist-pumps, alternating piston arm-pumps, and crowd-pump/cue grooves) with a **heavy beat-locked bobbing head** — never turning his back to the crowd (`isBackToCrowd: false`). On drops, breakdowns, transitions, and periodic checks he steps back up to the console to physically push/pull the **large military fighter-jet throttle quadrant lever** (`x = +0.58, z = -5.48`), synced in real time via `dj.getConsoleState()` with the booth's 3D throttle pivot, graduated orange afterburner LEDs, translucent phosphor-green HUD combiner glass (`LOCK // SYNC · THR // AB · ÜTIL-01`), angled fighter-jet side avionics wings, spinning beat-locked CDJ platters with tactical waveform screens, 3D mixer EQ knobs, and armored rear cable conduits. `main.js` calls `dj.setBasePosition(CLUB_BOUNDS.djPos)` on venue switches so circular pacing stays anchored across all 4 clubs.
- **Dark-club prop-first threat readability (`avatars.js`, `entities.js`):** The room stays moody and dark. Item-holding offenders (`pic_taker`, `doomscroller`, `drink_spiller`, `wannabe_dj`, `fan_clacker`, `wired`, `laser_pen`, `smoke_blower`) keep restrained dark-club bodies (`0x1e2c3a @ 0.54` subtle silhouette rim) and are identified primarily by their bold `fog: false` held/worn item (bright phone screen + upward face glow on `doomscroller`, elevated glowing amber cup + foam rim, blinking cyan USB + lanyard, giant magenta folding fan, glowing acid-lime rave shades, emerald laser pointer pen + volumetric green beam, cyan-violet LED vape pen), with slight distance scaling past `z = 8.5m`. Zooming into the **ADS Scope (`RMB`/`F`)** engages **Threat Optics** (clear tactical silhouette glow `0.62–1.40` + bright offender floor rings so back-row targets pop cleanly off innocents standing in front), and `[C] AIR CANNON` slashes club fog to `16%`, scatters all Vape Clouds, and illuminates floor rings on every active offender. `plur_raver` is strictly female with a natural dark body identified exclusively by her glowing shimmering rainbow mini-skirt, glowing rainbow crop top, and glowing rainbow glasses (popped on hit #1). Innocent dancers hit with friendly fire alternate stark white (`0xf4f8ff`) / error magenta-red (`0xff2052`) across their full 3D body and ring for `2.4s` (`6 Hz` if `lowStrobe`).
- **Gender-locked enemy archetypes (`entities.js`):** `creep` (always male, preferring female victims), `the_plow` (always male, `1.32×` towering giant), `wannabe_dj` (always male), `mosh_bro` (always male, `1.15×`), `laser_pen` (always male), and `plur_raver` (always female, preferring non-midi bottoms).
- **DJ Forest friendly-fire penalty (`weapon.js`, `avatars.js`, `audio.js`, `main.js`):** DJ Forest is raycast-checked in front of the crowd across all stages (and concrete pillars occlude shots, rewarding lateral/ledge flanking!). Hitting DJ Forest blinds him for `2.5s` (flinch/hands-over-eyes animation, vinyl brake + lowpass muffle via `audio.triggerDjBlind()`, `-14%` vibe, `-250` pts, combo reset, and disabled On-Beat sync until he recovers).
- **Enemy roster (15 archetypes + multi-shot armor/HP pips):**
  - Classic 7: `yapper`, `pic_taker`, `attention_seeker`, `drink_spiller`, `deck_rusher`, `creep`, `wannabe_dj`.
  - Heavy/Behavioral 6: `doomscroller` (1 HP, lowered glowing phone + face glow, no flash), `wired` (2 HP, glowing acid-lime shades armor popped on hit #1 + speed burst; **hardest slippery target — guaranteed shoot-to-collect Floor Power-Up drop on KO!**), `plur_raver` (2 HP, female-only, glowing rainbow mini-skirt + crop top + rainbow glasses popped on hit #1, cached deadpan speech bubble sprite), `fan_clacker` (1 HP, giant hot-magenta folding fan + `playFanClack()` double clack), `the_plow` (3 HP / 2 dmg on-beat, `1.32×` tall male tank marching back→rail shoving crowd sideways, max 1 active), `mosh_bro` (2 HP, `1.15×` male spinner opening a dead pit around him).
  - Player-Facing Obstacles 2: `laser_pen` (1 HP, male-only, `2.45s` emerald beam sweep telegraph -> `0.78 m/s` gentle lock tracking; triggers emerald glare in `ps2.js` if locked — counter by shooting for `BEAM CUT` +1 cell refund or strafing `A/D` > `1.85m` to break lock), `smoke_blower` (1 HP, glowing LED vape exhaling thick localized 3D smoke clouds obscuring floor zones — clear via sniping `NO VAPING`, side-ledge flanking, or `[C] AIR CANNON`).
  - **Hostile Crowd `< 33%` Vibe Comeback (`entities.js`, `weapon.js`, `main.js`):** When Floor Integrity dips below `33%`, angry crowd members hurl 3D beer cans & glass bottles in spinning arcs at the stage/perch (`-5%` vibe & brief DJ flinch if they land). Shooting them mid-air (`0.68m` priority hitbox before DJ/crowd) triggers `INTERCEPTED!` (`+8%` vibe, `+2` strobe cells refunded, `+220` pts); chaining `3` intercepts within `11s` triggers **`CROWD RALLY`** (`+15%` vibe burst + clears all remaining bottles + hypes crowd).
  - **Live Spendable Economy, Gatekeepers, Breathers & Power-Ups (`levels.js`, `entities.js`, `weapon.js`, `main.js`):**
    - Positive hits earn 1:1 **Cash (`$`)** without reducing leaderboard Score. Spend via `[1]–[4]` (highlighted during automatic `5.0s` post-drop breakdown breathers & `3.6s` new-track openings; quiet musical passages `energy < 0.34` also relax spawn intervals `×1.45`):
      - `[1] FAST VENT ($1000)`: 2× reload speed (`0.56s`) + instant refill.
      - `[2] GATEKEEPERS ($1400)`: Un-friendly-fired innocent regulars standing within `2.75m` of an offender cut drain by `52%`, slow movement by `38%`, and shame 1-HP nuisances right off the floor after `4.5s` (`GATEKEPT! +100` + `+4%` vibe). Friendly-firing an innocent permanently disables them as a Gatekeeper and shakes nearby crowd trust for `14s`!
      - `[3] OVERCLOCK ($1800)`: `+1` extra armor crack per shot (1-shots 2-HP targets).
      - `[4] PACK-A-STROBE ($3000)`: Gold-cyan overdriven beam that pierces straight past innocent bystanders to hit offenders behind them, `+2` max cells, and `+25%` score & cash.
    - **Floor Power-Up Drops (dropped exclusively by `wired`):** Floating shoot-to-collect pickups (`0.78m` priority hitbox, `14s` lifetime): `MAX CELLS` (full clip + `+1` Floor Score + refreshes Air Cannon), `BLACKOUT` (`10s` insta-kill), `2× CASH` (`12s` double score & cash), `BOUNCER SWEEP` (clears all active offenders `+300` + `+10%` vibe).
  - **Leaderboard (`src/leaderboard.js`, `functions/api/leaderboard.js`):** Always logs top scores locally in `localStorage` (`util_cd_leaderboard_v1`) and syncs globally via `/api/leaderboard` whenever a Cloudflare Pages KV Namespace binding named `LEADERBOARD_KV` is attached.
  - Multi-shot hits decrement `hp` first (`onEnemyArmorHit` -> `playArmorCrack()`, white flash, stagger/knockback, shades/glasses pop, chip pts + on-beat cell refund) without triggering kill stats or shaming until `hp === 0`. `[E] DISPATCH` removes even multi-shot heavies instantly.
  - `hpGroup` shows 2–3 centered floating `fog: false` pips overhead facing the camera.
  - **Darker club, stretched monolith skull & choreographed DMX strobe rig (`club.js`, `textures.js`, `ps2.js`):** High-contrast decaying Silent Hill 2 dark warehouse (`512×512` water-stained concrete, rust runs, cracks, wet reflective floor, `hemiLight 0.38`, front-quarter face-sculpting `archFill 0.88`, front-booth stage bounce `floorFill 0.86`, neutral bone `djRim` separating Forest's black bomber from the dark riser). The far ÜTIL skull monolith banner (`8.8×6.0m` plane, `412×242` draw on `512×384`) and UI `.brand-skull`/`.scope-skull` stretch the skull horizontally (~`1.8:1`) to match the ÜTIL hero mark. The 6 moving heads run symmetrical mirrored L/R DMX presets (*FAN_HOLD*, step-snapped *X_SNAP*, binary 8th-note *BLINDER_CUT*, 16th-note *STROBE_FRENZY* on drops/bar-4 fills), plus `EQ_KILL` hush, `STROBE_FLOOD` (fog temporarily halved), and booth-locked red/cyan breach alarm. Pause menu includes persistent **`LOW STROBE`** (`localStorage: util_cd_low_strobe`) and faint depth-based NPC silhouette outlines through fog. All `PointLight` / `SpotLight` instances keep `decay = 0`.
- **Post-processing (`ps2.js`):** `880px` bilinear internal framebuffer, desaturated ash-olive/bone horror grading, faint depth-based NPC silhouette outlines for fog readability, 9-tap soft highlight bloom, 48-level Bayer dither, rich multi-octave 24fps Silent Hill 2 "Noise Filter" analog film grain, strobe flash, CO2 air gust, emerald laser glare, and red breach edge pulse.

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
  - Desktop: Pointer Lock mouse look (drag/cursor fallback when Pointer Lock is blocked), `LMB` fire, `RMB` hold or `F`/`Space` ADS scope toggle, `Q` EQ Bass Kill, `E` Security Dispatch, `C` Shutter Strobe Flood, `A`/`D` lateral scaffold shift, `R` vent/reload, `M` mute, `P`/`Esc` pause.
  - Mobile / Touch (`html.has-touch` / `(pointer: coarse), (hover: none)`): Full-screen multitouch drag-to-aim, single-finger tap to fire, two-finger tap to toggle ADS scope, `<` / `>` catwalk shift hold buttons, directly tappable `STROBE CELL` box to reload, Floor Integrity + compact `FLOOR SCORE` pill in the top bar on phone viewports (`<= 760px` or landscape `<= 520px` height), single-row `EQ KILL` / `DISPATCH` / `AIR CANNON` + compact `1–4` perk pills at bottom, top-right `SND` / `II` utility buttons, and clickable `TAP AUDIO` / `AUDIO ERR` status badge. Responsive portrait/landscape HUD (`100dvh`, safe-area insets, scrollable overlays, portrait FOV widening).
- **Game modes (4-Club Tour, Custom Mixtape, Free Play, Vault Encore):**
  - **Club Tour (`venues.js` + `progress.js`, `localStorage: util_cd_progress_v1`):** On `localhost` / `127.0.0.1` / `::1`, `loadProgress()` auto-unlocks all 4 clubs, Custom Set, and `CORRODED` client eligibility for easier local QA (append `?test_locked=1` to simulate fresh locked progression; production domains remain strictly gated). Rifle capacity scales per venue (`6 → 8 → 10 → 12` cells, dynamically updating 3D gun LEDs and HUD pips).
    1. `WAREHOUSE` (**4 tracks**, `6` cells, progressive ability unlocks): `Geiger` → `Cargo` → `ICBM` → `Tank [vault/Dec 25]`. Clearing all 4 unlocks **`BÜNKER`** and **`CUSTOM SET`** (on offline static servers or before R2 preview upload, completing `TRK 01–03` logs Night 01 cleared so QA/offline players are not dead-ended).
    2. `BÜNKER` (**4 tracks**, `8` cells, EBM set, tight low-ceiling industrial cage, chain-link booth flanks, hazard beacons — classic elevated catwalk restored): `Razor Wire [Cut A · Intro]` → `Cargo [Cut B]` → `Trench [Cut B 110BPM]` → `Geiger [Cut B]`.
    3. `MUTATOR` (**4 tracks**, `10` cells, Soviet industrial set, wide raw-brick factory, sawtooth pre-dawn skylight windows, floating circular LED sculpture ring, asymmetric pillar chokes, **continuous U-catwalk** wrapping seamlessly via `A/D` onto Left & Right balconies): `Carcinophrenic [Cut A]` → `Trench [Cut A · 85→110BPM transition]` → `ICBM [Cut B]` → `Razor Wire [Cut B]`.
    4. `FRIEDKREUZ` (**4 tracks — FINAL LEVEL**, `12` cells, techno set, Berghain-inspired `18.4m` Berlin turbine hall, iconic industrial steel entrance staircase + upper flight, **4-corner quadraphonic Funktion-One horn stacks**, raised concrete side dance podiums with live podium dancers, 6 colossal columns, **continuous U-mezzanine galleries** wrapping smoothly via `A/D` along both sides of the nave, stenciled concrete skull monolith, **`NO PHOTOS` rule**: `pic_taker` drains `1.65×` vibe & grants `+100 NO PHOTOS` bonus): `Cult [Cut B]` → `Wirehead [Cut A]` → `Ambush [Cut A]` → `IQ Shredder [Cut B]`.
  - **Vault Encore (`CORRODED`):** Unlocks strictly after clearing **all 4 clubs** (validated on Cloudflare Pages with `allVenuesCleared` + signed `runToken` in `functions/api/vault-unlock.js` / `functions/_vault.js`). Plays inside `FRIEDKREUZ` red-alert variant.
  - **Custom Mixtape / Stage Set Builder (`#custom-overlay`, `custom-audio.js`):** Unlocked after clearing `WAREHOUSE`. Pick any unlocked club, `4 TRK` / `5 TRK` length, load any venue's default setlist, select any unlocked ÜTIL track + **bar-aligned ~60s section preset** (`buildTrackSections` from `data/beatmaps.json`), or **upload local audio files (`<= 28 MB`)** with automatic RMS energy-peak ~60s extraction, inline 48-bar waveform slice scrubber, onset-autocorrelation BPM estimator, and `½×` / `2×` / `TAP` nudge. Custom buffers stay 100% client-side and run through the exact same dual-deck 4.0s DJ HPF/LPF crossfade, FFT, EQ Kill, and deck scratch.
  - Free Play (catalog buttons): Full-length standalone track in the currently selected unlocked club with all abilities unlocked; vaulted tracks gate behind their unlock overlays.
- **Crew abilities & tactical grenades (`ABILITIES` in `levels.js`, `audio.js`, `entities.js`, `main.js`):**
  - `EQ KILL [Q]`: Sweeps series high-pass filter (`musicHighpass`) to `1420 Hz` for `2.8s`, drops room into hushed dark silence, amplifies yapper `)))` waves & vocal chatter; hitting a yapper during EQ Kill adds **CAUGHT IN 4K** (`+100`).
  - `DISPATCH [E]`: Targets the offender closest to crosshair (or highest-priority threat) and sprints the bouncer directly to drag them straight out (`+140`).
  - `AIR CANNON [C]`: `6.2s` pressurized CO2 air-cannon blast (`playAirCannon()`, unlocks TRK 03) slashing room fog down to `×0.16`, dispersing all active 3D Vape Smoke clouds, deflecting any mid-air thrown bottles (`+4%` vibe each), and illuminating floor rings under every active offender.
  - `FLOOR SCORE [G]`: Limited FPS grenade (**2 per track**, replenished on each new track mix-in). Tosses a glowing white-powder ziplock baggie onto the dancefloor (`6.8s`) that pauses vibe drain and pulls roaming offenders within `6.6m` into a crouched huddle over the baggie (`FLOOR SCORE +120` on hit). Booth rushers, USB wannabes, and Laser Guys ignore the lure.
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

---

## 8. Future Roadmap & Parked Design Ideas

- **Character Fidelity & Cooler Club Dancing Overhaul:** Upgrade humanoid silhouettes, facial geometry, layered garments, and especially DJ Forest's hero avatar from late-PS1/early-PS2 feel to true sleek MGS2/PS2 fidelity (higher-res painted facial structure, realistic bomber folds/collar/hair volume, cooler posture). Rework dance choreography in `dances.js` to shed robotic/stiff movement in favor of authentic, relaxed, hypnotic underground club energy (natural weight transfer, subtle off-axis shoulder groove, loose head/neck pockets, varied cool club stances).
- **DJ Transition Beat-Match Mini-Game:** Optional interactive micro-game during the 4.0s track crossfades (syncing the bass swap / BPM lock on Bar 1 to keep Floor Integrity surging or risk a trainwreck dip).
- **Rock–Paper–Scissors Combat Evolution:** Revisit tactical counter-play choices (e.g. weapon/role specialization) once the Live Economy perks & enemy obstacles are playtested.
- **2-Player Co-Op Multiplayer:** Real-time room-code co-op via Cloudflare Durable Objects (e.g. Dual Left/Right Perch Snipers with crossfire bonuses, or Sniper + Floor Bouncer / DJ support).
