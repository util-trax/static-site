import * as THREE from "../vendor/three.module.min.js";

/**
 * MGS2-era (PS2) character wardrobe: seeded "looks" (body, hair, outfit,
 * makeup, accessories) + one 256x256 painted texture atlas per look.
 *
 * Every character is a single skinned mesh (+ one double-sided hair/accessory
 * mesh) UV-mapped into the atlas regions below, so ~85 dancers stay at ~2 draw
 * calls each while carrying painted faces, cloth folds, seams, prints, etc.
 *
 * UV conventions (shared with avatars.js):
 *   - Tubes wrap horizontally: u = 0/1 is the BACK center, u = 0.5 is the
 *     FRONT center, u = 0.25 is the character's -X side.
 *   - Right-side limbs use mirrored U so "outer side" details (cargo pockets,
 *     track stripes, sleeve patches) land on the outside of both limbs.
 *   - Canvas row 0 is the TOP of a region (v = 1).
 */

export const ATLAS_SIZE = 256;

export const REGIONS = {
  torso: [0, 0, 128, 128],
  head: [128, 0, 128, 128],
  leg: [0, 128, 64, 128],
  arm: [64, 128, 64, 96],
  hand: [64, 224, 64, 32],
  shoe: [128, 128, 64, 32],
  hair: [128, 160, 64, 64],
  misc: [128, 224, 64, 32],
  chain: [128, 224, 32, 32],
  hardware: [160, 224, 16, 32],
  pouch: [176, 224, 16, 32],
  skirt: [192, 128, 64, 64],
  glasses: [192, 192, 64, 16],
  hat: [192, 208, 64, 48],
};

export function regionUV(name, flipU = false) {
  const [x, y, w, h] = REGIONS[name];
  const S = ATLAS_SIZE;
  const pad = 0.75;
  let u0 = (x + pad) / S;
  let u1 = (x + w - pad) / S;
  const v0 = 1 - (y + h - pad) / S;
  const v1 = 1 - (y + pad) / S;
  if (flipU) [u0, u1] = [u1, u0];
  return [u0, v0, u1, v1];
}

// ---------------------------------------------------------------------------
// Seeded RNG + palette helpers
// ---------------------------------------------------------------------------

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** f in [-1, 1]: negative darkens toward black, positive lightens toward white. */
function shade(hex, f) {
  const [r, g, b] = hexToRgb(hex);
  const t = f < 0 ? 0 : 255;
  const p = Math.min(1, Math.abs(f));
  return `rgb(${Math.round((t - r) * p + r)},${Math.round((t - g) * p + g)},${Math.round((t - b) * p + b)})`;
}

function rgba(hex, a) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

// Desaturated Silent Hill 2 / underground club human skin tones (zero plastic peach!)
const SKIN_TONES = ["#cfb7a4", "#c2a38c", "#b48e76", "#a27b62", "#8e6952", "#795743", "#644636", "#52382b"];
const HAIR_COLORS = [
  ["#12100e", 5.5], ["#231912", 5], ["#3c2a1c", 4], ["#5c3721", 2], ["#a38a60", 1.8],
  ["#c2bbb0", 1.2], ["#76726a", 0.6], ["#682617", 0.8], ["#8c4f62", 0.4], ["#222d42", 0.4],
];
const EYE_COLORS = ["#281a12", "#3b2a1a", "#4b5c3e", "#3c4e60", "#181310", "#4d3c26"];
const DARKS = ["#121316", "#18191d", "#1e2024", "#15161a", "#1b1c20"];
const MIDS = ["#31343a", "#40444a", "#4d5056", "#272c34", "#3d4045"];
const LIGHTS = ["#cbc5bb", "#beb8ae", "#d6d0c6", "#b2aca2"];
const COLORS = ["#1a222d", "#421620", "#183029", "#641c23", "#8d9298", "#242d3b", "#a4331a", "#332230", "#4b1b23", "#344652"];

function makePicker(rand) {
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const chance = (p) => rand() < p;
  const weighted = (pairs) => {
    const sum = pairs.reduce((a, [, w]) => a + w, 0);
    let r = rand() * sum;
    for (const [v, w] of pairs) {
      r -= w;
      if (r <= 0) return v;
    }
    return pairs[0][0];
  };
  const garment = () => {
    const r = rand();
    if (r < 0.52) return pick(DARKS);
    if (r < 0.68) return pick(MIDS);
    if (r < 0.82) return pick(LIGHTS);
    return pick(COLORS);
  };
  return { pick, chance, weighted, garment };
}

export const JACKET_TOPS = new Set(["bomber", "hoodie", "windbreaker", "leather", "security", "cropped_jacket", "cropped_vest"]);
export const SKIRT_BOTTOMS = new Set(["mini_skirt", "midi_skirt", "dress", "pleated_skirt", "cargo_skirt"]);
export const BAGGY_BOTTOMS = new Set(["baggy_camo", "jsr_cargo", "parachute", "wide_trousers"]);

const CAMO_VARIANTS = ["woodland", "urban", "desert", "tiger"];

function makeLook(seed, gender) {
  const rand = mulberry32(seed * 9973 + 17);
  const { pick, chance, weighted, garment } = makePicker(rand);
  const f = gender === "f";

  const look = {
    id: `${gender}${seed}`,
    gender,
    build: f
      ? weighted([["jsr_tall", 3.4], ["slim", 3.2], ["petite", 2.2], ["curvy", 2.6]])
      : weighted([["lanky", 3.6], ["lean", 3.4], ["boxy", 2.2], ["solid", 1.8]]),
    bust: f ? 0.018 + rand() * 0.022 : 0,
    skin: pick(SKIN_TONES),
    eye: pick(EYE_COLORS),
    hairColor: weighted(HAIR_COLORS),
    hair: f
      ? weighted([
          ["long", 3.4],
          ["wolf_cut", 3.2],
          ["mullet", 2.2],
          ["bob", 2.4],
          ["high_pony", 2.6],
          ["twin_tails", 2.0],
          ["space_buns", 1.8],
          ["braids", 1.8],
          ["bun", 1.4],
          ["pixie", 1.3],
          ["spiky", 1.2],
          ["curly", 1.5],
          ["buzz", 0.2],
        ])
      : weighted([
          ["undercut", 3.4],
          ["spiky", 2.4],
          ["mullet", 2.4],
          ["short", 2.8],
          ["mohawk_fade", 1.6],
          ["buzz", 2.2],
          ["curly", 1.4],
          ["long", 1.2],
          ["shaved", 0.6],
        ]),
    top: f
      ? weighted([
          ["crop_top", 2.6],
          ["tank", 2.5],
          ["halter", 2.3],
          ["tube_top", 2.0],
          ["mesh_top", 2.5],
          ["cutout_top", 1.8],
          ["cropped_jacket", 2.4],
          ["cropped_vest", 1.8],
          ["sports_bra", 1.9],
          ["bodysuit", 1.6],
          ["corset", 1.6],
          ["slip_dress", 1.3],
          ["oversized_tee", 1.6],
          ["bomber", 1.2],
          ["leather", 1.1],
        ])
      : weighted([
          ["shirtless", 9.0],
          ["tank", 6.4],
          ["muscle_tank", 4.2],
          ["mesh_tank", 2.8],
          ["cropped_vest", 2.2],
          ["oversized_tee", 1.8],
          ["bomber", 1.6],
          ["tee", 1.1],
          ["leather", 1.0],
          ["hoodie", 0.7],
          ["windbreaker", 0.7],
        ]),
    topColor: garment(),
    topAccent: pick(COLORS),
    bottomColor: rand() < 0.66 ? pick(DARKS) : garment(),
    camoVariant: null,
    shoeColor: "#1a1b1d",
    legwear: "bare",
    print: weighted([["none", 3.6], ["util", 2.4], ["block", 2.2], ["stripe", 1.2]]),
    harness: false,
    chain: chance(f ? 0.48 : 0.62),
    chainStyle: weighted([["cuban", 3.8], ["layered", 3.2], ["dogtag", 3.0]]),
    pantChain: false,
    choker: f && chance(0.44),
    bag: f ? chance(0.32) : chance(0.20),
    armWarmers: f && chance(0.28),
    earrings: f ? chance(0.45) : chance(0.16),
    tattoo: chance(0.34) ? pick(["l", "r", "both"]) : null,
    chestTattoo: !f && chance(0.46),
    gloves: chance(0.12),
    glasses: chance(0.045),
    goggles: false,
    neckPhones: chance(0.10),
    hat: null,
    facial: "none",
    makeup: null,
    vinylSkirt: f && chance(0.42),
  };

  // Bottoms — rich baggy camo, Jet Set Radio wide-flare silhouettes, & EBM combat gear!
  if (look.top === "slip_dress") {
    look.bottom = "dress";
    look.bottomColor = look.topColor;
  } else if (f) {
    const fittedTop = ["crop_top", "tank", "halter", "tube_top", "sports_bra", "cutout_top", "mesh_top", "bodysuit"].includes(look.top);
    look.bottom = weighted([
      ["baggy_camo", fittedTop ? 6.2 : 3.2],
      ["jsr_cargo", fittedTop ? 3.8 : 2.0],
      ["parachute", fittedTop ? 3.0 : 1.6],
      ["pleated_skirt", 2.2],
      ["mini_skirt", 2.0],
      ["cargo_skirt", 1.8],
      ["hot_shorts", 1.5],
      ["cargo", 1.6],
      ["wide_trousers", 1.5],
      ["latex_pants", 1.5],
      ["midi_skirt", 0.8],
      ["leggings", 0.7],
    ]);
  } else {
    const sleekTop = ["shirtless", "tank", "muscle_tank", "mesh_tank", "cropped_vest"].includes(look.top);
    look.bottom = weighted([
      ["baggy_camo", sleekTop ? 8.2 : 4.4],
      ["jsr_cargo", sleekTop ? 4.2 : 2.4],
      ["parachute", sleekTop ? 3.2 : 1.8],
      ["cargo", 2.8],
      ["wide_trousers", 1.6],
      ["track_pants", 1.0],
      ["jeans", 1.0],
      ["latex_pants", 0.6],
    ]);
  }

  // Authentic military / urban / tiger-stripe camo patterns
  if (look.bottom === "baggy_camo") {
    look.camoVariant = weighted([["woodland", 3.6], ["urban", 3.4], ["tiger", 2.2], ["desert", 1.8]]);
    look.bottomColor = look.camoVariant === "urban" ? "#3b4048" : look.camoVariant === "desert" ? "#6d654c" : "#3a442b";
  } else if ((look.bottom === "cargo" || look.bottom === "cargo_skirt") && rand() < 0.45) {
    look.camoVariant = pick(CAMO_VARIANTS);
    look.bottomColor = look.camoVariant === "urban" ? "#3b4048" : "#3a442b";
  } else if (look.bottom === "cargo" && rand() < 0.55) {
    look.bottomColor = pick(["#4a5036", "#5e5a48", "#2c2d31", "#3d4148", "#1d1f23"]);
  } else if (look.bottom === "jsr_cargo") {
    look.bottomColor = pick(["#282c32", "#474d3b", "#646052", "#1c1e24", "#3d4450", "#7c7769"]);
  } else if (look.bottom === "cargo_skirt" && rand() < 0.55) {
    look.bottomColor = pick(["#4a5036", "#2c2d31", "#5e5a48", "#3d4148", "#6e2e36"]);
  } else if (look.bottom === "parachute" && rand() < 0.7) {
    look.bottomColor = pick(["#2a2d33", "#4b5046", "#6c6e72", "#9a9ea2", "#3a404c", "#595548"]);
  } else if (look.bottom === "jeans") {
    look.bottomColor = pick(["#2f3c4e", "#22262e", "#4a586b", "#1e2024"]);
  }

  // Tank-top & shirtless men wear classic bone/black/charcoal/olive EBM palettes & prominent chains!
  if (!f && (look.top === "tank" || look.top === "muscle_tank")) {
    look.topColor = weighted([
      ["#15161a", 3.5],
      ["#e6e0d6", 2.8],
      ["#2a2d33", 2.0],
      ["#424836", 1.4],
      ["#d4cec4", 1.4],
      ["#4e1b24", 0.9],
    ]);
    if (chance(0.76)) look.chain = true;
  }
  if (look.top === "shirtless") {
    if (chance(0.84)) look.chain = true;
    // Half bare chest + chunky chain + tattoos, half with classic Berlin leather harness!
    look.harness = chance(0.52);
  }

  if (["baggy_camo", "jsr_cargo", "cargo", "wide_trousers", "jeans"].includes(look.bottom)) {
    look.pantChain = chance(0.46);
  }

  if (SKIRT_BOTTOMS.has(look.bottom) || look.bottom === "bike_shorts" || look.bottom === "shorts" || look.bottom === "hot_shorts") {
    look.legwear = f ? weighted([["fishnet", 3.6], ["tights", 2.4], ["bare", 1.6]]) : "bare";
  }

  // Shoes — bolder chunky stomper platforms, combat boots & chunky JSR sneakers!
  look.shoes = f
    ? weighted([["platform", 4.4], ["combat", 3.0], ["chunky_sneaker", 2.2], ["sneaker_white", 1.2]])
    : weighted([["combat", 4.2], ["platform", 1.6], ["chunky_sneaker", 2.6], ["sneaker_white", 1.2]]);
  if (look.shoes === "sneaker_white") look.shoeColor = "#d8d4cc";
  if (look.shoes === "chunky_sneaker") look.shoeColor = pick(["#1a1c20", "#2f343c", "#c8c4bc", "#3b4232"]);

  // Harness looks (Berlin / EBM classic)
  if (["tank", "muscle_tank", "mesh_top", "mesh_tank", "bodysuit", "sports_bra", "halter", "tube_top", "cutout_top"].includes(look.top)) {
    look.harness = chance(f ? 0.34 : 0.30);
  }
  if (!["tank", "muscle_tank", "mesh_tank", "crop_top", "sports_bra", "halter", "tube_top", "corset", "slip_dress"].includes(look.top)) {
    look.armWarmers = false;
  }

  // Head accessories (bucket hats, beanies, caps, & JSR forehead visor goggles!)
  if (chance(0.16) && !["bun", "space_buns", "high_pony", "twin_tails", "braids"].includes(look.hair)) {
    look.hat = weighted([["beanie", 4.0], ["bucket", 3.5], ["cap", 2.5]]);
    look.hatColor = rand() < 0.6 ? pick(DARKS) : garment();
  }
  if (!look.glasses && chance(0.05) && !["bucket", "cap"].includes(look.hat)) {
    look.goggles = true;
  }

  if (f) {
    look.makeup = {
      liner: chance(0.92),
      wing: chance(0.74),
      smoky: chance(0.48),
      lips: weighted([["nude", 4.0], ["dark", 3.8], ["red", 3.0]]),
    };
  } else {
    look.facial = weighted([["none", 4.2], ["stubble", 4.2], ["beard", 1.6], ["moustache", 0.25]]);
  }

  return look;
}

