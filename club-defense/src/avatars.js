import * as THREE from "../vendor/three.module.min.js";
import {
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
// Build-specific proportions
// ---------------------------------------------------------------------------

function getProportions(look) {
  const f = look.gender === "f";
  const b = look.build || "avg";
  if (f) {
    const curvy = b === "curvy" ? 1.0 : b === "avg" ? 0.5 : 0.0;
    return {
      hipX: 0.090 + curvy * 0.012,
      shoulderX: 0.184 + (b === "slim" ? -0.008 : curvy * 0.006),
      pelvisRx: 0.146 + curvy * 0.024,
      pelvisRz: 0.102 + curvy * 0.016,
      hipRx: 0.164 + curvy * 0.026,
      hipRz: 0.114 + curvy * 0.018,
      waistRx: 0.100 + curvy * 0.011,
      waistRz: 0.080 + curvy * 0.008,
      ribRx: 0.128 + curvy * 0.010,
      ribRz: 0.094 + curvy * 0.008,
      chestRx: 0.150 + curvy * 0.014,
      chestRz: 0.106 + curvy * 0.012,
      shoulderRx: 0.170 + (b === "slim" ? -0.008 : curvy * 0.006),
      shoulderRz: 0.092,
      neckRx: 0.044,
      neckRz: 0.044,
      thighR: 0.075 + curvy * 0.014,
      kneeR: 0.049 + curvy * 0.004,
      calfR: 0.050 + curvy * 0.005,
      ankleR: 0.032,
      armR: 0.041 + curvy * 0.004,
      elbowR: 0.033,
      wristR: 0.025,
      bust: look.bust || 0.026,
      headScale: 0.95,
      jawWidth: 0.78,
      glutePush: 0.028 + curvy * 0.018,
    };
  }
  if (look.isDJ) {
    // Heroic wide black MA-1 bomber V-taper + cinched high waist + long slim legs
    return {
      hipX: 0.092,
      shoulderX: 0.252,
      pelvisRx: 0.146,
      pelvisRz: 0.100,
      hipRx: 0.154,
      hipRz: 0.104,
      waistRx: 0.142,
      waistRz: 0.098,
      ribRx: 0.186,
      ribRz: 0.124,
      chestRx: 0.232,
      chestRz: 0.142,
      shoulderRx: 0.244,
      shoulderRz: 0.122,
      neckRx: 0.054,
      neckRz: 0.054,
      thighR: 0.082,
      kneeR: 0.055,
      calfR: 0.055,
      ankleR: 0.038,
      armR: 0.066,
      elbowR: 0.054,
      wristR: 0.032,
      bust: 0,
      headScale: 0.96,
      jawWidth: 0.96,
      glutePush: 0.012,
    };
  }
  const broad = b === "heavy" ? 1.45 : b === "broad" ? 1.0 : b === "avg" ? 0.45 : 0.0;
  return {
    hipX: 0.094 + broad * 0.008,
    shoulderX: 0.226 + broad * 0.022,
    pelvisRx: 0.146 + broad * 0.016,
    pelvisRz: 0.102 + broad * 0.014,
    hipRx: 0.154 + broad * 0.018,
    hipRz: 0.106 + broad * 0.016,
    waistRx: 0.134 + broad * 0.015,
    waistRz: 0.096 + broad * 0.012,
    ribRx: 0.168 + broad * 0.022,
    ribRz: 0.114 + broad * 0.016,
    chestRx: 0.208 + broad * 0.026,
    chestRz: 0.128 + broad * 0.018,
    shoulderRx: 0.222 + broad * 0.028,
    shoulderRz: 0.110 + broad * 0.012,
    neckRx: 0.054 + broad * 0.005,
    neckRz: 0.052 + broad * 0.005,
    thighR: 0.082 + broad * 0.011,
    kneeR: 0.055 + broad * 0.005,
    calfR: 0.056 + broad * 0.007,
    ankleR: 0.038 + broad * 0.003,
    armR: 0.055 + broad * 0.009,
    elbowR: 0.043 + broad * 0.005,
    wristR: 0.032 + broad * 0.003,
    bust: 0,
    headScale: 0.97,
    jawWidth: 0.94,
    glutePush: 0.010,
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
  const baggyPants = bot === "wide_trousers" || bot === "parachute";
  const cargo = bot === "cargo";
  const plat = look.shoes === "platform";

  const torsoUV = regionUV("torso");
  const headUV = regionUV("head");
  const shoeUV = regionUV("shoe");
  const handUV = regionUV("hand");

  // --- 1. Sculpted Torso + Pelvis (continuous hips -> spine -> chest -> collar)
  const jPad = (y) => {
    if (!jacket) return 1.0;
    if (top === "bomber") {
      // Iconic puffy cropped MA-1 flight jacket silhouette: tight waist rib, puffed upper body!
      if (y < L.beltY + 0.01) return 1.0;
      if (y < L.waistY - 0.02) return look.isDJ ? 1.05 : 1.03;
      if (y < L.armpitY + 0.05) return look.isDJ ? 1.18 : 1.12;
      return look.isDJ ? 1.13 : 1.08;
    }
    if (croppedJkt) return y >= L.underbustY - 0.03 ? 1.11 : 1.0;
    if (top === "hoodie") return y >= L.beltY - 0.04 ? 1.12 : 1.0;
    return y >= L.beltY - 0.04 ? 1.08 : 1.0;
  };
  const bPad = (y) => (baggyPants && y < L.beltY + 0.02 ? 1.12 : cargo && y < L.beltY ? 1.04 : 1.0);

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
      oz += (look.isDJ ? 0.018 : 0.014) * front * front * hBlend;
    }
    // Subtle glute curve at back lower pelvis
    const back = Math.max(0, Math.cos(theta));
    const gBlend = Math.exp(-Math.pow((y - (L.hipsY - 0.03)) / 0.065, 2));
    oz -= P.glutePush * back * back * gBlend;
    return [x, y, z + oz];
  };

  const torsoHeights = [
    { y: 0.89, rx: P.pelvisRx * 0.90, rz: P.pelvisRz * 0.92, oz: -0.008, w: [[B.hips, 1.0]] },
    { y: 0.96, rx: P.hipRx, rz: P.hipRz, oz: -0.006, w: [[B.hips, 0.92], [B.spine, 0.08]] },
    { y: 1.03, rx: P.pelvisRx, rz: P.pelvisRz, oz: -0.002, w: [[B.hips, 0.72], [B.spine, 0.28]] },
    { y: 1.10, rx: (P.pelvisRx + P.waistRx) * 0.5, rz: (P.pelvisRz + P.waistRz) * 0.5, oz: 0, w: [[B.hips, 0.35], [B.spine, 0.65]] },
    { y: 1.16, rx: P.waistRx, rz: P.waistRz, oz: 0.003, w: [[B.spine, 0.80], [B.chest, 0.20]] },
    { y: 1.25, rx: P.ribRx, rz: P.ribRz, oz: 0.006, w: [[B.spine, 0.36], [B.chest, 0.64]] },
    { y: 1.34, rx: P.chestRx, rz: P.chestRz, oz: 0.010, w: [[B.spine, 0.12], [B.chest, 0.88]] },
    { y: 1.425, rx: (P.chestRx + P.shoulderRx) * 0.52, rz: P.shoulderRz * 1.04, oz: 0.004, w: [[B.chest, 0.92], [B.neck, 0.08]] },
    { y: 1.475, rx: P.shoulderRx * 0.95, rz: P.shoulderRz * 0.96, oz: 0.0, w: [[B.chest, 0.76], [B.neck, 0.24]] },
    { y: 1.505, rx: P.neckRx * (look.isDJ ? 1.48 : 1.22), rz: P.neckRz * (look.isDJ ? 1.38 : 1.15), oz: -0.004, w: [[B.chest, 0.32], [B.neck, 0.68]] },
  ].map((ring) => {
    const scale = jPad(ring.y) * bPad(ring.y);
    return {
      ...ring,
      rx: ring.rx * scale,
      rz: ring.rz * scale,
      v: (ring.y - L.torsoBot) / (L.torsoTop - L.torsoBot),
      deform: bustDeform,
    };
  });
  gb.addTube(torsoHeights, 14, torsoUV, { capBot: true, capTop: false });

  // --- 2. Neck (skinned smoothly from chest -> neck -> head)
  gb.addTube([
    { y: 1.48, rx: P.neckRx * 1.12, rz: P.neckRz * 1.08, oz: -0.004, v: 0.0, w: [[B.chest, 0.35], [B.neck, 0.65]] },
    { y: 1.525, rx: P.neckRx * 0.96, rz: P.neckRz * 0.96, oz: -0.002, v: 0.5, w: [[B.neck, 0.85], [B.head, 0.15]] },
    { y: 1.575, rx: P.neckRx * 0.98, rz: P.neckRz * 1.00, oz: 0.004, v: 1.0, w: [[B.neck, 0.25], [B.head, 0.75]] },
  ], 10, headUV, { capBot: false, capTop: false });

  // --- 3. Sculpted MGS2 Head (16 radial segs, nose bridge, brow ridge, cheekbones, angular jaw)
  const hs = P.headScale;
  const jaw = P.jawWidth;
  const faceSculpt = (theta, u, x, y, z) => {
    const dy = (y - L.headBaseY) / hs;
    // Distance from front center u = 0.5 (in radians)
    const dFront = Math.abs(theta - Math.PI);
    const noseFactor = Math.exp(-Math.pow(dFront / 0.26, 2));
    const eyeFactor = Math.exp(-Math.pow((Math.abs(dFront - 0.39)) / 0.20, 2));
    const cheekFactor = Math.exp(-Math.pow((Math.abs(dFront - 0.62)) / 0.28, 2));
    const browFactor = Math.exp(-Math.pow(dFront / 0.80, 2));

    let dz = 0;
    // Protruding sculpted nose bridge & tip (subtle clean plane so shadows stay tidy)
    const noseVert = Math.exp(-Math.pow((dy - L.noseDy) / 0.024, 2));
    const bridgeVert = smoothstep(L.noseDy - 0.01, L.eyeDy + 0.01, dy) * (1 - smoothstep(L.eyeDy + 0.01, L.browDy + 0.01, dy));
    dz += noseFactor * (0.020 * noseVert + 0.008 * bridgeVert);

    // Very gentle eye socket plane (avoids harsh lumpy dark shading across painted eyes)
    const eyeVert = Math.exp(-Math.pow((dy - L.eyeDy) / 0.018, 2));
    dz -= eyeFactor * eyeVert * 0.003;

    // Gentle brow ridge protrusion
    const browVert = Math.exp(-Math.pow((dy - L.browDy) / 0.015, 2));
    dz += browFactor * browVert * 0.004;

    // Cheekbones
    const cheekVert = Math.exp(-Math.pow((dy - (L.noseDy + 0.012)) / 0.026, 2));
    dz += cheekFactor * cheekVert * 0.004;

    // Subtle lip fullness
    const lipVert = Math.exp(-Math.pow((dy - L.mouthDy) / 0.014, 2));
    dz += Math.exp(-Math.pow(dFront / 0.34, 2)) * lipVert * 0.002;

    return [x, y, z + dz * hs];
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
    hRing(L.headBot, 0.026 * jaw, 0.036, 0.024),
    hRing(L.chinDy, 0.044 * jaw, 0.064, 0.024),
    hRing(L.mouthDy, 0.070 * jaw, 0.088, 0.016),
    hRing(L.noseDy, 0.084, 0.098, 0.012),
    hRing(L.eyeDy, 0.088, 0.104, 0.006),
    hRing(L.browDy, 0.091, 0.106, 0.004),
    hRing(0.195, 0.087, 0.102, -0.004),
    hRing(0.228, 0.064, 0.078, -0.008),
    hRing(L.headTop, 0.024, 0.030, -0.010),
  ], 16, headUV, { capBot: true, capTop: true });

  // --- 4. Arms (continuous shoulder cap -> bicep -> elbow -> forearm -> wrist + hand)
  for (const side of [-1, 1]) {
    const isRight = side > 0;
    const armUV = regionUV("arm", isRight);
    const shB = isRight ? B.rShoulder : B.lShoulder;
    const elB = isRight ? B.rElbow : B.lElbow;
    const wrB = isRight ? B.rWrist : B.lWrist;
    const ax = side * P.shoulderX;
    const slPad = (y) => {
      if (top === "bomber") {
        // Puffed MA-1 bomber sleeves tapering into snug ribbed wrist cuffs!
        if (y <= L.wristY + 0.04) return 0.96;
        if (y < L.elbowY) return look.isDJ ? 1.24 : 1.18;
        return look.isDJ ? 1.36 : 1.24;
      }
      if (jacket && y >= L.wristY) return 1.18;
      if (top === "oversized_tee" && y >= L.elbowY + 0.02) return 1.24;
      if (["tee", "shirt", "security"].includes(top) && y >= L.shoulderY - 0.13) return 1.12;
      if (look.armWarmers && y <= L.elbowY + 0.03 && y >= L.wristY) return 1.10;
      return 1.0;
    };

    const aRing = (y, r, w, cxOff = 0) => ({
      y,
      rx: r * slPad(y) * 0.96,
      rz: r * slPad(y) * 1.04,
      cx: ax + side * cxOff,
      v: (y - L.armBot) / (L.armTop - L.armBot),
      w,
    });

    gb.addTube([
      aRing(L.armBot, P.wristR * 0.92, [[wrB, 0.85], [elB, 0.15]]),
      aRing(L.wristY + 0.03, P.wristR * 1.05, [[elB, 0.85], [wrB, 0.15]]),
      aRing(L.elbowY - 0.12, P.elbowR * 1.14, [[elB, 1.0]]),
      aRing(L.elbowY, P.elbowR, [[shB, 0.45], [elB, 0.55]]),
      aRing(L.elbowY + 0.09, P.armR * 0.98, [[shB, 0.92], [elB, 0.08]]),
      aRing(L.shoulderY - 0.11, P.armR * 1.08, [[shB, 1.0]]),
      aRing(L.shoulderY - 0.04, P.armR * 1.14, [[B.chest, 0.25], [shB, 0.75]], -0.015),
      aRing(L.armTop, P.armR * 0.72, [[B.chest, 0.78], [shB, 0.22]], -0.038),
    ], 10, armUV, { capBot: false, capTop: true });

    // Sculpted palm + tapered finger wedge (hand)
    const handGeo = new THREE.BoxGeometry(0.034, 0.115, 0.068, 1, 2, 1);
    const mat = new THREE.Matrix4().makeTranslation(ax + side * 0.004, L.wristY - 0.065, 0.008);
    // Taper finger tips subtly
    const hp = handGeo.getAttribute("position");
    for (let i = 0; i < hp.count; i++) {
      if (hp.getY(i) < -0.02) {
        hp.setZ(i, hp.getZ(i) * 0.78);
        hp.setX(i, hp.getX(i) * 0.68);
      }
    }
    gb.addRawGeo(handGeo, handUV, [[wrB, 1.0]], { matrix: mat });
    handGeo.dispose();
  }

  // --- 5. Legs (continuous hip -> thigh -> knee -> calf -> ankle)
  for (const side of [-1, 1]) {
    const isRight = side > 0;
    const legUV = regionUV("leg", isRight);
    const hipB = isRight ? B.rHip : B.lHip;
    const kneeB = isRight ? B.rKnee : B.lKnee;
    const ankB = isRight ? B.rAnkle : B.lAnkle;
    const lx = side * P.hipX;

    const pPad = (y) => {
      if (baggyPants) return y > 0.18 ? 1.32 + Math.sin(y * 3.8) * 0.08 : 1.08;
      if (cargo) return y > 0.26 ? 1.15 : 1.05;
      if (bot === "jeans" || bot === "track_pants") return y > 0.16 ? 1.08 : 1.02;
      if (plat && y < 0.52) return 1.16; // Knee-high platform boot shaft!
      if (look.shoes === "combat" && y < 0.275) return 1.12;
      return 1.0;
    };

    const lRing = (y, r, w, oz = 0) => ({
      y,
      rx: r * pPad(y) * 0.96,
      rz: r * pPad(y) * 1.04,
      cx: lx,
      oz,
      v: (y - L.legBot) / (L.legTop - L.legBot),
      w,
    });

    gb.addTube([
      lRing(L.legBot, P.ankleR, [[ankB, 0.85], [kneeB, 0.15]]),
      lRing(0.17, P.ankleR * 1.10, [[kneeB, 0.95], [ankB, 0.05]]),
      lRing(0.35, P.calfR, [[kneeB, 1.0]], -0.008),
      lRing(0.49, P.kneeR * 1.04, [[kneeB, 0.85], [hipB, 0.15]]),
      lRing(L.kneeY, P.kneeR, [[hipB, 0.45], [kneeB, 0.55]], 0.006),
      lRing(0.66, (P.kneeR + P.thighR) * 0.52, [[hipB, 0.96], [kneeB, 0.04]]),
      lRing(0.83, P.thighR * 0.98, [[hipB, 0.92], [B.hips, 0.08]]),
      lRing(L.legTop, P.thighR * 1.04, [[B.hips, 0.55], [hipB, 0.45]]),
    ], 10, legUV, { capBot: true, capTop: true });

    // --- 6. Sculpted Shoes / Chunky Platform Boots (sole mapped to u near 0/1, top to u = 0.5)
    const soleH = plat ? 0.048 : look.shoes === "combat" ? 0.028 : 0.020;
    const shoeLen = plat ? 0.245 : 0.235;
    const shoeW = plat ? 0.058 : 0.052;
    const sRing = (z, yMid, rx, ry, v) => ({
      y: yMid,
      rx,
      rz: ry,
      v,
      w: [[ankB, 1.0]],
    });
    // Build boot/sneaker directly oriented along +Z (heel at z=-0.055, toe at z=+0.18)
    const [su0, sv0, su1, sv1] = shoeUV;
    const sPos = [];
    const sUv = [];
    const sIdx = [];
    const zSlices = [
      { z: -0.055, rx: shoeW * 0.88, yBot: 0.0, yTop: 0.095, v: 0.08 },
      { z: 0.015, rx: shoeW * 0.94, yBot: 0.0, yTop: 0.100, v: 0.35 },
      { z: 0.088, rx: shoeW * 1.02, yBot: 0.0, yTop: 0.082, v: 0.65 },
      { z: 0.145, rx: shoeW * 0.95, yBot: 0.0, yTop: 0.068 + soleH * 0.3, v: 0.86 },
      { z: -0.055 + shoeLen, rx: shoeW * 0.65, yBot: 0.008, yTop: 0.046 + soleH * 0.4, v: 1.0 },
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
        const x = lx - Math.sin(th) * sl.rx;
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
    sPos.push(lx, 0.048, -0.055);
    sUv.push((su0 + su1) * 0.5, sv0);
    for (let s = 0; s < sSegs; s++) sIdx.push(heelC, s, s + 1);
    const tStart = (zSlices.length - 1) * sCols;
    const toeC = sPos.length / 3;
    sPos.push(lx, 0.036, -0.055 + shoeLen);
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
  const miscUV = regionUV("misc");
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

  // --- 4. Wrapped Rave Shades / Sunglasses
  if (look.glasses) {
    const visor = new THREE.BoxGeometry(0.142 * hs, 0.034 * hs, 0.022 * hs);
    visor.applyMatrix4(new THREE.Matrix4().makeTranslation(0, hY(L.eyeDy), 0.108 * hs));
    gb.addRawGeo(visor, glassUV, [[B.head, 1.0]]);
    visor.dispose();
    for (const s of [-1, 1]) {
      const arm = new THREE.BoxGeometry(0.008 * hs, 0.010 * hs, 0.105 * hs);
      arm.applyMatrix4(new THREE.Matrix4().makeTranslation(s * 0.078 * hs, hY(L.eyeDy + 0.004), 0.055 * hs));
      gb.addRawGeo(arm, glassUV, [[B.head, 1.0]]);
      arm.dispose();
    }
  }

  // --- 5. Bomber collar / Crossbody mini pouch 3D relief
  if (look.isDJ) {
    const collar = new THREE.TorusGeometry(0.078, 0.020, 6, 12);
    collar.rotateX(Math.PI / 2);
    collar.applyMatrix4(new THREE.Matrix4().makeTranslation(0, 1.455, -0.006));
    gb.addRawGeo(collar, miscUV, [[B.chest, 0.7], [B.neck, 0.3]]);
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
  const key = [
    look.gender,
    look.build,
    look.top === "cropped_jacket" ? "cj" : JACKET_TOPS.has(look.top) ? "jk" : look.top === "oversized_tee" ? "ot" : "st",
    look.bottom === "wide_trousers" || look.bottom === "parachute" ? "bg" : look.bottom === "cargo" ? "cg" : "sk",
    look.shoes === "platform" ? "pl" : look.shoes === "combat" ? "cb" : "sn",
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
  root.scale.setScalar(scale);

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

  const lShoulder = mkBone("lShoulder", -P.shoulderX, 0.175, 0);
  const lElbow = mkBone("lElbow", 0, -0.295, 0);
  const lWrist = mkBone("lWrist", 0, -0.26, 0);

  const rShoulder = mkBone("rShoulder", P.shoulderX, 0.175, 0);
  const rElbow = mkBone("rElbow", 0, -0.295, 0);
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

  // True MGS2 painterly matte crowd material; DJ gets subtle satin nylon specMap for black MA-1 bomber!
  const baseMatOpts = {
    map,
    emissive: isDJ ? new THREE.Color(0x13171d) : new THREE.Color(0x0b0f13),
    emissiveIntensity: isDJ ? 0.42 : 0.42,
  };
  const bodyMat = isDJ
    ? new THREE.MeshPhongMaterial({
        ...baseMatOpts,
        specularMap: paintCharacterSpecMap(look),
        specular: new THREE.Color(0x4a5664),
        shininess: 26,
      })
    : new THREE.MeshLambertMaterial(baseMatOpts);
  const extrasMat = new THREE.MeshLambertMaterial({ ...baseMatOpts, side: THREE.DoubleSide });

  const bodyMesh = new THREE.SkinnedMesh(bodyGeo, bodyMat);
  bodyMesh.add(hips);
  bodyMesh.bind(skeleton);
  bodyMesh.frustumCulled = false;
  root.add(bodyMesh);

  const extrasMesh = new THREE.SkinnedMesh(extrasGeo, extrasMat);
  extrasMesh.bind(skeleton);
  extrasMesh.frustumCulled = false;
  root.add(extrasMesh);

  // Forest DJ studio headphones attached right on head bone!
  if (isDJ) {
    const hpMat = new THREE.MeshPhongMaterial({ color: 0x262b33, specular: 0x8a99a8, shininess: 48 });
    const bandMat = new THREE.MeshPhongMaterial({ color: 0x7c848c, specular: 0xc2cbd2, shininess: 65 });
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
    const rAccent = new THREE.Mesh(
      new THREE.TorusGeometry(0.029, 0.006, 5, 10),
      new THREE.MeshBasicMaterial({ color: 0xff451f })
    );
    rAccent.rotation.y = Math.PI / 2 - 0.35;
    rAccent.position.set(0.128, 0.110, -0.032);
    head.add(rAccent);
  }

  // Bouncer tactical vest + crisp back badge attached to chest bone
  if (isBouncer) {
    const vestMat = new THREE.MeshPhongMaterial({ color: 0x1a1d22, specular: 0x555e66, shininess: 22 });
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.27), vestMat);
    vest.position.set(0, 0.04, 0);
    chest.add(vest);
    const backBadge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.06),
      new THREE.MeshBasicMaterial({ color: 0xdcd6cb })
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

  let blindTimer = 0;

  function triggerBlind(dur = 2.5) {
    blindTimer = Math.max(blindTimer, dur);
  }

  function reset() {
    blindTimer = 0;
    if (rig.bodyMesh?.material?.emissive) {
      rig.bodyMesh.material.emissive.setHex(0x13171d);
      rig.bodyMesh.material.emissiveIntensity = 0.42;
    }
    if (rig.extrasMesh?.material?.emissive) {
      rig.extrasMesh.material.emissive.setHex(0x13171d);
      rig.extrasMesh.material.emissiveIntensity = 0.42;
    }
  }

  function update(audioState, elapsedSec, rusherAlert = 0, dt = 0.016, lowStrobe = false) {
    const { beat, beatPhase, bar, barPhase, energy, isDrop } = audioState;
    const beatFloat = beat + beatPhase;
    const b = beatFloat * Math.PI * 2;
    const h = beatFloat * Math.PI;
    const kickDip = Math.pow(Math.max(0, 1 - beatPhase * 2.4), 1.8);
    const { hips, spine, chest, neck, head, lShoulder, lElbow, lWrist, rShoulder, rElbow, rWrist, lHip, lKnee, rHip, rKnee } = rig.bones;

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
      rig.bodyMesh.material.emissive.setHex(0x13171d);
      rig.bodyMesh.material.emissiveIntensity = 0.42;
    }
    if (rig.extrasMesh?.material?.emissive) {
      rig.extrasMesh.material.emissive.setHex(0x13171d);
      rig.extrasMesh.material.emissiveIntensity = 0.42;
    }

    hips.position.y = rig.baseBodyY - kickDip * (isDrop ? 0.065 : 0.045);
    hips.position.x = Math.sin(h) * 0.032;
    hips.rotation.y = Math.sin(h * 0.5) * 0.09;

    spine.rotation.x = 0.08 + kickDip * 0.06;
    chest.rotation.x = 0.08 + kickDip * 0.07;
    chest.rotation.y = Math.sin(h * 0.5) * 0.14;
    chest.rotation.z = Math.sin(h) * 0.04;

    neck.rotation.x = 0.06 + kickDip * 0.08;
    head.rotation.x = 0.06 + kickDip * (isDrop ? 0.24 : 0.16);
    head.rotation.y = rusherAlert > 0.2
      ? Math.sin(elapsedSec * 4.2) * 0.42
      : Math.sin(barPhase * Math.PI * 2) * 0.34;

    // Slight knee bend synced cleanly with hip dip
    lHip.rotation.x = -kickDip * 0.16;
    lKnee.rotation.x = kickDip * 0.32;
    rHip.rotation.x = -kickDip * 0.16;
    rKnee.rotation.x = kickDip * 0.32;

    // Tempo-locked DJ mixing / headphone-cue phrasing on 4-bar bars
    const cueing = (bar % 8) >= 6;
    if (cueing) {
      // Holding left monitor cup to ear
      lShoulder.rotation.x = -1.55;
      lShoulder.rotation.z = -0.26;
      lElbow.rotation.x = -1.42;
      lWrist.rotation.x = 0.15;
    } else {
      lShoulder.rotation.x = -0.82 - Math.sin(b) * 0.08;
      lShoulder.rotation.z = -0.16;
      lElbow.rotation.x = -0.96 + Math.cos(b) * 0.14;
      lWrist.rotation.x = Math.sin(b) * 0.14;
    }

    rShoulder.rotation.x = -0.88 + Math.cos(b) * 0.10 * (0.8 + energy * 0.3);
    rShoulder.rotation.z = 0.16;
    rElbow.rotation.x = -0.94 + Math.sin(b) * 0.16;
    rWrist.rotation.x = Math.cos(b) * 0.18;
  }

  return {
    rig,
    update,
    triggerBlind,
    reset,
    isBlinded: () => blindTimer > 0,
    getBlindTimer: () => blindTimer,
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
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, fog: false })
  );
  flashBulb.position.z = 0.06;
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
  rig.root.add(ring);

  // Angular MGS alert chevron (fog: false so urgent rushers slice cleanly through haze!)
  const markerMat = new THREE.MeshBasicMaterial({
    color: 0xff3614,
    transparent: true,
    opacity: 0,
    depthTest: true,
    fog: false,
  });
  const marker = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.28, 4), markerMat);
  marker.rotation.x = Math.PI;
  marker.position.y = 2.52;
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
