import * as THREE from "../vendor/three.module.min.js";
import { applyPose, pickNextDance, sampleDancePose } from "./dances.js";
import {
  BAGGY_BOTTOMS,
  JACKET_TOPS,
  SKIRT_BOTTOMS,
  getCrowdLooks,
  makeSpecialLook,
  paintCharacterAtlas,
  paintCharacterSpecMap,
  regionUV,
} from "./wardrobe.js";

/**
 * MGS2-era (PS2) continuous 17-bone SkinnedMesh humanoid rigs.
 *
 * Each character renders in ~2 draw calls (bodyMesh + double-sided hair/skirt/
 * accessory extrasMesh) mapped to its own 256x256 painted wardrobe atlas +
 * 128x128 specular map (matte cotton/cargo vs. glossy leather/latex/vinyl/
 * platform boots/hair sheen).
 *
 * UV convention (matches wardrobe.js):
 *   u = 0.0 / 1.0 -> -Z (back center)
 *   u = 0.25      -> -X (character's left side; outer side of left limbs)
 *   u = 0.5       -> +Z (front center: face, zipper, sternum, laces)
 *   u = 0.75      -> +X (character's right side; flipped on right limbs so outer
 *                    details like pockets/stripes stay on the outside of both)
 *   v = 0.0 -> bottom of region, v = 1.0 -> top of region
 */

// Shared anatomical landmark heights (meters, standing on y = 0)
// Aesthetic high-waist / long-legged (~56% leg) editorial MGS2 proportions
const L = {
  ankleY: 0.095,
  kneeY: 0.54,
  hipsY: 0.99,
  legBot: 0.075,
  legTop: 0.99,
  torsoBot: 0.89,
  beltY: 1.03,
  waistY: 1.15,
  underbustY: 1.25,
  bustY: 1.34,
  armpitY: 1.37,
  shoulderY: 1.48,
  torsoTop: 1.505,
  neckY: 1.495,
  armTop: 1.48,
  elbowY: 1.18,
  wristY: 0.92,
  armBot: 0.905,
  headBaseY: 1.54,
  headBot: -0.015,
  chinDy: 0.006,
  mouthDy: 0.050,
  noseDy: 0.088,
  eyeDy: 0.122,
  browDy: 0.150,
  headTop: 0.245,
  headRxEye: 0.088,
};

// Bone indices
const B = {
  hips: 0,
  spine: 1,
  chest: 2,
  neck: 3,
  head: 4,
  lShoulder: 5,
  lElbow: 6,
  lWrist: 7,
  rShoulder: 8,
  rElbow: 9,
  rWrist: 10,
  lHip: 11,
  lKnee: 12,
  lAnkle: 13,
  rHip: 14,
  rKnee: 15,
  rAnkle: 16,
};

// ---------------------------------------------------------------------------
// Build-specific stylized proportions (varied JSR / MGS2 club archetypes!)
// ---------------------------------------------------------------------------

function getProportions(look) {
  const f = look.gender === "f";
  const b = look.build || "slim";
  if (f) {
    const curvy = b === "curvy" ? 1.0 : b === "avg" ? 0.5 : 0.0;
    const tall = b === "jsr_tall" ? 1.0 : 0.0;
    const petite = b === "petite" ? 1.0 : 0.0;
    return {
      hipX: 0.088 + curvy * 0.012 - petite * 0.004,
      shoulderX: 0.162 - petite * 0.008 + curvy * 0.006,
      pelvisRx: 0.142 + curvy * 0.024 - tall * 0.006,
      pelvisRz: 0.100 + curvy * 0.015,
      hipRx: 0.160 + curvy * 0.026 - tall * 0.005,
      hipRz: 0.112 + curvy * 0.017,
      waistRx: 0.096 + curvy * 0.011 - tall * 0.004,
      waistRz: 0.078 + curvy * 0.008,
      ribRx: 0.124 + curvy * 0.010,
      ribRz: 0.092 + curvy * 0.008,
      chestRx: 0.146 + curvy * 0.013,
      chestRz: 0.104 + curvy * 0.011,
      shoulderRx: 0.156 - petite * 0.008 + curvy * 0.006,
      shoulderRz: 0.088,
      neckRx: 0.042,
      neckRz: 0.042,
      thighR: 0.073 + curvy * 0.014 - tall * 0.003,
      kneeR: 0.047 + curvy * 0.004,
      calfR: 0.048 + curvy * 0.005,
      ankleR: 0.031,
      armR: 0.036 + curvy * 0.003,
      elbowR: 0.029,
      wristR: 0.022,
      bust: look.bust || 0.025,
      headScale: 0.94,
      jawWidth: 0.76,
      glutePush: 0.028 + curvy * 0.018,
      scaleX: b === "jsr_tall" ? 0.96 : b === "petite" ? 0.93 : b === "curvy" ? 1.03 : 0.97,
      scaleY: b === "jsr_tall" ? 1.04 : b === "petite" ? 0.92 : b === "curvy" ? 0.97 : 0.99,
      scaleZ: b === "jsr_tall" ? 0.96 : b === "petite" ? 0.94 : b === "curvy" ? 1.03 : 0.97,
    };
  }
  if (look.isDJ) {
    // True rounded, bloused matte black MA-1 bomber silhouette:
    // Smooth rounded oval widest across lower-mid ribs/belly, softly curving in at dropped
    // shoulders and snug ribbed waistband — zero dorito taper, sleek integrated arms!
    return {
      hipX: 0.092,
      shoulderX: 0.188,
      pelvisRx: 0.152,
      pelvisRz: 0.112,
      hipRx: 0.160,
      hipRz: 0.118,
      waistRx: 0.188,
      waistRz: 0.142,
      ribRx: 0.200,
      ribRz: 0.152,
      chestRx: 0.194,
      chestRz: 0.144,
      shoulderRx: 0.172,
      shoulderRz: 0.116,
      neckRx: 0.052,
      neckRz: 0.052,
      thighR: 0.082,
      kneeR: 0.055,
      calfR: 0.056,
      ankleR: 0.038,
      armR: 0.054,
      elbowR: 0.046,
      wristR: 0.029,
      bust: 0,
      headScale: 0.97,
      jawWidth: 0.88,
      glutePush: 0.012,
      scaleX: 1.0,
      scaleY: 1.0,
      scaleZ: 1.0,
    };
  }
  // Varied sleek stylized male archetypes (lanky JSR raver / lean Berlin techno / boxy street / solid EBM / heavy bouncer)
  if (b === "heavy") {
    return {
      hipX: 0.100,
      shoulderX: 0.202,
      pelvisRx: 0.160,
      pelvisRz: 0.118,
      hipRx: 0.168,
      hipRz: 0.122,
      waistRx: 0.156,
      waistRz: 0.114,
      ribRx: 0.184,
      ribRz: 0.130,
      chestRx: 0.202,
      chestRz: 0.138,
      shoulderRx: 0.196,
      shoulderRz: 0.116,
      neckRx: 0.058,
      neckRz: 0.056,
      thighR: 0.092,
      kneeR: 0.062,
      calfR: 0.064,
      ankleR: 0.042,
      armR: 0.056,
      elbowR: 0.044,
      wristR: 0.032,
      bust: 0,
      headScale: 0.97,
      jawWidth: 0.90,
      glutePush: 0.012,
      scaleX: 1.04,
      scaleY: 1.02,
      scaleZ: 1.04,
    };
  }
  const isLanky = b === "lanky" || b === "slim";
  const isBoxy = b === "boxy";
  const isSolid = b === "solid" || b === "broad";
  const wMod = isLanky ? -0.012 : isSolid ? 0.014 : isBoxy ? 0.008 : 0.0;
  return {
    hipX: 0.088 + (isSolid ? 0.006 : isLanky ? -0.004 : 0),
    shoulderX: 0.172 + wMod * 1.15,
    pelvisRx: 0.136 + wMod * 0.8,
    pelvisRz: 0.098 + wMod * 0.6,
    hipRx: 0.144 + wMod * 0.8,
    hipRz: 0.102 + wMod * 0.6,
    waistRx: 0.120 + (isBoxy ? 0.014 : wMod * 0.8),
    waistRz: 0.088 + (isBoxy ? 0.008 : wMod * 0.5),
    ribRx: 0.148 + wMod * 1.0,
    ribRz: 0.104 + wMod * 0.6,
    chestRx: 0.166 + wMod * 1.15,
    chestRz: 0.112 + wMod * 0.7,
    shoulderRx: 0.164 + wMod * 1.1,
    shoulderRz: 0.096 + wMod * 0.5,
    neckRx: 0.047 + (isSolid ? 0.004 : isLanky ? -0.002 : 0),
    neckRz: 0.046 + (isSolid ? 0.004 : 0),
    thighR: 0.076 + wMod * 0.55,
    kneeR: 0.050 + wMod * 0.3,
    calfR: 0.052 + wMod * 0.35,
    ankleR: 0.035 + wMod * 0.2,
    armR: 0.042 + wMod * 0.45,
    elbowR: 0.033 + wMod * 0.3,
    wristR: 0.025 + wMod * 0.2,
    bust: 0,
    headScale: isLanky ? 0.96 : 0.97,
    jawWidth: isLanky ? 0.80 : isSolid ? 0.86 : 0.83,
    glutePush: 0.010,
    scaleX: isLanky ? 0.94 : isBoxy ? 1.04 : isSolid ? 1.05 : 0.98,
    scaleY: isLanky ? 1.07 : isBoxy ? 0.95 : isSolid ? 1.03 : 1.01,
    scaleZ: isLanky ? 0.95 : isBoxy ? 1.04 : isSolid ? 1.04 : 0.98,
  };
}

// ---------------------------------------------------------------------------
// Skinned BufferGeometry builder (merges parts with explicit UV & weights)
// ---------------------------------------------------------------------------

function createGeomBuilder() {
  const pos = [];
  const uv = [];
  const skinIdx = [];
  const skinW = [];
  const idx = [];

  function pushVert(x, y, z, u, v, weights) {
    // weights: array of [boneIndex, weight], padded/normalized to 4
    let w0 = 0, w1 = 0, w2 = 0, w3 = 0;
    let i0 = 0, i1 = 0, i2 = 0, i3 = 0;
    const sorted = weights.filter((p) => p[1] > 0.0001).sort((a, b) => b[1] - a[1]);
    const sum = sorted.slice(0, 4).reduce((s, p) => s + p[1], 0) || 1;
    if (sorted[0]) { i0 = sorted[0][0]; w0 = sorted[0][1] / sum; }
    if (sorted[1]) { i1 = sorted[1][0]; w1 = sorted[1][1] / sum; }
    if (sorted[2]) { i2 = sorted[2][0]; w2 = sorted[2][1] / sum; }
    if (sorted[3]) { i3 = sorted[3][0]; w3 = sorted[3][1] / sum; }

    pos.push(x, y, z);
    uv.push(u, v);
    skinIdx.push(i0, i1, i2, i3);
    skinW.push(w0, w1, w2, w3);
    return pos.length / 3 - 1;
  }

  /**
   * Lofted anatomical tube with smooth outward winding and per-ring bone weights.
   * Each ring: { y, rx, rz, cx=0, oz=0, v, w: [[bone, weight], ...], deform?: fn(theta, u, x, y, z) }
   */
  function addTube(rings, radialSegs, atlasRect, opts = {}) {
    const [u0, v0, u1, v1] = atlasRect;
    const capBot = opts.capBot ?? false;
    const capTop = opts.capTop ?? false;
    // Open arc support (e.g. hair shells that skip the front face opening around theta=PI!)
    const arcStart = opts.arcStart ?? 0;
    const arcEnd = opts.arcEnd ?? Math.PI * 2;
    const isFull = Math.abs((arcEnd - arcStart) - Math.PI * 2) < 0.001;
    const cols = radialSegs + 1;
    const startVert = pos.length / 3;

    const yMin = rings[0].y;
    const yMax = rings[rings.length - 1].y;
    const ySpan = Math.max(0.0001, yMax - yMin);

    for (let r = 0; r < rings.length; r++) {
      const ring = rings[r];
      const vLocal = ring.v != null ? ring.v : (ring.y - yMin) / ySpan;
      const atlasV = v0 + (v1 - v0) * vLocal;
      const cx = ring.cx || 0;
      const oz = ring.oz || 0;
      for (let s = 0; s <= radialSegs; s++) {
        const frac = s / radialSegs;
        const theta = arcStart + (arcEnd - arcStart) * frac;
        const uLocal = ((theta / (Math.PI * 2)) % 1 + 1) % 1;
        let x = cx - Math.sin(theta) * ring.rx;
        let y = ring.y;
        let z = oz - Math.cos(theta) * ring.rz;
        if (ring.deform) {
          const out = ring.deform(theta, uLocal, x, y, z);
          x = out[0];
          y = out[1];
          z = out[2];
        }
        const atlasU = u0 + (u1 - u0) * (isFull ? frac : frac);
        const wts = ring.wf ? ring.wf(uLocal, x, y, z) : ring.w;
        pushVert(x, y, z, atlasU, atlasV, wts);
      }
    }

    for (let r = 0; r < rings.length - 1; r++) {
      for (let s = 0; s < radialSegs; s++) {
        const a = startVert + r * cols + s;
        const b = a + 1;
        const c = startVert + (r + 1) * cols + s;
        const d = c + 1;
        idx.push(a, b, c);
        idx.push(b, d, c);
      }
    }

    if (capBot && isFull) {
      const r0 = rings[0];
      const bc = pushVert(r0.cx || 0, r0.y, r0.oz || 0, (u0 + u1) * 0.5, v0, r0.w);
      for (let s = 0; s < radialSegs; s++) {
        idx.push(bc, startVert + s + 1, startVert + s);
      }
    }
    if (capTop && isFull) {
      const rN = rings[rings.length - 1];
      const topStart = startVert + (rings.length - 1) * cols;
      const tc = pushVert(rN.cx || 0, rN.y, rN.oz || 0, (u0 + u1) * 0.5, v1, rN.w);
      for (let s = 0; s < radialSegs; s++) {
        idx.push(tc, topStart + s, topStart + s + 1);
      }
    }
  }

  /** Add a transformed BoxGeometry / SphereGeometry / CylinderGeometry etc. */
  function addRawGeo(srcGeo, atlasRect, weights, opts = {}) {
    const g = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo.clone();
    if (opts.matrix) g.applyMatrix4(opts.matrix);
    const pAttr = g.getAttribute("position");
    const uAttr = g.getAttribute("uv");
    const [u0, v0, u1, v1] = atlasRect;
    const base = pos.length / 3;
    for (let i = 0; i < pAttr.count; i++) {
      const lu = uAttr ? uAttr.getX(i) : 0.5;
      const lv = uAttr ? uAttr.getY(i) : 0.5;
      const au = u0 + (u1 - u0) * lu;
      const av = v0 + (v1 - v0) * lv;
      const x = pAttr.getX(i);
      const y = pAttr.getY(i);
      const z = pAttr.getZ(i);
      const wts = opts.wf ? opts.wf(x, y, z) : weights;
      pushVert(x, y, z, au, av, wts);
    }
    for (let i = 0; i < pAttr.count; i += 3) {
      idx.push(base + i, base + i + 1, base + i + 2);
    }
    g.dispose();
  }

  function build() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skinIdx, 4));
    geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skinW, 4));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // Generous bounding sphere so animated poses never frustum-cull prematurely
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.0, 0), 2.4);
    return geo;
  }

  return { addTube, addRawGeo, build };
}

function smoothstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / Math.max(0.0001, b - a)));
  return t * t * (3 - 2 * t);
}

