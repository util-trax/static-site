/**
 * Track/level definitions for CLUB DEFENSE.
 *
 * Flagship Warehouse Night Set (`NIGHT_SET_IDS`, 5 tracks, ~5 min continuous mix):
 *   02:00 TRK 01 Geiger     (120 BPM, released)     — Yappers + Camerabugs
 *   02:45 TRK 02 Cargo      (110 BPM, released)     — + Spillers · [Q] EQ KILL
 *   03:30 TRK 03 Razor Wire (100 BPM, released)     — + Creeps · [E] DISPATCH
 *   04:15 TRK 04 Trench     (85->110 BPM, released) — + USB Wannabe · [C] FLOOD
 *   05:00 TRK 05 Tank       (100 BPM, VAULT/Dec 25) — + Deck Rushers (unlocks BÜNKER + Custom!)
 *
 * Clearing all 4 clubs (Warehouse -> BÜNKER -> Mutator -> Friedkreuz [Final])
 * unlocks the vault encore: Corroded (160 BPM).
 *
 * Unreleased audio is NEVER committed to `club-defense/audio/`. Vault tracks
 * stream strictly from R2 via signed `/api/vault-audio` tokens issued by
 * `/api/vault-unlock` (or open automatically past their rolling `releaseDate`).
 */

export const STROBE_BEAM = {
  cost: 1,
  worldRadius: 0.58,
  coneRadius: 0.26,
  intensity: 1.4,
  cooldown: 0.22,
  onBeatWindow: 0.17,
  onBeatMult: 1.5,
  critRadius: 0.27,
  critMult: 1.25,
  dropMult: 2.0,
  chargePitch: 1.0,
  friendlyDamage: 8,
};

export const ENEMY_TYPES = {
  yapper: {
    id: "yapper",
    label: "YAPPER",
    color: 0xff8c2a,
    points: 160,
    vibeDrain: 1.55,
    warningTime: 1.1,
    activeDuration: 99.0,
    escortChance: 0.35,
  },
  pic_taker: {
    id: "pic_taker",
    label: "CAMERABUG",
    color: 0xf4efe8,
    points: 220,
    vibeDrain: 2.4,
    warningTime: 1.2,
    activeDuration: 12.5,
    escortChance: 0.55,
  },
  attention_seeker: {
    id: "attention_seeker",
    label: "MAIN CHAR",
    color: 0xff3614,
    points: 280,
    vibeDrain: 2.9,
    warningTime: 0.9,
    activeDuration: 10.5,
    escortChance: 0.65,
  },
  drink_spiller: {
    id: "drink_spiller",
    label: "SPILLER",
    color: 0xc8a432,
    points: 240,
    vibeDrain: 2.2,
    warningTime: 1.0,
    activeDuration: 12.0,
    escortChance: 0.85,
  },
  deck_rusher: {
    id: "deck_rusher",
    label: "DECK RUSHER",
    color: 0xff1e00,
    points: 360,
    vibeDrain: 6.2,
    warningTime: 0.55,
    activeDuration: 99.0,
    escortChance: 1.0,
  },
  creep: {
    id: "creep",
    label: "CREEP",
    color: 0xff2855,
    points: 300,
    vibeDrain: 2.8,
    warningTime: 0.85,
    activeDuration: 99.0,
    escortChance: 1.0,
  },
  wannabe_dj: {
    id: "wannabe_dj",
    label: "USB WANNABE",
    color: 0x38f0ff,
    points: 340,
    vibeDrain: 4.5,
    warningTime: 0.7,
    activeDuration: 99.0,
    escortChance: 0.9,
  },
  the_plow: {
    id: "the_plow",
    label: "THE PLOW",
    color: 0xc8d6e8,
    points: 420,
    vibeDrain: 2.6,
    warningTime: 0.9,
    activeDuration: 99.0,
    escortChance: 1.0,
    maxHp: 3,
  },
  wired: {
    id: "wired",
    label: "WIRED",
    color: 0xa8ff28,
    points: 320,
    vibeDrain: 2.3,
    warningTime: 0.7,
    activeDuration: 99.0,
    escortChance: 0.65,
    maxHp: 2,
  },
  mosh_bro: {
    id: "mosh_bro",
    label: "MOSH BRO",
    color: 0xff6420,
    points: 340,
    vibeDrain: 2.8,
    warningTime: 0.75,
    activeDuration: 99.0,
    escortChance: 0.9,
    maxHp: 2,
  },
  plur_raver: {
    id: "plur_raver",
    label: "PLUR RAVER",
    color: 0xff66cc,
    points: 330,
    vibeDrain: 2.4,
    warningTime: 0.8,
    activeDuration: 99.0,
    escortChance: 0.75,
    maxHp: 2,
  },
  fan_clacker: {
    id: "fan_clacker",
    label: "FAN CLACKER",
    color: 0xff44ee,
    points: 260,
    vibeDrain: 2.5,
    warningTime: 0.8,
    activeDuration: 14.0,
    escortChance: 0.55,
  },
  doomscroller: {
    id: "doomscroller",
    label: "DOOMSCROLLER",
    color: 0xe8f0ff,
    points: 210,
    vibeDrain: 1.65,
    warningTime: 1.0,
    activeDuration: 16.0,
    escortChance: 0.35,
  },
  laser_pen: {
    id: "laser_pen",
    label: "LASER GUY",
    color: 0x2cff5e,
    points: 310,
    vibeDrain: 2.1,
    warningTime: 1.2,
    activeDuration: 99.0,
    escortChance: 0.9,
  },
  smoke_blower: {
    id: "smoke_blower",
    label: "VAPE CLOUD",
    color: 0x9ecaff,
    points: 260,
    vibeDrain: 1.9,
    warningTime: 0.9,
    activeDuration: 18.0,
    escortChance: 0.65,
  },
};