export function makeSpecialLook(kind) {
  if (kind === "dj") {
    return {
      id: "dj_forest",
      gender: "m",
      build: "broad",
      bust: 0,
      skin: "#b29078",
      eye: "#2a1a10",
      hairColor: "#241912",
      hair: "swept",
      top: "bomber",
      topColor: "#17191d", // Standard matte black MA-1 bomber (reads cleanly in dark booth — zero gray/red!)
      topAccent: "#181a1d",
      bottom: "cargo",
      bottomColor: "#141519",
      shoes: "combat",
      shoeColor: "#0e0f11",
      legwear: "bare",
      print: "none",
      harness: false,
      chain: false,
      tattoo: null,
      gloves: false,
      glasses: false,
      hat: null,
      facial: "fullbeard",
      makeup: null,
      isDJ: true,
    };
  }
  return {
    id: "bouncer",
    gender: "m",
    build: "heavy",
    bust: 0,
    skin: "#8e6a52",
    eye: "#1a1410",
    hairColor: "#151210",
    hair: "buzz",
    top: "security",
    topColor: "#1f2124",
    topAccent: "#d8d2c6",
    bottom: "cargo",
    bottomColor: "#1e1f22",
    shoes: "combat",
    shoeColor: "#141516",
    legwear: "bare",
    print: "none",
    harness: false,
    chain: false,
    tattoo: null,
    gloves: true,
    glasses: true,
    hat: null,
    facial: "stubble",
    makeup: null,
  };
}

let crowdLookCache = null;
export function getCrowdLooks() {
  if (crowdLookCache) return crowdLookCache;
  const looks = [];
  // ~61% female / ~39% male Berlin dark techno & EBM warehouse crowd mix
  for (let i = 0; i < 44; i++) looks.push(makeLook(101 + i, "f"));
  for (let i = 0; i < 28; i++) looks.push(makeLook(501 + i, "m"));
  crowdLookCache = looks;
  return looks;
}

// ---------------------------------------------------------------------------
// Painting helpers
// ---------------------------------------------------------------------------

function inRegion(ctx, name, fn) {
  const [x, y, w, h] = REGIONS[name];
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.translate(x, y);
  fn(w, h);
  ctx.restore();
}

function makeRand(seedStr) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return mulberry32(h);
}

/** Gritty Silent Hill 2 fabric shading: deep directional AO, worn creases, subtle grime & cloth weave. */
function fabricShade(ctx, w, h, rand, opts = {}) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "rgba(235,230,220,0.08)");
  g.addColorStop(0.45, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,0.34)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const s = ctx.createLinearGradient(0, 0, w, 0);
  s.addColorStop(0, "rgba(0,0,0,0.30)");
  s.addColorStop(0.2, "rgba(0,0,0,0.09)");
  s.addColorStop(0.5, "rgba(240,234,224,0.05)");
  s.addColorStop(0.8, "rgba(0,0,0,0.09)");
  s.addColorStop(1, "rgba(0,0,0,0.30)");
  ctx.fillStyle = s;
  ctx.fillRect(0, 0, w, h);

  // Subtle fabric wear/grime blotches so garments look lived-in, never smooth plastic
  for (let i = 0; i < 6; i++) {
    const bx = rand() * w;
    const by = (opts.foldTop ?? 0) + rand() * ((opts.foldBottom ?? h) - (opts.foldTop ?? 0));
    const br = 6 + rand() * 14;
    const bg = ctx.createRadialGradient(bx, by, 1, bx, by, br);
    bg.addColorStop(0, rand() < 0.65 ? "rgba(0,0,0,0.16)" : "rgba(210,204,194,0.05)");
    bg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = bg;
    ctx.fillRect(bx - br, by - br, br * 2, br * 2);
  }

  // Fine woven cloth grain cross-lines
  ctx.fillStyle = "rgba(0,0,0,0.055)";
  for (let y = (opts.foldTop ?? 0); y < (opts.foldBottom ?? h); y += 3) {
    ctx.fillRect(0, y, w, 1);
  }

  const folds = opts.folds ?? 12;
  ctx.lineCap = "round";
  for (let i = 0; i < folds; i++) {
    const x = rand() * w;
    const y = (opts.foldTop ?? 0) + rand() * ((opts.foldBottom ?? h) - (opts.foldTop ?? 0));
    const len = 6 + rand() * (opts.foldLen ?? 16);
    const tilt = (rand() - 0.5) * (opts.vertical ? 0.4 : 5);
    const vert = !!opts.vertical;
    ctx.strokeStyle = "rgba(0,0,0,0.30)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (vert) {
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + tilt * 4, y + len * 0.5, x + tilt * 2, y + len);
    } else {
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + len * 0.5, y + tilt, x + len, y + tilt * 0.4);
    }
    ctx.stroke();
    ctx.strokeStyle = "rgba(235,228,216,0.075)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (vert) {
      ctx.moveTo(x + 1.2, y);
      ctx.quadraticCurveTo(x + 1.2 + tilt * 4, y + len * 0.5, x + 1.2 + tilt * 2, y + len);
    } else {
      ctx.moveTo(x, y + 1.2);
      ctx.quadraticCurveTo(x + len * 0.5, y + 1.2 + tilt, x + len, y + 1.2 + tilt * 0.4);
    }
    ctx.stroke();
  }
}

/** Subtle matte-graphic fabric contour highlight (zero plastic doll gloss!). */
function glossStreaks(ctx, w, h, positions, strength = 0.25) {
  const s = strength * 0.24;
  for (const p of positions) {
    const x = p * w;
    const g = ctx.createLinearGradient(x - 3, 0, x + 3, 0);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.5, `rgba(220,228,236,${s.toFixed(3)})`);
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - 3, 0, 6, h);
  }
}

function stitchLine(ctx, x0, y0, x1, y1, color = "rgba(0,0,0,0.45)") {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.setLineDash([1.5, 1.5]);
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.setLineDash([]);
}

function netPattern(ctx, x, y, w, h, step, color, lineW = 0.8) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineW;
  ctx.beginPath();
  for (let d = -h; d < w + h; d += step) {
    ctx.moveTo(x + d, y);
    ctx.lineTo(x + d + h, y + h);
    ctx.moveTo(x + d + h, y);
    ctx.lineTo(x + d, y + h);
  }
  ctx.stroke();
  ctx.restore();
}