// ---------------------------------------------------------------------------
// Body + Head + Extras builders
// ---------------------------------------------------------------------------

function buildBodyGeometry(look, P) {
  const gb = createGeomBuilder();
  const f = look.gender === "f";
  const top = look.top;
  const bot = look.bottom;
  const jacket = JACKET_TOPS.has(top);
  const croppedJkt = top === "cropped_jacket";
  const croppedVest = top === "cropped_vest";
  const isBomber = top === "bomber";
  const jsrFlare = bot === "baggy_camo" || bot === "jsr_cargo";
  const parachute = bot === "parachute";
  const wideTrousers = bot === "wide_trousers";
  const baggyPants = BAGGY_BOTTOMS.has(bot);
  const cargo = bot === "cargo";
  const plat = look.shoes === "platform";
  const chunkySnk = look.shoes === "chunky_sneaker";

  const torsoUV = regionUV("torso");
  const headUV = regionUV("head");
  const shoeUV = regionUV("shoe");
  const handUV = regionUV("hand");

  // --- 1. Sculpted Torso + Pelvis (continuous hips -> spine -> chest -> collar)
  // Separate X/Z jacket padding so bombers blouse out in a ROUNDED barrel shape
  // right above the snug ribbed waist hem (no sharp V-taper!).
  const jPadXZ = (y) => {
    if (!jacket) return [1.0, 1.0];
    if (isBomber) {
      if (y < L.beltY - 0.01) return [1.0, 1.0];
      if (y < 1.06) return look.isDJ ? [1.12, 1.16] : [1.08, 1.12]; // snug knit rib waistband
      if (y < 1.13) return look.isDJ ? [1.24, 1.28] : [1.22, 1.26]; // bloused puff right above rib!
      if (y < 1.22) return look.isDJ ? [1.18, 1.22] : [1.22, 1.26]; // rounded full lower/mid barrel
      if (y < 1.31) return look.isDJ ? [1.10, 1.14] : [1.16, 1.18]; // rounded ribcage
      if (y < 1.40) return look.isDJ ? [1.06, 1.09] : [1.10, 1.12]; // rounded chest
      if (y < 1.45) return look.isDJ ? [1.02, 1.05] : [1.04, 1.06]; // softly sloped shoulder dome
      return [0.95, 0.98]; // smooth rounded bomber shoulder curve into collar
    }
    if (croppedJkt) return y >= L.underbustY - 0.03 ? [1.14, 1.16] : [1.0, 1.0];
    if (croppedVest) return y >= (f ? L.underbustY - 0.03 : L.waistY - 0.04) ? [1.12, 1.14] : [1.0, 1.0];
    if (top === "hoodie") return y >= L.beltY - 0.04 ? [1.16, 1.18] : [1.0, 1.0];
    return y >= L.beltY - 0.04 ? [1.09, 1.10] : [1.0, 1.0];
  };
  const bPad = (y) => (baggyPants && y < L.beltY + 0.025 ? 1.14 : cargo && y < L.beltY + 0.01 ? 1.06 : 1.0);

  const bustDeform = (theta, u, x, y, z) => {
    let oz = 0;
    if (f && P.bust > 0) {
      const front = Math.max(0, -Math.cos(theta));
      const sideSin = Math.abs(Math.sin(theta));
      const lobe = front * front * (0.55 + 0.58 * Math.exp(-Math.pow((sideSin - 0.42) / 0.28, 2)));
      const hBlend = Math.exp(-Math.pow((y - (L.bustY - 0.015)) / 0.072, 2));
      oz += P.bust * lobe * hBlend * 1.35;
    }
    if (!f) {
      const front = Math.max(0, -Math.cos(theta));
      const hBlend = Math.exp(-Math.pow((y - (L.bustY - 0.01)) / 0.065, 2));
      const pecBoost = top === "shirtless" || top === "tank" || top === "muscle_tank" ? 0.019 : 0.013;
      oz += pecBoost * front * front * hBlend;
      // Soft rounded back-blouse puff on MA-1 bomber jackets!
      if (isBomber) {
        const back = Math.max(0, Math.cos(theta));
        const bBlend = Math.exp(-Math.pow((y - 1.19) / 0.13, 2));
        oz -= (look.isDJ ? 0.024 : 0.018) * back * back * bBlend;
      }
    }
    // Subtle glute curve at back lower pelvis
    const back = Math.max(0, Math.cos(theta));
    const gBlend = Math.exp(-Math.pow((y - (L.hipsY - 0.03)) / 0.065, 2));
    oz -= P.glutePush * back * back * gBlend;
    return [x, y, z + oz];
  };

  // Graceful diagonal trapezius & collarbone slope (eliminates the horizontal LEGO shoulder shelf!)
  const torsoHeights = [
    { y: 0.89, rx: P.pelvisRx * 0.90, rz: P.pelvisRz * 0.92, oz: -0.008, w: [[B.hips, 1.0]] },
    { y: 0.96, rx: P.hipRx, rz: P.hipRz, oz: -0.006, w: [[B.hips, 0.92], [B.spine, 0.08]] },
    { y: 1.03, rx: P.pelvisRx, rz: P.pelvisRz, oz: -0.002, w: [[B.hips, 0.72], [B.spine, 0.28]] },
    { y: 1.09, rx: (P.pelvisRx + P.waistRx) * 0.50, rz: (P.pelvisRz + P.waistRz) * 0.50, oz: 0, w: [[B.hips, 0.38], [B.spine, 0.62]] },
    { y: 1.16, rx: P.waistRx, rz: P.waistRz, oz: 0.003, w: [[B.spine, 0.80], [B.chest, 0.20]] },
    { y: 1.25, rx: P.ribRx, rz: P.ribRz, oz: 0.006, w: [[B.spine, 0.36], [B.chest, 0.64]] },
    { y: 1.34, rx: P.chestRx, rz: P.chestRz, oz: 0.010, w: [[B.spine, 0.12], [B.chest, 0.88]] },
    { y: 1.415, rx: (P.chestRx + P.shoulderRx) * 0.50, rz: P.shoulderRz * 1.02, oz: 0.004, w: [[B.chest, 0.94], [B.neck, 0.06]] },
    { y: 1.455, rx: P.shoulderRx * 0.80, rz: P.shoulderRz * 0.88, oz: -0.001, w: [[B.chest, 0.78], [B.neck, 0.22]] },
    { y: 1.488, rx: P.neckRx * (look.isDJ ? 1.56 : 1.42), rz: P.neckRz * (look.isDJ ? 1.36 : 1.24), oz: -0.004, w: [[B.chest, 0.48], [B.neck, 0.52]] },
    { y: 1.512, rx: P.neckRx * (look.isDJ ? 1.24 : 1.10), rz: P.neckRz * (look.isDJ ? 1.18 : 1.06), oz: -0.005, w: [[B.chest, 0.22], [B.neck, 0.78]] },
  ].map((ring) => {
    const [jx, jz] = jPadXZ(ring.y);
    const bs = bPad(ring.y);
    return {
      ...ring,
      rx: ring.rx * jx * bs,
      rz: ring.rz * jz * bs,
      v: (ring.y - L.torsoBot) / (L.torsoTop - L.torsoBot),
      deform: bustDeform,
    };
  });
  gb.addTube(torsoHeights, 14, torsoUV, { capBot: true, capTop: false });

  // --- 2. Neck (skinned smoothly from trapezius -> neck -> jaw base)
  gb.addTube([
    { y: 1.485, rx: P.neckRx * 1.10, rz: P.neckRz * 1.06, oz: -0.004, v: 0.0, w: [[B.chest, 0.35], [B.neck, 0.65]] },
    { y: 1.530, rx: P.neckRx * 0.94, rz: P.neckRz * 0.94, oz: -0.002, v: 0.5, w: [[B.neck, 0.85], [B.head, 0.15]] },
    { y: 1.578, rx: P.neckRx * 0.96, rz: P.neckRz * 0.98, oz: 0.004, v: 1.0, w: [[B.neck, 0.25], [B.head, 0.75]] },
  ], 10, headUV, { capBot: false, capTop: false });

  // --- 3. Sculpted Silent Hill 2 / PS2 Human Head (deep orbital sockets, crisp nose, defined jaw & 3D ears)
  const hs = P.headScale;
  const jaw = P.jawWidth;
  const faceSculpt = (theta, u, x, y, z) => {
    const dy = (y - L.headBaseY) / hs;
    const dFront = Math.abs(theta - Math.PI);
    const noseFactor = Math.exp(-Math.pow(dFront / 0.21, 2));
    const eyeFactor = Math.exp(-Math.pow((Math.abs(dFront - 0.37)) / 0.19, 2));
    const cheekFactor = Math.exp(-Math.pow((Math.abs(dFront - 0.62)) / 0.25, 2));
    const browFactor = Math.exp(-Math.pow(dFront / 0.78, 2));

    let dz = 0;
    const noseVert = Math.exp(-Math.pow((dy - L.noseDy) / 0.020, 2));
    const bridgeVert = smoothstep(L.noseDy - 0.012, L.eyeDy + 0.012, dy) * (1 - smoothstep(L.eyeDy + 0.012, L.browDy + 0.008, dy));
    dz += noseFactor * (0.029 * noseVert + 0.012 * bridgeVert);

    // Deeper recessed orbital sockets so light naturally shades the brow & eyes!
    const eyeVert = Math.exp(-Math.pow((dy - L.eyeDy) / 0.018, 2));
    dz -= eyeFactor * eyeVert * 0.011;

    const browVert = Math.exp(-Math.pow((dy - L.browDy) / 0.015, 2));
    dz += browFactor * browVert * 0.011;

    // Defined human cheekbones & subtle hollow beneath them
    const cheekVert = Math.exp(-Math.pow((dy - (L.noseDy + 0.014)) / 0.022, 2));
    dz += cheekFactor * cheekVert * 0.010;
    const hollowVert = Math.exp(-Math.pow((dy - (L.mouthDy + 0.012)) / 0.022, 2));
    dz -= cheekFactor * hollowVert * 0.005;

    const lipVert = Math.exp(-Math.pow((dy - L.mouthDy) / 0.014, 2));
    dz += Math.exp(-Math.pow(dFront / 0.30, 2)) * lipVert * 0.007;

    const chinVert = Math.exp(-Math.pow((dy - (L.chinDy + 0.010)) / 0.018, 2));
    dz += Math.exp(-Math.pow(dFront / 0.34, 2)) * chinVert * 0.007;

    // Tapered jawline toward chin for realistic human cranial silhouette
    const jawPinch = smoothstep(L.noseDy, L.chinDy, dy) * Math.exp(-Math.pow((dFront - 0.80) / 0.42, 2));
    const xOut = x * (1 - jawPinch * 0.13);

    return [xOut, y, z + dz * hs];
  };

  const headSpan = L.headTop - L.headBot;
  const hRing = (dy, rx, rz, oz = 0) => ({
    y: L.headBaseY + dy * hs,
    rx: rx * hs,
    rz: rz * hs,
    oz: oz * hs,
    v: (dy - L.headBot) / headSpan,
    w: [[B.head, 1.0]],
    deform: faceSculpt,
  });

  gb.addTube([
    hRing(L.headBot, 0.022 * jaw, 0.032, 0.024),
    hRing(L.chinDy, 0.040 * jaw, 0.062, 0.025),
    hRing(0.028, 0.056 * jaw, 0.078, 0.020),
    hRing(L.mouthDy, 0.067 * jaw, 0.088, 0.016),
    hRing(L.noseDy, 0.083, 0.099, 0.012),
    hRing(L.eyeDy, 0.085, 0.104, 0.006),
    hRing(L.browDy, 0.088, 0.107, 0.004),
    hRing(0.175, 0.088, 0.106, 0.0),
    hRing(0.202, 0.082, 0.099, -0.005),
    hRing(0.230, 0.058, 0.072, -0.009),
    hRing(L.headTop, 0.022, 0.028, -0.010),
  ], 18, headUV, { capBot: true, capTop: true });

  // Subtle sculpted 3D human ears (breaks up smooth egg silhouette at every viewing angle!)
  const [hu0, hv0, hu1, hv1] = headUV;
  const earRect = [
    hu0 + (hu1 - hu0) * 0.22,
    hv0 + (hv1 - hv0) * 0.44,
    hu0 + (hu1 - hu0) * 0.28,
    hv0 + (hv1 - hv0) * 0.58,
  ];
  for (const s of [-1, 1]) {
    const ear = new THREE.SphereGeometry(0.022 * hs, 6, 5);
    ear.scale(0.45, 1.25, 0.72);
    ear.rotateY(s * -0.25);
    ear.applyMatrix4(new THREE.Matrix4().makeTranslation(s * 0.087 * hs, L.headBaseY + (L.eyeDy - 0.016) * hs, -0.004 * hs));
    gb.addRawGeo(ear, earRect, [[B.head, 1.0]]);
    ear.dispose();
  }

  // --- 4. Anatomically Integrated, Stylized Tapered Arms + Sculpted Lofted Hands
  // Upper deltoid embeds seamlessly into the trapezius slope (zero action-figure peg socket!)
  // Subtle natural curvature through bicep -> elbow -> forearm -> wrist + sculpted curled hand.
  for (const side of [-1, 1]) {
    const isRight = side > 0;
    const armUV = regionUV("arm", isRight);
    const shB = isRight ? B.rShoulder : B.lShoulder;
    const elB = isRight ? B.rElbow : B.lElbow;
    const wrB = isRight ? B.rWrist : B.lWrist;
    const ax = side * P.shoulderX;
    const slPad = (y) => {
      if (isBomber) {
        if (y <= L.wristY + 0.038) return 0.94;
        if (y < L.elbowY - 0.04) return look.isDJ ? 1.24 : 1.20;
        if (y < L.elbowY + 0.09) return look.isDJ ? 1.32 : 1.26;
        return look.isDJ ? 1.22 : 1.18;
      }
      if (croppedVest) return 1.0;
      if (jacket && y >= L.wristY) return 1.18;
      if (top === "oversized_tee" && y >= L.elbowY + 0.01) return 1.38;
      if (["tee", "shirt", "security"].includes(top) && y >= L.shoulderY - 0.13) return 1.16;
      if (look.armWarmers && y <= L.elbowY + 0.03 && y >= L.wristY) return 1.14;
      return 1.0;
    };

    const aRing = (y, rx, rz, w, cxOff = 0, oz = 0) => ({
      y,
      rx: rx * slPad(y),
      rz: rz * slPad(y),
      cx: ax + side * cxOff,
      oz,
      v: (y - L.armBot) / (L.armTop - L.armBot),
      w,
    });

    gb.addTube([
      aRing(L.armBot, P.wristR * 0.86, P.wristR * 1.04, [[wrB, 0.82], [elB, 0.18]], -0.012, 0.016),
      aRing(L.wristY + 0.04, P.wristR * 1.00, P.wristR * 1.12, [[elB, 0.86], [wrB, 0.14]], -0.010, 0.012),
      aRing(L.elbowY - 0.11, P.elbowR * 1.10, P.elbowR * 1.14, [[elB, 1.0]], -0.006, 0.004),
      aRing(L.elbowY, P.elbowR * 0.94, P.elbowR * 1.02, [[shB, 0.45], [elB, 0.55]], -0.003, -0.004),
      aRing(L.elbowY + 0.10, P.armR * 0.90, P.armR * 1.02, [[shB, 0.92], [elB, 0.08]], -0.004, 0.002),
      aRing(L.shoulderY - 0.10, P.armR * 1.04, P.armR * 1.10, [[shB, 0.95], [B.chest, 0.05]], -0.012, 0.002),
      aRing(L.shoulderY - 0.045, P.armR * 1.08, P.armR * 1.12, [[B.chest, 0.36], [shB, 0.64]], -0.026, -0.002),
      aRing(L.shoulderY - 0.008, P.armR * 0.82, P.armR * 0.88, [[B.chest, 0.72], [shB, 0.28]], -0.050, -0.004),
    ], 10, armUV, { capBot: false, capTop: true });

    // Full adult-proportioned PS2/Silent Hill 2 sculpted human hand (~17cm length, real palm breadth, curled fingers & 3D thumb!)
    const hx = ax - side * 0.012;
    const hScale = f ? 0.94 : (look.isDJ || look.build === "heavy" ? 1.08 : 1.03);
    gb.addTube([
      { y: L.wristY - 0.168 * hScale, rx: 0.013 * hScale, rz: 0.038 * hScale, cx: hx - side * 0.016 * hScale, oz: 0.020, v: 0.0, w: [[wrB, 1.0]] },
      { y: L.wristY - 0.132 * hScale, rx: 0.016 * hScale, rz: 0.044 * hScale, cx: hx - side * 0.011 * hScale, oz: 0.019, v: 0.24, w: [[wrB, 1.0]] },
      { y: L.wristY - 0.086 * hScale, rx: 0.021 * hScale, rz: 0.049 * hScale, cx: hx - side * 0.004 * hScale, oz: 0.018, v: 0.52, w: [[wrB, 1.0]] },
      { y: L.wristY - 0.042 * hScale, rx: 0.023 * hScale, rz: 0.045 * hScale, cx: hx - side * 0.001 * hScale, oz: 0.017, v: 0.78, w: [[wrB, 1.0]] },
      { y: L.wristY - 0.012 * hScale, rx: 0.021 * hScale, rz: 0.034 * hScale, cx: hx, oz: 0.016, v: 0.93, w: [[wrB, 0.92], [elB, 0.08]] },
      { y: L.armBot + 0.005, rx: P.wristR * 0.88, rz: P.wristR * 1.05, cx: hx, oz: 0.016, v: 1.0, w: [[wrB, 0.82], [elB, 0.18]] },
    ], 10, handUV, { capBot: true, capTop: false });

    // Distinct sculpted 3D thumb angled naturally forward & inward from wrist/thenar pad!
    gb.addTube([
      { y: L.wristY - 0.104 * hScale, rx: 0.010 * hScale, rz: 0.012 * hScale, cx: hx - side * 0.020 * hScale, oz: 0.072 * hScale, v: 0.08, w: [[wrB, 1.0]] },
      { y: L.wristY - 0.074 * hScale, rx: 0.012 * hScale, rz: 0.015 * hScale, cx: hx - side * 0.014 * hScale, oz: 0.064 * hScale, v: 0.38, w: [[wrB, 1.0]] },
      { y: L.wristY - 0.044 * hScale, rx: 0.014 * hScale, rz: 0.018 * hScale, cx: hx - side * 0.008 * hScale, oz: 0.052 * hScale, v: 0.68, w: [[wrB, 1.0]] },
      { y: L.wristY - 0.016 * hScale, rx: 0.015 * hScale, rz: 0.019 * hScale, cx: hx - side * 0.002 * hScale, oz: 0.036 * hScale, v: 0.95, w: [[wrB, 1.0]] },
    ], 6, handUV, { capBot: true, capTop: true });
  }

  // --- 5. Legs (continuous hip -> thigh -> knee -> calf -> ankle)
  for (const side of [-1, 1]) {
    const isRight = side > 0;
    const legUV = regionUV("leg", isRight);
    const hipB = isRight ? B.rHip : B.lHip;
    const kneeB = isRight ? B.rKnee : B.lKnee;
    const ankB = isRight ? B.rAnkle : B.lAnkle;
    const lx = side * P.hipX;

    // Jet Set Radio / EBM stylized lower-leg silhouettes!
    // jsr_cargo / baggy_camo: massive flared JSR rave-cargo bells hovering over chunky boots
    // parachute: huge billowing balloon knees cinched tight above boots
    // cargo: relaxed EBM combat pants bloused sharply over mid-calf combat boots
    const pPad = (y) => {
      if (jsrFlare) {
        if (y < 0.22) return 1.92;
        if (y < 0.42) return 1.76;
        if (y < 0.60) return 1.56;
        if (y < 0.86) return 1.34;
        return 1.18;
      }
      if (parachute) {
        if (y < 0.15) return 1.06; // sharp drawcord ankle cinch!
        if (y < 0.42) return 1.82; // huge JSR/rave balloon lower leg!
        if (y < 0.62) return 1.72;
        if (y < 0.86) return 1.44;
        return 1.20;
      }
      if (wideTrousers) {
        if (y < 0.22) return 1.72;
        if (y < 0.45) return 1.62;
        if (y < 0.65) return 1.44;
        return 1.24;
      }
      if (cargo) {
        if (y < 0.25) return 1.14; // tucked cleanly into combat boot shaft
        if (y < 0.40) return 1.36; // dramatic bloused cuff puff over boot top!
        if (y < 0.68) return 1.28;
        return 1.16;
      }
      if (bot === "jeans" || bot === "track_pants") return y > 0.16 ? 1.14 : 1.08;
      if (plat && y < 0.52) return 1.24; // Chunky knee-high platform boot shaft!
      if (look.shoes === "combat" && y < 0.275) return 1.16;
      return 1.0;
    };

    // Slight outward cuff flare on giant JSR pants keeps inner hems crisp without clipping
    const legOutX = (y) => {
      if (jsrFlare || wideTrousers) return side * smoothstep(0.68, 0.12, y) * 0.020;
      if (parachute) return side * smoothstep(0.75, 0.30, y) * 0.015;
      return 0;
    };

    const lRing = (y, r, w, oz = 0) => {
      const pad = pPad(y);
      const rxMult = jsrFlare || parachute ? 0.90 : 0.96;
      const rzMult = jsrFlare || parachute ? 1.14 : 1.04;
      return {
        y,
        rx: r * pad * rxMult,
        rz: r * pad * rzMult,
        cx: lx + legOutX(y),
        oz,
        v: (y - L.legBot) / (L.legTop - L.legBot),
        w,
      };
    };

    gb.addTube([
      lRing(L.legBot, P.ankleR, [[ankB, 0.85], [kneeB, 0.15]]),
      lRing(0.17, P.ankleR * 1.12, [[kneeB, 0.95], [ankB, 0.05]]),
      lRing(0.35, P.calfR, [[kneeB, 1.0]], -0.008),
      lRing(0.49, P.kneeR * 1.04, [[kneeB, 0.85], [hipB, 0.15]]),
      lRing(L.kneeY, P.kneeR, [[hipB, 0.45], [kneeB, 0.55]], 0.006),
      lRing(0.66, (P.kneeR + P.thighR) * 0.52, [[hipB, 0.96], [kneeB, 0.04]]),
      lRing(0.83, P.thighR * 0.98, [[hipB, 0.92], [B.hips, 0.08]]),
      lRing(L.legTop, P.thighR * 1.04, [[B.hips, 0.55], [hipB, 0.45]]),
    ], 10, legUV, { capBot: true, capTop: true });

    // Sculpted 3D boxy outer-thigh bellows pockets for baggy camo, JSR cargos & combat cargos!
    if (jsrFlare || cargo || parachute) {
      const bigPkt = jsrFlare || parachute;
      const pw = bigPkt ? 0.036 : 0.026;
      const ph = bigPkt ? 0.175 : 0.145;
      const pd = bigPkt ? 0.115 : 0.092;
      const pktGeo = new THREE.BoxGeometry(pw, ph, pd);
      const px = lx + side * (P.thighR * (bigPkt ? 1.24 : 1.12) + pw * 0.32);
      const pktMat = new THREE.Matrix4().makeTranslation(px, 0.69, 0.005);
      // Map pocket into outer-leg pocket swatch area of legUV so camo/color matches seamlessly!
      const [lu0, lv0, lu1, lv1] = legUV;
      const pktRect = [
        lu0 + (lu1 - lu0) * 0.14,
        lv0 + (lv1 - lv0) * 0.56,
        lu0 + (lu1 - lu0) * 0.36,
        lv0 + (lv1 - lv0) * 0.78,
      ];
      gb.addRawGeo(pktGeo, pktRect, [[hipB, 0.92], [kneeB, 0.08]], { matrix: pktMat });
      pktGeo.dispose();
    }

    // --- 6. Sculpted Chunky Stomper Boots / JSR Sneakers / Combat Boots
    const soleH = plat ? 0.068 : chunkySnk ? 0.052 : look.shoes === "combat" ? 0.036 : 0.022;
    const shoeLen = plat ? 0.275 : chunkySnk ? 0.285 : look.shoes === "combat" ? 0.265 : 0.240;
    const shoeW = plat ? 0.072 : chunkySnk ? 0.076 : look.shoes === "combat" ? 0.064 : 0.054;
    const footCx = lx + (jsrFlare || wideTrousers ? side * 0.012 : 0);
    // Build boot/sneaker directly oriented along +Z (heel at z=-0.062, chunky toe forward)
    const [su0, sv0, su1, sv1] = shoeUV;
    const sPos = [];
    const sUv = [];
    const sIdx = [];
    const zSlices = [
      { z: -0.062, rx: shoeW * 0.90, yBot: 0.0, yTop: 0.098 + soleH * 0.25, v: 0.08 },
      { z: 0.016, rx: shoeW * 0.96, yBot: 0.0, yTop: 0.104 + soleH * 0.25, v: 0.35 },
      { z: 0.098, rx: shoeW * 1.06, yBot: 0.0, yTop: 0.088 + soleH * 0.35, v: 0.65 },
      { z: 0.162, rx: shoeW * 1.02, yBot: 0.0, yTop: 0.076 + soleH * 0.45, v: 0.86 },
      { z: -0.062 + shoeLen, rx: shoeW * 0.74, yBot: 0.008, yTop: 0.054 + soleH * 0.55, v: 1.0 },
    ];
    const sSegs = 8;
    const sCols = sSegs + 1;
    for (let r = 0; r < zSlices.length; r++) {
      const sl = zSlices[r];
      const cy = (sl.yBot + sl.yTop) * 0.5;
      const ry = (sl.yTop - sl.yBot) * 0.5;
      const av = sv0 + (sv1 - sv0) * sl.v;
      for (let s = 0; s <= sSegs; s++) {
        const uLocal = s / sSegs;
        const th = uLocal * Math.PI * 2;
        const x = footCx - Math.sin(th) * sl.rx;
        // Flat sole bottom
        const rawY = cy - Math.cos(th) * ry;
        const y = Math.cos(th) > 0.35 ? sl.yBot : rawY;
        const au = su0 + (su1 - su0) * uLocal;
        sPos.push(x, y, sl.z);
        sUv.push(au, av);
      }
    }
    for (let r = 0; r < zSlices.length - 1; r++) {
      for (let s = 0; s < sSegs; s++) {
        const a = r * sCols + s;
        const b = a + 1;
        const c = (r + 1) * sCols + s;
        const d = c + 1;
        // Facing +Z as r increases -> outward winding is (a, c, b), (b, c, d)
        sIdx.push(a, c, b);
        sIdx.push(b, c, d);
      }
    }
    // Cap heel (r=0, facing -Z) & toe (r=last, facing +Z)
    const heelC = sPos.length / 3;
    sPos.push(footCx, 0.052, -0.062);
    sUv.push((su0 + su1) * 0.5, sv0);
    for (let s = 0; s < sSegs; s++) sIdx.push(heelC, s, s + 1);
    const tStart = (zSlices.length - 1) * sCols;
    const toeC = sPos.length / 3;
    sPos.push(footCx, 0.042, -0.062 + shoeLen);
    sUv.push((su0 + su1) * 0.5, sv1);
    for (let s = 0; s < sSegs; s++) sIdx.push(toeC, tStart + s + 1, tStart + s);

    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.Float32BufferAttribute(sPos, 3));
    sg.setAttribute("uv", new THREE.Float32BufferAttribute(sUv, 2));
    sg.setIndex(sIdx);
    gb.addRawGeo(sg, [0, 0, 1, 1], [[ankB, 1.0]]);
    sg.dispose();
  }

  return gb.build();
}