export const ABILITIES = {
  eq_kill: { id: "eq_kill", key: "Q", label: "EQ KILL", cooldown: 14.0, duration: 2.8, unlockLevel: 1 },
  dispatch: { id: "dispatch", key: "E", label: "DISPATCH", cooldown: 8.0, duration: 0.4, unlockLevel: 2 },
  flood: { id: "flood", key: "C", label: "AIR CANNON", cooldown: 14.0, duration: 6.2, unlockLevel: 2 },
};

// Black Ops Zombies-inspired Live Spendable Economy Perks (bought mid-run with Cash $)
export const PERKS = {
  fast_vent: {
    id: "fast_vent",
    key: "1",
    label: "FAST VENT",
    cost: 1000,
    desc: "2× Reload Speed + Instant Refill",
  },
  gatekeepers: {
    id: "gatekeepers",
    key: "2",
    label: "GATEKEEPERS",
    cost: 1400,
    desc: "Un-hit regulars slow & shame nearby offenders",
  },
  overclock: {
    id: "overclock",
    key: "3",
    label: "OVERCLOCK",
    cost: 1800,
    desc: "+1 Armor Crack per shot (1-shots 2-HP)",
  },
  pack_a_strobe: {
    id: "pack_a_strobe",
    key: "4",
    label: "PACK-A-STROBE",
    cost: 3000,
    desc: "Pierces bystanders · +2 Cells · +25% Cash/Score",
  },
};

export const FLOOR_SCORE_RESTOCK_COST = 650;

export const POWERUP_TYPES = {
  max_cells: { id: "max_cells", label: "MAX CELLS", sub: "FULL CLIP · +1 SCORE · AIR READY", color: 0xf4efe8 },
  blackout: { id: "blackout", label: "BLACKOUT", sub: "10S INSTA-KILL STROBE", color: 0xff2818, duration: 10.0 },
  double_cash: { id: "double_cash", label: "2× CASH", sub: "12S DOUBLE SCORE & CASH", color: 0xffe268, duration: 12.0 },
  sweep: { id: "sweep", label: "BOUNCER SWEEP", sub: "FLOOR CLEARED +300", color: 0x38f0ff },
};

export const NIGHT_SET_IDS = ["geiger", "cargo", "razorwire", "trench", "tank"];

export const CORRODED_ID = "corroded";

