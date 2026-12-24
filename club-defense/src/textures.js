import * as THREE from "../vendor/three.module.min.js";

/**
 * Silent Hill 2 / PS2 gritty dark-warehouse procedural textures.
 * Weathered 512x512 concrete formwork, water-stained decay, rust bleed,
 * hairline cracks, damp reflective warehouse floors, scratched Cold-War
 * military hardware, distressed skull monolith banners (horizontally stretched
 * to ÜTIL brand proportions), and heavy photographic film-grain patina.
 */

function makeTex(canvas, repeatX = 1, repeatY = 1, clamp = false, isLinear = false) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isLinear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  return tex;
}

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

/** Deterministic PRNG so textures always bake with consistent gritty detail. */
function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Multi-octave photographic grime + silver-halide noise pass (Silent Hill 2 patina). */
function addGrimeNoise(ctx, w, h, amt = 26, seed = 101, warmBias = 0) {
  const rand = makeRng(seed);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const fine = (rand() - 0.5) * amt;
    const speck = rand() < 0.045 ? (rand() < 0.5 ? -amt * 0.9 : amt * 0.55) : 0;
    const n = fine + speck;
    d[i] = Math.max(0, Math.min(255, d[i] + n + warmBias));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n + warmBias * 0.6));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n - warmBias * 0.4));
  }
  ctx.putImageData(img, 0, 0);
}