function buildExtrasGeometry(look, P) {
  const gb = createGeomBuilder();
  const hs = P.headScale;
  const hairUV = regionUV("hair");
  const skirtUV = regionUV("skirt");
  const glassUV = regionUV("glasses");
  const hatUV = regionUV("hat");
  const chainUV = regionUV("chain");
  const hardwareUV = regionUV("hardware");
  const pouchUV = regionUV("pouch");
  const hY = (dy) => L.headBaseY + dy * hs;

  // --- 1. Skirts / Dresses (skinned smoothly across high-waisted hips / lHip / rHip!)
  if (SKIRT_BOTTOMS.has(look.bottom)) {
    const bot = look.bottom;
    const lenBot = bot === "midi_skirt" ? 0.39 : bot === "dress" ? 0.58 : 0.65;
    const topY = 1.04;
    const flare = bot === "pleated_skirt" ? 1.50 : bot === "cargo_skirt" ? 1.20 : bot === "midi_skirt" ? 1.32 : 1.30;
    const pleat = bot === "pleated_skirt";

    const skirtW = (u, x, y) => {
      const t = smoothstep(1.02, 0.65, y);
      if (t < 0.05) return [[B.hips, 1.0]];
      const sideBias = Math.max(-1, Math.min(1, x / 0.14));
      const wL = t * 0.65 * Math.max(0, -sideBias + 0.35);
      const wR = t * 0.65 * Math.max(0, sideBias + 0.35);
      const wH = Math.max(0.2, 1.0 - wL - wR);
      return [[B.hips, wH], [B.lHip, wL], [B.rHip, wR]];
    };

    const pleatFn = (theta, u, x, y, z) => {
      if (!pleat) return [x, y, z];
      const t = smoothstep(1.02, lenBot, y);
      const wave = 1 + Math.sin(theta * 14) * 0.075 * t;
      return [x * wave, y, z * wave];
    };

    gb.addTube([
      { y: lenBot, rx: P.hipRx * flare, rz: P.hipRz * (flare * 0.92), oz: -0.014, v: 0.0, wf: skirtW, deform: pleatFn },
      { y: (lenBot + topY) * 0.52, rx: P.hipRx * (0.98 + (flare - 1) * 0.55), rz: P.hipRz * (1.0 + (flare - 1) * 0.45), oz: -0.010, v: 0.5, wf: skirtW, deform: pleatFn },
      { y: topY, rx: P.pelvisRx * 1.03, rz: P.pelvisRz * 1.04, oz: -0.002, v: 1.0, wf: skirtW },
    ], pleat ? 28 : 14, skirtUV, { capBot: false, capTop: false });
  }

  // --- 2. Sculpted 3D Hairstyles (authentic MGS2 multi-strand / layered shells!)
  const style = look.hair;
  const hRing = (dy, rx, rz, oz = 0, cx = 0, v = 0.5) => ({
    y: hY(dy),
    rx: rx * hs,
    rz: rz * hs,
    oz: oz * hs,
    cx: cx * hs,
    v,
    w: [[B.head, 1.0]],
  });

  if (style === "swept") {
    // Forest's actual hair (UTIL_press_concrete_color.jpg):
    // Collar/nape-length brushed-back dark brown hair tucked behind ears,
    // feathered layered flip at the nape — NOT a long cape/doo-rag down his back!
    gb.addTube([
      hRing(0.185, 0.098, 0.110, -0.008, 0, 0.25),
      hRing(0.220, 0.098, 0.112, -0.008, 0, 0.65),
      hRing(0.258, 0.056, 0.068, -0.012, 0, 1.0),
    ], 14, hairUV, { capTop: true });
    // Back/sides sweep ending right above the collar (dy = 0.025)
    gb.addTube([
      hRing(0.028, 0.104, 0.098, -0.026, 0, 0.05),
      hRing(0.105, 0.108, 0.106, -0.018, 0, 0.42),
      hRing(0.182, 0.102, 0.110, -0.010, 0, 0.80),
      hRing(0.225, 0.096, 0.108, -0.008, 0, 0.96),
    ], 12, hairUV, { arcStart: -2.05, arcEnd: 2.05 });
    // Soft feathered layered nape ends flipping gently outward
    for (let i = -2; i <= 2; i++) {
      const ang = i * 0.42;
      const tuft = new THREE.ConeGeometry(0.026 * hs, 0.075 * hs, 5);
      tuft.rotateX(Math.PI + 0.52);
      tuft.rotateY(ang);
      tuft.applyMatrix4(new THREE.Matrix4().makeTranslation(
        -Math.sin(ang) * 0.088 * hs,
        hY(0.025),
        -Math.cos(ang) * 0.108 * hs - 0.016 * hs
      ));
      gb.addRawGeo(tuft, hairUV, [[B.head, 1.0]]);
      tuft.dispose();
    }
    // Slight swept-back crown volume above forehead
    const crown = new THREE.SphereGeometry(0.068 * hs, 10, 6);
    crown.scale(1.32, 0.48, 1.25);
    crown.applyMatrix4(new THREE.Matrix4().makeTranslation(0, hY(0.232), 0.018 * hs));
    gb.addRawGeo(crown, hairUV, [[B.head, 1.0]]);
    crown.dispose();
  } else if (style === "long" || style === "wolf_cut") {
    const isWolf = style === "wolf_cut";
    const neckDrop = isWolf ? -0.11 : -0.18;
    const hairW = (u, x, y) => {
      const t = smoothstep(L.headBaseY + 0.02, L.headBaseY - 0.14, y);
      return [[B.head, 1 - t * 0.65], [B.chest, t * 0.65]];
    };
    // Fitted top crown cap sitting cleanly above eyebrows
    gb.addTube([
      hRing(0.185, 0.098, 0.108, -0.008, 0, 0.35),
      hRing(0.218, 0.098, 0.110, -0.008, 0, 0.72),
      hRing(0.258, 0.052, 0.062, -0.012, 0, 1.0),
    ], 12, hairUV, { capTop: true });
    // Open back+sides drape leaving the ENTIRE front face 100% unobstructed!
    gb.addTube([
      { ...hRing(neckDrop, isWolf ? 0.118 : 0.124, isWolf ? 0.088 : 0.086, -0.052, 0, 0.0), wf: hairW, deform: (t, u, x, y, z) => [x * (1 + Math.sin(t * 7) * 0.05), y, z] },
      { ...hRing(-0.02, isWolf ? 0.126 : 0.120, 0.098, -0.036, 0, 0.35), wf: hairW },
      { ...hRing(0.115, isWolf ? 0.120 : 0.108, 0.108, -0.018, 0, 0.70) },
      { ...hRing(0.205, isWolf ? 0.110 : 0.102, 0.110, -0.008, 0, 0.94) },
    ], 14, hairUV, { arcStart: -2.08, arcEnd: 2.08 });
    if (isWolf) {
      for (const s of [-1, 1]) {
        const strand = new THREE.ConeGeometry(0.024 * hs, 0.12 * hs, 5);
        strand.rotateX(Math.PI + 0.12);
        strand.rotateZ(s * 0.22);
        strand.applyMatrix4(new THREE.Matrix4().makeTranslation(s * 0.078 * hs, hY(0.12), 0.048 * hs));
        gb.addRawGeo(strand, hairUV, [[B.head, 1.0]]);
        strand.dispose();
      }
    }
  } else if (style === "bob") {
    // Fitted top crown cap
    gb.addTube([
      hRing(0.185, 0.098, 0.108, -0.008, 0, 0.35),
      hRing(0.220, 0.102, 0.112, -0.008, 0, 0.75),
      hRing(0.258, 0.050, 0.060, -0.010, 0, 1.0),
    ], 12, hairUV, { capTop: true });
    // Open back+sides jaw-length bob leaving the entire face completely clear!
    gb.addTube([
      hRing(0.025, 0.106, 0.100, -0.026, 0, 0.05),
      hRing(0.115, 0.114, 0.110, -0.016, 0, 0.50),
      hRing(0.205, 0.104, 0.110, -0.008, 0, 0.92),
    ], 14, hairUV, { arcStart: -2.02, arcEnd: 2.02 });
    // High neat bangs strictly ABOVE the eyebrows
    const bangs = new THREE.BoxGeometry(0.132 * hs, 0.026 * hs, 0.024 * hs);
    bangs.applyMatrix4(new THREE.Matrix4().makeTranslation(0, hY(0.208), 0.088 * hs));
    gb.addRawGeo(bangs, hairUV, [[B.head, 1.0]]);
    bangs.dispose();
  } else if (style === "ponytail" || style === "high_pony" || style === "bun" || style === "space_buns" || style === "braids") {
    // Sleek fitted hair cap (raised strictly above eyebrows!)
    gb.addTube([
      hRing(0.182, 0.096, 0.108, -0.008, 0, 0.25),
      hRing(0.215, 0.096, 0.108, -0.008, 0, 0.68),
      hRing(0.256, 0.052, 0.058, -0.010, 0, 1.0),
    ], 12, hairUV, { capTop: true });

    if (style === "ponytail" || style === "high_pony") {
      const high = style === "high_pony";
      const py = high ? 0.235 : 0.17;
      const tailGeo = new THREE.ConeGeometry(0.042 * hs, (high ? 0.28 : 0.22) * hs, 8);
      tailGeo.rotateX(Math.PI - 0.34);
      tailGeo.applyMatrix4(new THREE.Matrix4().makeTranslation(0, hY(py - 0.11), -0.14 * hs));
      gb.addRawGeo(tailGeo, hairUV, [[B.head, 0.72], [B.chest, 0.28]]);
      tailGeo.dispose();
    } else if (style === "bun") {
      const bun = new THREE.SphereGeometry(0.058 * hs, 9, 7);
      bun.applyMatrix4(new THREE.Matrix4().makeTranslation(0, hY(0.25), -0.09 * hs));
      gb.addRawGeo(bun, hairUV, [[B.head, 1.0]]);
      bun.dispose();
    } else if (style === "space_buns") {
      for (const s of [-1, 1]) {
        const sb = new THREE.SphereGeometry(0.050 * hs, 8, 6);
        sb.applyMatrix4(new THREE.Matrix4().makeTranslation(s * 0.088 * hs, hY(0.252), -0.025 * hs));
        gb.addRawGeo(sb, hairUV, [[B.head, 1.0]]);
        sb.dispose();
      }
    } else if (style === "braids") {
      for (const s of [-1, 1]) {
        const br = new THREE.CylinderGeometry(0.024 * hs, 0.015 * hs, 0.38 * hs, 6);
        br.rotateZ(s * -0.12);
        br.rotateX(-0.08);
        br.applyMatrix4(new THREE.Matrix4().makeTranslation(s * 0.095 * hs, hY(-0.02), -0.03 * hs));
        gb.addRawGeo(br, hairUV, [[B.head, 0.5], [B.chest, 0.5]]);
        br.dispose();
      }
    }
  } else if (style === "curly") {
    const puff = new THREE.DodecahedronGeometry(0.116 * hs, 1);
    puff.scale(1.06, 0.88, 1.06);
    puff.applyMatrix4(new THREE.Matrix4().makeTranslation(0, hY(0.195), -0.015 * hs));
    gb.addRawGeo(puff, hairUV, [[B.head, 1.0]]);
    puff.dispose();
  } else if (style === "short" || style === "undercut" || style === "pixie") {
    const vol = style === "pixie" ? 0.104 : 0.100;
    gb.addTube([
      hRing(0.188, vol * 0.94, 0.108, -0.008, 0, 0.15),
      hRing(0.218, vol, 0.112, -0.006, 0, 0.65),
      hRing(0.260, 0.056, 0.066, -0.008, 0, 1.0),
    ], 12, hairUV, { capTop: true });
    if (style === "pixie" || style === "undercut") {
      const tuft = new THREE.SphereGeometry(0.05 * hs, 7, 5);
      tuft.scale(1.3, 0.55, 1.2);
      tuft.applyMatrix4(new THREE.Matrix4().makeTranslation(style === "pixie" ? 0.02 * hs : 0, hY(0.242), 0.048 * hs));
      gb.addRawGeo(tuft, hairUV, [[B.head, 1.0]]);
      tuft.dispose();
    }
  } else if (style === "spiky" || style === "mohawk_fade") {
    // Bold JSR / industrial punk sculpted hair spikes!
    gb.addTube([
      hRing(0.188, 0.096, 0.108, -0.008, 0, 0.20),
      hRing(0.222, 0.096, 0.110, -0.006, 0, 0.70),
      hRing(0.256, 0.048, 0.058, -0.008, 0, 1.0),
    ], 12, hairUV, { capTop: true });
    const spikes = style === "mohawk_fade"
      ? [
          [0, 0.268, 0.055, 0.25, 0, 0.030, 0.088],
          [0, 0.280, 0.005, -0.05, 0, 0.032, 0.098],
          [0, 0.268, -0.048, -0.35, 0, 0.030, 0.090],
          [0, 0.232, -0.090, -0.78, 0, 0.026, 0.080],
        ]
      : [
          [0, 0.268, 0.048, 0.38, 0, 0.032, 0.084],
          [-0.052, 0.256, 0.024, 0.22, 0.45, 0.030, 0.082],
          [0.052, 0.256, 0.024, 0.22, -0.45, 0.030, 0.082],
          [-0.048, 0.254, -0.036, -0.32, 0.40, 0.030, 0.084],
          [0.048, 0.254, -0.036, -0.32, -0.40, 0.030, 0.084],
          [0, 0.270, -0.025, -0.20, 0, 0.034, 0.088],
        ];
    for (const [sx, sy, sz, rx, rz, rad, len] of spikes) {
      const sp = new THREE.ConeGeometry(rad * hs, len * hs, 5);
      sp.rotateX(rx);
      sp.rotateZ(rz);
      sp.applyMatrix4(new THREE.Matrix4().makeTranslation(sx * hs, hY(sy), sz * hs));
      gb.addRawGeo(sp, hairUV, [[B.head, 1.0]]);
      sp.dispose();
    }
  } else if (style === "mullet") {
    // Classic Berlin dark-techno / EBM mullet: swept textured crown + flared feathered nape!
    gb.addTube([
      hRing(0.186, 0.098, 0.110, -0.008, 0, 0.25),
      hRing(0.222, 0.100, 0.114, -0.006, 0, 0.72),
      hRing(0.260, 0.054, 0.066, -0.008, 0, 1.0),
    ], 12, hairUV, { capTop: true });
    const mulletW = (u, x, y) => {
      const t = smoothstep(L.headBaseY + 0.03, L.headBaseY - 0.10, y);
      return [[B.head, 1 - t * 0.55], [B.chest, t * 0.55]];
    };
    gb.addTube([
      { ...hRing(-0.085, 0.105, 0.082, -0.052, 0, 0.0), wf: mulletW },
      { ...hRing(0.015, 0.108, 0.095, -0.036, 0, 0.35), wf: mulletW },
      hRing(0.118, 0.104, 0.106, -0.020, 0, 0.70),
      hRing(0.208, 0.098, 0.110, -0.008, 0, 0.94),
    ], 12, hairUV, { arcStart: -1.65, arcEnd: 1.65 });
    for (let i = -2; i <= 2; i++) {
      const ang = i * 0.36;
      const tail = new THREE.ConeGeometry(0.024 * hs, 0.095 * hs, 5);
      tail.rotateX(Math.PI + 0.42);
      tail.rotateY(ang);
      tail.applyMatrix4(new THREE.Matrix4().makeTranslation(
        -Math.sin(ang) * 0.084 * hs,
        hY(-0.075),
        -Math.cos(ang) * 0.108 * hs - 0.022 * hs
      ));
      gb.addRawGeo(tail, hairUV, [[B.head, 0.55], [B.chest, 0.45]]);
      tail.dispose();
    }
  } else if (style === "twin_tails") {
    // High dramatic Jet Set Radio twin rave tails!
    gb.addTube([
      hRing(0.184, 0.096, 0.108, -0.008, 0, 0.25),
      hRing(0.218, 0.098, 0.110, -0.008, 0, 0.68),
      hRing(0.258, 0.052, 0.060, -0.010, 0, 1.0),
    ], 12, hairUV, { capTop: true });
    for (const s of [-1, 1]) {
      const tail = new THREE.ConeGeometry(0.044 * hs, 0.34 * hs, 7);
      tail.rotateX(Math.PI - 0.28);
      tail.rotateZ(s * -0.44);
      tail.applyMatrix4(new THREE.Matrix4().makeTranslation(s * 0.145 * hs, hY(0.12), -0.075 * hs));
      gb.addRawGeo(tail, hairUV, [[B.head, 0.72], [B.chest, 0.28]]);
      tail.dispose();
    }
  }

  // --- 3. Hats (bucket / cap / beanie)
  if (look.hat === "beanie") {
    gb.addTube([
      hRing(0.155, 0.100, 0.112, -0.004, 0, 0.0),
      hRing(0.23, 0.094, 0.104, -0.010, 0, 0.6),
      hRing(0.295, 0.042, 0.048, -0.026, 0, 1.0),
    ], 12, hatUV, { capTop: true });
  } else if (look.hat === "bucket") {
    gb.addTube([
      hRing(0.150, 0.152, 0.160, 0.004, 0, 0.0),
      hRing(0.180, 0.104, 0.114, 0.0, 0, 0.3),
      hRing(0.245, 0.094, 0.104, -0.004, 0, 0.85),
      hRing(0.258, 0.048, 0.056, -0.006, 0, 1.0),
    ], 14, hatUV, { capTop: true });
  } else if (look.hat === "cap") {
    gb.addTube([
      hRing(0.160, 0.100, 0.112, -0.002, 0, 0.1),
      hRing(0.235, 0.088, 0.098, -0.006, 0, 0.7),
      hRing(0.262, 0.036, 0.042, -0.008, 0, 1.0),
    ], 12, hatUV, { capTop: true });
    const brim = new THREE.BoxGeometry(0.145 * hs, 0.012 * hs, 0.105 * hs);
    brim.applyMatrix4(new THREE.Matrix4().makeTranslation(0, hY(0.168), 0.125 * hs));
    gb.addRawGeo(brim, hatUV, [[B.head, 1.0]]);
    brim.dispose();
  }

  // --- 4. Sleek Dark-Club Wraparound Sunglasses (slim frames — never a LEGO brick!) & JSR Goggles
  if (look.glasses) {
    const bridge = new THREE.BoxGeometry(0.024 * hs, 0.006 * hs, 0.010 * hs);
    bridge.applyMatrix4(new THREE.Matrix4().makeTranslation(0, hY(L.eyeDy + 0.005), 0.114 * hs));
    gb.addRawGeo(bridge, glassUV, [[B.head, 1.0]]);
    bridge.dispose();
    for (const s of [-1, 1]) {
      const lens = new THREE.BoxGeometry(0.058 * hs, 0.022 * hs, 0.010 * hs);
      lens.rotateY(s * -0.18);
      lens.applyMatrix4(new THREE.Matrix4().makeTranslation(s * 0.037 * hs, hY(L.eyeDy), 0.110 * hs));
      gb.addRawGeo(lens, glassUV, [[B.head, 1.0]]);
      lens.dispose();
      const arm = new THREE.BoxGeometry(0.006 * hs, 0.008 * hs, 0.106 * hs);
      arm.applyMatrix4(new THREE.Matrix4().makeTranslation(s * 0.080 * hs, hY(L.eyeDy + 0.004), 0.056 * hs));
      gb.addRawGeo(arm, glassUV, [[B.head, 1.0]]);
      arm.dispose();
    }
  }

  if (look.goggles) {
    // Iconic Jet Set Radio chrome-rimmed visor goggles pushed up on forehead!
    const strap = new THREE.TorusGeometry(0.102 * hs, 0.010 * hs, 5, 14);
    strap.rotateX(Math.PI / 2);
    strap.applyMatrix4(new THREE.Matrix4().makeTranslation(0, hY(0.192), -0.004 * hs));
    gb.addRawGeo(strap, hardwareUV, [[B.head, 1.0]]);
    strap.dispose();
    for (const s of [-1, 1]) {
      const rim = new THREE.CylinderGeometry(0.034 * hs, 0.036 * hs, 0.022 * hs, 8);
      rim.rotateX(Math.PI / 2 - 0.16);
      rim.rotateY(s * 0.24);
      rim.applyMatrix4(new THREE.Matrix4().makeTranslation(s * 0.040 * hs, hY(0.196), 0.104 * hs));
      gb.addRawGeo(rim, chainUV, [[B.head, 1.0]]);
      rim.dispose();
      const lens = new THREE.CylinderGeometry(0.026 * hs, 0.026 * hs, 0.025 * hs, 8);
      lens.rotateX(Math.PI / 2 - 0.16);
      lens.rotateY(s * 0.24);
      lens.applyMatrix4(new THREE.Matrix4().makeTranslation(s * 0.040 * hs, hY(0.196), 0.106 * hs));
      gb.addRawGeo(lens, glassUV, [[B.head, 1.0]]);
      lens.dispose();
    }
  }

  // --- 5. 3D Sculpted Silver Chain Necklaces (Cuban / Layered / Dog-Tag)
  if (look.chain) {
    const chainW = [[B.chest, 0.80], [B.neck, 0.20]];
    const jOff = JACKET_TOPS.has(look.top) ? 0.022 : 0.0;
    const zFront = P.chestRz * (look.gender === "f" ? 0.98 : 1.05) + 0.016 + jOff;
    const xSide = P.neckRx * 1.42;
    const zBack = -(P.neckRz * 1.18 + 0.010);
    const makeNeckChain = (dipY, rad, dipZBoost = 0) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 1.495, zBack),
        new THREE.Vector3(-xSide, 1.482, 0.015),
        new THREE.Vector3(-xSide * 0.65, (1.47 + dipY) * 0.5, zFront * 0.90 + dipZBoost),
        new THREE.Vector3(0, dipY, zFront + dipZBoost),
        new THREE.Vector3(xSide * 0.65, (1.47 + dipY) * 0.5, zFront * 0.90 + dipZBoost),
        new THREE.Vector3(xSide, 1.482, 0.015),
      ], true);
      const tGeo = new THREE.TubeGeometry(curve, 18, rad, 5, true);
      gb.addRawGeo(tGeo, chainUV, chainW);
      tGeo.dispose();
    };
    const cStyle = look.chainStyle || "cuban";
    if (cStyle === "cuban") {
      makeNeckChain(1.375, 0.0125, 0.008);
    } else if (cStyle === "layered") {
      makeNeckChain(1.412, 0.0095, 0.004);
      makeNeckChain(1.318, 0.0080, 0.014);
    } else {
      // EBM steel dog-tag / padlock pendant chain!
      makeNeckChain(1.335, 0.0075, 0.010);
      const tag = new THREE.BoxGeometry(0.032, 0.050, 0.010);
      tag.applyMatrix4(new THREE.Matrix4().makeTranslation(0, 1.310, zFront + 0.016));
      gb.addRawGeo(tag, chainUV, [[B.chest, 1.0]]);
      tag.dispose();
    }
  }

  // --- 6. 3D Draped Silver Pant / Wallet Chain (JSR / EBM street detail!)
  if (look.pantChain) {
    const px = P.hipRx * (BAGGY_BOTTOMS.has(look.bottom) ? 1.18 : 1.08) + 0.012;
    const pCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(px * 0.86, 1.02, 0.075),
      new THREE.Vector3(px * 1.12, 0.84, 0.045),
      new THREE.Vector3(px * 1.14, 0.78, -0.005),
      new THREE.Vector3(px * 1.08, 0.86, -0.055),
      new THREE.Vector3(px * 0.82, 1.00, -0.068),
    ]);
    const pcGeo = new THREE.TubeGeometry(pCurve, 12, 0.007, 4, false);
    gb.addRawGeo(pcGeo, chainUV, [[B.hips, 0.55], [B.rHip, 0.45]]);
    pcGeo.dispose();
  }

  // --- 7. 3D Oversized Neck Headphones (Jet Set Radio / club producer silhouette!)
  if (look.neckPhones && !look.isDJ) {
    const npW = [[B.chest, 0.82], [B.neck, 0.18]];
    const band = new THREE.TorusGeometry(0.095, 0.011, 5, 12, Math.PI * 1.25);
    band.rotateX(Math.PI / 2 + 0.28);
    band.rotateZ(-Math.PI * 0.125);
    band.applyMatrix4(new THREE.Matrix4().makeTranslation(0, 1.475, -0.005));
    gb.addRawGeo(band, hardwareUV, npW);
    band.dispose();
    for (const s of [-1, 1]) {
      const cup = new THREE.CylinderGeometry(0.038, 0.038, 0.028, 8);
      cup.rotateZ(Math.PI / 2 - s * 0.35);
      cup.rotateY(s * 0.32);
      cup.applyMatrix4(new THREE.Matrix4().makeTranslation(s * 0.088, 1.438, 0.088));
      gb.addRawGeo(cup, pouchUV, npW);
      cup.dispose();
    }
  }

  // --- 8. 3D Crossbody Tactical Sling Pouch relief
  if (look.bag) {
    const pouch = new THREE.BoxGeometry(0.115, 0.082, 0.046);
    pouch.rotateY(-0.55);
    pouch.applyMatrix4(new THREE.Matrix4().makeTranslation(P.hipRx * 0.92, 1.05, 0.065));
    gb.addRawGeo(pouch, pouchUV, [[B.hips, 0.55], [B.spine, 0.45]]);
    pouch.dispose();
  }

  // --- 8b. Layered 3D Open Jacket / Cropped Vest Shell & Hanging JSR Webbing Straps!
  // Gives real graphic outer-garment silhouette depth without any extra draw calls!
  if (look.top === "cropped_jacket" || look.top === "cropped_vest" || look.top === "leather") {
    const torsoUV = regionUV("torso");
    const hemY = look.top === "cropped_jacket" ? L.underbustY - 0.025
      : look.top === "cropped_vest" ? (look.gender === "f" ? L.underbustY - 0.03 : L.waistY - 0.03)
      : L.beltY - 0.01;
    const pad = look.top === "cropped_jacket" ? 1.18 : 1.14;
    // Open-front layered garment shell wrapping back + sides + flared open front lapels!
    gb.addTube([
      { y: hemY, rx: P.ribRx * (pad + 0.05), rz: P.ribRz * (pad + 0.04), oz: -0.004, v: (hemY - L.torsoBot) / (L.torsoTop - L.torsoBot), w: [[B.spine, 0.55], [B.chest, 0.45]] },
      { y: (hemY + 1.40) * 0.5, rx: P.chestRx * pad, rz: P.chestRz * pad, oz: 0.004, v: ((hemY + 1.40) * 0.5 - L.torsoBot) / (L.torsoTop - L.torsoBot), w: [[B.spine, 0.20], [B.chest, 0.80]] },
      { y: 1.43, rx: P.shoulderRx * (pad - 0.02), rz: P.shoulderRz * pad, oz: 0.0, v: (1.43 - L.torsoBot) / (L.torsoTop - L.torsoBot), w: [[B.chest, 0.90], [B.neck, 0.10]] },
    ], 12, torsoUV, { arcStart: -2.42, arcEnd: 2.42 });
  }

  if (look.bottom === "baggy_camo" || look.bottom === "jsr_cargo") {
    // Hanging JSR/industrial belt webbing tail & tactical knee-strap loops on side of baggy pants!
    const beltTail = new THREE.BoxGeometry(0.028, 0.24, 0.010);
    beltTail.rotateZ(0.14);
    beltTail.applyMatrix4(new THREE.Matrix4().makeTranslation(-P.hipRx * 0.65, 0.90, P.hipRz * 1.15));
    gb.addRawGeo(beltTail, hardwareUV, [[B.hips, 0.72], [B.lHip, 0.28]]);
    beltTail.dispose();
  }

  // --- 9. DJ Forest Ribbed MA-1 Bomber Collar (snug knit stand-up collar)
  if (look.isDJ) {
    const collar = new THREE.TorusGeometry(0.072, 0.018, 6, 14);
    collar.rotateX(Math.PI / 2);
    collar.applyMatrix4(new THREE.Matrix4().makeTranslation(0, 1.488, -0.004));
    gb.addRawGeo(collar, hardwareUV, [[B.chest, 0.65], [B.neck, 0.35]]);
    collar.dispose();
  }

  return gb.build();
}