export const LEVELS = [
  // --- Flagship 6-Track Night Set (TRK 01–06) ---
  {
    index: 0,
    id: "geiger",
    code: "TRK 01",
    title: "GEIGER",
    audioUrl: "./audio/geiger.mp3",
    bpm: 120,
    bpmLabel: "120",
    bpmVerified: true,
    durationSec: 280.0,
    nightStartSec: 48.007, // Bar 24 @ 120 BPM
    nightDurSec: 60.0,
    clockLabel: "02:00",
    crowdCount: 70,
    fogDensity: 0.028,
    fogDropBoost: 0.012,
    accentHex: 0xf4c430,
    ambientHex: 0x161614,
    strobePower: 1.1,
    spawnInterval: [4.2, 2.8],
    maxConcurrent: 4,
    weights: { yapper: 0.48, pic_taker: 0.24, attention_seeker: 0.14, doomscroller: 0.14 },
    briefing: "WARM FLOOR. CLEAR YAPPERS & FLASHES.",
    unlockNote: "YAPPERS + CAMERABUGS + DOOMSCROLL",
  },
  {
    index: 1,
    id: "cargo",
    code: "TRK 02",
    title: "CARGO",
    audioUrl: "./audio/cargo.mp3",
    bpm: 110,
    bpmLabel: "110",
    bpmVerified: true,
    durationSec: 305.45,
    nightStartSec: 61.095, // Bar 28 @ 110 BPM (build -> drop [81.0, 91.5])
    nightDurSec: 56.73,
    clockLabel: "02:45",
    crowdCount: 74,
    fogDensity: 0.038,
    fogDropBoost: 0.014,
    accentHex: 0xff4c1e,
    ambientHex: 0x171819,
    strobePower: 1.25,
    spawnInterval: [3.8, 2.5],
    maxConcurrent: 5,
    weights: { yapper: 0.22, pic_taker: 0.14, attention_seeker: 0.10, drink_spiller: 0.13, doomscroller: 0.08, wired: 0.14, plur_raver: 0.09, smoke_blower: 0.10 },
    briefing: "HAZE BUILDING. 2-HIT TARGETS & VAPE CLOUDS ARRIVING.",
    unlockNote: "+SPILLERS · +WIRED · +PLUR · +VAPE · [Q] EQ KILL",
  },
  {
    index: 2,
    id: "razorwire",
    code: "TRK 03",
    title: "RAZOR WIRE",
    audioUrl: "./audio/razorwire.mp3",
    bpm: 100,
    bpmLabel: "100",
    bpmVerified: true,
    durationSec: 223.2,
    nightStartSec: 129.604, // Bar 54 @ 100 BPM (6-bar build -> drop [144.5, 183.5] -> outro!)
    nightDurSec: 60.0,
    clockLabel: "03:30",
    crowdCount: 78,
    fogDensity: 0.036,
    fogDropBoost: 0.008,
    accentHex: 0xff3614,
    ambientHex: 0x141214,
    strobePower: 1.42,
    spawnInterval: [5.0, 3.8],
    maxConcurrent: 4,
    weights: { yapper: 0.18, pic_taker: 0.10, attention_seeker: 0.08, drink_spiller: 0.06, creep: 0.14, fan_clacker: 0.09, the_plow: 0.07, wired: 0.09, plur_raver: 0.07, smoke_blower: 0.06, laser_pen: 0.06 },
    briefing: "HAZE THICKENING. WATCH FOR LASERS & VAPE CLOUDS.",
    unlockNote: "+CREEPS · +LASER · +VAPE · [E] DISPATCH · [C] AIR CANNON",
  },
  {
    index: 3,
    id: "trench",
    code: "TRK 04",
    title: "TRENCH",
    audioUrl: "./audio/trench.mp3",
    bpm: 85,
    bpmLabel: "85→110",
    bpmVerified: true,
    durationSec: 219.65,
    nightStartSec: 76.238, // Bar 27 @ 85 BPM (build -> drop -> 85->110 shift at 129.12s!)
    nightDurSec: 62.0,
    clockLabel: "04:15",
    crowdCount: 82,
    fogDensity: 0.052,
    fogDropBoost: 0.016,
    accentHex: 0xd9481e,
    ambientHex: 0x141214,
    strobePower: 1.52,
    spawnInterval: [3.7, 2.4],
    maxConcurrent: 6,
    weights: { yapper: 0.13, pic_taker: 0.09, attention_seeker: 0.08, drink_spiller: 0.06, deck_rusher: 0.06, creep: 0.09, wannabe_dj: 0.10, wired: 0.10, mosh_bro: 0.07, fan_clacker: 0.05, plur_raver: 0.05, laser_pen: 0.06, smoke_blower: 0.06 },
    briefing: "TEMPO SHIFT AT 2:09. DODGE LASERS. CHECK FLANKS.",
    unlockNote: "+USB · +MOSH BRO · +LASER · FULL ARSENAL",
  },
  {
    index: 4,
    id: "tank",
    code: "TRK 05",
    title: "TANK",
    audioUrl: null, // Streamed only via signed /api/vault-audio from R2
    vault: true,
    releaseDate: "2026-12-25T08:00:00Z",
    releaseLabel: "DEC 25",
    unlockRule: "CLEAR TRK 01–04 TO HEAR TANK.",
    minVibe: 1,
    bpm: 100,
    bpmLabel: "100",
    bpmVerified: true,
    durationSec: 60.0,
    nightStartSec: 0.0,
    nightDurSec: 60.0,
    clockLabel: "05:00",
    crowdCount: 86,
    fogDensity: 0.066,
    fogDropBoost: 0.024,
    accentHex: 0xff2a14,
    ambientHex: 0x151212,
    strobePower: 1.72,
    spawnInterval: [2.9, 1.9],
    maxConcurrent: 7,
    weights: { yapper: 0.10, pic_taker: 0.07, attention_seeker: 0.08, drink_spiller: 0.06, deck_rusher: 0.10, creep: 0.08, wannabe_dj: 0.09, the_plow: 0.07, wired: 0.09, mosh_bro: 0.06, plur_raver: 0.05, fan_clacker: 0.04, laser_pen: 0.06, smoke_blower: 0.05 },
    briefing: "VAULT TRACK. FULL PRESSURE.",
    unlockNote: "+FULL CHAOS · UNRELEASED PREVIEW",
  },
  {
    index: 5,
    id: "corroded",
    code: "TRK 06",
    title: "CORRODED",
    audioUrl: null, // Streamed only via signed /api/vault-audio from R2
    vault: true,
    releaseDate: "2027-01-29T08:00:00Z",
    releaseLabel: "JAN 29",
    unlockRule: "CLEAR ALL 4 CLUBS (WAREHOUSE, BÜNKER, MUTATOR, FRIEDKREUZ) TO DECRYPT CORRODED.",
    minVibe: 1,
    bpm: 160,
    bpmLabel: "160",
    bpmVerified: true,
    durationSec: 60.0,
    nightStartSec: 0.0,
    nightDurSec: 60.0,
    clockLabel: "05:45",
    crowdCount: 86,
    fogDensity: 0.076,
    fogDropBoost: 0.026,
    accentHex: 0xff1e00,
    ambientHex: 0x120c0c,
    strobePower: 1.85,
    spawnInterval: [2.7, 1.7],
    maxConcurrent: 8,
    weights: { yapper: 0.09, pic_taker: 0.07, attention_seeker: 0.08, drink_spiller: 0.07, deck_rusher: 0.11, creep: 0.09, wannabe_dj: 0.09, the_plow: 0.07, wired: 0.07, mosh_bro: 0.06, plur_raver: 0.05, fan_clacker: 0.04, laser_pen: 0.06, smoke_blower: 0.05 },
    briefing: "VAULT ENCORE. NO MERCY.",
    unlockNote: "VAULT ENCORE · UNRELEASED",
  },

  // --- Released Catalog Free Play (full tracks, all abilities unlocked) ---
  {
    index: 6,
    id: "cult",
    code: "FREE",
    title: "CULT",
    audioUrl: "./audio/cult.mp3",
    bpm: 130,
    bpmLabel: "130",
    bpmVerified: true,
    durationSec: 238.15,
    nightStartSec: 12.0,
    nightDurSec: 60.0,
    clockLabel: "FREE",
    crowdCount: 78,
    fogDensity: 0.048,
    fogDropBoost: 0.018,
    accentHex: 0xff3614,
    ambientHex: 0x161415,
    strobePower: 1.45,
    spawnInterval: [3.4, 2.2],
    maxConcurrent: 6,
    weights: { yapper: 0.16, pic_taker: 0.10, attention_seeker: 0.10, drink_spiller: 0.08, deck_rusher: 0.08, creep: 0.10, fan_clacker: 0.07, plur_raver: 0.07, wired: 0.06, doomscroller: 0.06, laser_pen: 0.06, smoke_blower: 0.06 },
    briefing: "FREE PLAY. 130 BPM.",
    unlockNote: "FREE PLAY",
  },
  {
    index: 7,
    id: "icbm",
    code: "FREE",
    title: "ICBM",
    audioUrl: "./audio/icbm.mp3",
    bpm: 100,
    bpmLabel: "100",
    bpmVerified: true,
    durationSec: 255.6,
    nightStartSec: 20.0,
    nightDurSec: 64.0,
    clockLabel: "FREE",
    crowdCount: 86,
    fogDensity: 0.062,
    fogDropBoost: 0.022,
    accentHex: 0xff2a14,
    ambientHex: 0x151212,
    strobePower: 1.65,
    spawnInterval: [3.0, 1.9],
    maxConcurrent: 7,
    weights: { yapper: 0.10, pic_taker: 0.07, attention_seeker: 0.08, drink_spiller: 0.06, deck_rusher: 0.10, creep: 0.08, wannabe_dj: 0.09, the_plow: 0.07, wired: 0.09, mosh_bro: 0.06, plur_raver: 0.05, fan_clacker: 0.04, laser_pen: 0.06, smoke_blower: 0.05 },
    briefing: "FREE PLAY. PEAK PRESSURE.",
    unlockNote: "FREE PLAY",
  },
  {
    index: 8,
    id: "wirehead",
    code: "FREE",
    title: "WIREHEAD",
    audioUrl: "./audio/wirehead.mp3",
    bpm: 136,
    bpmLabel: "136",
    bpmVerified: true,
    durationSec: 219.79,
    nightStartSec: 24.0,
    nightDurSec: 58.0,
    clockLabel: "FREE",
    crowdCount: 78,
    fogDensity: 0.048,
    fogDropBoost: 0.018,
    accentHex: 0xff3614,
    ambientHex: 0x161618,
    strobePower: 1.55,
    spawnInterval: [3.4, 2.2],
    maxConcurrent: 6,
    weights: { yapper: 0.12, pic_taker: 0.09, attention_seeker: 0.09, drink_spiller: 0.07, deck_rusher: 0.07, creep: 0.09, wannabe_dj: 0.09, wired: 0.09, mosh_bro: 0.05, fan_clacker: 0.05, plur_raver: 0.04, doomscroller: 0.04, laser_pen: 0.06, smoke_blower: 0.05 },
    briefing: "FREE PLAY. 136 BPM.",
    unlockNote: "FREE PLAY",
  },
  {
    index: 9,
    id: "ambush",
    code: "FREE",
    title: "AMBUSH",
    audioUrl: "./audio/ambush.mp3",
    bpm: 140,
    bpmLabel: "140",
    bpmVerified: true,
    durationSec: 291.43,
    nightStartSec: 98.0,
    nightDurSec: 60.0,
    clockLabel: "FREE",
    crowdCount: 84,
    fogDensity: 0.060,
    fogDropBoost: 0.022,
    accentHex: 0xff4018,
    ambientHex: 0x151414,
    strobePower: 1.65,
    spawnInterval: [3.1, 2.0],
    maxConcurrent: 7,
    weights: { yapper: 0.10, pic_taker: 0.07, attention_seeker: 0.08, drink_spiller: 0.06, deck_rusher: 0.10, creep: 0.08, wannabe_dj: 0.09, the_plow: 0.07, wired: 0.09, mosh_bro: 0.06, plur_raver: 0.05, fan_clacker: 0.04, laser_pen: 0.06, smoke_blower: 0.05 },
    briefing: "FREE PLAY. 140 BPM.",
    unlockNote: "FREE PLAY",
  },
  {
    index: 10,
    id: "carcinophrenic",
    code: "FREE",
    title: "CARCINOPHRENIC",
    audioUrl: "./audio/carcinophrenic.mp3",
    bpm: 80,
    bpmLabel: "160/80",
    bpmVerified: true,
    durationSec: 189.0,
    nightStartSec: 42.0,
    nightDurSec: 60.0,
    clockLabel: "FREE",
    crowdCount: 84,
    fogDensity: 0.064,
    fogDropBoost: 0.024,
    accentHex: 0xf46024,
    ambientHex: 0x151412,
    strobePower: 1.65,
    spawnInterval: [3.0, 1.9],
    maxConcurrent: 7,
    weights: { yapper: 0.10, pic_taker: 0.07, attention_seeker: 0.08, drink_spiller: 0.07, deck_rusher: 0.10, creep: 0.09, wannabe_dj: 0.09, the_plow: 0.07, wired: 0.07, mosh_bro: 0.06, plur_raver: 0.05, fan_clacker: 0.04, laser_pen: 0.06, smoke_blower: 0.05 },
    briefing: "FREE PLAY. HALF-TIME PULSE.",
    unlockNote: "FREE PLAY",
  },
  {
    index: 11,
    id: "iqshredder",
    code: "FREE",
    title: "IQ SHREDDER",
    audioUrl: "./audio/iqshredder.mp3",
    bpm: 140,
    bpmLabel: "140",
    bpmVerified: true,
    durationSec: 185.14,
    nightStartSec: 44.0,
    nightDurSec: 64.0,
    clockLabel: "FREE",
    crowdCount: 86,
    fogDensity: 0.072,
    fogDropBoost: 0.024,
    accentHex: 0xff3614,
    ambientHex: 0x151212,
    strobePower: 1.8,
    spawnInterval: [2.7, 1.7],
    maxConcurrent: 8,
    weights: { yapper: 0.09, pic_taker: 0.07, attention_seeker: 0.08, drink_spiller: 0.07, deck_rusher: 0.11, creep: 0.09, wannabe_dj: 0.09, the_plow: 0.07, wired: 0.07, mosh_bro: 0.06, plur_raver: 0.05, fan_clacker: 0.04, laser_pen: 0.06, smoke_blower: 0.05 },
    briefing: "FREE PLAY. 140 BPM.",
    unlockNote: "FREE PLAY",
  },
];

