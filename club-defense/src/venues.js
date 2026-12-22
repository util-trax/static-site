/**
 * Venue registry & spatial descriptors for ÜTIL // CLUB DEFENSE.
 *
 * Progression order (FRIEDKREUZ is the climactic final venue):
 *   1. WAREHOUSE   (5 tracks — starter Night 01: Geiger -> Cargo -> Razor Wire -> Trench -> Tank)
 *   2. BÜNKER      (4 tracks — LA industrial bunker cage)
 *   3. MUTATOR     (4 tracks — post-industrial factory + sawtooth twilight)
 *   4. FRIEDKREUZ  (4 tracks — monumental Berlin turbine hall, FINAL LEVEL)
 *
 * Clearing all 4 venues unlocks the vault encore: CORRODED (160 BPM).
 * Each entry owns all floor bounds, pillars, exits, breach gaps, DJ flank waypoints,
 * camera perch geometry, and lighting/fog signature so club.js, entities.js, and
 * main.js never drift out of sync across rooms.
 */

export const VENUE_ORDER = ["warehouse", "bunker", "mutator", "friedkreuz"];

export const VENUES = {
  warehouse: {
    id: "warehouse",
    index: 0,
    label: "WAREHOUSE",
    subtitle: "NIGHT 01 // STARTER ROOM",
    briefing: "WARM FLOOR. CLEAR YAPPERS & FLASHES.",
    accentHex: 0xff3614,
    bgHex: 0x0c1114,
    fogHex: 0x11181c,
    fogMult: 1.0,
    picTakerDrainMult: 1.0,
    noPhotosBonus: false,
    crowdBonus: 0,
    maxAmmo: 6,
    moveSpeed: 5.4,
    catwalk: null,
    podiums: [],
    // Architecture bounds
    roomMinX: -13.0,
    roomMaxX: 13.0,
    roomMinZ: -13.0,
    roomMaxZ: 18.0,
    ceilingY: 10.6,
    trussY: 8.65,
    farBannerZ: 17.42,
    // Playable floor bounds
    floorMinX: -10.4,
    floorMaxX: 10.4,
    floorMinZ: -2.8,
    floorMaxZ: 15.0,
    barrierZ: -3.45,
    boothFrontZ: -5.05,
    djPos: [0, 1.0, -6.35],
    // Sniper scaffold perch
    scaffoldY: 4.6,
    eyeY: 5.42,
    eyeZ: -9.85,
    scaffoldMinX: -3.2,
    scaffoldMaxX: 3.2,
    basePitch: -0.32,
    yawLimit: 0.92,
    pitchMin: -0.82,
    pitchMax: 0.28,
    // Enemy navigation hooks
    breachGaps: [-2.05, 2.05],
    usbFlankX: 8.9,
    usbStepX: 4.25,
    usbStepZ: -6.5,
    usbRiserX: 2.35,
    usbRiserZ: -6.0,
    exits: [
      [-12.2, 0, 10.0],
      [12.2, 0, 10.0],
    ],
    patrolPoints: [
      [-9.5, 0, 8.8],
      [0, 0, -2.1],
      [9.5, 0, 8.8],
    ],
    pillars: [
      { x: -7.8, z: 3.5, r: 0.72 },
      { x: 7.8, z: 3.5, r: 0.72 },
      { x: -7.8, z: 11.2, r: 0.72 },
      { x: 7.8, z: 11.2, r: 0.72 },
    ],
    // Default 5-track setlist (Night 01: 1–5)
    defaultSet: [
      { trackId: "geiger", startSec: 48.007, durSec: 60.0, label: "CUT A · 0:48", clockLabel: "02:00" },
      { trackId: "cargo", startSec: 61.095, durSec: 56.73, label: "CUT A · 1:01", clockLabel: "02:45" },
      { trackId: "razorwire", startSec: 129.604, durSec: 60.0, label: "CUT B · 2:10", clockLabel: "03:30" },
      { trackId: "trench", startSec: 76.238, durSec: 62.0, label: "CUT A · 1:16", clockLabel: "04:15" },
      { trackId: "tank", startSec: 0.0, durSec: 60.0, label: "VAULT · 0:00", clockLabel: "05:00" },
    ],
  },

  bunker: {
    id: "bunker",
    index: 1,
    label: "BÜNKER",
    subtitle: "NIGHT 02 // INDUSTRIAL CAGE",
    briefing: "LOW CEILING. TIGHT FLANKS. WATCH THE CAGE.",
    accentHex: 0xffa824,
    bgHex: 0x0e0c09,
    fogHex: 0x16120c,
    fogMult: 1.08,
    picTakerDrainMult: 1.0,
    noPhotosBonus: false,
    crowdBonus: -4,
    maxAmmo: 8,
    moveSpeed: 5.4,
    catwalk: null,
    podiums: [],
    // Tighter, lower underground concrete bunker
    roomMinX: -11.4,
    roomMaxX: 11.4,
    roomMinZ: -12.6,
    roomMaxZ: 17.0,
    ceilingY: 7.6,
    trussY: 6.72,
    farBannerZ: 16.42,
    // Floor bounds
    floorMinX: -9.1,
    floorMaxX: 9.1,
    floorMinZ: -2.8,
    floorMaxZ: 14.2,
    barrierZ: -3.45,
    boothFrontZ: -5.05,
    djPos: [0, 1.0, -6.35],
    // Lower perched catwalk under concrete beams
    scaffoldY: 4.1,
    eyeY: 4.88,
    eyeZ: -9.55,
    scaffoldMinX: -2.8,
    scaffoldMaxX: 2.8,
    basePitch: -0.29,
    yawLimit: 0.88,
    pitchMin: -0.82,
    pitchMax: 0.24,
    // Tighter flank lanes
    breachGaps: [-1.85, 1.85],
    usbFlankX: 7.6,
    usbStepX: 4.1,
    usbStepZ: -6.5,
    usbRiserX: 2.35,
    usbRiserZ: -6.0,
    exits: [
      [-10.6, 0, 9.2],
      [10.6, 0, 9.2],
    ],
    patrolPoints: [
      [-7.8, 0, 8.2],
      [0, 0, -2.0],
      [7.8, 0, 8.2],
    ],
    pillars: [
      { x: -6.2, z: 2.8, r: 0.68 },
      { x: 6.2, z: 2.8, r: 0.68 },
      { x: -6.2, z: 10.4, r: 0.68 },
      { x: 6.2, z: 10.4, r: 0.68 },
    ],
    // Default 4-track setlist (grinding industrial mid-tempo)
    defaultSet: [
      { trackId: "razorwire", startSec: 0.0, durSec: 60.0, label: "CUT A · INTRO", clockLabel: "02:30" },
      { trackId: "icbm", startSec: 56.0, durSec: 60.0, label: "CUT A · 0:56", clockLabel: "03:15" },
      { trackId: "cargo", startSec: 206.0, durSec: 60.0, label: "CUT B · 3:26", clockLabel: "04:00" },
      { trackId: "cult", startSec: 18.0, durSec: 60.0, label: "CUT A · 0:18", clockLabel: "04:45" },
    ],
  },

  mutator: {
    id: "mutator",
    index: 2,
    label: "MUTATOR",
    subtitle: "NIGHT 03 // FACTORY AFTERHOURS",
    briefing: "PRE-DAWN LIGHT. WRAP ONTO SIDE LEDGES WITH A/D TO CLEAR PILLARS.",
    accentHex: 0xff6222,
    bgHex: 0x0d121a,
    fogHex: 0x161c24,
    fogMult: 0.94,
    picTakerDrainMult: 1.0,
    noPhotosBonus: false,
    crowdBonus: 4,
    maxAmmo: 10,
    moveSpeed: 11.2,
    catwalk: {
      backZ: -10.15,
      cornerX: 11.4,
      wingMaxZ: 9.6,
      cornerR: 1.6,
      scaffoldY: 5.0,
      eyeY: 5.82,
    },
    podiums: [],
    // Wide raw-brick post-industrial factory hall with sawtooth clerestory windows
    roomMinX: -14.2,
    roomMaxX: 14.2,
    roomMinZ: -13.2,
    roomMaxZ: 19.4,
    ceilingY: 12.8,
    trussY: 9.85,
    farBannerZ: 18.82,
    // Floor bounds
    floorMinX: -11.4,
    floorMaxX: 11.4,
    floorMinZ: -2.8,
    floorMaxZ: 16.4,
    barrierZ: -3.45,
    boothFrontZ: -5.05,
    djPos: [0, 1.0, -6.35],
    // Slightly higher U-shaped gallery perch wrapping onto left & right factory balconies
    scaffoldY: 5.0,
    eyeY: 5.82,
    eyeZ: -10.15,
    scaffoldMinX: -11.4,
    scaffoldMaxX: 11.4,
    basePitch: -0.32,
    yawLimit: 1.15,
    pitchMin: -0.86,
    pitchMax: 0.34,
    // Asymmetric pillar layout creates distinct left/right choke pockets
    breachGaps: [-2.15, 2.15],
    usbFlankX: 9.6,
    usbStepX: 4.35,
    usbStepZ: -6.5,
    usbRiserX: 2.35,
    usbRiserZ: -6.0,
    exits: [
      [-13.2, 0, 11.2],
      [13.2, 0, 11.2],
    ],
    patrolPoints: [
      [-9.8, 0, 9.6],
      [0, 0, -2.0],
      [9.8, 0, 9.6],
    ],
    pillars: [
      { x: -6.4, z: 2.4, r: 0.74 },
      { x: 8.6, z: 4.2, r: 0.74 },
      { x: -9.0, z: 10.6, r: 0.76 },
      { x: 5.8, z: 12.0, r: 0.74 },
    ],
    // Default 4-track setlist (twisted breaks & high energy)
    defaultSet: [
      { trackId: "cult", startSec: 96.0, durSec: 60.0, label: "CUT B · 1:36", clockLabel: "03:00" },
      { trackId: "carcinophrenic", startSec: 40.0, durSec: 60.0, label: "CUT A · 0:40", clockLabel: "03:45" },
      { trackId: "icbm", startSec: 158.0, durSec: 60.0, label: "CUT B · 2:38", clockLabel: "04:30" },
      { trackId: "iqshredder", startSec: 46.0, durSec: 60.0, label: "CUT B · 0:46", clockLabel: "05:15" },
    ],
  },

  friedkreuz: {
    id: "friedkreuz",
    index: 3,
    label: "FRIEDKREUZ",
    subtitle: "FINAL NIGHT // BERLIN TURBINE HALL",
    briefing: "MEZZANINE GALLERIES (A/D WRAP). 4-CORNER RIG. NO PHOTOS ON FLOOR.",
    accentHex: 0xbfd8f2,
    bgHex: 0x090d12,
    fogHex: 0x101720,
    fogMult: 0.80,
    picTakerDrainMult: 1.65,
    noPhotosBonus: true,
    crowdBonus: 8,
    maxAmmo: 12,
    moveSpeed: 12.2,
    catwalk: {
      backZ: -10.55,
      cornerX: 12.6,
      wingMaxZ: 14.4,
      cornerR: 1.8,
      scaffoldY: 5.8,
      eyeY: 6.62,
    },
    // Raised raw-concrete Berghain dance podiums along the outer column bays
    podiums: [
      { x: -10.6, z: 7.3, w: 2.0, d: 3.6, y: 0.56, slots: 2 },
      { x: 10.6, z: 7.3, w: 2.0, d: 3.6, y: 0.56, slots: 2 },
      { x: -10.6, z: 14.2, w: 2.0, d: 3.4, y: 0.56, slots: 2 },
      { x: 10.6, z: 14.2, w: 2.0, d: 3.4, y: 0.56, slots: 2 },
    ],
    // Monumental 18.4m Berghain-inspired Kraftwerk turbine hall
    roomMinX: -15.6,
    roomMaxX: 15.6,
    roomMinZ: -13.8,
    roomMaxZ: 25.6,
    ceilingY: 18.4,
    trussY: 13.6,
    farBannerZ: 25.0,
    // Deep nave floor making ADS scope + mezzanine flanking essential
    floorMinX: -11.4,
    floorMaxX: 11.4,
    floorMinZ: -2.8,
    floorMaxZ: 20.6,
    barrierZ: -3.45,
    boothFrontZ: -5.05,
    djPos: [0, 1.0, -6.35],
    // High U-shaped brutalist mezzanine balcony overlooking the turbine nave
    scaffoldY: 5.8,
    eyeY: 6.62,
    eyeZ: -10.55,
    scaffoldMinX: -12.6,
    scaffoldMaxX: 12.6,
    basePitch: -0.32,
    yawLimit: 1.18,
    pitchMin: -0.88,
    pitchMax: 0.36,
    // Wide nave flank corridors
    breachGaps: [-2.05, 2.05],
    usbFlankX: 10.1,
    usbStepX: 4.35,
    usbStepZ: -6.5,
    usbRiserX: 2.35,
    usbRiserZ: -6.0,
    exits: [
      [-14.6, 0, 13.4],
      [14.6, 0, 13.4],
    ],
    patrolPoints: [
      [-10.2, 0, 11.4],
      [0, 0, -2.0],
      [10.2, 0, 11.4],
    ],
    // 6 colossal concrete turbine columns — wrap onto L/R galleries to clear pillar occlusion!
    pillars: [
      { x: -7.4, z: 3.6, r: 0.88 },
      { x: 7.4, z: 3.6, r: 0.88 },
      { x: -7.4, z: 11.0, r: 0.88 },
      { x: 7.4, z: 11.0, r: 0.88 },
      { x: -7.4, z: 18.4, r: 0.88 },
      { x: 7.4, z: 18.4, r: 0.88 },
    ],
    // Default 4-track setlist (relentless driving finale)
    defaultSet: [
      { trackId: "geiger", startSec: 148.0, durSec: 60.0, label: "CUT B · 2:28", clockLabel: "03:30" },
      { trackId: "wirehead", startSec: 24.0, durSec: 60.0, label: "CUT A · 0:24", clockLabel: "04:15" },
      { trackId: "trench", startSec: 129.12, durSec: 60.0, label: "CUT B · 110BPM", clockLabel: "05:00" },
      { trackId: "ambush", startSec: 98.0, durSec: 62.0, label: "CUT A · 1:38", clockLabel: "05:45" },
    ],
  },
};