function paintCamoPattern(ctx, x0, y0, w, h, variant, rand) {
  const palettes = {
    woodland: ["#4b5a34", "#72804a", "#3a2e1f", "#141814", "#5c643c"],
    urban: ["#58606a", "#9ca6b2", "#292e36", "#13161b", "#727c88"],
    desert: ["#968968", "#6e6448", "#4e583c", "#26231a", "#ada07e"],
    tiger: ["#38442f", "#606c4b", "#141815", "#4c4839", "#727c5a"],
  };
  const pal = palettes[variant] || palettes.woodland;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, w, h);
  ctx.clip();
  ctx.fillStyle = pal[0];
  ctx.fillRect(x0, y0, w, h);

  if (variant === "tiger") {
    // Jagged horizontal industrial tiger-stripe bands
    for (let i = 0; i < 48; i++) {
      ctx.fillStyle = pal[1 + (i % (pal.length - 1))];
      const bx = x0 + rand() * w;
      const by = y0 + rand() * h;
      const bw = 12 + rand() * 24;
      const bh = 2.5 + rand() * 5.5;
      ctx.beginPath();
      ctx.moveTo(bx - bw * 0.5, by);
      ctx.quadraticCurveTo(bx, by - bh * 0.9, bx + bw * 0.5, by + (rand() - 0.5) * 3);
      ctx.lineTo(bx + bw * 0.45, by + bh);
      ctx.quadraticCurveTo(bx, by + bh * 0.3, bx - bw * 0.45, by + bh);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    // Bold organic M81 / Urban blotches readable from sniper distance!
    const count = Math.max(24, Math.round((w * h) / 140));
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = pal[1 + Math.floor(rand() * (pal.length - 1))];
      const bx = x0 + rand() * w;
      const by = y0 + rand() * h;
      const rx = 5 + rand() * 11;
      const ry = 3.5 + rand() * 8;
      const rot = (rand() - 0.5) * Math.PI;
      ctx.beginPath();
      ctx.ellipse(bx, by, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();
      if (rand() < 0.6) {
        ctx.beginPath();
        ctx.ellipse(bx + (rand() - 0.5) * rx, by + (rand() - 0.5) * ry, rx * 0.65, ry * 0.7, rot + 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function skinBase(ctx, w, h, skin) {
  ctx.fillStyle = skin;
  ctx.fillRect(0, 0, w, h);
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, "rgba(40,20,16,0.22)");
  g.addColorStop(0.25, "rgba(40,20,16,0.05)");
  g.addColorStop(0.5, "rgba(255,236,220,0.07)");
  g.addColorStop(0.75, "rgba(40,20,16,0.05)");
  g.addColorStop(1, "rgba(40,20,16,0.22)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

// ---------------------------------------------------------------------------
// Region painters
// ---------------------------------------------------------------------------

function paintTorso(ctx, look, L, rand) {
  inRegion(ctx, "torso", (w, h) => {
    const row = (y) => ((L.torsoTop - y) / (L.torsoTop - L.torsoBot)) * h;
    const cx = w / 2;
    const f = look.gender === "f";

    // --- Bare skin anatomy (visible wherever garments don't cover)
    skinBase(ctx, w, h, look.skin);
    ctx.fillStyle = "rgba(40,22,16,0.25)";
    // sternum / spine valleys
    ctx.fillRect(cx - 0.6, row(L.armpitY), 1.2, row(L.waistY) - row(L.armpitY));
    ctx.fillRect(-0.6, row(L.shoulderY), 1.4, row(L.beltY) - row(L.shoulderY));
    ctx.fillRect(w - 0.8, row(L.shoulderY), 1.4, row(L.beltY) - row(L.shoulderY));
    // collarbones
    ctx.strokeStyle = "rgba(255,236,220,0.16)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 3, row(L.shoulderY) + 3);
    ctx.lineTo(cx - 20, row(L.shoulderY) + 1);
    ctx.moveTo(cx + 3, row(L.shoulderY) + 3);
    ctx.lineTo(cx + 20, row(L.shoulderY) + 1);
    ctx.stroke();
    if (f) {
      // under-bust crease + cleavage shadow
      ctx.fillStyle = "rgba(40,20,14,0.32)";
      ctx.beginPath();
      ctx.ellipse(cx - 9, row(L.underbustY), 8, 1.6, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 9, row(L.underbustY), 8, 1.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - 0.8, row(L.bustY) - 5, 1.6, 9);
    } else {
      // Subtle stylized painterly male chest / collarbone / waist planes (natural, zero doll stripes!)
      ctx.fillStyle = "rgba(32,16,12,0.20)";
      ctx.beginPath();
      ctx.moveTo(cx - 17, row(L.bustY) + 3);
      ctx.quadraticCurveTo(cx - 9, row(L.bustY) + 5.5, cx - 2, row(L.bustY) + 3);
      ctx.lineTo(cx - 2, row(L.bustY) + 4.4);
      ctx.quadraticCurveTo(cx - 9, row(L.bustY) + 6.8, cx - 17, row(L.bustY) + 4.0);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx + 17, row(L.bustY) + 3);
      ctx.quadraticCurveTo(cx + 9, row(L.bustY) + 5.5, cx + 2, row(L.bustY) + 3);
      ctx.lineTo(cx + 2, row(L.bustY) + 4.4);
      ctx.quadraticCurveTo(cx + 9, row(L.bustY) + 6.8, cx + 17, row(L.bustY) + 4.0);
      ctx.fill();
      // Soft oblique / rib taper shadows for sleek stylized silhouette
      ctx.fillStyle = "rgba(32,16,12,0.14)";
      ctx.fillRect(cx - 20, row(L.underbustY), 5, row(L.beltY) - row(L.underbustY));
      ctx.fillRect(cx + 15, row(L.underbustY), 5, row(L.beltY) - row(L.underbustY));
      // Tasteful understated dark-ink collarbone / asymmetric rib tattoo (not boxy armor bars!)
      if (look.chestTattoo) {
        ctx.strokeStyle = "rgba(18,22,26,0.44)";
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        // Thin angular cybersigilism / Berlin blackwork lines near collarbone & side ribs
        ctx.moveTo(cx - 17, row(L.shoulderY) + 6);
        ctx.quadraticCurveTo(cx - 9, row(L.bustY) - 4, cx - 4, row(L.bustY) + 2);
        ctx.moveTo(cx - 13, row(L.bustY) - 2);
        ctx.lineTo(cx - 7, row(L.bustY) - 6);
        ctx.moveTo(cx + 8, row(L.underbustY) + 2);
        ctx.quadraticCurveTo(cx + 14, row(L.waistY) - 2, cx + 11, row(L.waistY) + 7);
        ctx.stroke();
      }
    }
    // navel
    ctx.fillStyle = "rgba(30,14,10,0.55)";
    ctx.fillRect(cx - 0.8, row(L.waistY) + 3, 1.6, 2);

    // --- Bottoms (waistband region below the belt)
    paintBottomsOnTorso(ctx, look, L, w, h, row, rand);

    // --- Tops
    paintTop(ctx, look, L, w, h, row, rand);

    // Harness straps (leather + steel O-ring) over everything
    if (look.harness) {
      const strapY = f ? L.underbustY : L.bustY - 0.02;
      ctx.fillStyle = "#141416";
      ctx.fillRect(0, row(strapY) - 1.5, w, 3);
      ctx.fillStyle = "rgba(200,205,210,0.25)";
      ctx.fillRect(0, row(strapY) - 1.5, w, 0.8);
      ctx.strokeStyle = "#141416";
      ctx.lineWidth = 3;
      ctx.beginPath();
      // front shoulder straps converging to ring
      ctx.moveTo(cx - 20, 0);
      ctx.lineTo(cx, row(strapY) - 6);
      ctx.lineTo(cx + 20, 0);
      // back X
      ctx.moveTo(12, 0);
      ctx.lineTo(-8, row(strapY));
      ctx.moveTo(w - 12, 0);
      ctx.lineTo(w + 8, row(strapY));
      ctx.stroke();
      ctx.strokeStyle = "#a8adb2";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx, row(strapY) - 6, 3, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (look.chain) {
      // Bold metallic painted base shadow + gleam behind the 3D sculpted chain mesh!
      ctx.strokeStyle = "rgba(0,0,0,0.45)";
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(cx - 15, 2);
      ctx.quadraticCurveTo(cx, 22, cx + 15, 2);
      ctx.stroke();
      ctx.strokeStyle = "rgba(235,242,248,0.95)";
      ctx.lineWidth = 1.8;
      ctx.setLineDash([1.8, 1.1]);
      ctx.beginPath();
      ctx.moveTo(cx - 15, 1);
      ctx.quadraticCurveTo(cx, 21, cx + 15, 1);
      ctx.stroke();
      if (look.chainStyle === "layered" || look.chainStyle === "dogtag") {
        ctx.beginPath();
        ctx.moveTo(cx - 11, 2);
        ctx.quadraticCurveTo(cx, 33, cx + 11, 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    if (look.choker) {
      ctx.fillStyle = "#121316";
      ctx.fillRect(cx - 16, 0, 32, 3.5);
      ctx.fillStyle = "#b8bec4";
      ctx.fillRect(cx - 2, 1, 4, 2.5);
      ctx.fillStyle = "#121316";
      ctx.fillRect(cx - 1, 1.6, 2, 1.3);
    }

    // Crossbody sling bag strap wrapping front chest to back hip
    if (look.bag) {
      ctx.strokeStyle = "#141518";
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(w * 0.36, 0);
      ctx.lineTo(w * 0.68, row(L.waistY) + 12);
      ctx.moveTo(w * 0.14, 0);
      ctx.lineTo(-4, row(L.waistY) + 14);
      ctx.moveTo(w - 4, row(L.waistY) + 14);
      ctx.lineTo(w * 0.68, row(L.waistY) + 12);
      ctx.stroke();
      ctx.strokeStyle = "rgba(180,188,196,0.45)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(w * 0.36, 0);
      ctx.lineTo(w * 0.68, row(L.waistY) + 12);
      ctx.stroke();
      // Small glossy nylon pouch on hip
      const bx = w * 0.66 - 7;
      const by = row(L.waistY) + 6;
      ctx.fillStyle = "#18191d";
      ctx.fillRect(bx, by, 14, 10);
      ctx.fillStyle = "#7e868d";
      ctx.fillRect(bx + 1, by + 3, 12, 1);
    }
  });
}

function paintBottomsOnTorso(ctx, look, L, w, h, row, rand) {
  const c = look.bottomColor;
  const yTop = look.bottom === "dress" ? L.torsoTop : L.beltY + (look.bottom === "latex_pants" || look.bottom === "leggings" ? 0.055 : 0.032);
  if (look.camoVariant && look.bottom !== "dress") {
    paintCamoPattern(ctx, 0, row(yTop), w, h - row(yTop), look.camoVariant, rand);
  } else {
    ctx.fillStyle = c;
    ctx.fillRect(0, row(yTop), w, h - row(yTop));
  }
  fabricShade(ctx, w, h, rand, { folds: 5, foldTop: row(yTop), foldLen: 10 });
  if (look.bottom === "latex_pants" || look.bottom === "leggings") {
    glossStreaks(ctx, w, h, [0.38, 0.62, 0.12, 0.88], look.bottom === "latex_pants" ? 0.4 : 0.16);
  }
  if (["baggy_camo", "jsr_cargo", "cargo", "jeans", "wide_trousers", "parachute", "shorts", "hot_shorts", "track_pants", "cargo_skirt", "pleated_skirt", "mini_skirt"].includes(look.bottom)) {
    // waistband + belt
    const by = row(L.beltY + 0.005);
    ctx.fillStyle = shade(c, -0.35);
    ctx.fillRect(0, by - 2, w, 4);
    if (look.bottom !== "track_pants") {
      ctx.fillStyle = "#121214";
      ctx.fillRect(0, by - 1.5, w, 3);
      ctx.fillStyle = "#9aa0a6";
      ctx.fillRect(w / 2 - 3, by - 2, 6, 4);
      ctx.fillStyle = "#121214";
      ctx.fillRect(w / 2 - 1.5, by - 1, 3, 2);
    }
    // fly seam
    stitchLine(ctx, w / 2 + 2, by + 2, w / 2 + 2, h - 6);
    // front pockets
    ctx.strokeStyle = "rgba(0,0,0,0.4)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w / 2 - 22, by + 2);
    ctx.quadraticCurveTo(w / 2 - 18, by + 10, w / 2 - 12, by + 12);
    ctx.moveTo(w / 2 + 22, by + 2);
    ctx.quadraticCurveTo(w / 2 + 18, by + 10, w / 2 + 12, by + 12);
    ctx.stroke();
    if (look.bottom === "jeans") {
      // back yoke + pockets
      ctx.strokeStyle = "rgba(200,170,110,0.5)";
      ctx.beginPath();
      ctx.moveTo(4, by + 10);
      ctx.lineTo(18, by + 6);
      ctx.moveTo(w - 4, by + 10);
      ctx.lineTo(w - 18, by + 6);
      ctx.stroke();
    }
  }
}

function paintTop(ctx, look, L, w, h, row, rand) {
  const cx = w / 2;
  const c = look.topColor;
  const top = look.top;
  const f = look.gender === "f";
  const skinWindow = (x0, y0, x1, y1) => {
    // Repaint skin in a window (arm holes, necklines)
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, x1 - x0, y1 - y0);
    ctx.clip();
    skinBase(ctx, w, h, look.skin);
    ctx.restore();
  };
  const band = (yTop, yBot, color = c) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, row(yTop), w, row(yBot) - row(yTop));
  };
  const armHoles = (deep = false) => {
    // Graceful curved anatomical tank-top / A-shirt armholes around sides (u=0.25 & u=0.75)
    // leaving sleek ribbed straps over the collarbones — zero blocky suspender stripes!
    const yA = row(deep ? L.underbustY + 0.025 : L.armpitY - 0.015);
    const rxCut = deep ? 15.5 : 14.0;
    for (const sx of [w * 0.25, w * 0.75]) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(sx, 0, rxCut, yA, 0, 0, Math.PI * 2);
      ctx.clip();
      skinBase(ctx, w, h, look.skin);
      ctx.restore();
      // Subtle stitched tank armhole binding edge
      ctx.strokeStyle = shade(c, -0.32);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(sx, 0, rxCut, yA, 0, 0.12, Math.PI - 0.12);
      ctx.stroke();
    }
  };
  const neckScoop = (depth, width) => {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, 0, width, row(L.torsoTop - depth), 0, 0, Math.PI * 2);
    ctx.clip();
    skinBase(ctx, w, h, look.skin);
    ctx.restore();
  };

  switch (top) {
    case "tee":
    case "security": {
      const hem = L.beltY - 0.05;
      band(L.torsoTop, hem);
      fabricShade(ctx, w, row(hem), rand, { folds: 12 });
      neckScoop(0.03, 10);
      ctx.strokeStyle = shade(c, -0.3);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, 0, 10, row(L.torsoTop - 0.03), 0, 0, Math.PI);
      ctx.stroke();
      // side seams + hem
      stitchLine(ctx, w * 0.25, 0, w * 0.25, row(hem));
      stitchLine(ctx, w * 0.75, 0, w * 0.75, row(hem));
      ctx.fillStyle = "rgba(0,0,0,0.3)";
      ctx.fillRect(0, row(hem) - 2, w, 2);
      if (top === "security") paintJacketDetails(ctx, look, L, w, h, row, rand, true);
      break;
    }
    case "tank":
    case "muscle_tank":
    case "mesh_tank": {
      const isMuscle = top === "muscle_tank";
      const hem = isMuscle ? L.beltY + 0.01 : L.beltY - 0.04;
      if (top === "mesh_tank") {
        netPattern(ctx, 0, 0, w, row(hem), 3, rgba(c, 0.9), 1);
      } else {
        band(L.torsoTop, hem);
        fabricShade(ctx, w, row(hem), rand, { folds: 8 });
        // Crisp rib knit texture on EBM tank tops
        ctx.fillStyle = "rgba(0,0,0,0.11)";
        for (let x = 0; x < w; x += 2) ctx.fillRect(x, 0, 1, row(hem));
      }
      armHoles(isMuscle);
      neckScoop(isMuscle ? 0.075 : 0.068, isMuscle ? 14 : 13);
      ctx.strokeStyle = shade(c, -0.34);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(cx, 0, isMuscle ? 14 : 13, row(L.torsoTop - (isMuscle ? 0.075 : 0.068)), 0, 0.15, Math.PI - 0.15);
      ctx.stroke();
      ctx.fillStyle = "rgba(0,0,0,0.32)";
      ctx.fillRect(0, row(hem) - 2, w, 2);
      break;
    }
    case "cropped_vest": {
      // Sleeveless boxy tactical / moto EBM vest (JSR + industrial silhouette!)
      const hem = f ? L.underbustY - 0.03 : L.waistY - 0.04;
      if (f) {
        ctx.fillStyle = "#141519";
        ctx.fillRect(cx - 10, row(L.bustY + 0.04), 20, row(hem) - row(L.bustY + 0.04));
      }
      ctx.fillStyle = c;
      ctx.fillRect(0, 0, cx - 7, row(hem));
      ctx.fillRect(cx + 7, 0, w - (cx + 7), row(hem));
      fabricShade(ctx, w, row(hem), rand, { folds: 8, foldLen: 14 });
      armHoles(false);
      // Chest utility pockets, buckles & vertical zipper teeth
      ctx.fillStyle = "#9da4ac";
      ctx.fillRect(cx - 8, 0, 1.5, row(hem));
      ctx.fillRect(cx + 6.5, 0, 1.5, row(hem));
      ctx.fillStyle = shade(c, -0.22);
      ctx.fillRect(cx - 24, row(L.bustY) - 2, 12, 11);
      ctx.fillRect(cx + 12, row(L.bustY) - 2, 12, 11);
      ctx.fillStyle = "#b8c0c8";
      ctx.fillRect(cx - 21, row(L.bustY) + 1, 6, 2);
      ctx.fillRect(cx + 15, row(L.bustY) + 1, 6, 2);
      // Molle / buckle straps across back
      ctx.fillStyle = shade(c, -0.35);
      ctx.fillRect(0, row(L.underbustY), 22, 3);
      ctx.fillRect(w - 22, row(L.underbustY), 22, 3);
      break;
    }
    case "oversized_tee": {
      const hem = L.beltY - 0.09;
      band(L.torsoTop, hem);
      fabricShade(ctx, w, row(hem), rand, { folds: 15, foldLen: 22 });
      neckScoop(0.035, 11);
      ctx.strokeStyle = shade(c, -0.32);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, 0, 11, row(L.torsoTop - 0.035), 0, 0, Math.PI);
      ctx.stroke();
      stitchLine(ctx, w * 0.25, 0, w * 0.25, row(hem));
      stitchLine(ctx, w * 0.75, 0, w * 0.75, row(hem));
      ctx.fillStyle = "rgba(0,0,0,0.32)";
      ctx.fillRect(0, row(hem) - 2, w, 2);
      break;
    }
    case "halter": {
      const hem = L.underbustY - 0.04;
      // Bare back & shoulders around upper torso
      band(L.bustY + 0.04, hem);
      skinWindow(0, 0, w * 0.31, row(L.bustY - 0.01));
      skinWindow(w * 0.69, 0, w, row(L.bustY - 0.01));
      skinWindow(w * 0.25 - 12, 0, w * 0.25 + 12, row(L.armpitY));
      skinWindow(w * 0.75 - 12, 0, w * 0.75 + 12, row(L.armpitY));
      // Angled halter neck panel + straps
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(cx - 22, row(L.bustY + 0.04));
      ctx.lineTo(cx - 8, 0);
      ctx.lineTo(cx + 8, 0);
      ctx.lineTo(cx + 22, row(L.bustY + 0.04));
      ctx.closePath();
      ctx.fill();
      // Neck tie back ribbon
      ctx.fillRect(0, 0, 12, 3);
      ctx.fillRect(w - 12, 0, 12, 3);
      // Keyhole chest cutout
      skinWindow(cx - 3, row(L.bustY + 0.08), cx + 3, row(L.bustY + 0.02));
      fabricShade(ctx, w, row(hem), rand, { folds: 5 });
      ctx.fillStyle = "rgba(0,0,0,0.32)";
      ctx.fillRect(0, row(hem) - 1.5, w, 1.5);
      break;
    }
    case "tube_top": {
      const topY = L.bustY + 0.045;
      const hem = L.underbustY - 0.025;
      band(topY, hem);
      fabricShade(ctx, w, row(hem), rand, { folds: 6 });
      glossStreaks(ctx, w, row(hem), [0.38, 0.56], 0.22);
      ctx.fillStyle = shade(c, -0.35);
      ctx.fillRect(0, row(topY), w, 2);
      ctx.fillRect(0, row(hem) - 2, w, 2);
      break;
    }
    case "cutout_top": {
      const hem = L.underbustY - 0.045;
      band(L.torsoTop, hem);
      fabricShade(ctx, w, row(hem), rand, { folds: 9 });
      // Asymmetric collarbone & side midriff skin cutouts
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx - 5, row(L.bustY + 0.08), 11, 5, -0.18, 0, Math.PI * 2);
      ctx.ellipse(w * 0.64, row(L.underbustY + 0.01), 7, 4, 0.2, 0, Math.PI * 2);
      ctx.clip();
      skinBase(ctx, w, h, look.skin);
      ctx.restore();
      ctx.strokeStyle = shade(c, -0.35);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(cx - 5, row(L.bustY + 0.08), 11, 5, -0.18, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case "cropped_jacket": {
      const hem = L.underbustY - 0.02;
      // Dark inner bandeau/crop visible inside open zip front
      ctx.fillStyle = "#16171a";
      ctx.fillRect(cx - 10, row(L.bustY + 0.045), 20, row(L.underbustY - 0.025) - row(L.bustY + 0.045));
      // Open cropped jacket shell left/right/back
      ctx.fillStyle = c;
      ctx.fillRect(0, 0, cx - 8, row(hem));
      ctx.fillRect(cx + 8, 0, w - (cx + 8), row(hem));
      fabricShade(ctx, w, row(hem), rand, { folds: 10, foldLen: 16 });
      glossStreaks(ctx, w, row(hem), [0.34, 0.66, 0.14, 0.86], 0.28);
      // Chrome zippers & collar lapels
      ctx.fillStyle = "#a6acb2";
      ctx.fillRect(cx - 9, 0, 1.5, row(hem));
      ctx.fillRect(cx + 7.5, 0, 1.5, row(hem));
      ctx.fillStyle = shade(c, -0.3);
      ctx.fillRect(0, row(hem) - 3, cx - 8, 3);
      ctx.fillRect(cx + 8, row(hem) - 3, w - (cx + 8), 3);
      break;
    }
    case "crop_top": {
      const hem = L.underbustY - 0.035;
      band(L.torsoTop, hem);
      fabricShade(ctx, w, row(hem), rand, { folds: 6 });
      if (rand() < 0.5) armHoles(false);
      neckScoop(0.05, 12);
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(0, row(hem) - 1.5, w, 1.5);
      break;
    }
    case "sports_bra": {
      const hem = L.underbustY - 0.01;
      band(L.bustY + 0.06, hem);
      ctx.fillStyle = shade(c, -0.25);
      ctx.fillRect(0, row(hem) - 3, w, 3);
      // racerback straps
      ctx.fillStyle = c;
      ctx.fillRect(cx - 18, 0, 6, row(L.bustY));
      ctx.fillRect(cx + 12, 0, 6, row(L.bustY));
      ctx.beginPath();
      ctx.moveTo(0, row(L.bustY));
      ctx.lineTo(-10, 0);
      ctx.lineTo(10, 0);
      ctx.lineTo(8, row(L.bustY));
      ctx.moveTo(w, row(L.bustY));
      ctx.lineTo(w + 10, 0);
      ctx.lineTo(w - 10, 0);
      ctx.lineTo(w - 8, row(L.bustY));
      ctx.fill();
      fabricShade(ctx, w, h, rand, { folds: 0 });
      break;
    }
    case "mesh_top": {
      // sheer mesh long-sleeve over black bandeau
      ctx.fillStyle = "#18181a";
      ctx.fillRect(0, row(L.bustY + 0.045), w, row(L.underbustY - 0.015) - row(L.bustY + 0.045));
      netPattern(ctx, 0, 0, w, row(L.beltY - 0.03), 3, rgba(c === "#d9d4ca" ? "#26272b" : c, 0.85), 0.9);
      ctx.fillStyle = rgba("#101012", 0.6);
      ctx.fillRect(0, 0, w, 2);
      break;
    }
    case "bodysuit": {
      band(L.torsoTop, L.torsoBot - 0.1);
      fabricShade(ctx, w, h, rand, { folds: 6, vertical: true });
      glossStreaks(ctx, w, h, [0.4, 0.6], 0.12);
      // high-cut leg line exposes hip skin under skirts / trousers cover it anyway
      stitchLine(ctx, cx, 0, cx, h, "rgba(0,0,0,0.3)");
      break;
    }
    case "corset": {
      const topY = L.bustY + 0.03;
      band(topY, L.beltY - 0.02);
      fabricShade(ctx, w, h, rand, { folds: 0 });
      glossStreaks(ctx, w, row(L.beltY), [0.42, 0.58], 0.22);
      // boning + lacing
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      for (const u of [0.32, 0.4, 0.6, 0.68, 0.18, 0.82]) ctx.fillRect(u * w, row(topY), 1, row(L.beltY - 0.02) - row(topY));
      ctx.strokeStyle = "rgba(220,214,204,0.55)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (let y = row(topY) + 2; y < row(L.beltY - 0.02) - 2; y += 4) {
        ctx.moveTo(-3, y);
        ctx.lineTo(3, y + 4);
        ctx.moveTo(3, y);
        ctx.lineTo(-3, y + 4);
        ctx.moveTo(w - 3, y);
        ctx.lineTo(w + 3, y + 4);
      }
      ctx.stroke();
      // sweetheart neckline shadow
      ctx.fillStyle = "rgba(0,0,0,0.4)";
      ctx.fillRect(0, row(topY), w, 1.2);
      break;
    }
    case "slip_dress": {
      const topY = L.bustY + 0.04;
      band(topY, L.torsoBot - 0.1);
      fabricShade(ctx, w, h, rand, { folds: 8, vertical: true });
      glossStreaks(ctx, w, h, [0.36, 0.55, 0.7], 0.2);
      // spaghetti straps
      ctx.fillStyle = c;
      for (const u of [0.38, 0.62, 0.12, 0.88]) ctx.fillRect(u * w - 0.8, 0, 1.6, row(topY));
      // cowl drape at neckline
      ctx.strokeStyle = "rgba(0,0,0,0.3)";
      ctx.lineWidth = 1;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(cx - 14 + i * 2, row(topY) + 1 + i * 2);
        ctx.quadraticCurveTo(cx, row(topY) + 6 + i * 3, cx + 14 - i * 2, row(topY) + 1 + i * 2);
        ctx.stroke();
      }
      break;
    }
    case "shirtless": {
      // already skin; add subtle sweat sheen
      glossStreaks(ctx, w, h, [0.44, 0.56], 0.06);
      break;
    }
    case "shirt": {
      const hem = L.beltY - 0.06;
      band(L.torsoTop, hem);
      fabricShade(ctx, w, row(hem), rand, { folds: 12 });
      // placket + buttons + open collar
      ctx.fillStyle = shade(c, -0.25);
      ctx.fillRect(cx - 1, 0, 2, row(hem));
      ctx.fillStyle = shade(c, 0.5);
      for (let y = row(L.bustY); y < row(hem); y += 7) ctx.fillRect(cx - 0.6, y, 1.2, 1.2);
      neckScoop(0.07, 7);
      ctx.fillStyle = shade(c, 0.12);
      ctx.beginPath();
      ctx.moveTo(cx - 7, 0);
      ctx.lineTo(cx - 2, row(L.torsoTop - 0.07));
      ctx.lineTo(cx - 14, 4);
      ctx.moveTo(cx + 7, 0);
      ctx.lineTo(cx + 2, row(L.torsoTop - 0.07));
      ctx.lineTo(cx + 14, 4);
      ctx.fill();
      // chest pocket
      ctx.strokeStyle = "rgba(0,0,0,0.35)";
      ctx.strokeRect(cx - 18, row(L.bustY) - 2, 8, 9);
      break;
    }
    case "bomber":
    case "windbreaker":
    case "leather":
    case "hoodie": {
      const hem = look.isDJ && top === "bomber" ? L.beltY + 0.015 : L.beltY - (top === "hoodie" ? 0.05 : 0.025);
      band(L.torsoTop, hem);
      fabricShade(ctx, w, row(hem), rand, { folds: 14, foldLen: 20 });
      paintJacketDetails(ctx, look, L, w, h, row, rand, false);
      break;
    }
    default:
      break;
  }

  // Front prints for tees / hoodies / crop tops / muscle tanks
  if (["tee", "oversized_tee", "hoodie", "crop_top", "tank", "muscle_tank"].includes(top) && look.print !== "none") {
    const py = row(L.bustY) - 2;
    const ink = shade(c, 0).startsWith("rgb(2") || LIGHTS.includes(c) ? "#1a1a1c" : "#e2ddd4";
    if (look.print === "util") {
      // Minimal geometric industrial chest mark (no wordmark text!)
      ctx.fillStyle = ink;
      ctx.fillRect(cx - 10, py - 3, 20, 2);
      ctx.fillRect(cx - 6, py + 1, 12, 2);
      ctx.fillRect(cx - 1, py - 6, 2, 12);
    } else if (look.print === "block") {
      ctx.fillStyle = ink;
      ctx.fillRect(cx - 7, py - 4, 14, 12);
      ctx.fillStyle = c;
      ctx.fillRect(cx - 4, py - 1, 8, 2);
      ctx.fillRect(cx - 4, py + 3, 5, 2);
    } else if (look.print === "stripe") {
      ctx.fillStyle = rgba(ink, 0.8);
      ctx.fillRect(0, py - 2, w, 3);
      ctx.fillRect(0, py + 4, w, 1.5);
    }
  }
}

function paintJacketDetails(ctx, look, L, w, h, row, rand, printOnly) {
  const cx = w / 2;
  const c = look.topColor;
  const top = look.top;
  if (top === "security") {
    // SECURITY print across the back seam (u = 0 / 1)
    ctx.fillStyle = "#d8d2c6";
    ctx.font = "bold 8px Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const yy = row(L.bustY) - 6;
    ctx.fillText("SECURITY", 0, yy);
    ctx.fillText("SECURITY", w, yy);
    ctx.fillStyle = "#d8d2c6";
    ctx.fillRect(cx + 8, row(L.bustY) - 6, 10, 4);
    return;
  }
  if (printOnly) return;
  const hem = look.isDJ && top === "bomber" ? L.beltY + 0.015 : L.beltY - (top === "hoodie" ? 0.05 : 0.025);
  if (top === "bomber" || top === "windbreaker" || top === "hoodie") {
    // Ribbed knit hem & collar (standard pure black MA-1 on DJ — zero gray bands or red stripes!)
    const hemH = look.isDJ ? 8 : 6;
    ctx.fillStyle = look.isDJ ? "#07080a" : shade(c, -0.25);
    ctx.fillRect(0, row(hem) - hemH, w, hemH);
    ctx.fillStyle = look.isDJ ? "rgba(42,46,52,0.26)" : "rgba(0,0,0,0.25)";
    for (let x = 0; x < w; x += 2) ctx.fillRect(x, row(hem) - hemH, 1, hemH);
    ctx.fillStyle = look.isDJ ? "#07080a" : shade(c, -0.32);
    ctx.fillRect(0, 0, w, 5);
    if (top === "bomber") {
      if (look.isDJ) {
        // Standard matte-black MA-1 bomber: clean tonal black fabric folds & subtle stitching only!
        const yokeY = row(L.armpitY + 0.02);
        ctx.fillStyle = "rgba(0,0,0,0.45)";
        ctx.fillRect(0, yokeY, w, 1.5);
        for (let fy = row(L.waistY) - 4; fy < row(hem) - hemH - 2; fy += 8) {
          ctx.fillStyle = "rgba(0,0,0,0.34)";
          ctx.fillRect(0, fy, w, 1.5);
          ctx.fillStyle = "rgba(46,50,56,0.16)";
          ctx.fillRect(0, fy + 1.5, w, 1.0);
        }
        for (const rx of [7, 15, w - 7, w - 15]) {
          ctx.fillStyle = "rgba(0,0,0,0.45)";
          ctx.fillRect(rx, row(hem) - hemH - 10, 1.6, 10);
        }
      } else {
        const yokeY = row(L.armpitY + 0.02);
        ctx.fillStyle = "rgba(180,186,192,0.08)";
        ctx.fillRect(0, yokeY, w, 1.2);
        ctx.fillStyle = "rgba(0,0,0,0.48)";
        ctx.fillRect(0, yokeY + 1.2, w, 1.5);
        for (let fy = row(L.waistY) - 4; fy < row(hem) - hemH - 2; fy += 7) {
          ctx.fillStyle = "rgba(0,0,0,0.34)";
          ctx.fillRect(0, fy, w, 1.6);
          ctx.fillStyle = "rgba(180,188,196,0.07)";
          ctx.fillRect(0, fy + 1.6, w, 1.0);
        }
        for (const rx of [6, 13, 20, w - 6, w - 13, w - 20]) {
          ctx.fillStyle = "rgba(0,0,0,0.52)";
          ctx.fillRect(rx, row(hem) - hemH - 11, 1.8, 11);
        }
      }
    }
  }
  if (top === "windbreaker") {
    // retro rave color-blocking
    ctx.fillStyle = look.topAccent;
    ctx.beginPath();
    ctx.moveTo(0, row(L.bustY) - 8);
    ctx.lineTo(w, row(L.bustY) + 6);
    ctx.lineTo(w, row(L.bustY) + 16);
    ctx.lineTo(0, row(L.bustY) + 2);
    ctx.fill();
    ctx.fillStyle = "rgba(230,226,218,0.8)";
    ctx.fillRect(0, row(L.bustY) + 3, w, 1);
  }
  if (top === "hoodie") {
    // kangaroo pocket + drawstrings + hood bunch at back of neck
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.moveTo(cx - 20, row(hem) - 6);
    ctx.lineTo(cx - 15, row(L.waistY) - 6);
    ctx.lineTo(cx + 15, row(L.waistY) - 6);
    ctx.lineTo(cx + 20, row(hem) - 6);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fillRect(cx - 15, row(L.waistY) - 6, 30, 2);
    ctx.fillStyle = shade(c, 0.45);
    ctx.fillRect(cx - 4, 0, 1, 16);
    ctx.fillRect(cx + 3, 0, 1, 14);
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fillRect(0, 0, 14, 10);
    ctx.fillRect(w - 14, 0, 14, 10);
    ctx.fillStyle = shade(c, 0.08);
    ctx.fillRect(0, 2, 12, 5);
    ctx.fillRect(w - 12, 2, 12, 5);
    return;
  }
  if (top === "leather") {
    glossStreaks(ctx, w, row(hem), [0.36, 0.6, 0.15, 0.85], 0.28);
    // asymmetric zip + lapels
    ctx.strokeStyle = "#a8adb2";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx + 10, 2);
    ctx.lineTo(cx + 4, row(L.bustY));
    ctx.lineTo(cx + 4, row(hem));
    ctx.stroke();
    ctx.fillStyle = shade(c, 0.12);
    ctx.beginPath();
    ctx.moveTo(cx - 12, 0);
    ctx.lineTo(cx - 6, row(L.bustY) - 4);
    ctx.lineTo(cx - 18, row(L.armpitY));
    ctx.moveTo(cx + 12, 0);
    ctx.lineTo(cx + 16, row(L.bustY) - 6);
    ctx.lineTo(cx + 22, row(L.armpitY));
    ctx.fill();
    ctx.fillStyle = "#121214";
    ctx.fillRect(0, row(hem) - 4, w, 4);
    return;
  }
  // bomber / windbreaker zipper (dark gunmetal on DJ black bomber — no orange/red lining!)
  ctx.fillStyle = "#090a0c";
  ctx.fillRect(cx - 1.2, 0, 2.4, row(hem));
  ctx.fillStyle = look.isDJ ? "#3a3e44" : "#6a7076";
  for (let y = 2; y < row(hem); y += 3) ctx.fillRect(cx - 0.8, y, 1.6, 1);
  // welt pockets
  ctx.fillStyle = "rgba(0,0,0,0.52)";
  ctx.fillRect(cx - 24, row(L.waistY), 12, 2);
  ctx.fillRect(cx + 12, row(L.waistY), 12, 2);
}