export const NIGHT_SET = NIGHT_SET_IDS.map((id) => LEVELS.find((l) => l.id === id)).filter(Boolean);

export function isTrackPastRelease(level, nowMs = Date.now()) {
  if (!level || !level.vault) return true;
  if (!level.releaseDate) return false;
  const ts = Date.parse(level.releaseDate);
  return Number.isFinite(ts) && nowMs >= ts;
}

export function getLevelById(id) {
  return LEVELS.find((l) => l.id === id) || LEVELS[0];
}

export function formatMmSs(sec) {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

/**
 * Derive 2–4 playable ~60s section presets from real beatmaps.json drop windows
 * so players can choose different sections of every ÜTIL track.
 */
export function buildTrackSections(level, beatmap) {
  if (!level) return [];
  const dur = beatmap?.durationSec || level.durationSec || 60;
  const maxStart = Math.max(0, dur - 58);
  const baseBpm = beatmap?.segments?.[0]?.bpm || level.bpm || 120;
  const barSec = (4 * 60) / Math.max(60, baseBpm);
  const snapBar = (sec) => Math.max(0, Math.min(maxStart, Math.round(sec / barSec) * barSec));

  if (dur <= 75) {
    return [{ key: "full", label: "FULL · 0:00", startSec: 0, durSec: Math.min(60, dur) }];
  }

  const out = [];
  const pushUnique = (startSec, labelPrefix) => {
    const clamped = Math.max(0, Math.min(maxStart, startSec));
    if (out.some((s) => Math.abs(s.startSec - clamped) < 22)) return;
    const tag = `${labelPrefix} · ${formatMmSs(clamped)}`;
    out.push({ key: `sec_${out.length}`, label: tag, startSec: Number(clamped.toFixed(2)), durSec: 60.0 });
  };

  // Always include the curated default cut first
  pushUnique(level.nightStartSec || 0, "MAIN");

  // Add distinct slices anchored ~10s before each detected drop (build -> drop!)
  const drops = Array.isArray(beatmap?.drops) ? beatmap.drops : [];
  drops.forEach(([dStart], idx) => {
    const pre = Math.max(0, dStart - 10);
    pushUnique(snapBar(pre), idx === 0 ? "EARLY" : idx >= drops.length - 1 ? "LATE" : "PEAK");
  });

  // For tempo-shift tracks (e.g. Trench 85->110 BPM at 129.12s), guarantee post-shift section!
  if (Array.isArray(beatmap?.segments) && beatmap.segments.length > 1) {
    const seg2 = beatmap.segments[1];
    if (seg2?.startSec > 20) {
      pushUnique(seg2.startSec, `${seg2.bpm}BPM`);
    }
  }

  return out.slice(0, 4).sort((a, b) => a.startSec - b.startSec);
}

/**
 * Escalate crowd/pressure smoothly per slot index inside any 4- or 5-track venue set.
 */
export function buildSetEntryLevel(baseLevel, slotIdx, totalSlots, venue, override = {}) {
  const isCustom = Boolean(override.isCustom);
  const ratio = totalSlots <= 1 ? 1 : slotIdx / (totalSlots - 1);
  const venueDiff = (venue?.index || 0) * 0.22;
  const pressure = Math.min(1.4, ratio * 0.8 + venueDiff);

  const weights = isCustom
    ? (pressure > 0.7
      ? { yapper: 0.12, pic_taker: 0.09, attention_seeker: 0.08, drink_spiller: 0.07, deck_rusher: 0.09, creep: 0.09, wannabe_dj: 0.08, the_plow: 0.06, wired: 0.07, mosh_bro: 0.05, plur_raver: 0.05, fan_clacker: 0.04, laser_pen: 0.06, smoke_blower: 0.05 }
      : pressure > 0.35
        ? { yapper: 0.19, pic_taker: 0.12, attention_seeker: 0.09, drink_spiller: 0.09, creep: 0.10, deck_rusher: 0.05, wired: 0.07, plur_raver: 0.06, fan_clacker: 0.05, doomscroller: 0.06, laser_pen: 0.06, smoke_blower: 0.06 }
        : { yapper: 0.30, pic_taker: 0.16, attention_seeker: 0.12, drink_spiller: 0.10, doomscroller: 0.10, wired: 0.08, plur_raver: 0.06, smoke_blower: 0.08 })
    : baseLevel.weights;

  const minInt = Math.max(1.5, (baseLevel?.spawnInterval?.[1] ?? 2.6) - venueDiff * 0.45);
  const maxInt = Math.max(2.3, (baseLevel?.spawnInterval?.[0] ?? 3.8) - venueDiff * 0.55);

  const clockBaseHour = 2 + Math.floor((slotIdx * 45 + (venue?.index || 0) * 30) / 60);
  const clockMin = (slotIdx * 45 + (venue?.index || 0) * 30) % 60;
  const autoClock = `${String(clockBaseHour % 24).padStart(2, "0")}:${String(clockMin).padStart(2, "0")}`;

  return {
    ...(baseLevel || {}),
    id: override.id || baseLevel?.id || `slot_${slotIdx}`,
    index: baseLevel?.index ?? 0,
    code: `TRK 0${slotIdx + 1}`,
    title: override.title || baseLevel?.title || "CUSTOM",
    audioUrl: isCustom ? null : baseLevel?.audioUrl,
    vault: isCustom ? false : Boolean(baseLevel?.vault),
    bpm: override.bpm || baseLevel?.bpm || 120,
    bpmLabel: override.bpm ? String(override.bpm) : (baseLevel?.bpmLabel || String(baseLevel?.bpm || 120)),
    durationSec: override.durationSec || baseLevel?.durationSec || 60.0,
    nightStartSec: override.startSec ?? baseLevel?.nightStartSec ?? 0,
    nightDurSec: override.durSec ?? baseLevel?.nightDurSec ?? 60.0,
    sectionLabel: override.label || "",
    clockLabel: override.clockLabel || autoClock,
    crowdCount: Math.max(58, Math.min(96, (baseLevel?.crowdCount || 74) + (venue?.crowdBonus || 0))),
    fogDensity: baseLevel?.fogDensity ?? 0.044,
    fogDropBoost: baseLevel?.fogDropBoost ?? 0.016,
    accentHex: venue?.accentHex ?? baseLevel?.accentHex ?? 0xff3614,
    venueAccent: Boolean(venue && venue.id !== "warehouse"),
    strobePower: Math.min(1.9, (baseLevel?.strobePower || 1.35) + venueDiff * 0.12),
    spawnInterval: [maxInt, minInt],
    maxConcurrent: Math.min(8, Math.max(baseLevel?.maxConcurrent || 5, Math.round(4 + pressure * 3))),
    weights,
    unlockNote: override.unlockNote || override.label || (isCustom ? "CUSTOM UPLOAD" : (baseLevel?.unlockNote || "")),
    isCustom,
  };
}

export function computeGrade(score, friendlyHits, vibeLeft) {
  if (vibeLeft >= 85 && friendlyHits === 0 && score >= 4200) return "S";
  if (vibeLeft >= 68 && friendlyHits <= 1 && score >= 2800) return "A";
  if (vibeLeft >= 48 && friendlyHits <= 3 && score >= 1600) return "B";
  if (vibeLeft >= 25 && score >= 800) return "C";
  return "D";
}
