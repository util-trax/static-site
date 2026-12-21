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

const SKIN_TONES = ["#f4d8c4", "#eac6aa", "#dba988", "#ca9674", "#b58262", "#9b6c50", "#82563e", "#6d4834"];
const HAIR_COLORS = [
  ["#15120f", 5], ["#2a1c14", 5], ["#47301f", 4], ["#6b3f24", 2], ["#b99a67", 2.2],
  ["#d9d1c1", 1.4], ["#8b867c", 0.6], ["#7c2c18", 0.9], ["#a85a74", 0.5], ["#283655", 0.4],
];
const EYE_COLORS = ["#2a1a10", "#3a2818", "#4a5a3a", "#3a4a5a", "#1a1410", "#4a3a22"];
const DARKS = ["#15161a", "#1c1d22", "#23252b", "#18191e", "#202026"];
const MIDS = ["#3a3e46", "#4b4f58", "#5b5f68", "#2d3340", "#474a52"];
const LIGHTS = ["#e6e0d6", "#d8d1c6", "#f0ebe2", "#c8c2b8"];
const COLORS = ["#1e2838", "#4d1824", "#1b3a32", "#782028", "#a8afb8", "#2a3548", "#c8381a", "#3d2638", "#5a1e28", "#3e5566"];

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

export const JACKET_TOPS = new Set(["bomber", "hoodie", "windbreaker", "leather", "security", "cropped_jacket"]);
export const SKIRT_BOTTOMS = new Set(["mini_skirt", "midi_skirt", "dress", "pleated_skirt", "cargo_skirt"]);