export const VENUE_LIST = VENUE_ORDER.map((id) => VENUES[id]);

export function getVenue(id) {
  return VENUES[id] || VENUES.warehouse;
}

export function getNextVenueId(id) {
  const i = VENUE_ORDER.indexOf(id);
  if (i < 0 || i >= VENUE_ORDER.length - 1) return null;
  return VENUE_ORDER[i + 1];
}

/**
 * Sample player camera pose along a venue's perch rail or continuous U-catwalk.
 * Single-rail stages (WAREHOUSE, BÜNKER) slide along X; U-catwalk stages
 * (MUTATOR, FRIEDKREUZ) wrap smoothly around the back corners onto left (+X)
 * and right (-X) balconies with inward-tracking baseYaw so A=left / D=right
 * stays physically consistent everywhere along the wrap!
 */
export function sampleCatwalk(boundsOrVenue, railS = 0) {
  const cw = boundsOrVenue?.catwalk;
  if (!cw) {
    const minS = boundsOrVenue?.scaffoldMinX ?? -3.2;
    const maxS = boundsOrVenue?.scaffoldMaxX ?? 3.2;
    const s = Math.max(minS, Math.min(maxS, railS));
    return {
      s,
      minS,
      maxS,
      x: s,
      y: boundsOrVenue?.eyeY ?? 5.42,
      z: boundsOrVenue?.eyeZ ?? -9.85,
      baseYaw: Math.PI,
      zone: "CENTER",
    };
  }
  const { backZ, cornerX, wingMaxZ, cornerR, eyeY } = cw;
  const straightHalf = Math.max(0.5, cornerX - cornerR);
  const arcLen = Math.PI * 0.5 * cornerR;
  const wingLen = Math.max(0.5, wingMaxZ - (backZ + cornerR));
  const maxS = straightHalf + arcLen + wingLen;
  const s = Math.max(-maxS, Math.min(maxS, railS));
  const absS = Math.abs(s);
  const side = s >= 0 ? 1 : -1;

  if (absS <= straightHalf) {
    return { s, minS: -maxS, maxS, x: s, y: eyeY, z: backZ, baseYaw: Math.PI, zone: "CENTER" };
  }
  if (absS <= straightHalf + arcLen) {
    const u = (absS - straightHalf) / arcLen;
    const th = u * Math.PI * 0.5;
    const smoothU = u * u * (3 - 2 * u);
    return {
      s,
      minS: -maxS,
      maxS,
      x: side * (straightHalf + Math.sin(th) * cornerR),
      y: eyeY,
      z: backZ + (1 - Math.cos(th)) * cornerR,
      baseYaw: Math.PI - side * (1.12 * smoothU),
      zone: side > 0 ? "LEFT LEDGE" : "RIGHT LEDGE",
    };
  }
  const dWing = absS - (straightHalf + arcLen);
  const wingRatio = Math.min(1, dWing / wingLen);
  return {
    s,
    minS: -maxS,
    maxS,
    x: side * cornerX,
    y: eyeY,
    z: backZ + cornerR + dWing,
    baseYaw: Math.PI - side * (1.12 + 0.38 * wingRatio),
    zone: side > 0 ? "LEFT LEDGE" : "RIGHT LEDGE",
  };
}