// ---------------------------------------------------------------------------
// Skeleton & Material Cache
// ---------------------------------------------------------------------------

const atlasCache = new Map();
const geoCache = new Map();

function getLookAssets(look) {
  let cached = atlasCache.get(look.id);
  if (!cached) {
    const map = paintCharacterAtlas(look, L);
    const specularMap = paintCharacterSpecMap(look);
    cached = { map, specularMap };
    atlasCache.set(look.id, cached);
  }
  return cached;
}

function getBuildGeo(look) {
  const topClass =
    look.top === "bomber" ? "bm" :
    look.top === "cropped_jacket" ? "cj" :
    look.top === "cropped_vest" ? "cv" :
    look.top === "hoodie" ? "hd" :
    JACKET_TOPS.has(look.top) ? "jk" :
    look.top === "oversized_tee" ? "ot" :
    (look.top === "shirtless" || look.top === "tank" || look.top === "muscle_tank") ? "tk" :
    "st";
  const botClass =
    (look.bottom === "baggy_camo" || look.bottom === "jsr_cargo") ? "jf" :
    look.bottom === "parachute" ? "pr" :
    look.bottom === "wide_trousers" ? "wt" :
    look.bottom === "cargo" ? "cg" :
    "sk";
  const shoeClass =
    look.shoes === "platform" ? "pl" :
    look.shoes === "chunky_sneaker" ? "cs" :
    look.shoes === "combat" ? "cb" :
    "sn";
  const key = [
    look.isDJ ? "dj" : "cr",
    look.gender,
    look.build,
    topClass,
    botClass,
    shoeClass,
    look.armWarmers ? "aw" : "no",
    look.gender === "f" ? Math.round((look.bust || 0.02) * 200) : 0,
  ].join("_");
  let bodyGeo = geoCache.get(key);
  if (!bodyGeo) {
    bodyGeo = buildBodyGeometry(look, getProportions(look));
    geoCache.set(key, bodyGeo);
  }
  return bodyGeo;
}