function makeLook(seed, gender) {
  const rand = mulberry32(seed * 9973 + 17);
  const { pick, chance, weighted, garment } = makePicker(rand);
  const f = gender === "f";

  const look = {
    id: `${gender}${seed}`,
    gender,
    build: f ? weighted([["slim", 4.2], ["avg", 2.8], ["curvy", 3.0]]) : weighted([["slim", 2.6], ["avg", 4.2], ["broad", 3.2]]),
    bust: f ? 0.018 + rand() * 0.022 : 0,
    skin: pick(SKIN_TONES),
    eye: pick(EYE_COLORS),
    hairColor: weighted(HAIR_COLORS),
    hair: f
      ? weighted([
          ["long", 4.2],
          ["wolf_cut", 2.8],
          ["bob", 2.6],
          ["high_pony", 3.0],
          ["ponytail", 2.0],
          ["space_buns", 1.8],
          ["braids", 2.0],
          ["bun", 1.8],
          ["pixie", 1.1],
          ["curly", 1.8],
          ["buzz", 0.12],
        ])
      : weighted([["short", 4.2], ["undercut", 3.4], ["curly", 1.8], ["long", 1.5], ["buzz", 1.1], ["shaved", 0.15]]),
    top: f
      ? weighted([
          ["crop_top", 2.6],
          ["halter", 2.4],
          ["tube_top", 1.8],
          ["mesh_top", 2.5],
          ["cutout_top", 2.0],
          ["cropped_jacket", 2.2],
          ["sports_bra", 1.6],
          ["bodysuit", 2.0],
          ["corset", 1.8],
          ["slip_dress", 1.8],
          ["tank", 1.3],
          ["oversized_tee", 1.4],
          ["tee", 1.1],
          ["bomber", 1.0],
          ["leather", 1.1],
        ])
      : weighted([["tee", 3.6], ["tank", 2], ["mesh_tank", 1.6], ["shirtless", 1.1], ["bomber", 1.6], ["hoodie", 1.5], ["shirt", 1.4], ["windbreaker", 1.1], ["leather", 1.0]]),
    topColor: garment(),
    topAccent: pick(COLORS),
    bottomColor: rand() < 0.66 ? pick(DARKS) : garment(),
    shoeColor: "#1a1b1d",
    legwear: "bare",
    print: weighted([["none", 4], ["util", 2], ["block", 2], ["stripe", 1]]),
    harness: false,
    chain: chance(f ? 0.34 : 0.22),
    choker: f && chance(0.42),
    bag: f ? chance(0.28) : chance(0.12),
    armWarmers: f && chance(0.24),
    earrings: f && chance(0.45),
    tattoo: chance(0.22) ? pick(["l", "r"]) : null,
    gloves: chance(0.08),
    glasses: chance(0.06),
    hat: null,
    facial: "none",
    makeup: null,
    vinylSkirt: f && chance(0.42),
  };

  // Bottoms
  if (look.top === "slip_dress") {
    look.bottom = "dress";
    look.bottomColor = look.topColor;
  } else if (f) {
    look.bottom = weighted([
      ["pleated_skirt", 2.6],
      ["mini_skirt", 2.4],
      ["cargo_skirt", 1.8],
      ["hot_shorts", 1.8],
      ["parachute", 2.2],
      ["cargo", 2.0],
      ["wide_trousers", 1.8],
      ["leggings", 1.4],
      ["bike_shorts", 1.0],
      ["latex_pants", 1.6],
      ["midi_skirt", 1.2],
      ["jeans", 1.0],
    ]);
  } else {
    look.bottom = weighted([["cargo", 3.8], ["jeans", 2.4], ["wide_trousers", 1.6], ["parachute", 1.4], ["track_pants", 1.5], ["shorts", 1.1], ["latex_pants", 0.7]]);
  }
  if (look.bottom === "cargo" && rand() < 0.5) look.bottomColor = pick(["#4a5036", "#5e5a48", "#7a7156", "#2c2d31", "#3d4148"]);
  if (look.bottom === "cargo_skirt" && rand() < 0.55) look.bottomColor = pick(["#4a5036", "#2c2d31", "#5e5a48", "#3d4148", "#6e2e36"]);
  if (look.bottom === "parachute" && rand() < 0.65) look.bottomColor = pick(["#2a2d33", "#4b5046", "#6c6e72", "#9a9ea2", "#3a404c"]);
  if (look.bottom === "jeans") look.bottomColor = pick(["#3f5068", "#2e3a4e", "#5a6a80", "#26272b"]);

  if (SKIRT_BOTTOMS.has(look.bottom) || look.bottom === "bike_shorts" || look.bottom === "shorts" || look.bottom === "hot_shorts") {
    look.legwear = f ? weighted([["fishnet", 3.4], ["tights", 2.4], ["bare", 1.8]]) : "bare";
  }

  // Shoes
  look.shoes = f
    ? weighted([["platform", 3.8], ["combat", 2.8], ["sneaker_white", 1.8], ["sneaker_black", 1.2]])
    : weighted([["combat", 3.2], ["sneaker_white", 2.4], ["sneaker_black", 2.4]]);
  if (look.shoes === "sneaker_white") look.shoeColor = "#d8d4cc";

  // Harness looks (Berlin classic)
  if (["tank", "mesh_top", "mesh_tank", "shirtless", "bodysuit", "sports_bra", "halter", "tube_top", "cutout_top"].includes(look.top)) {
    look.harness = look.top === "shirtless" ? true : chance(f ? 0.36 : 0.32);
  }
  if (!["tank", "mesh_tank", "crop_top", "sports_bra", "halter", "tube_top", "corset", "slip_dress"].includes(look.top)) {
    look.armWarmers = false;
  }

  // Head accessories
  if (chance(0.11) && !["bun", "space_buns", "high_pony", "braids"].includes(look.hair)) {
    look.hat = weighted([["bucket", 5], ["cap", 3], ["beanie", 2]]);
    look.hatColor = rand() < 0.6 ? pick(DARKS) : garment();
  }

  if (f) {
    look.makeup = {
      liner: chance(0.92),
      wing: chance(0.72),
      smoky: chance(0.45),
      lips: weighted([["nude", 4.5], ["dark", 3.2], ["red", 3.0]]),
    };
  } else {
    look.facial = weighted([["none", 4.5], ["stubble", 4.0], ["beard", 1.5], ["moustache", 0.15]]);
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
      skin: "#b8957a",
      eye: "#2a1a10",
      hairColor: "#281c14",
      hair: "swept",
      top: "bomber",
      topColor: "#111216", // True jet-black MA-1 bomber jacket
      topAccent: "#ff451f",
      bottom: "cargo",
      bottomColor: "#141519",
      shoes: "combat",
      shoeColor: "#111214",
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
  // ~68.6% female crowd mix with varied club silhouettes & outfits
  for (let i = 0; i < 48; i++) looks.push(makeLook(101 + i, "f"));
  for (let i = 0; i < 22; i++) looks.push(makeLook(501 + i, "m"));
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

/** Soft baked fabric: top-lit gradient, back-center AO, cloth folds & seams. */
function fabricShade(ctx, w, h, rand, opts = {}) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "rgba(255,250,240,0.10)");
  g.addColorStop(0.45, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,0.26)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const s = ctx.createLinearGradient(0, 0, w, 0);
  s.addColorStop(0, "rgba(0,0,0,0.24)");
  s.addColorStop(0.2, "rgba(0,0,0,0.06)");
  s.addColorStop(0.5, "rgba(255,255,255,0.05)");
  s.addColorStop(0.8, "rgba(0,0,0,0.06)");
  s.addColorStop(1, "rgba(0,0,0,0.24)");
  ctx.fillStyle = s;
  ctx.fillRect(0, 0, w, h);

  const folds = opts.folds ?? 10;
  ctx.lineCap = "round";
  for (let i = 0; i < folds; i++) {
    const x = rand() * w;
    const y = (opts.foldTop ?? 0) + rand() * ((opts.foldBottom ?? h) - (opts.foldTop ?? 0));
    const len = 6 + rand() * (opts.foldLen ?? 16);
    const tilt = (rand() - 0.5) * (opts.vertical ? 0.4 : 5);
    const vert = !!opts.vertical;
    ctx.strokeStyle = "rgba(0,0,0,0.22)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    if (vert) {
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + tilt * 4, y + len * 0.5, x + tilt * 2, y + len);
    } else {
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + len * 0.5, y + tilt, x + len, y + tilt * 0.4);
    }
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,248,236,0.09)";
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