/** Layered damp water-damage blotches & mold/soot mottling. */
function addDecayBlotches(ctx, w, h, count, seed, opts = {}) {
  const rand = makeRng(seed);
  const darkCol = opts.darkCol || "8,10,9";
  const rustCol = opts.rustCol || "74,42,24";
  const paleCol = opts.paleCol || "155,152,138";
  for (let i = 0; i < count; i++) {
    const bx = rand() * w;
    const by = rand() * h;
    const r = (opts.minR || 18) + rand() * (opts.maxR || 64);
    const kind = rand();
    const col = kind < 0.55 ? darkCol : kind < 0.80 ? rustCol : paleCol;
    const alpha = kind < 0.55 ? (0.14 + rand() * 0.16) : kind < 0.80 ? (0.08 + rand() * 0.11) : (0.05 + rand() * 0.07);
    const g = ctx.createRadialGradient(bx, by, 2, bx, by, r);
    g.addColorStop(0, `rgba(${col},${alpha.toFixed(3)})`);
    g.addColorStop(0.65, `rgba(${col},${(alpha * 0.35).toFixed(3)})`);
    g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(bx, by, r, r * (0.55 + rand() * 0.85), rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Branching hairline concrete/plaster cracks. */
function addCracks(ctx, w, h, count, seed) {
  const rand = makeRng(seed);
  ctx.save();
  ctx.lineCap = "round";
  for (let i = 0; i < count; i++) {
    let x = rand() * w;
    let y = rand() * h;
    const segs = 6 + Math.floor(rand() * 10);
    let ang = rand() * Math.PI * 2;
    ctx.strokeStyle = `rgba(6,8,7,${(0.32 + rand() * 0.28).toFixed(2)})`;
    ctx.lineWidth = 0.8 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < segs; s++) {
      ang += (rand() - 0.5) * 0.95;
      const len = 8 + rand() * 20;
      x += Math.cos(ang) * len;
      y += Math.sin(ang) * len;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** Vertical condensation / rust / soot drip runs from seams and hardware. */
function addDripStreaks(ctx, w, h, count, seed, yAnchors = null) {
  const rand = makeRng(seed);
  for (let i = 0; i < count; i++) {
    const sx = Math.floor(rand() * w);
    const sy = yAnchors ? yAnchors[i % yAnchors.length] : Math.floor(rand() * h * 0.7);
    const len = 36 + rand() * (h * 0.45);
    const isRust = rand() < 0.34;
    const rgb = isRust ? "78,40,22" : "7,9,8";
    const alpha = isRust ? (0.18 + rand() * 0.22) : (0.24 + rand() * 0.26);
    const sg = ctx.createLinearGradient(0, sy, 0, sy + len);
    sg.addColorStop(0, `rgba(${rgb},${alpha.toFixed(3)})`);
    sg.addColorStop(0.7, `rgba(${rgb},${(alpha * 0.3).toFixed(3)})`);
    sg.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = sg;
    ctx.fillRect(sx, sy, 1.5 + rand() * 5.5, len);
  }
}

export function createClubTextures() {
  // 1. Silent Hill 2 damp decaying brutalist concrete wall (512x512, heavy grime, rust & cracks)
  const wallC = makeCanvas(512, 512);
  const wCtx = wallC.getContext("2d");
  const wGrad = wCtx.createLinearGradient(0, 0, 0, 512);
  wGrad.addColorStop(0.0, "#1d211e");
  wGrad.addColorStop(0.35, "#2b302c");
  wGrad.addColorStop(0.72, "#242723");
  wGrad.addColorStop(1.0, "#101211"); // Heavy damp rising floor AO
  wCtx.fillStyle = wGrad;
  wCtx.fillRect(0, 0, 512, 512);

  addDecayBlotches(wCtx, 512, 512, 95, 11, { minR: 22, maxR: 88 });

  // Formwork seams + chipped concrete edges
  [0, 256].forEach((pos) => {
    wCtx.fillStyle = "#0a0c0b";
    wCtx.fillRect(0, pos, 512, 5);
    wCtx.fillRect(pos, 0, 5, 512);
    wCtx.fillStyle = "rgba(168,166,154,0.10)";
    wCtx.fillRect(0, pos + 5, 512, 2);
    wCtx.fillRect(pos + 5, 0, 2, 512);
  });

  // Peeling discolored damp plaster patches
  const wRng = makeRng(29);
  for (let i = 0; i < 16; i++) {
    const px = wRng() * 460;
    const py = wRng() * 460;
    const pw = 24 + wRng() * 68;
    const ph = 18 + wRng() * 56;
    wCtx.fillStyle = wRng() < 0.5 ? "rgba(16,18,16,0.34)" : "rgba(68,54,40,0.16)";
    wCtx.fillRect(px, py, pw, ph);
    wCtx.strokeStyle = "rgba(6,7,6,0.42)";
    wCtx.lineWidth = 1.2;
    wCtx.strokeRect(px, py, pw, ph);
  }

  addDripStreaks(wCtx, 512, 512, 68, 43, [5, 261]);
  addCracks(wCtx, 512, 512, 22, 57);

  // Tie-rod holes + heavy oxidized rust runs
  for (let gy = 64; gy < 512; gy += 256) {
    for (let gx = 64; gx < 512; gx += 128) {
      const rg = wCtx.createLinearGradient(0, gy, 0, gy + 74);
      rg.addColorStop(0, "rgba(104,48,24,0.52)");
      rg.addColorStop(0.55, "rgba(76,36,18,0.22)");
      rg.addColorStop(1, "rgba(64,30,16,0)");
      wCtx.fillStyle = rg;
      wCtx.fillRect(gx - 6, gy, 14, 74);
      wCtx.fillStyle = "#080909";
      wCtx.beginPath();
      wCtx.arc(gx + 1, gy + 1, 5.5, 0, Math.PI * 2);
      wCtx.fill();
      wCtx.strokeStyle = "rgba(130,126,116,0.16)";
      wCtx.lineWidth = 1.4;
      wCtx.stroke();
    }
  }
  addGrimeNoise(wCtx, 512, 512, 34, 71, 1);
  const concreteWall = makeTex(wallC, 4, 2);

  // 2. Filthy damp scuffed warehouse concrete floor + wet specular puddle map (512x512)
  const floorC = makeCanvas(512, 512);
  const fCtx = floorC.getContext("2d");
  const floorSpecC = makeCanvas(512, 512);
  const fsCtx = floorSpecC.getContext("2d");
  fCtx.fillStyle = "#191c1b";
  fCtx.fillRect(0, 0, 512, 512);
  fsCtx.fillStyle = "#121212";
  fsCtx.fillRect(0, 0, 512, 512);

  addDecayBlotches(fCtx, 512, 512, 72, 113, { minR: 20, maxR: 76, darkCol: "7,8,8", rustCol: "52,38,24" });

  // Expansion slab joints & grime-filled cracks
  fCtx.strokeStyle = "#090b0a";
  fCtx.lineWidth = 4.5;
  fCtx.strokeRect(2, 2, 508, 508);
  fCtx.beginPath();
  fCtx.moveTo(256, 0); fCtx.lineTo(256, 512);
  fCtx.moveTo(0, 256); fCtx.lineTo(512, 256);
  fCtx.stroke();
  fCtx.strokeStyle = "rgba(148,150,142,0.08)";
  fCtx.lineWidth = 1.5;
  fCtx.strokeRect(7, 7, 498, 498);

  addCracks(fCtx, 512, 512, 18, 127);

  // Damp reflective warehouse puddle/sweat sheen patches
  const flRng = makeRng(139);
  for (let i = 0; i < 24; i++) {
    const px = flRng() * 512;
    const py = flRng() * 512;
    const rx = 28 + flRng() * 64;
    const ry = 16 + flRng() * 44;
    const rot = flRng() * Math.PI;
    fCtx.fillStyle = "rgba(62,74,72,0.14)";
    fCtx.beginPath();
    fCtx.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2);
    fCtx.fill();

    const sg = fsCtx.createRadialGradient(px, py, 4, px, py, Math.max(rx, ry));
    sg.addColorStop(0, "rgba(218,218,218,0.88)");
    sg.addColorStop(0.55, "rgba(110,110,110,0.42)");
    sg.addColorStop(1, "rgba(20,20,20,0)");
    fsCtx.fillStyle = sg;
    fsCtx.beginPath();
    fsCtx.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2);
    fsCtx.fill();
  }
  // Heavy boot scuff tracks
  fCtx.strokeStyle = "rgba(6,8,7,0.34)";
  fCtx.lineWidth = 2.2;
  for (let i = 0; i < 42; i++) {
    const x = flRng() * 512;
    const y = flRng() * 512;
    fCtx.beginPath();
    fCtx.moveTo(x, y);
    fCtx.lineTo(x + (flRng() - 0.5) * 70, y + (flRng() - 0.5) * 70);
    fCtx.stroke();
  }
  addGrimeNoise(fCtx, 512, 512, 32, 149);
  const concreteFloor = makeTex(floorC, 9, 10);
  const concreteFloorSpec = makeTex(floorSpecC, 9, 10, false, true);

  // 3. Weathered riveted PA subwoofer grille & ribbed acoustic cone (256x256)
  const spkC = makeCanvas(256, 256);
  const sCtx = spkC.getContext("2d");
  sCtx.fillStyle = "#141617";
  sCtx.fillRect(0, 0, 256, 256);
  addDecayBlotches(sCtx, 256, 256, 24, 211, { minR: 12, maxR: 40 });
  sCtx.strokeStyle = "#3a4042";
  sCtx.lineWidth = 7;
  sCtx.strokeRect(8, 8, 240, 240);
  [[20, 20], [236, 20], [20, 236], [236, 236]].forEach(([rx, ry]) => {
    sCtx.fillStyle = "#62686c";
    sCtx.beginPath();
    sCtx.arc(rx, ry, 5.5, 0, Math.PI * 2);
    sCtx.fill();
    sCtx.fillStyle = "#0b0d0e";
    sCtx.fillRect(rx - 2, ry - 2, 4, 4);
  });
  const cGrad = sCtx.createRadialGradient(128, 128, 8, 128, 128, 98);
  cGrad.addColorStop(0, "#08090a");
  cGrad.addColorStop(0.24, "#24282b");
  cGrad.addColorStop(0.55, "#101314");
  cGrad.addColorStop(0.84, "#1d2123");
  cGrad.addColorStop(1, "#070809");
  sCtx.fillStyle = cGrad;
  sCtx.beginPath();
  sCtx.arc(128, 128, 98, 0, Math.PI * 2);
  sCtx.fill();
  sCtx.fillStyle = "rgba(175,180,174,0.12)";
  sCtx.beginPath();
  sCtx.ellipse(116, 112, 13, 7, -0.5, 0, Math.PI * 2);
  sCtx.fill();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    sCtx.fillStyle = "#565c60";
    sCtx.beginPath();
    sCtx.arc(128 + Math.cos(a) * 90, 128 + Math.sin(a) * 90, 3.8, 0, Math.PI * 2);
    sCtx.fill();
  }
  sCtx.fillStyle = "rgba(0,0,0,0.44)";
  for (let y = 0; y < 256; y += 6) sCtx.fillRect(0, y, 256, 2.2);
  for (let x = 0; x < 256; x += 10) sCtx.fillRect(x, 0, 1.5, 256);
  addGrimeNoise(sCtx, 256, 256, 28, 223);
  const speakerFront = makeTex(spkC, 1, 1);

  // 4. Rusted weathered industrial catwalk steel diamond grate (256x256)
  const grtC = makeCanvas(256, 256);
  const gCtx = grtC.getContext("2d");
  gCtx.fillStyle = "#191c1d";
  gCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 24) {
    for (let x = 0; x < 256; x += 24) {
      const ox = ((y / 24) % 2) * 12;
      gCtx.fillStyle = "#414749";
      gCtx.fillRect(x + ox, y, 12, 4);
      gCtx.fillStyle = "#0a0c0d";
      gCtx.fillRect(x + ox + 2, y + 8, 9, 9);
    }
  }
  addDecayBlotches(gCtx, 256, 256, 28, 239, { minR: 16, maxR: 54, rustCol: "96,46,24" });
  addGrimeNoise(gCtx, 256, 256, 30, 241);
  const scaffoldGrate = makeTex(grtC, 4, 2);

  // 5. Chipped, grime-caked hazard steel beam / pillar collar texture
  const hazC = makeCanvas(256, 128);
  const hzCtx = hazC.getContext("2d");
  hzCtx.fillStyle = "#181a1b";
  hzCtx.fillRect(0, 0, 256, 128);
  hzCtx.fillStyle = "#966120";
  for (let x = -128; x < 384; x += 64) {
    hzCtx.beginPath();
    hzCtx.moveTo(x, 128);
    hzCtx.lineTo(x + 30, 128);
    hzCtx.lineTo(x + 78, 0);
    hzCtx.lineTo(x + 48, 0);
    hzCtx.closePath();
    hzCtx.fill();
  }
  addDecayBlotches(hzCtx, 256, 128, 28, 257, { minR: 10, maxR: 40 });
  hzCtx.fillStyle = "rgba(12,13,12,0.42)";
  hzCtx.fillRect(0, 0, 256, 44);
  addGrimeNoise(hzCtx, 256, 128, 36, 263);
  const hazardSteel = makeTex(hazC, 2, 1);

  // 6. DJ Booth weathered armored military bulkhead fascia (grimy Cold-War hardware)
  const boothC = makeCanvas(512, 128);
  const bCtx = boothC.getContext("2d");
  const bGrad = bCtx.createLinearGradient(0, 0, 0, 128);
  bGrad.addColorStop(0, "#232827");
  bGrad.addColorStop(0.45, "#191d1d");
  bGrad.addColorStop(1, "#0b0d0d");
  bCtx.fillStyle = bGrad;
  bCtx.fillRect(0, 0, 512, 128);
  addDecayBlotches(bCtx, 512, 128, 34, 271, { minR: 12, maxR: 48 });
  [128, 256, 384].forEach((px) => {
    bCtx.fillStyle = "#090b0c";
    bCtx.fillRect(px, 0, 3, 128);
    bCtx.fillStyle = "rgba(150,158,154,0.11)";
    bCtx.fillRect(px + 3, 0, 1.5, 128);
  });
  for (let bx = 14; bx < 512; bx += 128) {
    for (const by of [14, 62, 108]) {
      bCtx.fillStyle = "#5c6264";
      bCtx.fillRect(bx, by, 4, 4);
      bCtx.fillRect(bx + 98, by, 4, 4);
      bCtx.fillStyle = "#090a0b";
      bCtx.fillRect(bx + 1, by + 1, 2, 2);
      bCtx.fillRect(bx + 99, by + 1, 2, 2);
    }
  }
  bCtx.fillStyle = "#22271d";
  bCtx.fillRect(26, 22, 86, 32);
  bCtx.strokeStyle = "#485042";
  bCtx.lineWidth = 1.2;
  bCtx.strokeRect(26, 22, 86, 32);
  bCtx.fillStyle = "#afa896";
  bCtx.font = "bold 9px monospace";
  bCtx.fillText("ÜTIL // MK-IV", 32, 35);
  bCtx.fillText("ORDNANCE AUDIO", 32, 47);

  bCtx.fillStyle = "#22271d";
  bCtx.fillRect(400, 22, 86, 32);
  bCtx.strokeRect(400, 22, 86, 32);
  bCtx.fillStyle = "#d26e26";
  bCtx.fillText("CAUTION: SPL", 406, 35);
  bCtx.fillStyle = "#afa896";
  bCtx.fillText("STAND CLEAR", 406, 47);

  // Weathered muted signal-rust top edge + dark worn hazard strip
  bCtx.fillStyle = "#9c3018";
  bCtx.fillRect(0, 0, 512, 4);
  bCtx.fillStyle = "#16191a";
  bCtx.fillRect(0, 114, 512, 14);
  bCtx.fillStyle = "#8a5c1d";
  for (let hx = -16; hx < 528; hx += 28) {
    bCtx.beginPath();
    bCtx.moveTo(hx, 128);
    bCtx.lineTo(hx + 12, 128);
    bCtx.lineTo(hx + 22, 114);
    bCtx.lineTo(hx + 10, 114);
    bCtx.closePath();
    bCtx.fill();
  }
  bCtx.fillStyle = "#0e1112";
  bCtx.fillRect(150, 28, 212, 68);
  bCtx.strokeStyle = "#3a4245";
  bCtx.strokeRect(150, 28, 212, 68);
  bCtx.fillStyle = "rgba(128,136,134,0.18)";
  for (let ly = 36; ly <= 88; ly += 7) bCtx.fillRect(160, ly, 192, 2.2);
  addGrimeNoise(bCtx, 512, 128, 28, 277);
  const boothFront = makeTex(boothC, 1, 1, true);

  // 7. Gritty Military-Avionics CDJ / 4ch Mixer Flight-Deck Top Plate
  const deckC = makeCanvas(512, 128);
  const dCtx = deckC.getContext("2d");
  dCtx.fillStyle = "#131618";
  dCtx.fillRect(0, 0, 512, 128);
  dCtx.strokeStyle = "rgba(165,172,170,0.14)";
  dCtx.lineWidth = 1;
  dCtx.strokeRect(6, 6, 500, 116);
  [18, 366].forEach((ox) => {
    dCtx.fillStyle = "#0b0d0f";
    dCtx.fillRect(ox, 10, 128, 108);
    dCtx.strokeStyle = "#3d464a";
    dCtx.lineWidth = 2;
    dCtx.strokeRect(ox, 10, 128, 108);
  });
  const dkRng = makeRng(281);
  [82, 430].forEach((cx) => {
    dCtx.strokeStyle = "#9da4a8";
    dCtx.lineWidth = 4.5;
    dCtx.beginPath();
    dCtx.arc(cx, 74, 33, 0, Math.PI * 2);
    dCtx.stroke();
    dCtx.fillStyle = "#1e2326";
    dCtx.beginPath();
    dCtx.arc(cx, 74, 24, 0, Math.PI * 2);
    dCtx.fill();
    dCtx.strokeStyle = "#cc421c";
    dCtx.lineWidth = 2;
    dCtx.beginPath();
    dCtx.arc(cx, 74, 15, 0, Math.PI * 1.4);
    dCtx.stroke();
    dCtx.fillStyle = "#06090a";
    dCtx.fillRect(cx - 44, 14, 88, 22);
    dCtx.strokeStyle = "#2c3c36";
    dCtx.lineWidth = 1;
    dCtx.strokeRect(cx - 44, 14, 88, 22);
    dCtx.fillStyle = "#d84820";
    for (let wx = 0; wx < 80; wx += 3) {
      const h = 4 + Math.floor(dkRng() * 14);
      dCtx.fillRect(cx - 40 + wx, 25 - h / 2, 2, h);
    }
    dCtx.fillStyle = "#26a864";
    dCtx.fillRect(cx - 46, 98, 14, 10);
    dCtx.fillStyle = "#cc6e20";
    dCtx.fillRect(cx - 28, 98, 14, 10);
  });
  dCtx.fillStyle = "#181d20";
  dCtx.fillRect(166, 10, 180, 108);
  dCtx.strokeStyle = "#465054";
  dCtx.lineWidth = 2;
  dCtx.strokeRect(166, 10, 180, 108);
  for (let ch = 0; ch < 4; ch++) {
    const cx = 190 + ch * 42;
    for (let k = 0; k < 3; k++) {
      dCtx.fillStyle = "#090b0d";
      dCtx.beginPath();
      dCtx.arc(cx, 26 + k * 17, 6.5, 0, Math.PI * 2);
      dCtx.fill();
      dCtx.strokeStyle = "#6c767c";
      dCtx.lineWidth = 1.2;
      dCtx.beginPath();
      dCtx.arc(cx, 26 + k * 17, 8.2, 0.75 * Math.PI, 2.25 * Math.PI);
      dCtx.stroke();
    }
    dCtx.fillStyle = "rgba(186,192,190,0.45)";
    for (let ty = 74; ty <= 102; ty += 4) {
      dCtx.fillRect(cx - 10, ty, 4, 1);
      dCtx.fillRect(cx + 6, ty, 4, 1);
    }
    dCtx.fillStyle = ch === 1 || ch === 2 ? "#c83818" : "#2ca868";
    dCtx.fillRect(cx - 2, 74, 4, 30);
    dCtx.fillStyle = "#c8c2b6";
    dCtx.fillRect(cx - 8, 82 + (ch % 2) * 10, 16, 6);
  }
  addGrimeNoise(dCtx, 512, 128, 22, 283);
  const deckTop = makeTex(deckC, 1, 1, true);

  // 7b. Fighter-Jet Avionics Side-Console Instrument Panel (weathered phosphor CRT oscilloscope + analog dials)
  const cpC = makeCanvas(256, 128);
  const cpCtx = cpC.getContext("2d");
  cpCtx.fillStyle = "#121617";
  cpCtx.fillRect(0, 0, 256, 128);
  cpCtx.strokeStyle = "#3a4245";
  cpCtx.lineWidth = 2;
  cpCtx.strokeRect(4, 4, 248, 120);
  cpCtx.fillStyle = "#05100b";
  cpCtx.fillRect(12, 12, 86, 86);
  cpCtx.strokeStyle = "#1d4530";
  cpCtx.lineWidth = 1.5;
  cpCtx.strokeRect(12, 12, 86, 86);
  cpCtx.strokeStyle = "rgba(48,188,112,0.36)";
  [14, 28, 38].forEach((r) => {
    cpCtx.beginPath();
    cpCtx.arc(55, 55, r, 0, Math.PI * 2);
    cpCtx.stroke();
  });
  cpCtx.beginPath();
  cpCtx.moveTo(15, 55); cpCtx.lineTo(95, 55);
  cpCtx.moveTo(55, 15); cpCtx.lineTo(55, 95);
  cpCtx.stroke();
  cpCtx.strokeStyle = "#48cf88";
  cpCtx.lineWidth = 1.8;
  cpCtx.beginPath();
  for (let x = 16; x <= 94; x += 3) {
    const sy = 55 + Math.sin(x * 0.24) * 14 + Math.cos(x * 0.62) * 7;
    if (x === 16) cpCtx.moveTo(x, sy);
    else cpCtx.lineTo(x, sy);
  }
  cpCtx.stroke();
  // CRT scanlines over scope
  cpCtx.fillStyle = "rgba(0,0,0,0.32)";
  for (let sy = 12; sy < 98; sy += 3) cpCtx.fillRect(12, sy, 86, 1);
  cpCtx.fillStyle = "#48cf88";
  cpCtx.font = "bold 8px monospace";
  cpCtx.fillText("SUB-OSC // LOCK", 15, 112);

  [[132, 40, "SPL"], [132, 92, "OIL"]].forEach(([gx, gy, lbl], idx) => {
    cpCtx.fillStyle = "#0a0d0e";
    cpCtx.beginPath();
    cpCtx.arc(gx, gy, 21, 0, Math.PI * 2);
    cpCtx.fill();
    cpCtx.strokeStyle = "#5c6468";
    cpCtx.lineWidth = 2;
    cpCtx.stroke();
    for (let a = -2.2; a <= 0.8; a += 0.35) {
      cpCtx.strokeStyle = a > 0.1 ? "#cc3416" : "#b8bebc";
      cpCtx.lineWidth = 1.2;
      cpCtx.beginPath();
      cpCtx.moveTo(gx + Math.cos(a) * 13, gy + Math.sin(a) * 13);
      cpCtx.lineTo(gx + Math.cos(a) * 18, gy + Math.sin(a) * 18);
      cpCtx.stroke();
    }
    const na = idx === 0 ? -0.35 : -0.95;
    cpCtx.strokeStyle = "#d94a1e";
    cpCtx.lineWidth = 2;
    cpCtx.beginPath();
    cpCtx.moveTo(gx, gy);
    cpCtx.lineTo(gx + Math.cos(na) * 15, gy + Math.sin(na) * 15);
    cpCtx.stroke();
    cpCtx.fillStyle = "#9da4a6";
    cpCtx.font = "bold 7px monospace";
    cpCtx.fillText(lbl, gx - 8, gy + 14);
  });

  const tiles = [
    ["ARM", "#cc3416"], ["SYN", "#30bc72"],
    ["SUB", "#cc8820"], ["HPF", "#30bc72"],
    ["THR", "#cc521a"], ["LIM", "#cc8820"],
    ["AUX", "#4888cc"], ["RDY", "#30bc72"],
  ];
  tiles.forEach(([txt, col], i) => {
    const c = i % 2;
    const r = Math.floor(i / 2);
    const tx = 166 + c * 40;
    const ty = 14 + r * 26;
    cpCtx.fillStyle = "#090c0d";
    cpCtx.fillRect(tx, ty, 35, 20);
    cpCtx.strokeStyle = col;
    cpCtx.lineWidth = 1.2;
    cpCtx.strokeRect(tx + 1, ty + 1, 33, 18);
    cpCtx.fillStyle = col;
    cpCtx.font = "bold 9px monospace";
    cpCtx.fillText(txt, tx + 7, ty + 13);
  });
  addGrimeNoise(cpCtx, 256, 128, 22, 293);
  const cockpitPanel = makeTex(cpC, 1, 1, true);

  // 7c. Translucent Green-Phosphor Fighter-Jet HUD Combiner Glass Texture
  const hudC = makeCanvas(256, 128);
  const hCtx2 = hudC.getContext("2d");
  hCtx2.clearRect(0, 0, 256, 128);
  hCtx2.fillStyle = "rgba(18, 64, 44, 0.22)";
  hCtx2.fillRect(0, 0, 256, 128);
  hCtx2.strokeStyle = "rgba(74, 218, 142, 0.82)";
  hCtx2.lineWidth = 2;
  hCtx2.beginPath();
  hCtx2.moveTo(26, 20); hCtx2.lineTo(14, 20); hCtx2.lineTo(14, 108); hCtx2.lineTo(26, 108);
  hCtx2.moveTo(230, 20); hCtx2.lineTo(242, 20); hCtx2.lineTo(242, 108); hCtx2.lineTo(230, 108);
  hCtx2.moveTo(64, 64); hCtx2.lineTo(106, 64);
  hCtx2.moveTo(150, 64); hCtx2.lineTo(192, 64);
  hCtx2.stroke();
  hCtx2.beginPath();
  hCtx2.arc(128, 64, 11, 0, Math.PI * 2);
  hCtx2.stroke();
  [36, 92].forEach((py) => {
    hCtx2.beginPath();
    hCtx2.moveTo(92, py); hCtx2.lineTo(114, py);
    hCtx2.moveTo(142, py); hCtx2.lineTo(164, py);
    hCtx2.stroke();
  });
  hCtx2.fillStyle = "rgba(92, 224, 152, 0.88)";
  hCtx2.font = "bold 12px monospace";
  hCtx2.fillText("LOCK // SYNC", 24, 34);
  hCtx2.fillText("THR // AB", 168, 34);
  hCtx2.fillText("ÜTIL-01", 98, 112);
  const hudGlass = makeTex(hudC, 1, 1, true);

  // 7d. Tactical CDJ Waveform LCD Display Texture
  const cdjC = makeCanvas(256, 64);
  const cdCtx = cdjC.getContext("2d");
  cdCtx.fillStyle = "#070c0d";
  cdCtx.fillRect(0, 0, 256, 64);
  cdCtx.strokeStyle = "rgba(155,185,175,0.20)";
  cdCtx.lineWidth = 1;
  cdCtx.strokeRect(2, 2, 252, 60);
  for (let gx = 16; gx < 256; gx += 32) {
    cdCtx.fillStyle = "rgba(120,155,145,0.14)";
    cdCtx.fillRect(gx, 16, 1, 34);
  }
  for (let wx = 8; wx < 248; wx += 4) {
    const amp = 4 + Math.abs(Math.sin(wx * 0.085) * 14 + Math.cos(wx * 0.23) * 8);
    cdCtx.fillStyle = wx > 116 && wx < 138 ? "#ece6dc" : "#d45424";
    cdCtx.fillRect(wx, 34 - amp * 0.5, 2.5, amp);
  }
  cdCtx.fillStyle = "#ece6dc";
  cdCtx.fillRect(126, 14, 2, 40);
  cdCtx.fillStyle = "#52cc8a";
  cdCtx.font = "bold 10px monospace";
  cdCtx.fillText("DECK // SYNC", 8, 12);
  cdCtx.fillStyle = "#d87d2e";
  cdCtx.fillText("120.0 BPM", 184, 12);
  cdCtx.fillStyle = "rgba(150,180,170,0.45)";
  cdCtx.fillRect(8, 54, 240, 4);
  cdCtx.fillStyle = "#cc4218";
  cdCtx.fillRect(8, 54, 118, 4);
  const cdjScreen = makeTex(cdjC, 1, 1, true);

  // 8. Weathered industrial canvas ÜTIL skull monolith banner (HORIZONTALLY STRETCHED!)
  // Banner plane in club.js is 8.8m x 6.0m (ratio 1.467) on 512x384 canvas (ratio 1.333, pixel aspect 1.10).
  // Drawing the 1200x836 skull at 410x246 yields a clean ~1.83:1 wide horizontal brutalist stretch!
  const banC = makeCanvas(512, 384);
  const bnCtx = banC.getContext("2d");
  const drawBannerFallback = () => {
    bnCtx.fillStyle = "#111312";
    bnCtx.fillRect(0, 0, 512, 384);
    for (let x = 0; x < 512; x += 48) {
      const f = bnCtx.createLinearGradient(x, 0, x + 48, 0);
      f.addColorStop(0, "rgba(0,0,0,0.28)");
      f.addColorStop(0.5, "rgba(255,248,238,0.035)");
      f.addColorStop(1, "rgba(0,0,0,0.28)");
      bnCtx.fillStyle = f;
      bnCtx.fillRect(x, 0, 48, 384);
    }
    addDecayBlotches(bnCtx, 512, 384, 38, 307, { minR: 20, maxR: 80 });
    bnCtx.strokeStyle = "#343937";
    bnCtx.lineWidth = 8;
    bnCtx.strokeRect(8, 8, 496, 368);
    [[24, 24], [488, 24], [24, 360], [488, 360]].forEach(([gx, gy]) => {
      bnCtx.fillStyle = "#525856";
      bnCtx.beginPath();
      bnCtx.arc(gx, gy, 8, 0, Math.PI * 2);
      bnCtx.fill();
      bnCtx.fillStyle = "#0a0c0b";
      bnCtx.beginPath();
      bnCtx.arc(gx, gy, 4, 0, Math.PI * 2);
      bnCtx.fill();
    });
    addGrimeNoise(bnCtx, 512, 384, 26, 311);
  };
  drawBannerFallback();
  const skullBanner = makeTex(banC, 1, 1, true);

  const img = new Image();
  img.onload = () => {
    drawBannerFallback();
    // Horizontally stretched iconic ÜTIL skull monolith mark (no wordmark text)
    const drawW = 412;
    const drawH = 242;
    bnCtx.globalAlpha = 0.90;
    bnCtx.drawImage(img, 256 - drawW / 2, 192 - drawH / 2, drawW, drawH);
    bnCtx.globalAlpha = 1.0;
    // Distressed dark grime streaks & grain aging over the screenprinted skull
    addDripStreaks(bnCtx, 512, 384, 18, 313, [24, 68, 120]);
    addGrimeNoise(bnCtx, 512, 384, 26, 317);
    skullBanner.needsUpdate = true;
  };
  img.src = "./assets/util_skull_bone.png";

  // 9. EXIT illuminated bulkhead sign (grimy aged red lens)
  const exitC = makeCanvas(128, 64);
  const eCtx = exitC.getContext("2d");
  eCtx.fillStyle = "#180806";
  eCtx.fillRect(0, 0, 128, 64);
  eCtx.strokeStyle = "#b83218";
  eCtx.lineWidth = 4;
  eCtx.strokeRect(4, 4, 120, 56);
  eCtx.fillStyle = "#e04422";
  eCtx.font = "bold 40px Impact, Arial, sans-serif";
  eCtx.textAlign = "center";
  eCtx.textBaseline = "middle";
  eCtx.fillText("EXIT", 64, 34);
  addGrimeNoise(eCtx, 128, 64, 24, 331);
  const exitSign = makeTex(exitC, 1, 1, true);

  // 10. Ghillie jute camo texture (weathered dark olive/charcoal burlap)
  const ghC = makeCanvas(128, 128);
  const ghCtx = ghC.getContext("2d");
  const ghRng = makeRng(337);
  const palette = ["#1c2316", "#2b3321", "#121710", "#3a3825", "#0d110c", "#232a1c"];
  for (let i = 0; i < 420; i++) {
    ghCtx.fillStyle = palette[Math.floor(ghRng() * palette.length)];
    ghCtx.fillRect(ghRng() * 128, ghRng() * 128, 3 + ghRng() * 14, 2 + ghRng() * 7);
  }
  addGrimeNoise(ghCtx, 128, 128, 28, 347);
  const ghillieCamo = makeTex(ghC, 2, 2);

  // 11. Drink spill puddle decal
  const pudC = makeCanvas(128, 128);
  const pCtx = pudC.getContext("2d");
  pCtx.clearRect(0, 0, 128, 128);
  pCtx.fillStyle = "rgba(196, 148, 42, 0.72)";
  pCtx.beginPath();
  pCtx.ellipse(64, 68, 48, 36, 0.25, 0, Math.PI * 2);
  pCtx.fill();
  pCtx.beginPath();
  pCtx.ellipse(36, 44, 18, 14, -0.3, 0, Math.PI * 2);
  pCtx.fill();
  pCtx.beginPath();
  pCtx.ellipse(98, 50, 14, 10, 0.5, 0, Math.PI * 2);
  pCtx.fill();
  pCtx.fillStyle = "rgba(245, 228, 180, 0.45)";
  pCtx.beginPath();
  pCtx.ellipse(54, 58, 16, 8, 0.2, 0, Math.PI * 2);
  pCtx.fill();
  const spillPuddle = makeTex(pudC, 1, 1, true);

  // 12. Soft radial contact AO blob (deeper grounding under shoes)
  const aoC = makeCanvas(64, 64);
  const aoCtx = aoC.getContext("2d");
  const aoGrad = aoCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
  aoGrad.addColorStop(0, "rgba(0,0,0,0.88)");
  aoGrad.addColorStop(0.55, "rgba(0,0,0,0.48)");
  aoGrad.addColorStop(1, "rgba(0,0,0,0)");
  aoCtx.fillStyle = aoGrad;
  aoCtx.fillRect(0, 0, 64, 64);
  const contactAO = makeTex(aoC, 1, 1, true);

  // 13. Heavily worn, scratched dark parkerized gunmetal steel (256x256)
  const gmC = makeCanvas(256, 256);
  const gmCtx = gmC.getContext("2d");
  const gmGrad = gmCtx.createLinearGradient(0, 0, 0, 256);
  gmGrad.addColorStop(0, "#3a4042");
  gmGrad.addColorStop(0.35, "#262b2d");
  gmGrad.addColorStop(0.7, "#1a1e20");
  gmGrad.addColorStop(1, "#111315");
  gmCtx.fillStyle = gmGrad;
  gmCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    gmCtx.fillStyle = y % 4 === 0 ? "rgba(180,188,186,0.06)" : "rgba(0,0,0,0.22)";
    gmCtx.fillRect(0, y, 256, 1);
  }
  addDecayBlotches(gmCtx, 256, 256, 26, 353, { minR: 12, maxR: 42, rustCol: "76,42,24" });
  // Metallic wear scratches along receiver edges
  const gmRng = makeRng(359);
  gmCtx.strokeStyle = "rgba(176,184,182,0.16)";
  gmCtx.lineWidth = 1;
  for (let i = 0; i < 36; i++) {
    const sx = gmRng() * 256;
    const sy = gmRng() * 256;
    gmCtx.beginPath();
    gmCtx.moveTo(sx, sy);
    gmCtx.lineTo(sx + 6 + gmRng() * 28, sy + (gmRng() - 0.5) * 4);
    gmCtx.stroke();
  }
  gmCtx.fillStyle = "rgba(168,176,174,0.18)";
  gmCtx.fillRect(0, 4, 256, 2);
  gmCtx.fillRect(0, 124, 256, 2);
  for (let x = 28; x < 236; x += 44) {
    gmCtx.fillStyle = "#0b0d0e";
    gmCtx.fillRect(x, 44, 16, 16);
    gmCtx.fillStyle = "#5a6266";
    gmCtx.fillRect(x + 2, 44, 10, 3);
  }
  gmCtx.fillStyle = "rgba(186,184,176,0.22)";
  gmCtx.font = "bold 14px monospace";
  gmCtx.fillText("RIG-01 // 980LM", 20, 182);
  addGrimeNoise(gmCtx, 256, 256, 28, 367);
  const gunMetal = makeTex(gmC, 1, 1);

  // 14. Crisp curved 3-arc sound-wave icon (`)))`) with dark outline halo
  const yapC = makeCanvas(128, 128);
  const yCtx = yapC.getContext("2d");
  yCtx.clearRect(0, 0, 128, 128);
  yCtx.lineCap = "round";
  [
    { r: 24, lw: 14.0, a: 0.65 },
    { r: 47, lw: 12.0, a: 0.55 },
    { r: 70, lw: 10.0, a: 0.42 },
  ].forEach(({ r, lw, a }) => {
    yCtx.strokeStyle = `rgba(12, 10, 8, ${a})`;
    yCtx.lineWidth = lw;
    yCtx.beginPath();
    yCtx.arc(16, 64, r, -0.74, 0.74);
    yCtx.stroke();
  });
  [
    { r: 24, lw: 9.0, a: 1.0 },
    { r: 47, lw: 7.5, a: 0.92 },
    { r: 70, lw: 6.0, a: 0.78 },
  ].forEach(({ r, lw, a }) => {
    yCtx.strokeStyle = `rgba(255, 224, 160, ${a})`;
    yCtx.lineWidth = lw;
    yCtx.beginPath();
    yCtx.arc(16, 64, r, -0.74, 0.74);
    yCtx.stroke();
  });
  const yapWave = makeTex(yapC, 1, 1, true);

  // 15. Rusted diamond chain-link fence (BÜNKER DJ cage & catwalks)
  const clC = makeCanvas(128, 128);
  const clCtx = clC.getContext("2d");
  clCtx.clearRect(0, 0, 128, 128);
  clCtx.strokeStyle = "rgba(154, 150, 138, 0.74)";
  clCtx.lineWidth = 3.2;
  for (let i = -128; i <= 256; i += 24) {
    clCtx.beginPath();
    clCtx.moveTo(i, 0);
    clCtx.lineTo(i + 128, 128);
    clCtx.stroke();
    clCtx.beginPath();
    clCtx.moveTo(i + 128, 0);
    clCtx.lineTo(i, 128);
    clCtx.stroke();
  }
  clCtx.strokeStyle = "rgba(18, 15, 12, 0.55)";
  clCtx.lineWidth = 1.4;
  for (let i = -128; i <= 256; i += 24) {
    clCtx.beginPath();
    clCtx.moveTo(i + 2, 0);
    clCtx.lineTo(i + 130, 128);
    clCtx.stroke();
  }
  const chainLink = makeTex(clC, 4, 2, false);

  // 16. Decaying Silent Hill 2 soot-stained painted brick wall (MUTATOR factory, 512x512)
  const brC = makeCanvas(512, 512);
  const brCtx = brC.getContext("2d");
  brCtx.fillStyle = "#111314";
  brCtx.fillRect(0, 0, 512, 512);
  const brRng = makeRng(401);
  const rowH = 32;
  const brickW = 84;
  for (let r = 0; r < 16; r++) {
    const off = (r % 2) * (brickW / 2);
    for (let c = -1; c < 8; c++) {
      const bx = c * brickW + off + 2;
      const by = r * rowH + 2;
      const tone = 24 + Math.floor(brRng() * 24);
      const warm = Math.floor(brRng() * 14);
      brCtx.fillStyle = `rgb(${tone + warm}, ${tone + Math.floor(warm * 0.42)}, ${tone - 2})`;
      brCtx.fillRect(bx, by, brickW - 4, rowH - 4);
      brCtx.fillStyle = "rgba(180, 165, 148, 0.04)";
      brCtx.fillRect(bx, by, brickW - 4, 3);
    }
  }
  addDecayBlotches(brCtx, 512, 512, 64, 409, { minR: 20, maxR: 84 });
  addDripStreaks(brCtx, 512, 512, 52, 419);
  addCracks(brCtx, 512, 512, 16, 421);
  addGrimeNoise(brCtx, 512, 512, 34, 431);
  const rawBrick = makeTex(brC, 4, 2);

  // 17. Monumental weathered vertical ribbed power-plant concrete (FRIEDKREUZ turbine hall, 512x512)
  const tcC = makeCanvas(512, 512);
  const tcCtx = tcC.getContext("2d");
  const tcGrad = tcCtx.createLinearGradient(0, 0, 0, 512);
  tcGrad.addColorStop(0, "#171c20");
  tcGrad.addColorStop(0.5, "#272d32");
  tcGrad.addColorStop(1, "#0f1215");
  tcCtx.fillStyle = tcGrad;
  tcCtx.fillRect(0, 0, 512, 512);
  addDecayBlotches(tcCtx, 512, 512, 72, 439, { minR: 24, maxR: 88, darkCol: "7,9,11" });
  for (let x = 0; x < 512; x += 128) {
    tcCtx.fillStyle = "#0a0d10";
    tcCtx.fillRect(x, 0, 7, 512);
    tcCtx.fillStyle = "rgba(165, 178, 188, 0.11)";
    tcCtx.fillRect(x + 7, 0, 3, 512);
    for (let y = 64; y < 512; y += 128) {
      tcCtx.fillStyle = "#080a0c";
      tcCtx.beginPath();
      tcCtx.arc(x + 36, y, 4.5, 0, Math.PI * 2);
      tcCtx.arc(x + 96, y, 4.5, 0, Math.PI * 2);
      tcCtx.fill();
    }
  }
  tcCtx.fillStyle = "#0b0e11";
  tcCtx.fillRect(0, 252, 512, 7);
  addDripStreaks(tcCtx, 512, 512, 60, 443, [4, 258]);
  addCracks(tcCtx, 512, 512, 18, 449);
  addGrimeNoise(tcCtx, 512, 512, 34, 457);
  const turbineConcrete = makeTex(tcC, 5, 3);

  // 18. Raw concrete skull stencil (FRIEDKREUZ far monolith wall — HORIZONTALLY STRETCHED!)
  const scC = makeCanvas(512, 384);
  const scCtx = scC.getContext("2d");
  const drawConcreteStencilBg = () => {
    const g = scCtx.createLinearGradient(0, 0, 0, 384);
    g.addColorStop(0, "#171c20");
    g.addColorStop(0.5, "#21272c");
    g.addColorStop(1, "#0d1013");
    scCtx.fillStyle = g;
    scCtx.fillRect(0, 0, 512, 384);
    addDecayBlotches(scCtx, 512, 384, 34, 461, { minR: 18, maxR: 72 });
    scCtx.fillStyle = "#0a0d10";
    [0, 128, 256, 384].forEach((x) => scCtx.fillRect(x, 0, 4, 384));
    scCtx.fillRect(0, 190, 512, 4);
    addGrimeNoise(scCtx, 512, 384, 26, 463);
  };
  drawConcreteStencilBg();
  const skullConcrete = makeTex(scC, 1, 1, true);
  const img2 = new Image();
  img2.onload = () => {
    drawConcreteStencilBg();
    const drawW = 420;
    const drawH = 246;
    scCtx.globalAlpha = 0.76;
    scCtx.drawImage(img2, 256 - drawW / 2, 192 - drawH / 2, drawW, drawH);
    scCtx.globalAlpha = 1.0;
    addDripStreaks(scCtx, 512, 384, 24, 467, [16, 120, 194]);
    addCracks(scCtx, 512, 384, 10, 479);
    addGrimeNoise(scCtx, 512, 384, 26, 487);
    skullConcrete.needsUpdate = true;
  };
  img2.src = "./assets/util_skull_bone.png";

  return {
    concreteWall,
    concreteFloor,
    concreteFloorSpec,
    speakerFront,
    scaffoldGrate,
    hazardSteel,
    boothFront,
    deckTop,
    cockpitPanel,
    hudGlass,
    cdjScreen,
    skullBanner,
    exitSign,
    ghillieCamo,
    spillPuddle,
    contactAO,
    gunMetal,
    yapWave,
    chainLink,
    rawBrick,
    turbineConcrete,
    skullConcrete,
  };
}