function buildRig(look, opts = {}) {
  const { scale = 1.0, contactAOTex = null, isDJ = false, isBouncer = false } = opts;
  const P = getProportions(look);
  const { map, specularMap } = getLookAssets(look);
  const bodyGeo = getBuildGeo(look);
  const extrasGeo = buildExtrasGeometry(look, P);

  const root = new THREE.Group();
  root.scale.set(
    scale * (P.scaleX || 1.0),
    scale * (P.scaleY || 1.0),
    scale * (P.scaleZ || 1.0)
  );

  // Soft grounded radial contact AO decal
  if (contactAOTex) {
    const ao = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.95),
      new THREE.MeshBasicMaterial({
        map: contactAOTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    ao.rotation.x = -Math.PI / 2;
    ao.position.y = 0.018;
    root.add(ao);
  }

  // Build 17-bone articulated skeleton
  const mkBone = (name, x, y, z) => {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.set(x, y, z);
    return bone;
  };

  const hips = mkBone("hips", 0, L.hipsY, 0);
  const spine = mkBone("spine", 0, 0.13, 0);
  const chest = mkBone("chest", 0, 0.18, 0);
  const neck = mkBone("neck", 0, 0.20, 0);
  const head = mkBone("head", 0, 0.04, 0);

  const lShoulder = mkBone("lShoulder", -P.shoulderX, 0.148, 0);
  const lElbow = mkBone("lElbow", 0, -0.268, 0);
  const lWrist = mkBone("lWrist", 0, -0.26, 0);

  const rShoulder = mkBone("rShoulder", P.shoulderX, 0.148, 0);
  const rElbow = mkBone("rElbow", 0, -0.268, 0);
  const rWrist = mkBone("rWrist", 0, -0.26, 0);

  const lHip = mkBone("lHip", -P.hipX, -0.02, 0);
  const lKnee = mkBone("lKnee", 0, -0.43, 0);
  const lAnkle = mkBone("lAnkle", 0, -0.445, 0);

  const rHip = mkBone("rHip", P.hipX, -0.02, 0);
  const rKnee = mkBone("rKnee", 0, -0.43, 0);
  const rAnkle = mkBone("rAnkle", 0, -0.445, 0);

  hips.add(spine);
  spine.add(chest);
  chest.add(neck);
  neck.add(head);

  chest.add(lShoulder);
  lShoulder.add(lElbow);
  lElbow.add(lWrist);

  chest.add(rShoulder);
  rShoulder.add(rElbow);
  rElbow.add(rWrist);

  hips.add(lHip);
  lHip.add(lKnee);
  lKnee.add(lAnkle);

  hips.add(rHip);
  rHip.add(rKnee);
  rKnee.add(rAnkle);

  const bones = [
    hips, spine, chest, neck, head,
    lShoulder, lElbow, lWrist,
    rShoulder, rElbow, rWrist,
    lHip, lKnee, lAnkle,
    rHip, rKnee, rAnkle,
  ];
  const skeleton = new THREE.Skeleton(bones);

  // Gritty Silent Hill 2 / PS2 smooth Phong shading with matte specularMap (ZERO plastic cel-shaded LEGO look!)
  const baseMatOpts = {
    map,
    specularMap,
    specular: new THREE.Color(0x4c5250),
    shininess: 13,
    emissive: isDJ ? new THREE.Color(0x070809) : new THREE.Color(0x050607),
    emissiveIntensity: 0.26,
  };
  const bodyMat = new THREE.MeshPhongMaterial(baseMatOpts);
  const extrasMat = new THREE.MeshPhongMaterial({
    ...baseMatOpts,
    side: THREE.DoubleSide,
  });

  const bodyMesh = new THREE.SkinnedMesh(bodyGeo, bodyMat);
  bodyMesh.add(hips);
  bodyMesh.bind(skeleton);
  bodyMesh.frustumCulled = false;
  root.add(bodyMesh);

  const extrasMesh = new THREE.SkinnedMesh(extrasGeo, extrasMat);
  extrasMesh.bind(skeleton);
  extrasMesh.frustumCulled = false;
  root.add(extrasMesh);

  // Forest DJ studio headphones attached on head bone (all-black matte studio cans — NO gray, NO red!)
  if (isDJ) {
    const hpMat = new THREE.MeshPhongMaterial({ color: 0x131518, specular: 0x2a2e32, shininess: 16 });
    const bandMat = new THREE.MeshPhongMaterial({ color: 0x1e2125, specular: 0x2e3236, shininess: 18 });
    const hpBand = new THREE.Mesh(new THREE.TorusGeometry(0.104, 0.011, 6, 14, Math.PI), bandMat);
    hpBand.position.set(0, 0.175, 0.004);
    head.add(hpBand);
    const lCup = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.032, 10), hpMat);
    lCup.rotation.z = Math.PI / 2;
    lCup.position.set(-0.106, 0.132, 0.004);
    head.add(lCup);
    const rCup = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.032, 10), hpMat);
    rCup.rotation.z = Math.PI / 2;
    rCup.rotation.y = -0.35;
    rCup.position.set(0.112, 0.110, -0.032);
    head.add(rCup);
  }

  // Bouncer tactical vest + crisp back badge attached to chest bone (matte gritty Phong)
  if (isBouncer) {
    const vestMat = new THREE.MeshPhongMaterial({ color: 0x15171b, specular: 0x202428, shininess: 10 });
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.27), vestMat);
    vest.position.set(0, 0.04, 0);
    chest.add(vest);
    const backBadge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.06),
      new THREE.MeshBasicMaterial({ color: 0xcac4b8 })
    );
    backBadge.rotation.y = Math.PI;
    backBadge.position.set(0, 0.09, -0.14);
    chest.add(backBadge);
  }

  // Invisible raycast proxy cylinder
  const hitMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.38, 1.9, 6),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.y = 0.95;
  root.add(hitMesh);

  return {
    root,
    bodyMesh,
    extrasMesh,
    skeleton,
    bones: {
      hips, spine, chest, neck, head,
      lShoulder, lElbow, lWrist,
      rShoulder, rElbow, rWrist,
      lHip, lKnee, lAnkle,
      rHip, rKnee, rAnkle,
    },
    // Backwards-compatible aliases
    body: hips,
    torso: chest,
    headPivot: head,
    lArm: lShoulder,
    lFore: lElbow,
    rArm: rShoulder,
    rFore: rElbow,
    lLeg: lHip,
    rLeg: rHip,
    baseBodyY: L.hipsY,
    thighLen: 0.43,
    shinLen: 0.445,
    hipX: P.hipX,
    shoulderX: P.shoulderX,
    look,
    hitMesh,
    yawOffset: 0,
    baseScaleX: scale * (P.scaleX || 1.0),
    baseScaleY: scale * (P.scaleY || 1.0),
    baseScaleZ: scale * (P.scaleZ || 1.0),
  };
}