/** Glossy vinyl / latex / leather vertical specular streaks (MGS2 sneaking-suit sheen). */
function glossStreaks(ctx, w, h, positions, strength = 0.35) {
  for (const p of positions) {
    const x = p * w;
    const g = ctx.createLinearGradient(x - 4, 0, x + 4, 0);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.5, `rgba(235,240,248,${strength})`);
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - 4, 0, 8, h);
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
      // pecs & abs
      ctx.fillStyle = "rgba(40,20,14,0.22)";
      ctx.fillRect(cx - 16, row(L.bustY) + 4, 13, 1.5);
      ctx.fillRect(cx + 3, row(L.bustY) + 4, 13, 1.5);
      for (let i = 0; i < 3; i++) {
        ctx.fillRect(cx - 7, row(L.underbustY) + 4 + i * 5, 5, 1);
        ctx.fillRect(cx + 2, row(L.underbustY) + 4 + i * 5, 5, 1);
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
      ctx.strokeStyle = "rgba(215,220,224,0.88)";
      ctx.lineWidth = 1.1;
      ctx.setLineDash([1.2, 1]);
      ctx.beginPath();
      ctx.moveTo(cx - 13, 1);
      ctx.quadraticCurveTo(cx, 19, cx + 13, 1);
      ctx.stroke();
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
  ctx.fillStyle = c;
  ctx.fillRect(0, row(yTop), w, h - row(yTop));
  fabricShade(ctx, w, h, rand, { folds: 5, foldTop: row(yTop), foldLen: 10 });
  if (look.bottom === "latex_pants" || look.bottom === "leggings") {
    glossStreaks(ctx, w, h, [0.38, 0.62, 0.12, 0.88], look.bottom === "latex_pants" ? 0.4 : 0.16);
  }
  if (["cargo", "jeans", "wide_trousers", "parachute", "shorts", "hot_shorts", "track_pants", "cargo_skirt", "pleated_skirt", "mini_skirt"].includes(look.bottom)) {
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
  const armHoles = (strapHalf = 4) => {
    // Bare shoulders at the sides above armpit (u ~0.25 / 0.75) leaving straps
    const yA = row(L.armpitY + 0.01);
    for (const sx of [w * 0.25, w * 0.75]) {
      skinWindow(sx - 13, 0, sx + 13, yA);
    }
    ctx.fillStyle = c;
    for (const sx of [w * 0.17, w * 0.33, w * 0.67, w * 0.83]) {
      ctx.fillRect(sx - strapHalf / 2, 0, strapHalf, yA);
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
    case "mesh_tank": {
      const hem = L.beltY - 0.04;
      if (top === "mesh_tank") {
        netPattern(ctx, 0, 0, w, row(hem), 3, rgba(c, 0.9), 1);
      } else {
        band(L.torsoTop, hem);
        fabricShade(ctx, w, row(hem), rand, { folds: 8 });
        // rib knit
        ctx.fillStyle = "rgba(0,0,0,0.08)";
        for (let x = 0; x < w; x += 2) ctx.fillRect(x, 0, 1, row(hem));
      }
      armHoles(5);
      neckScoop(0.06, 13);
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
      if (rand() < 0.5) armHoles(5);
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

  // Front prints for tees / hoodies / crop tops
  if (["tee", "oversized_tee", "hoodie", "crop_top", "tank"].includes(top) && look.print !== "none") {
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
    // High-contrast ribbed hem & knit collar (unmistakable MA-1 bomber cue!)
    const hemH = look.isDJ ? 8 : 6;
    ctx.fillStyle = shade(c, look.isDJ ? -0.45 : -0.25);
    ctx.fillRect(0, row(hem) - hemH, w, hemH);
    ctx.fillStyle = look.isDJ ? "rgba(220,230,245,0.16)" : "rgba(0,0,0,0.25)";
    for (let x = 0; x < w; x += 2) ctx.fillRect(x, row(hem) - hemH, 1, hemH);
    ctx.fillStyle = shade(c, -0.32);
    ctx.fillRect(0, 0, w, 5);
    if (top === "bomber") {
      // Back shoulder yoke seam, puff satin highlights & rear waist ruching (visible from sniper scaffold!)
      const yokeY = row(L.armpitY + 0.02);
      ctx.fillStyle = "rgba(210,224,240,0.18)";
      ctx.fillRect(0, yokeY, w * 0.28, 1.5);
      ctx.fillRect(w * 0.72, yokeY, w * 0.28, 1.5);
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillRect(0, yokeY + 1.5, w * 0.28, 1.5);
      ctx.fillRect(w * 0.72, yokeY + 1.5, w * 0.28, 1.5);
      // Satin sheen sweeping across wide back shoulder blades
      const bSheen = ctx.createLinearGradient(0, 0, w, 0);
      bSheen.addColorStop(0.0, "rgba(210,222,238,0.03)");
      bSheen.addColorStop(0.11, "rgba(210,222,238,0.22)");
      bSheen.addColorStop(0.24, "rgba(210,222,238,0.04)");
      bSheen.addColorStop(0.76, "rgba(210,222,238,0.04)");
      bSheen.addColorStop(0.89, "rgba(210,222,238,0.22)");
      bSheen.addColorStop(1.0, "rgba(210,222,238,0.03)");
      ctx.fillStyle = bSheen;
      ctx.fillRect(0, 6, w, row(hem) - hemH - 8);
      // Gathered rear vertical seam & ruching above ribbed hem
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      ctx.fillRect(0, 5, 1.2, row(hem) - hemH - 5);
      ctx.fillRect(w - 1.2, 5, 1.2, row(hem) - hemH - 5);
      for (const rx of [6, 12, 18, w - 6, w - 12, w - 18]) {
        ctx.fillStyle = "rgba(0,0,0,0.55)";
        ctx.fillRect(rx, row(hem) - hemH - 12, 1.6, 12);
        ctx.fillStyle = "rgba(220,232,248,0.14)";
        ctx.fillRect(rx + 1.6, row(hem) - hemH - 12, 1, 10);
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
  // bomber / windbreaker zipper
  ctx.fillStyle = "#111316";
  ctx.fillRect(cx - 1, 0, 2, row(hem));
  ctx.fillStyle = "#8a9096";
  for (let y = 2; y < row(hem); y += 3) ctx.fillRect(cx - 1, y, 2, 1);
  if (look.isDJ) {
    // DJ bomber: orange lining flash at collar
    ctx.fillStyle = look.topAccent;
    ctx.fillRect(cx - 6, 0, 3, 5);
    ctx.fillRect(cx + 3, 0, 3, 5);
  }
  // welt pockets
  ctx.fillStyle = "rgba(0,0,0,0.45)";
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
          // MA-1 puffed nylon sheen + sleeve utility pocket + iconic orange ribbon tag on DJ!
          if (look.isDJ) {
            glossStreaks(ctx, w, ey, [0.22, 0.55, 0.80], 0.24);
          }
          ctx.fillStyle = shade(c, -0.18);
          ctx.fillRect(w * 0.16, row(L.shoulderY - 0.07), 12, 10);
          ctx.fillStyle = look.isDJ ? look.topAccent : "#8a9096";
          ctx.fillRect(w * 0.16, row(L.shoulderY - 0.07), 12, 2);
          if (look.isDJ) {
            // Iconic orange MA-1 pull ribbon hanging down outer sleeve (visible from behind!)
            ctx.fillStyle = look.topAccent;
            ctx.fillRect(w * 0.18, row(L.shoulderY - 0.08), 3, 14);
          }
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
      ctx.fillStyle = "#151618";
      ctx.fillRect(0, 0, w, h);
      fabricShade(ctx, w, h, rand, { folds: 3 });
      return;
    }
    skinBase(ctx, w, h, look.skin);
    ctx.fillStyle = "rgba(40,20,14,0.28)";
    ctx.fillRect(0, h * 0.55, w, 1);
    ctx.fillStyle = "rgba(40,20,14,0.2)";
    for (let x = w * 0.35; x < w * 0.68; x += 4) ctx.fillRect(x, h * 0.62, 1, h * 0.38);
    ctx.fillStyle = "rgba(255,240,228,0.25)";
    ctx.fillRect(w * 0.35, h * 0.88, w * 0.3, 2);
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
    if (["cargo", "jeans", "wide_trousers", "parachute", "track_pants", "leggings", "latex_pants"].includes(b)) pantsEnd = L.legBot;
    if (b === "bike_shorts") pantsEnd = L.kneeY + 0.14;
    if (b === "shorts") pantsEnd = L.kneeY + 0.04;
    if (b === "hot_shorts") pantsEnd = L.kneeY + 0.24;
    if (b === "bodysuit") pantsEnd = null;
    if (pantsEnd !== null) {
      const ey = row(pantsEnd);
      ctx.fillStyle = c;
      ctx.fillRect(0, 0, w, ey);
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
      if (b === "cargo") {
        // outer-side bellows pocket (u = 0.25 is the outer side for both legs)
        const py = row(L.kneeY + 0.2);
        ctx.fillStyle = shade(c, 0.06);
        ctx.fillRect(w * 0.25 - 7, py, 14, 15);
        ctx.strokeStyle = "rgba(0,0,0,0.45)";
        ctx.lineWidth = 1;
        ctx.strokeRect(w * 0.25 - 7, py, 14, 15);
        ctx.fillStyle = shade(c, -0.2);
        ctx.fillRect(w * 0.25 - 7.5, py - 2, 15, 4);
        stitchLine(ctx, w * 0.25, 0, w * 0.25, py - 2);
        // knee panel
        ctx.strokeStyle = "rgba(0,0,0,0.25)";
        ctx.strokeRect(w * 0.38, row(L.kneeY + 0.06), w * 0.24, 14);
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

    // Footwear shafts (combat boots to mid-calf, platform boots to the knee)
    if (look.shoes === "combat" || look.shoes === "platform") {
      const top = look.shoes === "platform" ? L.kneeY - 0.03 : L.ankleY + 0.17;
      const tucked = pantsEnd === L.legBot && !["wide_trousers", "parachute"].includes(b);
      if (!tucked || b === "cargo" || look.shoes === "platform") {
        const ty = row(top);
        if (b !== "wide_trousers" && b !== "parachute") {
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
    const sole = look.shoes === "platform" ? 0.24 : look.shoes === "combat" ? 0.17 : 0.14;
    // sole around the bottom (u near 0/1)
    ctx.fillStyle = white ? "#ece8e0" : look.shoes === "sneaker_black" ? "#e0dcd4" : "#0f1011";
    ctx.fillRect(0, 0, w * sole, h);
    ctx.fillRect(w * (1 - sole), 0, w * sole, h);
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
    const pxPerM = (w / (Math.PI * 2)) / L.headRxEye; // horizontal surface scale near the face
    const X = (m) => cx + m * pxPerM;

    ctx.fillStyle = look.skin;
    ctx.fillRect(0, 0, w, h);
    // Clean, even MGS2 face modelling (NO muddy panda-mask smudges on front face plane!)
    const side = ctx.createLinearGradient(0, 0, w, 0);
    side.addColorStop(0, "rgba(24,14,10,0.34)");
    side.addColorStop(0.24, "rgba(24,14,10,0.10)");
    side.addColorStop(0.42, "rgba(255,246,236,0.10)");
    side.addColorStop(0.58, "rgba(255,246,236,0.10)");
    side.addColorStop(0.76, "rgba(24,14,10,0.10)");
    side.addColorStop(1, "rgba(24,14,10,0.34)");
    ctx.fillStyle = side;
    ctx.fillRect(0, 0, w, h);
    // Subtle under-jaw / neck shadow only below chin
    const jaw = ctx.createLinearGradient(0, row(L.chinDy), 0, row(L.chinDy - 0.04));
    jaw.addColorStop(0, "rgba(24,12,8,0.42)");
    jaw.addColorStop(1, "rgba(24,12,8,0.08)");
    ctx.fillStyle = jaw;
    ctx.fillRect(0, row(L.chinDy), w, row(L.chinDy - 0.04) - row(L.chinDy));
    // Soft luminous cheek blush & cheekbone highlight on women
    if (f) {
      ctx.fillStyle = "rgba(210,96,90,0.14)";
      ctx.beginPath();
      ctx.ellipse(X(-0.044), row(L.noseDy + 0.009), 5.8, 3.2, 0, 0, Math.PI * 2);
      ctx.ellipse(X(0.044), row(L.noseDy + 0.009), 5.8, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,248,240,0.20)";
      ctx.beginPath();
      ctx.ellipse(X(-0.044), row(L.noseDy + 0.017), 3.6, 1.4, -0.2, 0, Math.PI * 2);
      ctx.ellipse(X(0.044), row(L.noseDy + 0.017), 3.6, 1.4, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Clean, sharp MGS2 eyes (bright clear whites, crisp dark iris, thin lash line — zero dark smudge!)
    const eyeY = row(L.eyeDy);
    const ex = 0.036;
    if (look.makeup?.smoky) {
      ctx.fillStyle = "rgba(28,16,20,0.28)";
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(X(s * ex), eyeY - 1.4, 7.2, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (const s of [-1, 1]) {
      const exx = X(s * ex);
      // Clean bright almond sclera
      ctx.fillStyle = "#f6f2ea";
      ctx.beginPath();
      ctx.ellipse(exx, eyeY, 6.0, 2.9, 0, 0, Math.PI * 2);
      ctx.fill();
      // Distinct dark iris + pupil + glint
      ctx.fillStyle = shade(look.eye, -0.25);
      ctx.beginPath();
      ctx.arc(exx + s * -0.3, eyeY, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#080606";
      ctx.beginPath();
      ctx.arc(exx + s * -0.3, eyeY, 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(exx + 0.5, eyeY - 1.2, 1.3, 1.3);
      // Crisp upper lash line (clean MGS2 ink contour)
      ctx.strokeStyle = "#100c0b";
      ctx.lineWidth = look.makeup?.liner ? 2.0 : 1.5;
      ctx.beginPath();
      ctx.moveTo(exx - 6.3, eyeY + 0.3);
      ctx.quadraticCurveTo(exx, eyeY - 3.6, exx + 6.3, eyeY + 0.3);
      if (look.makeup?.wing) {
        const outer = exx + s * 6.2;
        ctx.moveTo(outer, eyeY + 0.3);
        ctx.lineTo(outer + s * 3.0, eyeY - 1.8);
      }
      ctx.stroke();
    }

    // Clean natural eyebrows clearly above the eyes
    ctx.strokeStyle = shade(look.hairColor, look.hairColor === "#d9d1c1" ? -0.45 : -0.22);
    ctx.lineWidth = f ? 1.8 : 2.5;
    ctx.lineCap = "round";
    for (const s of [-1, 1]) {
      const bx = X(s * ex);
      const by = row(L.browDy) - 1.5;
      ctx.beginPath();
      ctx.moveTo(bx - s * 5.8, by + 1.0);
      ctx.quadraticCurveTo(bx + s * 0.4, by - (f ? 2.8 : 1.6), bx + s * 6.4, by + (f ? 0.6 : 0.2));
      ctx.stroke();
    }

    // Subtle clean nose bridge highlight + two crisp small nostril marks (NO big triangle blob!)
    const ny = row(L.noseDy);
    ctx.fillStyle = "rgba(255,248,240,0.22)";
    ctx.fillRect(cx - 1.2, row(L.browDy) + 2, 2.4, ny - row(L.browDy) - 2);
    ctx.fillStyle = "rgba(38,18,14,0.22)";
    ctx.fillRect(cx + 1.4, row(L.eyeDy) + 2, 1.4, ny - row(L.eyeDy) - 2);
    ctx.fillStyle = "rgba(30,14,10,0.68)";
    ctx.fillRect(cx - 3.6, ny + 0.5, 2.0, 1.5);
    ctx.fillRect(cx + 1.6, ny + 0.5, 2.0, 1.5);

    // Clean natural mouth & lips
    const my = row(L.mouthDy);
    const lipCol = !f ? shade(look.skin, -0.26) : look.makeup.lips === "dark" ? "#4e1d24" : look.makeup.lips === "red" ? "#a62a2f" : "#ae6c64";
    ctx.fillStyle = lipCol;
    ctx.beginPath();
    ctx.ellipse(cx, my - 0.6, f ? 5.8 : 6.0, f ? 1.8 : 1.3, 0, Math.PI, 0);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, my + 0.5, f ? 5.5 : 5.6, f ? 2.2 : 1.5, 0, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = "rgba(24,8,8,0.78)";
    ctx.fillRect(cx - (f ? 5.6 : 5.8), my - 0.4, f ? 11.2 : 11.6, 1.1);
    if (f) {
      ctx.fillStyle = "rgba(255,246,242,0.24)";
      ctx.fillRect(cx - 2.0, my + 1.2, 4.0, 0.9);
    }

    // Ears
    for (const u of [0.25, 0.75]) {
      ctx.fillStyle = "rgba(40,18,12,0.32)";
      ctx.beginPath();
      ctx.ellipse(u * w, row(L.eyeDy - 0.01), 2.6, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,230,214,0.12)";
      ctx.fillRect(u * w - 0.5, row(L.eyeDy + 0.01), 1, 6);
      if (look.earrings) {
        ctx.strokeStyle = "#cfd4da";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(u * w, row(L.mouthDy + 0.008), 2.6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Facial hair
    const hairInk = look.hairColor;
    if (look.facial === "stubble" || look.facial === "beard" || look.facial === "fullbeard") {
      const dense = look.facial === "stubble" ? 0.26 : 0.90;
      ctx.fillStyle = rgba(hairInk, dense * 0.55);
      ctx.beginPath();
      ctx.moveTo(X(-0.07), row(L.noseDy - 0.005));
      ctx.quadraticCurveTo(X(-0.06), row(L.chinDy - 0.01), cx, row(L.chinDy - 0.022));
      ctx.quadraticCurveTo(X(0.06), row(L.chinDy - 0.01), X(0.07), row(L.noseDy - 0.005));
      ctx.lineTo(X(0.03), row(L.mouthDy - 0.004));
      ctx.lineTo(X(-0.03), row(L.mouthDy - 0.004));
      ctx.closePath();
      ctx.fill();
      // moustache band
      ctx.fillRect(cx - 6, row(L.noseDy) + 2.5, 12, 2.2);
      for (let i = 0; i < (look.facial === "stubble" ? 60 : 140); i++) {
        ctx.fillStyle = i % 2 ? rgba(hairInk, dense * 0.6) : `rgba(0,0,0,${dense * 0.3})`;
        ctx.fillRect(X((rand() - 0.5) * 0.13), row(L.mouthDy + 0.015) + rand() * (row(L.chinDy - 0.02) - row(L.mouthDy + 0.015)), 1, look.facial === "stubble" ? 1 : 2);
      }
      if (look.facial === "fullbeard") {
        // sideburns joining the hair
        ctx.fillStyle = rgba(hairInk, 0.95);
        ctx.fillRect(X(-0.078) - 2, row(L.browDy), 4, row(L.mouthDy) - row(L.browDy));
        ctx.fillRect(X(0.078) - 2, row(L.browDy), 4, row(L.mouthDy) - row(L.browDy));
        // re-open lips
        ctx.fillStyle = "rgba(60,30,26,0.9)";
        ctx.fillRect(cx - 3, my - 0.5, 6, 1);
      }
    } else if (look.facial === "moustache") {
      ctx.fillStyle = rgba(hairInk, 0.9);
      ctx.fillRect(cx - 5, row(L.noseDy) + 2.5, 10, 2.4);
    }

    // Scalp hair (painted under the shell + the full look for buzz/shaved)
    const hc = look.hairColor;
    const style = look.hair;
    const hairlineDy = style === "swept" ? L.browDy + 0.06 : L.browDy + 0.045;
    if (style !== "shaved") {
      ctx.fillStyle = style === "buzz" ? rgba(hc, 0.72) : hc;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      // back: down to the nape
      ctx.lineTo(w, row(L.chinDy + 0.01));
      ctx.lineTo(w * 0.8, row(L.eyeDy - 0.012));
      ctx.lineTo(w * 0.72, row(L.browDy + 0.02)); // above right ear
      ctx.quadraticCurveTo(cx + 16, row(hairlineDy - 0.01), cx, row(hairlineDy));
      ctx.quadraticCurveTo(cx - 16, row(hairlineDy - 0.01), w * 0.28, row(L.browDy + 0.02));
      ctx.lineTo(w * 0.2, row(L.eyeDy - 0.012));
      ctx.lineTo(0, row(L.chinDy + 0.01));
      ctx.closePath();
      ctx.fill();
      if (style === "buzz") {
        for (let i = 0; i < 260; i++) {
          ctx.fillStyle = rand() < 0.5 ? rgba(hc, 0.5) : "rgba(0,0,0,0.18)";
          ctx.fillRect(rand() * w, rand() * row(hairlineDy), 1, 1);
        }
      }
      if (style === "undercut") {
        // shaved sides fade
        ctx.fillStyle = rgba(look.skin, 0.55);
        ctx.fillRect(w * 0.12, row(L.browDy + 0.05), w * 0.24, row(L.chinDy) - row(L.browDy + 0.05));
        ctx.fillRect(w * 0.64, row(L.browDy + 0.05), w * 0.24, row(L.chinDy) - row(L.browDy + 0.05));
      }
    } else {
      ctx.fillStyle = "rgba(255,240,228,0.12)";
      ctx.fillRect(0, 0, w, row(L.browDy + 0.06));
    }
  });
}

function paintHair(ctx, look, rand) {
  inRegion(ctx, "hair", (w, h) => {
    const hc = look.hairColor;
    ctx.fillStyle = hc;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const len = 6 + rand() * 22;
      ctx.fillStyle = rand() < 0.5 ? rgba("#ffffff", 0.07 + rand() * 0.06) : "rgba(0,0,0,0.22)";
      ctx.fillRect(x, y, 1, len);
    }
    // sheen band (glossy PS2 styled hair highlight)
    const g = ctx.createLinearGradient(0, h * 0.12, 0, h * 0.42);
    g.addColorStop(0, "rgba(255,248,236,0)");
    g.addColorStop(0.5, "rgba(255,248,236,0.28)");
    g.addColorStop(1, "rgba(255,248,236,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, h * 0.12, w, h * 0.3);
    const tips = ctx.createLinearGradient(0, h * 0.7, 0, h);
    tips.addColorStop(0, "rgba(0,0,0,0)");
    tips.addColorStop(1, "rgba(0,0,0,0.3)");
    ctx.fillStyle = tips;
    ctx.fillRect(0, h * 0.7, w, h * 0.3);
  });
}

function paintSkirt(ctx, look, rand) {
  inRegion(ctx, "skirt", (w, h) => {
    const c = look.bottomColor;
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, w, h);
    fabricShade(ctx, w, h, rand, { folds: 10, vertical: true, foldLen: 30 });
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
  inRegion(ctx, "misc", (w, h) => {
    ctx.fillStyle = look.hairColor;
    ctx.fillRect(0, 0, w, h);
  });
}

function grainPass(ctx, rand, pxSize = ATLAS_SIZE) {
  const img = ctx.getImageData(0, 0, pxSize, pxSize);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * 10;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * Paint one character atlas. `L` holds body landmark heights from avatars.js
 * (torsoTop/Bot, beltY, waistY, bustY, armTop/Bot, legTop/Bot, head dy's...).
 */
export function paintCharacterSpecMap(look) {
  const S = 128;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const ctx = c.getContext("2d");
  // Default matte fabric response
  ctx.fillStyle = "#181818";
  ctx.fillRect(0, 0, S, S);

  const fillReg = (name, val) => {
    const [x, y, w, h] = REGIONS[name];
    ctx.fillStyle = val;
    ctx.fillRect(x / 2, y / 2, w / 2, h / 2);
  };

  // MGS2-calibrated specular response: matte skin, crisp satin nylon MA-1 bomber on DJ!
  const glossyTop = ["leather", "cropped_jacket", "slip_dress", "bodysuit", "corset", "tube_top"].includes(look.top);
  const glossyBot = ["latex_pants", "leggings", "hot_shorts", "dress"].includes(look.bottom) || (look.bottom === "mini_skirt" && look.vinylSkirt);

  fillReg("torso", look.isDJ && look.top === "bomber" ? "#b4b4b4" : glossyTop ? "#828282" : look.top === "shirtless" ? "#2e2e2e" : "#181818");
  fillReg("head", "#121212");
  fillReg("arm", look.isDJ && look.top === "bomber" ? "#a6a6a6" : glossyTop ? "#747474" : "#222222");
  fillReg("hand", look.gloves ? "#686868" : "#202020");
  fillReg("leg", glossyBot ? "#989898" : look.legwear === "tights" ? "#404040" : "#1c1c1c");
  fillReg("shoe", look.shoes === "platform" ? "#a4a4a4" : look.shoes === "combat" ? "#747474" : "#343434");
  fillReg("hair", "#3e3e3e");
  fillReg("skirt", glossyBot ? "#9c9c9c" : "#1e1e1e");
  fillReg("glasses", "#dcdcdc");
  fillReg("hat", "#141414");
  fillReg("misc", "#464646");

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