function paintArm(ctx, look, L, rand) {
  inRegion(ctx, "arm", (w, h) => {
    const row = (y) => ((L.armTop - y) / (L.armTop - L.armBot)) * h;
    skinBase(ctx, w, h, look.skin);
    // elbow crease & muscle shading
    ctx.fillStyle = "rgba(40,20,14,0.22)";
    ctx.fillRect(w * 0.4, row(L.elbowY) - 1, w * 0.2, 2);
    ctx.fillStyle = "rgba(255,236,220,0.07)";
    ctx.fillRect(w * 0.35, row(L.shoulderY - 0.08), w * 0.3, 10);

    if (look.tattoo) {
      ctx.fillStyle = "rgba(30,38,48,0.55)";
      for (let i = 0; i < 14; i++) {
        const x = rand() * w;
        const y = row(L.shoulderY - 0.05) + rand() * (row(L.wristY + 0.06) - row(L.shoulderY - 0.05));
        ctx.beginPath();
        ctx.ellipse(x, y, 2 + rand() * 4, 1 + rand() * 3, rand() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const top = look.top;
    const c = look.topColor;
    let sleeveEnd = null;
    let sheer = false;
    if (["tee", "shirt", "security"].includes(top)) sleeveEnd = L.shoulderY - 0.13;
    if (top === "oversized_tee") sleeveEnd = L.elbowY + 0.03;
    if (top === "crop_top") sleeveEnd = L.shoulderY - 0.09;
    if (["bomber", "hoodie", "windbreaker", "leather", "bodysuit", "cropped_jacket", "cutout_top"].includes(top)) sleeveEnd = L.wristY + 0.005;
    if (top === "mesh_top") {
      sleeveEnd = L.wristY + 0.01;
      sheer = true;
    }
    if (sleeveEnd !== null) {
      const ey = row(sleeveEnd);
      if (sheer) {
        netPattern(ctx, 0, 0, w, ey, 3, rgba(c === "#d9d4ca" ? "#26272b" : c, 0.85), 0.9);
      } else {
        ctx.fillStyle = c;
        ctx.fillRect(0, 0, w, ey);
        fabricShade(ctx, w, ey, rand, { folds: sleeveEnd < L.elbowY ? 9 : 4, foldLen: 10 });
        // elbow bunching
        if (sleeveEnd < L.elbowY) {
          ctx.strokeStyle = "rgba(0,0,0,0.3)";
          ctx.lineWidth = 1;
          for (let i = -2; i <= 2; i++) {
            ctx.beginPath();
            ctx.moveTo(w * 0.3, row(L.elbowY) + i * 3);
            ctx.quadraticCurveTo(w * 0.5, row(L.elbowY) + i * 3 + 2, w * 0.7, row(L.elbowY) + i * 3);
            ctx.stroke();
          }
        }
        // cuff / hem
        const cuff = ["bomber", "hoodie", "windbreaker"].includes(top) ? 7 : 2;
        ctx.fillStyle = shade(c, -0.3);
        ctx.fillRect(0, ey - cuff, w, cuff);
        if (top === "leather" || top === "cropped_jacket") glossStreaks(ctx, w, ey, [0.45, 0.2], 0.24);
        if (top === "windbreaker") {
          ctx.fillStyle = look.topAccent;
          ctx.fillRect(0, row(L.shoulderY - 0.02), w, 10);
        }
        if (top === "bomber" || top === "security") {
          // Standard black MA-1 utility sleeve pocket (no bright gray streaks or red/orange ribbon!)
          ctx.fillStyle = look.isDJ ? "#090a0c" : shade(c, -0.18);
          ctx.fillRect(w * 0.16, row(L.shoulderY - 0.07), 12, 10);
          ctx.fillStyle = look.isDJ ? "#2f3338" : "#62686e";
          ctx.fillRect(w * 0.16, row(L.shoulderY - 0.07), 12, 1.6);
        }
      }
    }
    if (look.armWarmers && sleeveEnd === null) {
      const wy0 = row(L.elbowY + 0.02);
      const wy1 = row(L.wristY + 0.01);
      ctx.fillStyle = "#191a1e";
      ctx.fillRect(0, wy0, w, wy1 - wy0);
      fabricShade(ctx, w, wy1 - wy0, rand, { folds: 5, foldTop: wy0, foldBottom: wy1 });
      ctx.fillStyle = "rgba(0,0,0,0.3)";
      for (let y = wy0; y < wy1; y += 3) ctx.fillRect(0, y, w, 1);
    }
    if (look.harness && (top === "shirtless" || top === "tank")) {
      ctx.fillStyle = "#141416";
      ctx.fillRect(0, row(L.shoulderY - 0.09), w, 2.5);
    }
  });

  inRegion(ctx, "hand", (w, h) => {
    if (look.gloves) {
      ctx.fillStyle = "#141518";
      ctx.fillRect(0, 0, w, h);
      fabricShade(ctx, w, h, rand, { folds: 4 });
      // Knuckle seam & finger divisions on worn leather club gloves
      ctx.fillStyle = "rgba(180,186,192,0.14)";
      ctx.fillRect(w * 0.22, h * 0.36, w * 0.56, 2);
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      for (const fx of [0.34, 0.45, 0.56, 0.67]) ctx.fillRect(w * fx, h * 0.44, 1.4, h * 0.56);
      return;
    }
    skinBase(ctx, w, h, look.skin);
    // Warm shaded palm interior vs slightly paler dorsal knuckle ridge
    const palmGrad = ctx.createLinearGradient(0, 0, 0, h);
    palmGrad.addColorStop(0.0, "rgba(28,14,10,0.22)");
    palmGrad.addColorStop(0.32, "rgba(255,238,224,0.12)");
    palmGrad.addColorStop(0.65, "rgba(32,16,12,0.18)");
    palmGrad.addColorStop(1.0, "rgba(18,8,6,0.36)");
    ctx.fillStyle = palmGrad;
    ctx.fillRect(0, 0, w, h);
    // Sculpted knuckle highlights + inter-knuckle shadow pockets
    for (const kx of [0.32, 0.43, 0.54, 0.65]) {
      ctx.fillStyle = "rgba(255,240,226,0.22)";
      ctx.beginPath();
      ctx.ellipse(w * kx, h * 0.38, 2.4, 1.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(32,14,10,0.38)";
    ctx.fillRect(0, h * 0.44, w, 1.4);
    // Distinct finger-separation grooves + mid-knuckle creases
    for (const fx of [0.37, 0.48, 0.59, 0.70]) {
      ctx.fillStyle = "rgba(22,10,8,0.44)";
      ctx.fillRect(w * fx, h * 0.45, 1.3, h * 0.55);
      ctx.fillStyle = "rgba(255,236,220,0.10)";
      ctx.fillRect(w * fx + 1.3, h * 0.48, 0.9, h * 0.48);
    }
    ctx.fillStyle = "rgba(28,12,8,0.28)";
    ctx.fillRect(w * 0.28, h * 0.68, w * 0.46, 1.1);
    // Subtle natural fingernail tips
    ctx.fillStyle = "rgba(244,228,214,0.28)";
    for (const nx of [0.32, 0.43, 0.54, 0.65]) {
      ctx.fillRect(w * nx - 1.6, h * 0.87, 3.2, 2.4);
    }
  });
}

function paintLeg(ctx, look, L, rand) {
  inRegion(ctx, "leg", (w, h) => {
    const row = (y) => ((L.legTop - y) / (L.legTop - L.legBot)) * h;
    const c = look.bottomColor;
    const b = look.bottom;
    // skin + legwear
    skinBase(ctx, w, h, look.skin);
    ctx.fillStyle = "rgba(40,20,14,0.2)";
    ctx.fillRect(w * 0.42, row(L.kneeY) - 1, w * 0.16, 2);
    ctx.fillStyle = "rgba(255,236,220,0.08)";
    ctx.fillRect(w * 0.44, row(L.kneeY) - 4, w * 0.12, 3);
    if (look.legwear === "tights") {
      ctx.fillStyle = "rgba(14,14,16,0.72)";
      ctx.fillRect(0, 0, w, h);
      glossStreaks(ctx, w, h, [0.5], 0.08);
    } else if (look.legwear === "fishnet") {
      netPattern(ctx, 0, 0, w, h, 3.2, "rgba(10,10,12,0.85)", 0.9);
    }

    let pantsEnd = null;
    if (["baggy_camo", "jsr_cargo", "cargo", "jeans", "wide_trousers", "parachute", "track_pants", "leggings", "latex_pants"].includes(b)) pantsEnd = L.legBot;
    if (b === "bike_shorts") pantsEnd = L.kneeY + 0.14;
    if (b === "shorts") pantsEnd = L.kneeY + 0.04;
    if (b === "hot_shorts") pantsEnd = L.kneeY + 0.24;
    if (b === "bodysuit") pantsEnd = null;
    if (pantsEnd !== null) {
      const ey = row(pantsEnd);
      if (look.camoVariant) {
        paintCamoPattern(ctx, 0, 0, w, ey, look.camoVariant, rand);
      } else {
        ctx.fillStyle = c;
        ctx.fillRect(0, 0, w, ey);
      }
      const tight = b === "leggings" || b === "latex_pants" || b === "bike_shorts";
      fabricShade(ctx, w, ey, rand, { folds: tight ? 3 : 12, foldLen: 12 });
      if (tight) glossStreaks(ctx, w, ey, [0.5, 0.3], b === "latex_pants" ? 0.42 : 0.14);
      if (b === "jeans") {
        // faded thighs/knees + whiskers + seams
        const g = ctx.createRadialGradient(w * 0.5, row(L.kneeY + 0.2), 2, w * 0.5, row(L.kneeY + 0.2), 22);
        g.addColorStop(0, "rgba(200,215,235,0.22)");
        g.addColorStop(1, "rgba(200,215,235,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, ey);
        stitchLine(ctx, w * 0.25, 0, w * 0.25, ey, "rgba(200,170,110,0.45)");
        stitchLine(ctx, w * 0.75, 0, w * 0.75, ey, "rgba(200,170,110,0.45)");
      }
      if (b === "cargo" || b === "baggy_camo" || b === "jsr_cargo") {
        // Bold outer-side bellows pocket (u = 0.25 is outer side for both legs)
        const py = row(L.kneeY + 0.20);
        const pw = b === "cargo" ? 14 : 18;
        const ph = b === "cargo" ? 15 : 21;
        ctx.fillStyle = look.camoVariant ? "rgba(0,0,0,0.18)" : shade(c, 0.08);
        ctx.fillRect(w * 0.25 - pw / 2, py, pw, ph);
        ctx.strokeStyle = "rgba(0,0,0,0.58)";
        ctx.lineWidth = 1.2;
        ctx.strokeRect(w * 0.25 - pw / 2, py, pw, ph);
        ctx.fillStyle = shade(c, -0.25);
        ctx.fillRect(w * 0.25 - pw / 2 - 0.5, py - 2, pw + 1, 4.5);
        stitchLine(ctx, w * 0.25, 0, w * 0.25, py - 2);
        // Articulated knee darts + JSR / EBM bondage-style webbing straps on wide flares!
        ctx.strokeStyle = "rgba(0,0,0,0.36)";
        ctx.strokeRect(w * 0.36, row(L.kneeY + 0.06), w * 0.28, 15);
        if (b === "jsr_cargo" || b === "baggy_camo") {
          // Contrast webbing strap & chrome D-ring buckle below thigh pocket
          ctx.fillStyle = "#121316";
          ctx.fillRect(w * 0.25 - 2, py + ph - 2, 4, 18);
          ctx.fillStyle = "#c8d0d8";
          ctx.fillRect(w * 0.25 - 3, py + ph + 4, 6, 3);
          // Heavy wide-flare lower cuff seam & crease shadows
          ctx.fillStyle = "rgba(0,0,0,0.42)";
          ctx.fillRect(0, ey - 5, w, 2.5);
          ctx.fillStyle = "rgba(255,255,255,0.08)";
          ctx.fillRect(0, ey - 7, w, 1.5);
        }
      }
      if (b === "track_pants") {
        ctx.fillStyle = "#e2ddd4";
        for (const dx of [-4, 0, 4]) ctx.fillRect(w * 0.25 + dx - 1, 0, 2, ey);
      }
      if (b === "wide_trousers" || b === "parachute") {
        ctx.fillStyle = "rgba(0,0,0,0.3)";
        ctx.fillRect(w * 0.5 - 0.5, 0, 1, ey);
        ctx.fillStyle = "rgba(255,255,255,0.07)";
        ctx.fillRect(w * 0.5 + 0.5, 0, 1, ey);
        if (b === "parachute") {
          // Baggy knee darts & drawcord cinch
          ctx.strokeStyle = "rgba(0,0,0,0.42)";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(4, row(L.kneeY + 0.05));
          ctx.quadraticCurveTo(w * 0.5, row(L.kneeY + 0.01), w - 4, row(L.kneeY + 0.05));
          ctx.moveTo(4, row(L.kneeY - 0.04));
          ctx.quadraticCurveTo(w * 0.5, row(L.kneeY - 0.08), w - 4, row(L.kneeY - 0.04));
          ctx.stroke();
          // Outer cargo strap hanging slightly
          ctx.fillStyle = "#16171a";
          ctx.fillRect(w * 0.25 - 6, row(L.kneeY + 0.12), 12, 10);
          ctx.fillStyle = "#9da3a8";
          ctx.fillRect(w * 0.25 - 1, row(L.kneeY + 0.12) + 8, 2, 14);
        }
      }
      if (b === "bike_shorts" || b === "shorts" || b === "hot_shorts") {
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.fillRect(0, ey - 2, w, 2);
        if (b === "hot_shorts") glossStreaks(ctx, w, ey, [0.45, 0.22], 0.26);
      }
    }

    // Footwear shafts (combat boots to mid-calf, platform boots to the knee; wide baggy flares drape OVER shafts!)
    const drapesOverBoot = BAGGY_BOTTOMS.has(b);
    if (look.shoes === "combat" || look.shoes === "platform") {
      const top = look.shoes === "platform" ? L.kneeY - 0.03 : L.ankleY + 0.17;
      const tucked = pantsEnd === L.legBot && !drapesOverBoot;
      if (!tucked || b === "cargo" || look.shoes === "platform") {
        const ty = row(top);
        if (!drapesOverBoot) {
          ctx.fillStyle = look.shoeColor;
          ctx.fillRect(0, ty, w, h - ty);
          glossStreaks(ctx, w, h, [0.5, 0.3], look.shoes === "platform" ? 0.34 : 0.2);
          ctx.fillStyle = "rgba(255,255,255,0.14)";
          ctx.fillRect(0, ty, w, 1);
          if (look.shoes === "platform") {
            // Chunky silver buckles up knee-high platform shaft
            for (const byFrac of [0.18, 0.48, 0.76]) {
              const by = ty + (h - ty) * byFrac;
              ctx.fillStyle = "#111214";
              ctx.fillRect(0, by, w, 2.5);
              ctx.fillStyle = "#b0b6bc";
              ctx.fillRect(w * 0.25 - 3, by, 6, 2.5);
            }
          } else if (look.shoes === "combat") {
            ctx.strokeStyle = "rgba(160,160,165,0.5)";
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            for (let y = ty + 2; y < h - 3; y += 3) {
              ctx.moveTo(w * 0.44, y);
              ctx.lineTo(w * 0.56, y + 2);
              ctx.moveTo(w * 0.56, y);
              ctx.lineTo(w * 0.44, y + 2);
            }
            ctx.stroke();
          }
          if (b === "cargo") {
            // trousers bloused over the boot top
            ctx.fillStyle = c;
            ctx.beginPath();
            ctx.moveTo(0, ty - 1);
            for (let x = 0; x <= w; x += 4) ctx.lineTo(x, ty + 3 + (x % 8 === 0 ? 2 : 0));
            ctx.lineTo(w, ty - 1);
            ctx.fill();
          }
        }
      }
    } else if (pantsEnd !== L.legBot) {
      // sneaker socks
      ctx.fillStyle = look.shoes === "sneaker_white" ? "#dcd8d0" : "#202124";
      ctx.fillRect(0, row(L.ankleY + 0.06), w, h);
    }
  });
}

function paintShoe(ctx, look, rand) {
  inRegion(ctx, "shoe", (w, h) => {
    const c = look.shoeColor;
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, w, h);
    fabricShade(ctx, w, h, rand, { folds: 3 });
    const white = look.shoes === "sneaker_white";
    const chunky = look.shoes === "chunky_sneaker";
    const sole = look.shoes === "platform" ? 0.28 : chunky ? 0.24 : look.shoes === "combat" ? 0.19 : 0.14;
    // sole around the bottom (u near 0/1)
    ctx.fillStyle = white ? "#ece8e0" : chunky ? "#dcd8d0" : look.shoes === "sneaker_black" ? "#e0dcd4" : "#0f1011";
    ctx.fillRect(0, 0, w * sole, h);
    ctx.fillRect(w * (1 - sole), 0, w * sole, h);
    if (chunky) {
      // Sculpted chunky JSR tread notches & contrast midsole bar
      ctx.fillStyle = "#181b20";
      for (let y = 2; y < h; y += 5) {
        ctx.fillRect(0, y, w * sole * 0.55, 2.2);
        ctx.fillRect(w * (1 - sole * 0.55), y, w * sole * 0.55, 2.2);
      }
    }
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fillRect(w * sole, 0, 1, h);
    ctx.fillRect(w * (1 - sole) - 1, 0, 1, h);
    // laces on top (rows nearer the heel are lower in the region)
    ctx.fillStyle = white ? "#bdb8ae" : "#5a5c60";
    for (let y = h * 0.25; y < h * 0.65; y += 2.5) ctx.fillRect(w * 0.45, y, w * 0.1, 1);
    if (white) {
      ctx.fillStyle = "rgba(90,92,96,0.5)";
      ctx.fillRect(w * 0.28, h * 0.3, w * 0.08, h * 0.4);
      ctx.fillRect(w * 0.64, h * 0.3, w * 0.08, h * 0.4);
    } else {
      glossStreaks(ctx, w, h, [0.5, 0.38, 0.62], 0.2);
    }
  });
}

function paintHead(ctx, look, L, rand) {
  inRegion(ctx, "head", (w, h) => {
    const f = look.gender === "f";
    const row = (dy) => ((L.headTop - dy) / (L.headTop - L.headBot)) * h;
    const cx = w / 2;
    const pxPerM = (w / (Math.PI * 2)) / L.headRxEye;
    const X = (m) => cx + m * pxPerM;

    ctx.fillStyle = look.skin;
    ctx.fillRect(0, 0, w, h);

    // Silent Hill 2 chiaroscuro facial plane shading (crisp front-face readability out of dark club fog!)
    const side = ctx.createLinearGradient(0, 0, w, 0);
    side.addColorStop(0.0, "rgba(14,8,7,0.48)");
    side.addColorStop(0.22, "rgba(18,10,8,0.18)");
    side.addColorStop(0.36, "rgba(255,246,236,0.18)");
    side.addColorStop(0.50, "rgba(255,250,242,0.26)");
    side.addColorStop(0.64, "rgba(255,246,236,0.18)");
    side.addColorStop(0.78, "rgba(18,10,8,0.18)");
    side.addColorStop(1.0, "rgba(14,8,7,0.48)");
    ctx.fillStyle = side;
    ctx.fillRect(0, 0, w, h);

    // Vertical forehead light + clean jaw / neck ambient occlusion (keeps front face well-exposed!)
    const vert = ctx.createLinearGradient(0, 0, 0, h);
    vert.addColorStop(0.0, "rgba(16,9,8,0.22)");
    vert.addColorStop(0.28, "rgba(255,248,238,0.18)");
    vert.addColorStop(0.72, "rgba(255,248,238,0.06)");
    vert.addColorStop(0.88, "rgba(18,9,7,0.28)");
    vert.addColorStop(1.0, "rgba(10,5,4,0.52)");
    ctx.fillStyle = vert;
    ctx.fillRect(0, 0, w, h);

    // Organic painterly skin pores / mottling (eliminates synthetic smooth plastic skin!)
    for (let i = 0; i < 42; i++) {
      const mx = cx + (rand() - 0.5) * 62;
      const my = row(L.browDy + 0.04) + rand() * (row(L.chinDy - 0.01) - row(L.browDy + 0.04));
      const mr = 2.5 + rand() * 6.5;
      ctx.fillStyle = rand() < 0.6 ? "rgba(32,16,12,0.065)" : "rgba(255,238,224,0.05)";
      ctx.beginPath();
      ctx.ellipse(mx, my, mr, mr * 0.7, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sculpted hollow-cheek & zygomatic cheekbone planes (instantly legible from sniper distance!)
    for (const s of [-1, 1]) {
      // Hollow shadow beneath cheekbone sweeping toward jaw
      const ckShadow = ctx.createRadialGradient(X(s * 0.056), row(L.mouthDy + 0.018), 1, X(s * 0.056), row(L.mouthDy + 0.018), 11);
      ckShadow.addColorStop(0, f ? "rgba(34,16,14,0.28)" : "rgba(24,11,9,0.36)");
      ckShadow.addColorStop(1, "rgba(24,11,9,0)");
      ctx.fillStyle = ckShadow;
      ctx.fillRect(X(s * 0.056) - 12, row(L.mouthDy + 0.018) - 12, 24, 24);

      // Lit upper cheekbone ridge catchlight
      const ckLit = ctx.createRadialGradient(X(s * 0.042), row(L.noseDy + 0.016), 1, X(s * 0.042), row(L.noseDy + 0.016), 7.5);
      ckLit.addColorStop(0, "rgba(255,246,236,0.24)");
      ckLit.addColorStop(1, "rgba(255,246,236,0)");
      ctx.fillStyle = ckLit;
      ctx.fillRect(X(s * 0.042) - 9, row(L.noseDy + 0.016) - 8, 18, 16);

      // Subtle blush / healthy cheek warmth on women
      if (f) {
        ctx.fillStyle = "rgba(176,74,72,0.16)";
        ctx.beginPath();
        ctx.ellipse(X(s * 0.044), row(L.noseDy + 0.008), 6.2, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Subtle lit chin & brow-bone prominence
    ctx.fillStyle = "rgba(255,246,234,0.18)";
    ctx.beginPath();
    ctx.ellipse(cx, row(L.chinDy + 0.018), 6.5, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,246,234,0.15)";
    ctx.beginPath();
    ctx.ellipse(cx, row(L.browDy + 0.022), 14, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Recessed Silent Hill 2 orbital eye sockets (restrained so eyes stay crisp & legible in dark warehouse!)
    const eyeY = row(L.eyeDy);
    const ex = 0.036;
    for (const s of [-1, 1]) {
      const exx = X(s * ex);
      const orb = ctx.createRadialGradient(exx - s * 1.4, eyeY - 1.2, 1.5, exx, eyeY, 9.5);
      orb.addColorStop(0, look.makeup?.smoky ? "rgba(16,9,12,0.36)" : "rgba(22,11,10,0.24)");
      orb.addColorStop(0.62, "rgba(26,13,11,0.10)");
      orb.addColorStop(1, "rgba(26,13,11,0)");
      ctx.fillStyle = orb;
      ctx.fillRect(exx - 11, eyeY - 9, 22, 18);

      // Subtle dark-club under-eye crease
      ctx.strokeStyle = "rgba(26,13,13,0.22)";
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(exx - 5.2, eyeY + 3.5);
      ctx.quadraticCurveTo(exx, eyeY + 5.0, exx + 5.2, eyeY + 3.3);
      ctx.stroke();

      // Clear expressive human eye (crisp bright almond sclera + distinct iris/pupil/catchlight)
      ctx.fillStyle = "#f7f3ec";
      ctx.beginPath();
      ctx.ellipse(exx, eyeY, 6.7, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Soft cast shadow from upper eyelid onto sclera
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(exx, eyeY, 6.7, 3.4, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = "rgba(24,16,14,0.22)";
      ctx.fillRect(exx - 7, eyeY - 3.6, 14, 1.3);

      // Distinct dark iris + limbal ring + deep black pupil
      ctx.fillStyle = "#0e0a09";
      ctx.beginPath();
      ctx.arc(exx + s * -0.25, eyeY + 0.15, 3.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = shade(look.eye, 0.14);
      ctx.beginPath();
      ctx.arc(exx + s * -0.25, eyeY + 0.15, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#050404";
      ctx.beginPath();
      ctx.arc(exx + s * -0.25, eyeY + 0.15, 1.55, 0, Math.PI * 2);
      ctx.fill();
      // Sharp crisp eye specular glint so eyes read clearly even at mid-distance!
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(exx + 0.6, eyeY - 1.3, 1.6, 1.6);
      ctx.restore();

      // Bold upper lash line + subtle lower lash rim + upper eyelid crease
      ctx.strokeStyle = "#0c0808";
      ctx.lineWidth = look.makeup?.liner ? 2.3 : 1.8;
      ctx.beginPath();
      ctx.moveTo(exx - 6.6, eyeY + 0.4);
      ctx.quadraticCurveTo(exx, eyeY - 3.9, exx + 6.6, eyeY + 0.4);
      if (look.makeup?.wing) {
        const outer = exx + s * 6.4;
        ctx.moveTo(outer, eyeY + 0.3);
        ctx.lineTo(outer + s * 3.4, eyeY - 2.1);
      }
      ctx.stroke();

      ctx.strokeStyle = "rgba(18,10,9,0.52)";
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(exx - 5.2, eyeY - 2.8);
      ctx.quadraticCurveTo(exx, eyeY - 5.4, exx + 5.2, eyeY - 2.6);
      ctx.moveTo(exx - 5.4, eyeY + 1.4);
      ctx.quadraticCurveTo(exx, eyeY + 3.4, exx + 5.4, eyeY + 1.4);
      ctx.stroke();
    }

    // Defined expressive eyebrows + subtle glabella (between-brow) intensity shadow
    ctx.fillStyle = "rgba(20,10,8,0.28)";
    ctx.fillRect(cx - 2.4, row(L.browDy) - 1.5, 4.8, 4.5);
    ctx.strokeStyle = shade(look.hairColor, look.hairColor === "#c2bbb0" ? -0.52 : -0.28);
    ctx.lineWidth = f ? 2.1 : 3.0;
    ctx.lineCap = "round";
    for (const s of [-1, 1]) {
      const bx = X(s * ex);
      const by = row(L.browDy) - 1.2;
      ctx.beginPath();
      ctx.moveTo(bx - s * 6.4, by + 1.3);
      ctx.quadraticCurveTo(bx + s * 0.2, by - (f ? 2.8 : 1.4), bx + s * 6.8, by + (f ? 0.5 : 0.4));
      ctx.stroke();
    }

    // Sculpted 3D-readable nose (lit bridge + side slope shadows + underside cast shadow + nostrils + philtrum)
    const ny = row(L.noseDy);
    const bridgeTop = row(L.browDy) + 2;
    // Left & right bridge slope shadows
    ctx.fillStyle = "rgba(24,11,9,0.32)";
    ctx.fillRect(cx - 3.8, row(L.eyeDy) + 1, 2.2, ny - row(L.eyeDy) - 1);
    ctx.fillRect(cx + 1.8, row(L.eyeDy) + 1, 2.6, ny - row(L.eyeDy) - 1);
    // Crisp nose bridge catchlight + tip highlight
    ctx.fillStyle = "rgba(255,248,238,0.34)";
    ctx.fillRect(cx - 1.4, bridgeTop, 2.6, ny - bridgeTop - 1);
    ctx.beginPath();
    ctx.ellipse(cx, ny - 1.2, 3.0, 2.1, 0, 0, Math.PI * 2);
    ctx.fill();
    // Underside nose shadow & nostrils
    ctx.fillStyle = "rgba(20,9,7,0.48)";
    ctx.beginPath();
    ctx.ellipse(cx, ny + 1.6, 5.2, 2.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(12,5,4,0.88)";
    ctx.beginPath();
    ctx.ellipse(cx - 2.6, ny + 1.4, 1.5, 1.0, -0.25, 0, Math.PI * 2);
    ctx.ellipse(cx + 2.6, ny + 1.4, 1.5, 1.0, 0.25, 0, Math.PI * 2);
    ctx.fill();
    // Subtle philtrum valley down to upper lip
    ctx.fillStyle = "rgba(22,10,8,0.22)";
    ctx.fillRect(cx - 1.4, ny + 3.2, 2.8, row(L.mouthDy) - ny - 5.2);

    // Sculpted realistic mouth & lips (shaded upper lip, dark parting line, lit lower lip, under-lip dip!)
    const my = row(L.mouthDy);
    const lipCol = !f
      ? shade(look.skin, -0.32)
      : look.makeup.lips === "dark"
        ? "#42151c"
        : look.makeup.lips === "red"
          ? "#922228"
          : "#985c56";
    // Upper lip (in slight downward shadow)
    ctx.fillStyle = shade(lipCol, -0.18);
    ctx.beginPath();
    ctx.ellipse(cx, my - 0.8, f ? 6.4 : 6.6, f ? 2.1 : 1.5, 0, Math.PI, 0);
    ctx.fill();
    // Lower lip (catches overhead light)
    ctx.fillStyle = lipCol;
    ctx.beginPath();
    ctx.ellipse(cx, my + 0.6, f ? 6.0 : 6.1, f ? 2.5 : 1.8, 0, 0, Math.PI);
    ctx.fill();
    // Crisp dark mouth parting line + corner dimples
    ctx.fillStyle = "rgba(16,5,5,0.88)";
    ctx.fillRect(cx - (f ? 6.4 : 6.6), my - 0.5, f ? 12.8 : 13.2, 1.3);
    ctx.fillRect(cx - (f ? 7.2 : 7.4), my - 0.2, 1.4, 1.4);
    ctx.fillRect(cx + (f ? 5.8 : 6.0), my - 0.2, 1.4, 1.4);
    // Lower-lip highlight + under-lip shadow hollow above chin
    ctx.fillStyle = f ? "rgba(255,244,238,0.30)" : "rgba(255,242,232,0.16)";
    ctx.fillRect(cx - 2.6, my + 1.2, 5.2, 1.1);
    ctx.fillStyle = "rgba(18,8,6,0.40)";
    ctx.beginPath();
    ctx.ellipse(cx, my + 4.4, 5.2, 1.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ears
    for (const u of [0.25, 0.75]) {
      ctx.fillStyle = "rgba(28,13,9,0.44)";
      ctx.beginPath();
      ctx.ellipse(u * w, row(L.eyeDy - 0.01), 3.0, 6.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,232,216,0.14)";
      ctx.fillRect(u * w - 0.6, row(L.eyeDy + 0.01), 1.2, 6.4);
      if (look.earrings) {
        ctx.strokeStyle = "#cfd4da";
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(u * w, row(L.mouthDy + 0.008), 2.8, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Facial hair (textured realistic stubble & full beard)
    const hairInk = look.hairColor;
    if (look.facial === "stubble" || look.facial === "beard" || look.facial === "fullbeard") {
      const dense = look.facial === "stubble" ? 0.30 : 0.92;
      ctx.fillStyle = rgba(hairInk, dense * 0.60);
      ctx.beginPath();
      ctx.moveTo(X(-0.072), row(L.noseDy - 0.004));
      ctx.quadraticCurveTo(X(-0.062), row(L.chinDy - 0.012), cx, row(L.chinDy - 0.024));
      ctx.quadraticCurveTo(X(0.062), row(L.chinDy - 0.012), X(0.072), row(L.noseDy - 0.004));
      ctx.lineTo(X(0.032), row(L.mouthDy - 0.004));
      ctx.lineTo(X(-0.032), row(L.mouthDy - 0.004));
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(cx - 6.8, row(L.noseDy) + 2.6, 13.6, 2.5);
      for (let i = 0; i < (look.facial === "stubble" ? 80 : 180); i++) {
        ctx.fillStyle = i % 2 ? rgba(hairInk, dense * 0.65) : `rgba(0,0,0,${dense * 0.34})`;
        ctx.fillRect(X((rand() - 0.5) * 0.132), row(L.mouthDy + 0.016) + rand() * (row(L.chinDy - 0.022) - row(L.mouthDy + 0.016)), 1.1, look.facial === "stubble" ? 1.1 : 2.2);
      }
      if (look.facial === "fullbeard") {
        ctx.fillStyle = rgba(hairInk, 0.96);
        ctx.fillRect(X(-0.078) - 2, row(L.browDy), 4.4, row(L.mouthDy) - row(L.browDy));
        ctx.fillRect(X(0.078) - 2, row(L.browDy), 4.4, row(L.mouthDy) - row(L.browDy));
        // Clean parted lips emerging from beard
        ctx.fillStyle = shade(look.skin, -0.34);
        ctx.fillRect(cx - 4.4, my + 0.4, 8.8, 1.8);
        ctx.fillStyle = "rgba(18,7,6,0.92)";
        ctx.fillRect(cx - 4.8, my - 0.5, 9.6, 1.2);
      }
    } else if (look.facial === "moustache") {
      ctx.fillStyle = rgba(hairInk, 0.92);
      ctx.fillRect(cx - 5.8, row(L.noseDy) + 2.6, 11.6, 2.6);
    }

    // Scalp hair (soft hairline shadow + clean open forehead above brows)
    const hc = look.hairColor;
    const style = look.hair;
    const hairlineDy = style === "swept" ? L.browDy + 0.062 : L.browDy + 0.048;
    if (style !== "shaved") {
      ctx.fillStyle = style === "buzz" ? rgba(hc, 0.74) : hc;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, row(L.chinDy + 0.01));
      ctx.lineTo(w * 0.8, row(L.eyeDy - 0.012));
      ctx.lineTo(w * 0.72, row(L.browDy + 0.022));
      ctx.quadraticCurveTo(cx + 16, row(hairlineDy - 0.008), cx, row(hairlineDy));
      ctx.quadraticCurveTo(cx - 16, row(hairlineDy - 0.008), w * 0.28, row(L.browDy + 0.022));
      ctx.lineTo(w * 0.2, row(L.eyeDy - 0.012));
      ctx.lineTo(0, row(L.chinDy + 0.01));
      ctx.closePath();
      ctx.fill();
      // Subtle hairline ambient shadow onto upper forehead
      ctx.strokeStyle = "rgba(14,8,6,0.34)";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(w * 0.28, row(L.browDy + 0.022));
      ctx.quadraticCurveTo(cx, row(hairlineDy - 0.006), w * 0.72, row(L.browDy + 0.022));
      ctx.stroke();

      if (style === "buzz") {
        for (let i = 0; i < 280; i++) {
          ctx.fillStyle = rand() < 0.5 ? rgba(hc, 0.52) : "rgba(0,0,0,0.22)";
          ctx.fillRect(rand() * w, rand() * row(hairlineDy), 1, 1);
        }
      }
      if (style === "undercut" || style === "mullet" || style === "mohawk_fade") {
        ctx.fillStyle = rgba(look.skin, 0.52);
        ctx.fillRect(w * 0.14, row(L.browDy + 0.05), w * 0.22, row(L.chinDy) - row(L.browDy + 0.05));
        ctx.fillRect(w * 0.64, row(L.browDy + 0.05), w * 0.22, row(L.chinDy) - row(L.browDy + 0.05));
      }
    } else {
      ctx.fillStyle = "rgba(255,240,228,0.10)";
      ctx.fillRect(0, 0, w, row(L.browDy + 0.06));
    }
  });
}

function paintHair(ctx, look, rand) {
  inRegion(ctx, "hair", (w, h) => {
    const hc = look.hairColor;
    ctx.fillStyle = hc;
    ctx.fillRect(0, 0, w, h);
    // Crisp matte graphic ink-strand texture (ZERO plastic bowling-ball specular sheen!)
    for (let i = 0; i < 210; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const len = 8 + rand() * 24;
      ctx.fillStyle = rand() < 0.42 ? rgba("#e6dfd4", 0.06 + rand() * 0.05) : "rgba(0,0,0,0.32)";
      ctx.fillRect(x, y, 1.2, len);
    }
    const roots = ctx.createLinearGradient(0, 0, 0, h * 0.25);
    roots.addColorStop(0, "rgba(0,0,0,0.32)");
    roots.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = roots;
    ctx.fillRect(0, 0, w, h * 0.25);
    const tips = ctx.createLinearGradient(0, h * 0.68, 0, h);
    tips.addColorStop(0, "rgba(0,0,0,0)");
    tips.addColorStop(1, "rgba(0,0,0,0.38)");
    ctx.fillStyle = tips;
    ctx.fillRect(0, h * 0.68, w, h * 0.32);
  });
}

function paintSkirt(ctx, look, rand) {
  inRegion(ctx, "skirt", (w, h) => {
    const c = look.bottomColor;
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, w, h);
    fabricShade(ctx, w, h, rand, { folds: 10, vertical: true, foldLen: 30 });
    if (look.bottom === "cargo_skirt" && look.camoVariant) {
      paintCamoPattern(ctx, 0, 0, w, h, look.camoVariant, rand);
      fabricShade(ctx, w, h, rand, { folds: 8, vertical: true, foldLen: 26 });
    }
    if (look.bottom === "dress") {
      glossStreaks(ctx, w, h, [0.3, 0.52, 0.72], 0.24);
    } else if (look.bottom === "cargo_skirt") {
      // Utility skirt pockets, chrome belt ring & heavy hem stitch
      for (const px of [w * 0.14, w * 0.68]) {
        ctx.fillStyle = shade(c, 0.08);
        ctx.fillRect(px, h * 0.28, 12, 18);
        ctx.strokeStyle = "rgba(0,0,0,0.5)";
        ctx.strokeRect(px, h * 0.28, 12, 18);
        ctx.fillStyle = shade(c, -0.25);
        ctx.fillRect(px - 1, h * 0.26, 14, 5);
      }
      ctx.fillStyle = "#aeb4ba";
      ctx.fillRect(w * 0.5 - 3, 2, 6, 4);
      stitchLine(ctx, 0, h - 5, w, h - 5, "rgba(220,216,208,0.35)");
    } else if (look.bottom === "pleated_skirt") {
      // Crisp alternating box/knife pleats
      for (let x = 0; x < w; x += 6) {
        ctx.fillStyle = "rgba(0,0,0,0.34)";
        ctx.fillRect(x, 4, 2, h);
        ctx.fillStyle = "rgba(255,255,255,0.08)";
        ctx.fillRect(x + 2, 4, 2, h);
      }
    } else if (look.bottom === "mini_skirt" && look.vinylSkirt) {
      // glossy vinyl MGS2 highlight
      glossStreaks(ctx, w, h, [0.35, 0.5, 0.66, 0.15, 0.85], 0.4);
    } else {
      for (let x = 0; x < w; x += 4) {
        ctx.fillStyle = "rgba(0,0,0,0.22)";
        ctx.fillRect(x, 4, 1, h);
        ctx.fillStyle = "rgba(255,255,255,0.05)";
        ctx.fillRect(x + 1, 4, 1, h);
      }
    }
    ctx.fillStyle = shade(c, -0.35);
    ctx.fillRect(0, 0, w, 4);
    ctx.fillStyle = "rgba(0,0,0,0.32)";
    ctx.fillRect(0, h - 2, w, 2);
  });
}

function paintAccessories(ctx, look, rand) {
  inRegion(ctx, "glasses", (w, h) => {
    ctx.fillStyle = "#0b0c0e";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "rgba(170,190,205,0.35)";
    ctx.fillRect(w * 0.3, h * 0.25, w * 0.08, 2);
    ctx.fillRect(w * 0.58, h * 0.25, w * 0.08, 2);
    ctx.fillStyle = "#2c2e32";
    ctx.fillRect(0, 0, w, 1.5);
  });
  inRegion(ctx, "hat", (w, h) => {
    const c = look.hatColor || "#26272b";
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, w, h);
    fabricShade(ctx, w, h, rand, { folds: 4 });
    if (look.hat === "beanie") {
      ctx.fillStyle = "rgba(0,0,0,0.25)";
      for (let x = 0; x < w; x += 2) ctx.fillRect(x, 0, 1, h);
    } else {
      ctx.strokeStyle = "rgba(0,0,0,0.35)";
      for (let y = 4; y < h; y += 5) stitchLine(ctx, 0, y, w, y);
    }
  });
  inRegion(ctx, "chain", (w, h) => {
    // High-contrast brushed sterling silver / chrome link texture for 3D chain necklaces & pant chains!
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.0, "#eef3f8");
    g.addColorStop(0.32, "#bfc9d2");
    g.addColorStop(0.55, "#ffffff");
    g.addColorStop(0.80, "#7c8792");
    g.addColorStop(1.0, "#cfd8e0");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Crisp dark link grooves so Cuban / ball / curb chains read unmistakably metallic
    for (let x = 0; x < w; x += 3) {
      ctx.fillStyle = "rgba(18,22,28,0.62)";
      ctx.fillRect(x, 0, 1.1, h);
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.fillRect(x + 1.1, 0, 0.9, h);
    }
    for (let y = 0; y < h; y += 5) {
      ctx.fillStyle = "rgba(18,22,28,0.34)";
      ctx.fillRect(0, y, w, 1);
    }
  });
  inRegion(ctx, "hardware", (w, h) => {
    // Matte dark tactical straps, pure black bomber knit collar, dark headphone hinges
    ctx.fillStyle = look.isDJ ? "#090a0c" : "#15171b";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = look.isDJ ? "rgba(42,46,52,0.22)" : "rgba(180,188,196,0.10)";
    for (let x = 0; x < w; x += 2) ctx.fillRect(x, 0, 1, h);
  });
  inRegion(ctx, "pouch", (w, h) => {
    // Tactical nylon chest rig / pocket / headphone accent trim
    ctx.fillStyle = "#1d2026";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#9aa4ae";
    ctx.fillRect(0, h * 0.4, w, 2);
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    ctx.fillRect(0, 0, w, 3);
  });
}

function grainPass(ctx, rand, pxSize = ATLAS_SIZE) {
  const img = ctx.getImageData(0, 0, pxSize, pxSize);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    // Silent Hill 2 gritty photographic film-grain patina baked right onto skin & fabric
    const fine = (rand() - 0.5) * 19;
    const speck = rand() < 0.04 ? (rand() < 0.5 ? -14 : 9) : 0;
    const n = fine + speck;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * Paint one character specular map (Silent Hill 2 matte fabric/skin, muted worn leather/nylon).
 */
export function paintCharacterSpecMap(look) {
  const S = 128;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const ctx = c.getContext("2d");
  // Matte fabric baseline (zero plastic gloss!)
  ctx.fillStyle = "#0e0e0e";
  ctx.fillRect(0, 0, S, S);

  const fillReg = (name, val) => {
    const [x, y, w, h] = REGIONS[name];
    ctx.fillStyle = val;
    ctx.fillRect(x / 2, y / 2, w / 2, h / 2);
  };

  const glossyTop = ["leather", "cropped_jacket", "slip_dress", "bodysuit", "corset", "tube_top"].includes(look.top);
  const glossyBot = ["latex_pants", "leggings", "hot_shorts", "dress"].includes(look.bottom) || (look.bottom === "mini_skirt" && look.vinylSkirt);

  // DJ standard black bomber is soft matte/low-satin black nylon (NEVER bright gray shine!)
  fillReg("torso", look.isDJ && look.top === "bomber" ? "#262626" : glossyTop ? "#525252" : look.top === "shirtless" ? "#1c1c1c" : "#0c0c0c");
  fillReg("head", "#0e0e0e");
  fillReg("arm", look.isDJ && look.top === "bomber" ? "#242424" : glossyTop ? "#4a4a4a" : "#121212");
  fillReg("hand", look.gloves ? "#3a3a3a" : "#101010");
  fillReg("leg", glossyBot ? "#5c5c5c" : look.legwear === "tights" ? "#222222" : "#0d0d0d");
  fillReg("shoe", look.shoes === "platform" ? "#565656" : look.shoes === "combat" ? "#424242" : "#1a1a1a");
  fillReg("hair", "#1e1e1e");
  fillReg("skirt", glossyBot ? "#585858" : "#0e0e0e");
  fillReg("glasses", "#a8a8a8");
  fillReg("hat", "#0a0a0a");
  fillReg("chain", "#c8c8c8");
  fillReg("hardware", look.isDJ ? "#141414" : "#262626");
  fillReg("pouch", "#363636");

  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function paintCharacterAtlas(look, L) {
  const SCALE = 2;
  const pxSize = ATLAS_SIZE * SCALE; // 512x512 crisp bilinear atlas (head region = 256x256!)
  const canvas = document.createElement("canvas");
  canvas.width = pxSize;
  canvas.height = pxSize;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.scale(SCALE, SCALE);
  const rand = makeRand(look.id);
  ctx.fillStyle = look.skin;
  ctx.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);

  paintTorso(ctx, look, L, rand);
  paintHead(ctx, look, L, rand);
  paintArm(ctx, look, L, rand);
  paintLeg(ctx, look, L, rand);
  paintShoe(ctx, look, rand);
  paintHair(ctx, look, rand);
  paintSkirt(ctx, look, rand);
  paintAccessories(ctx, look, rand);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  grainPass(ctx, rand, pxSize);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}