// ---------------------------------------------------------------------------
// Public Avatar Factories
// ---------------------------------------------------------------------------

export function createDJAvatar(textures) {
  const look = makeSpecialLook("dj");
  const rig = buildRig(look, {
    scale: 1.07,
    isDJ: true,
    contactAOTex: textures.contactAO,
  });

  const basePos = new THREE.Vector3(0, 1.0, -6.35);
  let blindTimer = 0;
  let djMode = "pace_dance"; // pace_dance | lever_pull | mixing
  let modeTimer = 5.4;
  let leverActionTimer = 0;
  let leverPos = 0.56;    // 0 = pulled back (idle/breakdown), 1 = slammed forward (afterburner/drop)
  let leverTarget = 0.56;
  let currentYaw = 0;
  let paceAngle = 0.25;
  let paceDir = 1;        // +1 / -1 circular pacing direction around booth deck
  let pumpVariant = 0;    // 0 = double-arm chest pump | 1 = alternating piston pump | 2 = crowd pump + cue hand
  let prevIsDrop = false;
  let prevEqKill = false;
  let curPosX = 0;
  let curPosZ = -0.34;

  function setBasePosition(vec) {
    if (!vec) return;
    basePos.copy(vec);
    rig.root.position.set(basePos.x + curPosX, basePos.y, basePos.z + curPosZ);
  }

  function triggerBlind(dur = 2.5) {
    blindTimer = Math.max(blindTimer, dur);
  }

  function reset() {
    blindTimer = 0;
    djMode = "pace_dance";
    modeTimer = 5.2 + Math.random() * 3.0;
    leverActionTimer = 0;
    leverPos = 0.56;
    leverTarget = 0.56;
    currentYaw = 0;
    paceAngle = 0.2;
    paceDir = Math.random() < 0.5 ? 1 : -1;
    pumpVariant = 0;
    prevIsDrop = false;
    prevEqKill = false;
    curPosX = Math.sin(paceAngle) * 0.68;
    curPosZ = 0.14 + Math.cos(paceAngle) * 0.18;
    rig.root.position.set(basePos.x + curPosX, basePos.y, basePos.z + curPosZ);
    rig.root.rotation.y = 0;
    if (rig.bodyMesh?.material?.emissive) {
      rig.bodyMesh.material.emissive.setHex(0x0b0c0e);
      rig.bodyMesh.material.emissiveIntensity = 0.34;
    }
    if (rig.extrasMesh?.material?.emissive) {
      rig.extrasMesh.material.emissive.setHex(0x0b0c0e);
      rig.extrasMesh.material.emissiveIntensity = 0.34;
    }
  }

  function lerpAngle(cur, target, alpha) {
    let diff = target - cur;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return cur + diff * alpha;
  }

  /**
   * Custom circular-pacing DJ dance favoring rhythmic arm-pumping & heavy bobbing head!
   * Forest paces continuously in a circle behind the console without ever turning his back.
   */
  function sampleDjPacePumpPose(beatFloat, energy, isDrop, variant, pDir, rusherAlert, elapsedSec) {
    const ph = ((beatFloat % 1) + 1) % 1;
    const kickDrop = (bf) => {
      const p = ((bf % 1) + 1) % 1;
      if (p < 0.09) return Math.sin((p / 0.09) * (Math.PI * 0.5));
      const t = (p - 0.09) / 0.62;
      return t >= 1 ? 0 : Math.pow(Math.cos(t * Math.PI * 0.5), 1.6);
    };
    const kd = kickDrop(beatFloat);
    const kdS = kickDrop(beatFloat - 0.05);
    const kdH = kickDrop(beatFloat - 0.13);
    const b = beatFloat * Math.PI * 2;
    const h = beatFloat * Math.PI;
    const bar = beatFloat * Math.PI * 0.5;
    const ph2 = ((beatFloat % 2) + 2) % 2;
    const snare = ph2 >= 0.90 && ph2 <= 1.65 ? kickDrop(ph2 - 1.0) : 0;
    const drive = (0.88 + energy * 0.25) * (isDrop ? 1.18 : 1.0);

    // Rhythmic walking/pacing stride synchronized to the beat so feet step cleanly around the circle!
    const stride = Math.sin(h);
    const strideC = Math.cos(h);
    const lLift = Math.pow(Math.max(0, stride), 1.2);
    const rLift = Math.pow(Math.max(0, -stride), 1.2);
    const kneeBase = 0.16 + kd * 0.24 * drive;

    // Arm-pumping choreography (3 organic variants, heavy rhythm, fists pumping chest-to-waist)
    let lShRx, lShRy, lShRz, lElRx, lElRy, lElRz, lWrRx;
    let rShRx, rShRy, rShRz, rElRx, rElRy, rElRz, rWrRx;

    if (variant === 0) {
      // Double-arm hyped EBM/techno fist-pump right on every kick & snare!
      const pump = kd * 0.44 * drive + snare * 0.16;
      lShRx = -0.34 - pump * 0.72 + Math.sin(b) * 0.08;
      rShRx = -0.34 - pump * 0.72 - Math.sin(b) * 0.08;
      lShRy = 0.12;
      rShRy = -0.12;
      lShRz = -0.18 - kd * 0.10;
      rShRz = 0.18 + kd * 0.10;
      lElRx = -1.32 + kd * 0.48 - snare * 0.18;
      rElRx = -1.32 + kd * 0.48 - snare * 0.18;
      lElRy = 0.18;
      rElRy = -0.18;
      lElRz = 0.10;
      rElRz = -0.10;
      lWrRx = -0.18 + kd * 0.36;
      rWrRx = -0.18 + kd * 0.36;
    } else if (variant === 1) {
      // Alternating left/right driving piston arm-pumps matching his circular pacing stride!
      const altL = Math.max(0, Math.sin(h + 0.2)) * drive;
      const altR = Math.max(0, -Math.sin(h + 0.2)) * drive;
      lShRx = -0.26 - altL * 0.56 - kd * 0.18;
      rShRx = -0.26 - altR * 0.56 - kd * 0.18;
      lShRy = 0.10 + altL * 0.12;
      rShRy = -0.10 - altR * 0.12;
      lShRz = -0.16 - altL * 0.08;
      rShRz = 0.16 + altR * 0.08;
      lElRx = -1.16 - altL * 0.34 + kd * 0.30;
      rElRx = -1.16 - altR * 0.34 + kd * 0.30;
      lElRy = 0.16 * stride;
      rElRy = 0.16 * stride;
      lElRz = 0.08;
      rElRz = -0.08;
      lWrRx = -0.14 + altL * 0.34;
      rWrRx = -0.14 + altR * 0.34;
    } else {
      // Lead-arm rhythmic crowd pump + off-hand cueing/low-pumping on the pocket!
      const leadPump = kd * 0.54 * drive + snare * 0.14;
      const offPump = snare * 0.34 * drive;
      rShRx = -0.46 - leadPump * 0.68;
      rShRy = -0.12;
      rShRz = 0.20 + kd * 0.12;
      rElRx = -1.26 + kd * 0.52;
      rElRy = -0.14;
      rElRz = -0.08;
      rWrRx = -0.20 + kd * 0.40;

      lShRx = -0.30 - offPump * 0.55 - kd * 0.12;
      lShRy = 0.14;
      lShRz = -0.16 - offPump * 0.08;
      lElRx = -1.28 + offPump * 0.35;
      lElRy = 0.20;
      lElRz = 0.10;
      lWrRx = -0.12 + offPump * 0.28;
    }

    // Clamp shoulders cleanly so arms pump with force below overhead height (never blocks sightlines!)
    lShRx = Math.max(-0.96, lShRx);
    rShRx = Math.max(-0.96, rShRx);

    return {
      rootX: 0,
      rootZ: 0,
      jumpY: 0,
      rootYaw: 0,
      hipsRx: 0.05 + kd * 0.12 * drive,
      hipsRy: -strideC * 0.14 * pDir,
      hipsRz: stride * 0.08,
      spineRx: 0.10 + kdS * 0.13 * drive,
      spineRy: stride * 0.12,
      spineRz: -stride * 0.06,
      chestRx: 0.06 + kdS * 0.12 * drive,
      chestRy: stride * 0.20 * (variant === 1 ? 1.3 : 0.85),
      chestRz: strideC * 0.07,
      // Strong, unmistakable beat-locked head bobbing!
      neckRx: 0.06 + kdS * 0.16 * drive,
      neckRy: 0,
      neckRz: stride * 0.05,
      headRx: 0.04 + kdH * (isDrop ? 0.42 : 0.34) * drive - Math.max(0, ph - 0.55) * 0.14,
      headRy: rusherAlert > 0.25
        ? Math.sin(elapsedSec * 4.5) * 0.42
        : Math.sin(bar) * 0.24 - stride * 0.08,
      headRz: -stride * 0.07,
      lShRx, lShRy, lShRz, lElRx, lElRy, lElRz, lWrRx, lWrRy: 0, lWrRz: 0,
      rShRx, rShRy, rShRz, rElRx, rElRy, rElRz, rWrRx, rWrRy: 0, rWrRz: 0,
      lHipRx: -kneeBase * 0.52 - lLift * 0.34 + rLift * 0.16,
      lHipRy: -0.08,
      lHipRz: -0.05,
      lKneeRx: kneeBase + lLift * 0.52,
      lAnkRx: lLift > 0.18 ? lLift * 0.30 : null,
      lAnkRy: 0,
      rHipRx: -kneeBase * 0.52 - rLift * 0.34 + lLift * 0.16,
      rHipRy: 0.08,
      rHipRz: 0.05,
      rKneeRx: kneeBase + rLift * 0.52,
      rAnkRx: rLift > 0.18 ? rLift * 0.30 : null,
      rAnkRy: 0,
      isGrounded: true,
    };
  }

  function update(audioState, elapsedSec, rusherAlert = 0, dt = 0.016, lowStrobe = false, opts = {}) {
    const { beat, beatPhase, bar, barPhase, energy, isDrop } = audioState;
    const { isTransitioning = false, eqKill = false, usbHijack = 0 } = opts;
    const bpm = audioState.bpm || 120;
    const beatFloat = beat + beatPhase;
    const b = beatFloat * Math.PI * 2;
    const h = beatFloat * Math.PI;
    const kickDip = Math.pow(Math.max(0, 1 - beatPhase * 2.4), 1.8);
    const {
      hips, spine, chest, neck, head,
      lShoulder, lElbow, lWrist,
      rShoulder, rElbow, rWrist,
      lHip, lKnee, lAnkle, rHip, rKnee, rAnkle,
    } = rig.bones;

    if (blindTimer > 0) {
      blindTimer = Math.max(0, blindTimer - dt);
      const fade = Math.min(1, blindTimer / 0.65);
      const blinkHz = lowStrobe ? 6 : 20;
      const phaseWhite = Math.sin(elapsedSec * blinkHz) > 0;
      const emHex = phaseWhite ? 0xf8fbff : 0xff2818;
      const emInt = (phaseWhite ? 1.8 : 1.55) * fade;
      if (rig.bodyMesh?.material?.emissive) {
        rig.bodyMesh.material.emissive.setHex(emHex);
        rig.bodyMesh.material.emissiveIntensity = emInt;
      }
      if (rig.extrasMesh?.material?.emissive) {
        rig.extrasMesh.material.emissive.setHex(emHex);
        rig.extrasMesh.material.emissiveIntensity = emInt;
      }

      // Recoil backward throwing both forearms over eyes!
      hips.position.y = rig.baseBodyY - 0.06;
      hips.position.x = Math.sin(elapsedSec * 11) * 0.045 * fade;
      hips.rotation.y = Math.sin(elapsedSec * 7) * 0.14;
      spine.rotation.x = -0.18;
      chest.rotation.x = -0.16;
      chest.rotation.y = Math.sin(elapsedSec * 9) * 0.22;
      chest.rotation.z = Math.sin(elapsedSec * 12) * 0.08;
      neck.rotation.x = -0.12;
      head.rotation.x = -0.22;
      head.rotation.y = Math.sin(elapsedSec * 14) * 0.45;
      lHip.rotation.x = -0.18;
      lKnee.rotation.x = 0.34;
      rHip.rotation.x = -0.18;
      rKnee.rotation.x = 0.34;
      lShoulder.rotation.x = -2.15;
      lShoulder.rotation.z = -0.42;
      lElbow.rotation.x = -1.68;
      lWrist.rotation.x = 0.2;
      rShoulder.rotation.x = -2.15;
      rShoulder.rotation.z = 0.42;
      rElbow.rotation.x = -1.68;
      rWrist.rotation.x = 0.2;
      return;
    }

    if (rig.bodyMesh?.material?.emissive) {
      rig.bodyMesh.material.emissive.setHex(0x0b0c0e);
      rig.bodyMesh.material.emissiveIntensity = 0.34;
    }
    if (rig.extrasMesh?.material?.emissive) {
      rig.extrasMesh.material.emissive.setHex(0x0b0c0e);
      rig.extrasMesh.material.emissiveIntensity = 0.34;
    }

    const activeTransition = Boolean(isTransitioning || audioState.crossfadeActive || eqKill || usbHijack > 0.25);

    // Trigger physical fighter-jet throttle slams on drops & breakdowns!
    if (!activeTransition) {
      if (isDrop && !prevIsDrop) {
        djMode = "lever_pull";
        leverTarget = 0.98;
        leverActionTimer = 1.65;
      } else if (!isDrop && prevIsDrop) {
        djMode = "lever_pull";
        leverTarget = 0.22;
        leverActionTimer = 1.45;
      }
    }
    if (eqKill && !prevEqKill) {
      leverTarget = 0.06;
    } else if (!eqKill && prevEqKill) {
      leverTarget = isDrop ? 0.95 : 0.62;
    }
    prevIsDrop = Boolean(isDrop);
    prevEqKill = Boolean(eqKill);

    if (activeTransition) {
      djMode = "mixing";
      if (audioState.crossfadeActive) {
        leverTarget = 0.35 + 0.60 * (0.5 + 0.5 * Math.sin(elapsedSec * 1.4));
      } else if (eqKill) {
        leverTarget = 0.05;
      }
    } else if (djMode === "mixing") {
      djMode = "pace_dance";
      pumpVariant = (pumpVariant + 1 + Math.floor(Math.random() * 2)) % 3;
      modeTimer = 5.4 + Math.random() * 4.2;
    } else if (djMode === "lever_pull") {
      leverActionTimer -= dt;
      if (leverActionTimer <= 0) {
        djMode = "pace_dance";
        pumpVariant = (pumpVariant + 1) % 3;
        modeTimer = 5.6 + Math.random() * 4.6;
      }
    } else {
      modeTimer -= dt;
      if (modeTimer <= 0) {
        const roll = Math.random();
        if (roll < 0.20) {
          // Step back up to console to work the military throttle lever!
          djMode = "lever_pull";
          leverTarget = leverPos > 0.55 ? (0.14 + Math.random() * 0.22) : (0.76 + Math.random() * 0.24);
          leverActionTimer = 1.55 + Math.random() * 0.55;
        } else {
          // Stay pacing & arm-pumping in a circle; switch pump groove / occasionally reverse circle!
          djMode = "pace_dance";
          pumpVariant = (pumpVariant + 1 + (Math.random() < 0.4 ? 1 : 0)) % 3;
          if (Math.random() < 0.32) paceDir *= -1;
          modeTimer = 5.0 + Math.random() * 4.4;
        }
      }
    }

    // Smoothly actuate physical throttle lever position (synced with club.js!)
    const leverRate = djMode === "lever_pull" || activeTransition ? 5.8 : 2.2;
    leverPos += (leverTarget - leverPos) * (1 - Math.exp(-leverRate * dt));

    const poseBlend = 1 - Math.exp(-11.5 * dt);
    const posBlend = 1 - Math.exp(-4.8 * dt);

    if (djMode === "mixing" || djMode === "lever_pull") {
      // Smoothly step up to the console center when actively mixing or working the cockpit throttle lever
      const goalX = djMode === "lever_pull" ? 0.14 : 0.0;
      const goalZ = 0.24;
      curPosX += (goalX - curPosX) * posBlend;
      curPosZ += (goalZ - curPosZ) * posBlend;
      rig.root.position.set(basePos.x + curPosX, basePos.y, basePos.z + curPosZ);

      const targetYaw = djMode === "lever_pull" ? 0.14 : 0.0;
      currentYaw = lerpAngle(currentYaw, targetYaw, 1 - Math.exp(-7.0 * dt));
      rig.root.rotation.y = currentYaw;

      const lerpB = (cur, tgt) => cur + (tgt - cur) * poseBlend;
      const leverReach = djMode === "lever_pull" || audioState.crossfadeActive || eqKill;
      const forwardPush = leverPos;

      hips.position.y = lerpB(hips.position.y, rig.baseBodyY - kickDip * (isDrop ? 0.062 : 0.042));
      hips.position.x = lerpB(hips.position.x, Math.sin(h) * 0.03);
      hips.position.z = lerpB(hips.position.z, leverReach ? 0.05 + forwardPush * 0.05 : 0.02);
      hips.rotation.x = lerpB(hips.rotation.x, 0.04 + kickDip * 0.06);
      hips.rotation.y = lerpB(hips.rotation.y, leverReach ? 0.12 : Math.sin(h * 0.5) * 0.10);
      hips.rotation.z = lerpB(hips.rotation.z, Math.sin(h) * 0.04);

      spine.rotation.x = lerpB(spine.rotation.x, 0.10 + (leverReach ? forwardPush * 0.10 : 0) + kickDip * 0.06);
      spine.rotation.y = lerpB(spine.rotation.y, 0);
      spine.rotation.z = lerpB(spine.rotation.z, 0);

      chest.rotation.x = lerpB(chest.rotation.x, 0.08 + (leverReach ? forwardPush * 0.08 : 0) + kickDip * 0.07);
      chest.rotation.y = lerpB(chest.rotation.y, leverReach ? 0.14 : Math.sin(h * 0.5) * 0.14);
      chest.rotation.z = lerpB(chest.rotation.z, Math.sin(h) * 0.04);

      neck.rotation.x = lerpB(neck.rotation.x, 0.08 + kickDip * 0.12);
      neck.rotation.y = lerpB(neck.rotation.y, 0);
      neck.rotation.z = lerpB(neck.rotation.z, 0);
      head.rotation.x = lerpB(head.rotation.x, 0.10 + kickDip * (isDrop ? 0.32 : 0.22));
      head.rotation.y = lerpB(
        head.rotation.y,
        rusherAlert > 0.2
          ? Math.sin(elapsedSec * 4.2) * 0.42
          : leverReach
            ? 0.20 + Math.sin(h) * 0.08
            : Math.sin(barPhase * Math.PI * 2) * 0.30
      );
      head.rotation.z = lerpB(head.rotation.z, 0);

      lHip.rotation.x = lerpB(lHip.rotation.x, -kickDip * 0.18);
      lHip.rotation.y = lerpB(lHip.rotation.y, 0);
      lHip.rotation.z = lerpB(lHip.rotation.z, -0.04);
      lKnee.rotation.x = lerpB(lKnee.rotation.x, kickDip * 0.36);
      lAnkle.rotation.x = lerpB(lAnkle.rotation.x, -kickDip * 0.16);
      rHip.rotation.x = lerpB(rHip.rotation.x, -kickDip * 0.18);
      rHip.rotation.y = lerpB(rHip.rotation.y, 0);
      rHip.rotation.z = lerpB(rHip.rotation.z, 0.04);
      rKnee.rotation.x = lerpB(rKnee.rotation.x, kickDip * 0.36);
      rAnkle.rotation.x = lerpB(rAnkle.rotation.x, -kickDip * 0.16);

      const cueing = djMode === "mixing" && (bar % 4) >= 2;
      if (cueing) {
        lShoulder.rotation.x = lerpB(lShoulder.rotation.x, -1.52);
        lShoulder.rotation.y = lerpB(lShoulder.rotation.y, 0);
        lShoulder.rotation.z = lerpB(lShoulder.rotation.z, -0.26);
        lElbow.rotation.x = lerpB(lElbow.rotation.x, -1.42);
        lElbow.rotation.y = lerpB(lElbow.rotation.y, 0);
        lElbow.rotation.z = lerpB(lElbow.rotation.z, 0);
        lWrist.rotation.x = lerpB(lWrist.rotation.x, 0.15);
      } else {
        lShoulder.rotation.x = lerpB(lShoulder.rotation.x, djMode === "lever_pull" ? -0.46 - kickDip * 0.22 : -0.84 - Math.sin(b) * 0.10);
        lShoulder.rotation.y = lerpB(lShoulder.rotation.y, 0);
        lShoulder.rotation.z = lerpB(lShoulder.rotation.z, djMode === "lever_pull" ? -0.20 : -0.16);
        lElbow.rotation.x = lerpB(lElbow.rotation.x, djMode === "lever_pull" ? -1.16 + kickDip * 0.28 : -0.96 + Math.cos(b) * 0.16);
        lElbow.rotation.y = lerpB(lElbow.rotation.y, 0);
        lElbow.rotation.z = lerpB(lElbow.rotation.z, 0);
        lWrist.rotation.x = lerpB(lWrist.rotation.x, Math.sin(b) * 0.16);
      }

      if (leverReach) {
        rShoulder.rotation.x = lerpB(rShoulder.rotation.x, -0.78 - forwardPush * 0.56);
        rShoulder.rotation.y = lerpB(rShoulder.rotation.y, -0.06);
        rShoulder.rotation.z = lerpB(rShoulder.rotation.z, 0.16 + (1 - forwardPush) * 0.08);
        rElbow.rotation.x = lerpB(rElbow.rotation.x, -1.16 + forwardPush * 0.78);
        rElbow.rotation.y = lerpB(rElbow.rotation.y, 0);
        rElbow.rotation.z = lerpB(rElbow.rotation.z, 0);
        rWrist.rotation.x = lerpB(rWrist.rotation.x, 0.22 - forwardPush * 0.30);
      } else {
        rShoulder.rotation.x = lerpB(rShoulder.rotation.x, -0.88 + Math.cos(b) * 0.12 * (0.8 + energy * 0.3));
        rShoulder.rotation.y = lerpB(rShoulder.rotation.y, 0);
        rShoulder.rotation.z = lerpB(rShoulder.rotation.z, 0.16);
        rElbow.rotation.x = lerpB(rElbow.rotation.x, -0.94 + Math.sin(b) * 0.18);
        rElbow.rotation.y = lerpB(rElbow.rotation.y, 0);
        rElbow.rotation.z = lerpB(rElbow.rotation.z, 0);
        rWrist.rotation.x = lerpB(rWrist.rotation.x, Math.cos(b) * 0.18);
      }
      return;
    }

    // --- NON-TRANSITION: DJ FOREST PACES IN A CIRCLE WHILE ARM-PUMPING & HEAD-BOBBING! ---
    // Advance circular orbit cleanly in time with the tempo (~12 beats per full lap around the booth!)
    const angSpeed = paceDir * (bpm / 60) * (Math.PI * 2 / 12.0) * (isDrop ? 1.15 : 1.0);
    paceAngle += angSpeed * dt;

    // Wide circular/oval pacing loop framed right behind the decks (z ~ -6.39..-6.03, fully visible above HUD!)
    const radX = 0.72;
    const radZ = 0.18;
    const circleCenterZ = 0.14;
    const goalX = Math.sin(paceAngle) * radX;
    const goalZ = circleCenterZ + Math.cos(paceAngle) * radZ;
    curPosX += (goalX - curPosX) * posBlend;
    curPosZ += (goalZ - curPosZ) * posBlend;
    rig.root.position.set(basePos.x + curPosX, basePos.y, basePos.z + curPosZ);

    // Lean/angle naturally along the circular pacing path while ALWAYS staying oriented toward the crowd & decks (never turning his back!)
    const tangentX = Math.cos(paceAngle) * radX * paceDir;
    const targetYaw = Math.max(-0.46, Math.min(0.46, tangentX * 0.65));
    currentYaw = lerpAngle(currentYaw, targetYaw, 1 - Math.exp(-5.4 * dt));
    rig.root.rotation.y = currentYaw;

    const pose = sampleDjPacePumpPose(
      beatFloat,
      Math.max(0.65, energy),
      isDrop,
      pumpVariant,
      paceDir,
      rusherAlert,
      elapsedSec
    );
    applyPose(rig, pose, poseBlend);
  }

  return {
    rig,
    update,
    setBasePosition,
    triggerBlind,
    reset,
    isBlinded: () => blindTimer > 0,
    getBlindTimer: () => blindTimer,
    getConsoleState: () => ({
      leverPos,
      leverTarget,
      djMode,
      isLeverActive: djMode === "lever_pull" || djMode === "mixing",
      isBackToCrowd: false,
    }),
  };
}

export function createBouncerAvatar(textures) {
  const look = makeSpecialLook("bouncer");
  const rig = buildRig(look, {
    scale: 1.15,
    isBouncer: true,
    contactAOTex: textures.contactAO,
  });

  // Heavy Maglite-style tactical flashlight + cone mounted on right wrist bone
  const torchBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.022, 0.22, 8),
    new THREE.MeshPhongMaterial({ color: 0x262a2e, specular: 0x9aa4ac, shininess: 55 })
  );
  torchBody.rotation.x = Math.PI / 2;
  torchBody.position.set(0, -0.06, 0.09);
  rig.bones.rWrist.add(torchBody);

  const torchMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0xe6e0d4) },
      uOpacity: { value: 0.24 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        float edge = pow(abs(dot(normalize(vNormalV), normalize(vViewPos))), 2.0);
        float vert = smoothstep(0.0, 0.85, vUv.y) * smoothstep(1.0, 0.90, vUv.y);
        gl_FragColor = vec4(uColor, edge * vert * uOpacity * 1.8);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const torch = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.4, 16, 1, true), torchMat);
  torch.geometry.translate(0, -1.2, 0);
  torch.rotation.x = -Math.PI / 2;
  torch.position.set(0, -0.06, 0.20);
  rig.bones.rWrist.add(torch);

  const badge = new THREE.Mesh(
    new THREE.RingGeometry(0.36, 0.44, 16),
    new THREE.MeshBasicMaterial({ color: 0xe6e0d4, side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
  );
  badge.rotation.x = -Math.PI / 2;
  badge.position.y = 0.04;
  rig.root.add(badge);

  return { rig, torch };
}

let shuffledLooks = [];
let lookCursor = 0;

function nextCrowdLook() {
  const all = getCrowdLooks();
  if (shuffledLooks.length === 0 || lookCursor >= shuffledLooks.length) {
    shuffledLooks = all.slice();
    for (let i = shuffledLooks.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffledLooks[i], shuffledLooks[j]] = [shuffledLooks[j], shuffledLooks[i]];
    }
    lookCursor = 0;
  }
  return shuffledLooks[lookCursor++];
}

export function resetCrowdLookDeck() {
  shuffledLooks = [];
  lookCursor = 0;
}

export function createCrowdDancer(id, textures) {
  const look = nextCrowdLook();
  const baseScale = look.gender === "f" ? 0.91 + Math.random() * 0.11 : 0.97 + Math.random() * 0.11;
  const platBoost = look.shoes === "platform" ? 0.025 : 0;

  const rig = buildRig(look, {
    scale: baseScale + platBoost,
    contactAOTex: textures.contactAO,
  });
  rig.hitMesh.userData.dancerId = id;

  // Phone prop mounted to right wrist bone (bold prop-first tell for pic_taker & doomscroller!)
  const phoneGroup = new THREE.Group();
  const phoneBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.135, 0.24, 0.026),
    new THREE.MeshBasicMaterial({ color: 0x161c22, fog: false })
  );
  const phoneScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.118, 0.212),
    new THREE.MeshBasicMaterial({ color: 0xf0faff, side: THREE.DoubleSide, fog: false })
  );
  phoneScreen.position.z = 0.015;
  const phoneScreenBack = new THREE.Mesh(
    new THREE.PlaneGeometry(0.112, 0.205),
    new THREE.MeshBasicMaterial({ color: 0xc8ebff, side: THREE.DoubleSide, fog: false })
  );
  phoneScreenBack.position.z = -0.015;
  phoneGroup.add(phoneBody, phoneScreen, phoneScreenBack);
  const phoneGlowMat = new THREE.MeshBasicMaterial({
    color: 0x94e0ff,
    transparent: true,
    opacity: 0.56,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const phoneGlow = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), phoneGlowMat);
  phoneGlow.position.set(0, 0, 0.05);
  phoneGroup.add(phoneGlow);
  const flashBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false })
  );
  flashBulb.position.z = 0.06;
  flashBulb.visible = false;
  phoneGroup.add(flashBulb);
  phoneGroup.position.set(0, -0.09, 0.06);
  phoneGroup.visible = false;
  rig.bones.rWrist.add(phoneGroup);

  // Drink cup prop mounted to right wrist bone (bold glowing amber cup + foam rim + halo!)
  const cup = new THREE.Group();
  const cupBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.102, 0.072, 0.26, 8),
    new THREE.MeshBasicMaterial({ color: 0xffc838, fog: false })
  );
  const cupFoam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.106, 0.102, 0.045, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff6d4, fog: false })
  );
  cupFoam.position.y = 0.14;
  const cupHalo = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 8, 8),
    new THREE.MeshBasicMaterial({
      color: 0xffb824,
      transparent: true,
      opacity: 0.46,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    })
  );
  cup.add(cupBody, cupFoam, cupHalo);
  cup.position.set(0, -0.08, 0.075);
  cup.visible = false;
  rig.bones.rWrist.add(cup);

  // Blinking cyan USB stick prop (bold prop-first identifier for wannabe_dj!)
  const usbGroup = new THREE.Group();
  const usbBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.085, 0.042, 0.21),
    new THREE.MeshBasicMaterial({ color: 0x16222a, fog: false })
  );
  const usbPlug = new THREE.Mesh(
    new THREE.BoxGeometry(0.056, 0.024, 0.075),
    new THREE.MeshBasicMaterial({ color: 0xd8ecf4, fog: false })
  );
  usbPlug.position.set(0, 0, 0.135);
  const usbLedMat = new THREE.MeshBasicMaterial({ color: 0x38f0ff, fog: false });
  const usbLed = new THREE.Mesh(new THREE.SphereGeometry(0.068, 6, 6), usbLedMat);
  usbLed.position.set(0, 0.03, 0.06);
  const usbLanyard = new THREE.Mesh(
    new THREE.TorusGeometry(0.075, 0.012, 5, 10),
    usbLedMat
  );
  usbLanyard.position.set(0, -0.055, -0.11);
  const usbHaloMat = new THREE.MeshBasicMaterial({
    color: 0x38f0ff,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const usbHalo = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), usbHaloMat);
  usbHalo.position.set(0, 0.025, 0.06);
  usbGroup.add(usbBody, usbPlug, usbLed, usbLanyard, usbHalo);
  usbGroup.position.set(0, -0.08, 0.10);
  usbGroup.visible = false;
  rig.bones.rWrist.add(usbGroup);

  // Diegetic ground ring (fog: false so threats pop clearly even in deep dark haze!)
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xff8c2a,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.56, 20), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.048;
  ring.visible = false;
  rig.root.add(ring);

  // Angular MGS alert chevron (depthWrite: false + hidden when unused so depth outlines never pick up invisible cones!)
  const markerMat = new THREE.MeshBasicMaterial({
    color: 0xff3614,
    transparent: true,
    opacity: 0,
    depthTest: true,
    depthWrite: false,
    fog: false,
  });
  const marker = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.28, 4), markerMat);
  marker.rotation.x = Math.PI;
  marker.position.y = 2.52;
  marker.visible = false;
  rig.root.add(marker);

  // Strobe flash impact halo
  const hitHaloMat = new THREE.MeshBasicMaterial({
    color: 0xf4f0e8,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const hitHalo = new THREE.Mesh(new THREE.SphereGeometry(0.68, 8, 8), hitHaloMat);
  hitHalo.position.y = 1.25;
  hitHalo.visible = false;
  rig.root.add(hitHalo);

  // Subtle pulsing `)))` sound-wave sprites emerging from talker's mouth when loudly yapping
  const yapWaveMatA = new THREE.SpriteMaterial({
    map: textures.yapWave,
    color: 0xf4dca8,
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false,
    depthTest: true,
  });
  const yapWaveA = new THREE.Sprite(yapWaveMatA);
  yapWaveA.visible = false;
  rig.root.add(yapWaveA);

  const yapWaveMatB = new THREE.SpriteMaterial({
    map: textures.yapWave,
    color: 0xffc688,
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false,
    depthTest: true,
  });
  const yapWaveB = new THREE.Sprite(yapWaveMatB);
  yapWaveB.visible = false;
  rig.root.add(yapWaveB);

  // Oversized glowing neon rave shades armor prop (wired — glowing rim + lens glow!)
  const shadesArmorMat = new THREE.MeshBasicMaterial({ color: 0x101418, fog: false });
  const shadesArmorRimMat = new THREE.MeshBasicMaterial({ color: 0xb4ff28, fog: false });
  const shadesArmor = new THREE.Group();
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.074, 0.058), shadesArmorMat);
  const visorTopRim = new THREE.Mesh(new THREE.BoxGeometry(0.228, 0.022, 0.066), shadesArmorRimMat);
  visorTopRim.position.y = 0.038;
  const visorBotRim = new THREE.Mesh(new THREE.BoxGeometry(0.222, 0.016, 0.064), shadesArmorRimMat);
  visorBotRim.position.y = -0.036;
  const visorGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, 0.14),
    new THREE.MeshBasicMaterial({
      color: 0xa8ff28,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    })
  );
  visorGlow.position.z = 0.035;
  shadesArmor.add(visor, visorTopRim, visorBotRim, visorGlow);
  shadesArmor.position.set(0, 0.125, 0.098);
  shadesArmor.visible = false;
  rig.bones.head.add(shadesArmor);

  // PLUR Raver girl outfit overlay: glowing rainbow mini-skirt, glowing rainbow crop top,
  // and glowing rainbow glasses — while the rest of her body stays dark-club matte!
  const P = getProportions(look);
  const plurRainbowMat = getPlurRainbowMat();
  const plurTopGroup = new THREE.Group();
  const plurTopMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(P.chestRx * 1.18, P.ribRx * 1.16, 0.21, 14, 1, true),
    plurRainbowMat
  );
  plurTopMesh.scale.set(1.0, 1.0, 0.86);
  plurTopMesh.position.set(0, 0.025, 0.012);
  plurTopGroup.add(plurTopMesh);
  [-0.088, 0.088].forEach((sx) => {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.11, 0.032), plurRainbowMat);
    strap.position.set(sx, 0.145, 0.022);
    plurTopGroup.add(strap);
  });
  plurTopGroup.visible = false;
  rig.bones.chest.add(plurTopGroup);

  const plurSkirtMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(P.pelvisRx * 1.14, P.hipRx * 1.56, 0.38, 16, 1, true),
    plurRainbowMat
  );
  plurSkirtMesh.scale.set(1.0, 1.0, 0.74);
  plurSkirtMesh.position.set(0, -0.13, -0.012);
  plurSkirtMesh.visible = false;
  rig.bones.hips.add(plurSkirtMesh);

  const plurGlasses = new THREE.Group();
  const pgFrame = new THREE.Mesh(new THREE.BoxGeometry(0.225, 0.078, 0.060), plurRainbowMat);
  const pgLens = new THREE.Mesh(
    new THREE.BoxGeometry(0.195, 0.048, 0.064),
    new THREE.MeshBasicMaterial({ color: 0x160a1e, fog: false })
  );
  const pgBridge = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.022, 0.068), plurRainbowMat);
  plurGlasses.add(pgFrame, pgLens, pgBridge);
  plurGlasses.position.set(0, 0.125, 0.098);
  plurGlasses.visible = false;
  rig.bones.head.add(plurGlasses);

  // Giant folding rave fan prop (bold prop-first identifier for fan_clacker!)
  const raveFan = new THREE.Mesh(
    new THREE.CircleGeometry(0.40, 12, 0, Math.PI),
    new THREE.MeshBasicMaterial({ color: 0xff38ee, side: THREE.DoubleSide, fog: false })
  );
  const fanRib = new THREE.Mesh(
    new THREE.CircleGeometry(0.29, 8, 0.15, Math.PI - 0.3),
    new THREE.MeshBasicMaterial({ color: 0xfff4fc, side: THREE.DoubleSide, fog: false })
  );
  fanRib.position.z = 0.010;
  const fanHalo = new THREE.Mesh(
    new THREE.CircleGeometry(0.48, 12, 0, Math.PI),
    new THREE.MeshBasicMaterial({
      color: 0xff44ee,
      transparent: true,
      opacity: 0.30,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    })
  );
  fanHalo.position.z = -0.006;
  raveFan.add(fanRib, fanHalo);
  raveFan.position.set(0, -0.06, 0.07);
  raveFan.rotation.x = 0.25;
  raveFan.visible = false;
  rig.bones.rWrist.add(raveFan);

  // Laser Pointer Pen prop (laser_pen — glowing emerald emitter tip!)
  const laserPenGroup = new THREE.Group();
  const lpBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.024, 0.22, 6),
    new THREE.MeshBasicMaterial({ color: 0x262c32, fog: false })
  );
  lpBody.rotation.x = Math.PI / 2;
  const lpTipMat = new THREE.MeshBasicMaterial({ color: 0x38ff66, fog: false });
  const lpTip = new THREE.Mesh(new THREE.SphereGeometry(0.056, 6, 6), lpTipMat);
  lpTip.position.set(0, 0, 0.12);
  const lpHaloMat = new THREE.MeshBasicMaterial({
    color: 0x2cff5e,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const lpHalo = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), lpHaloMat);
  lpHalo.position.set(0, 0, 0.12);
  laserPenGroup.add(lpBody, lpTip, lpHalo);
  laserPenGroup.position.set(0, -0.07, 0.08);
  laserPenGroup.visible = false;
  rig.bones.rWrist.add(laserPenGroup);

  // Glowing LED Disposable Vape prop (smoke_blower!)
  const vapeGroup = new THREE.Group();
  const vapeBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.054, 0.16, 0.032),
    new THREE.MeshBasicMaterial({ color: 0x1a2838, fog: false })
  );
  const vapeLedMat = new THREE.MeshBasicMaterial({ color: 0x90e8ff, fog: false });
  const vapeLed = new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 6), vapeLedMat);
  vapeLed.position.set(0, -0.085, 0.015);
  const vapeHaloMat = new THREE.MeshBasicMaterial({
    color: 0x98dcff,
    transparent: true,
    opacity: 0.62,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const vapeHalo = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), vapeHaloMat);
  vapeHalo.position.set(0, -0.06, 0.02);
  vapeGroup.add(vapeBody, vapeLed, vapeHalo);
  vapeGroup.position.set(0, -0.06, 0.06);
  vapeGroup.visible = false;
  rig.bones.rWrist.add(vapeGroup);

  // Subtle upward cold phone-screen face-glow halo on head for doomscroller readability behind crowd!
  const doomFaceGlow = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 8, 8),
    new THREE.MeshBasicMaterial({
      color: 0xcce8ff,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    })
  );
  doomFaceGlow.position.set(0, 0.10, 0.12);
  doomFaceGlow.visible = false;
  rig.bones.head.add(doomFaceGlow);

  // Floating 3-pip armor/HP bar (only shown on multi-shot enemies: THE PLOW, WIRED, MOSH BRO, PLUR RAVER)
  const hpGroup = new THREE.Group();
  hpGroup.position.set(0, 2.38, 0);
  hpGroup.visible = false;
  const hpPipMats = [];
  const hpPipMeshes = [];
  for (let i = 0; i < 3; i++) {
    const pm = new THREE.MeshBasicMaterial({ color: 0xf4efe8, fog: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.075), pm);
    hpGroup.add(mesh);
    hpPipMats.push(pm);
    hpPipMeshes.push(mesh);
  }
  rig.root.add(hpGroup);

  // Floating deadpan speech bubble sprite for PLUR RAVER (lazy canvas cached per text)
  const plurMat = new THREE.SpriteMaterial({ transparent: true, fog: false, depthWrite: false });
  const plurBubble = new THREE.Sprite(plurMat);
  plurBubble.position.set(0, 2.86, 0);
  plurBubble.scale.set(2.65, 0.62, 1);
  plurBubble.renderOrder = 2;
  plurBubble.visible = false;
  rig.root.add(plurBubble);

  let lastPlurText = "";
  function setPlurText(text) {
    if (!text || text === lastPlurText) return;
    lastPlurText = text;
    if (!plurBubbleCache.has(text)) {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 120;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "rgba(12, 8, 16, 0.94)";
      ctx.strokeStyle = "#ff66cc";
      ctx.lineWidth = 6;
      ctx.fillRect(10, 10, 492, 82);
      ctx.strokeRect(10, 10, 492, 82);
      // Bubble tail
      ctx.beginPath();
      ctx.moveTo(240, 92);
      ctx.lineTo(256, 114);
      ctx.lineTo(272, 92);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffe8f6";
      ctx.font = "bold 36px Impact, 'Arial Narrow Bold', Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, 256, 52, 468);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      plurBubbleCache.set(text, tex);
    }
    plurMat.map = plurBubbleCache.get(text);
    plurMat.needsUpdate = true;
  }

  return {
    rig,
    baseScale: baseScale + platBoost,
    phoneGroup,
    flashBulb,
    cup,
    usbGroup,
    usbLedMat,
    usbHalo,
    usbHaloMat,
    shadesArmor,
    shadesArmorRimMat,
    plurTopGroup,
    plurSkirtMesh,
    plurGlasses,
    raveFan,
    laserPenGroup,
    lpTip,
    lpHaloMat,
    vapeGroup,
    vapeLedMat,
    vapeHaloMat,
    doomFaceGlow,
    hpGroup,
    hpPipMats,
    hpPipMeshes,
    plurBubble,
    setPlurText,
    ring,
    ringMat,
    marker,
    markerMat,
    hitHalo,
    hitHaloMat,
    yapWaveA,
    yapWaveMatA,
    yapWaveB,
    yapWaveMatB,
  };
}

const plurBubbleCache = new Map();
let plurRainbowTex = null;
let plurRainbowSharedMat = null;

function getPlurRainbowMat() {
  if (plurRainbowSharedMat) return plurRainbowSharedMat;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 256, 48);
  grad.addColorStop(0.0, "#ff2266");
  grad.addColorStop(0.16, "#ff8814");
  grad.addColorStop(0.33, "#ffee22");
  grad.addColorStop(0.50, "#2cff68");
  grad.addColorStop(0.67, "#1ee8ff");
  grad.addColorStop(0.84, "#7b4dff");
  grad.addColorStop(1.0, "#ff2266");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 64);
  // Subtle crisp horizontal shimmer bands for rave holographic pop
  ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
  for (let y = 4; y < 64; y += 16) {
    ctx.fillRect(0, y, 256, 4);
  }
  plurRainbowTex = new THREE.CanvasTexture(c);
  plurRainbowTex.wrapS = THREE.RepeatWrapping;
  plurRainbowTex.wrapT = THREE.RepeatWrapping;
  plurRainbowTex.colorSpace = THREE.SRGBColorSpace;
  plurRainbowSharedMat = new THREE.MeshBasicMaterial({
    map: plurRainbowTex,
    side: THREE.DoubleSide,
    fog: false,
  });
  return plurRainbowSharedMat;
}

export function updatePlurRainbowEffect(elapsedSec) {
  if (plurRainbowTex) {
    plurRainbowTex.offset.x = (elapsedSec * 0.42) % 1;
    plurRainbowTex.offset.y = (elapsedSec * 0.16) % 1;
  }
}
