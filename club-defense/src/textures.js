import * as THREE from "../vendor/three.module.min.js";

/**
 * MGS2-era (PS2 Tanker / Big Shell) bilinear-filtered procedural textures.
 * Higher-resolution painted concrete formwork, wet-floor specular maps,
 * riveted steel grilles, brushed parkerized gunmetal, crisp CDJ/mixer plates,
 * and distressed industrial stencils.
 */

function mgs2Tex(canvas, repeatX = 1, repeatY = 1, clamp = false, isLinear = false) {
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

function addNoise(ctx, w, h, amt = 16, step = 2, bias = 0) {
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const n = Math.floor((Math.random() - 0.5) * amt) + bias;
      if (n === 0) continue;
      ctx.fillStyle = n > 0
        ? `rgba(215,228,236,${Math.min(0.24, n / 130)})`
        : `rgba(6,10,12,${Math.min(0.38, -n / 90)})`;
      ctx.fillRect(x, y, step, step);
    }
  }
}

export function createClubTextures() {
  // 1. MGS2 cold slate-teal brutalist concrete wall with formwork, streaks, bolts & rust
  const wallC = makeCanvas(256, 256);
  const wCtx = wallC.getContext("2d");
  const wGrad = wCtx.createLinearGradient(0, 0, 0, 256);
  wGrad.addColorStop(0, "#243035");
  wGrad.addColorStop(0.55, "#344348");
  wGrad.addColorStop(0.85, "#253034");
  wGrad.addColorStop(1, "#161d20"); // Damp floor AO
  wCtx.fillStyle = wGrad;
  wCtx.fillRect(0, 0, 256, 256);

  // Subtle concrete mottling blotches
  for (let i = 0; i < 48; i++) {
    const bx = Math.random() * 256;
    const by = Math.random() * 256;
    const r = 14 + Math.random() * 34;
    const mg = wCtx.createRadialGradient(bx, by, 2, bx, by, r);
    mg.addColorStop(0, Math.random() > 0.5 ? "rgba(180,200,206,0.06)" : "rgba(8,12,15,0.12)");
    mg.addColorStop(1, "rgba(0,0,0,0)");
    wCtx.fillStyle = mg;
    wCtx.fillRect(bx - r, by - r, r * 2, r * 2);
  }
  addNoise(wCtx, 256, 256, 22, 2);

  // Formwork expansion joints + beveled top-edge highlights
  [0, 128].forEach((pos) => {
    wCtx.fillStyle = "#101619";
    wCtx.fillRect(0, pos, 256, 3);
    wCtx.fillRect(pos, 0, 3, 256);
    wCtx.fillStyle = "rgba(190,210,218,0.12)";
    wCtx.fillRect(0, pos + 3, 256, 2);
    wCtx.fillRect(pos + 3, 0, 2, 256);
  });

  // Vertical rain/condensation grime streaks from panel seams
  for (let i = 0; i < 28; i++) {
    const sx = Math.floor(Math.random() * 250);
    const len = 32 + Math.random() * 96;
    const sy = (i % 2) * 128 + 3;
    const sg = wCtx.createLinearGradient(0, sy, 0, sy + len);
    sg.addColorStop(0, "rgba(8,12,15,0.34)");
    sg.addColorStop(1, "rgba(8,12,15,0)");
    wCtx.fillStyle = sg;
    wCtx.fillRect(sx, sy, 2 + Math.floor(Math.random() * 4), len);
  }
  // Tie-rod holes + rust runs
  for (let gy = 32; gy < 256; gy += 128) {
    for (let gx = 32; gx < 256; gx += 64) {
      const rg = wCtx.createLinearGradient(0, gy, 0, gy + 26);
      rg.addColorStop(0, "rgba(96,52,30,0.42)");
      rg.addColorStop(1, "rgba(96,52,30,0)");
      wCtx.fillStyle = rg;
      wCtx.fillRect(gx - 3, gy, 8, 26);
      wCtx.fillStyle = "#0b1012";
      wCtx.beginPath();
      wCtx.arc(gx + 1, gy + 1, 3.2, 0, Math.PI * 2);
      wCtx.fill();
      wCtx.strokeStyle = "rgba(160,180,190,0.18)";
      wCtx.lineWidth = 1;
      wCtx.stroke();
    }
  }
  const concreteWall = mgs2Tex(wallC, 4, 2);

  // 2. Damp scuffed concrete club floor + matching wet specular map (MGS2 Tanker sheen!)
  const floorC = makeCanvas(256, 256);
  const fCtx = floorC.getContext("2d");
  const floorSpecC = makeCanvas(256, 256);
  const fsCtx = floorSpecC.getContext("2d");
  fCtx.fillStyle = "#222b2f";
  fCtx.fillRect(0, 0, 256, 256);
  fsCtx.fillStyle = "#1c1c1c";
  fsCtx.fillRect(0, 0, 256, 256);

  // Slab joints & beveled edges
  fCtx.strokeStyle = "#101618";
  fCtx.lineWidth = 3;
  fCtx.strokeRect(1.5, 1.5, 253, 253);
  fCtx.strokeRect(128, 0, 0.1, 256);
  fCtx.strokeRect(0, 128, 256, 0.1);
  fCtx.strokeStyle = "rgba(165,188,196,0.09)";
  fCtx.lineWidth = 1.5;
  fCtx.strokeRect(4, 4, 248, 248);

  addNoise(fCtx, 256, 256, 22, 2);
  // Damp reflective puddle/wear sheen patches
  for (let i = 0; i < 18; i++) {
    const px = Math.random() * 256;
    const py = Math.random() * 256;
    const rx = 20 + Math.random() * 34;
    const ry = 10 + Math.random() * 22;
    const rot = Math.random() * Math.PI;
    fCtx.fillStyle = "rgba(105,130,142,0.11)";
    fCtx.beginPath();
    fCtx.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2);
    fCtx.fill();

    const sg = fsCtx.createRadialGradient(px, py, 2, px, py, Math.max(rx, ry));
    sg.addColorStop(0, "rgba(210,210,210,0.85)");
    sg.addColorStop(1, "rgba(40,40,40,0)");
    fsCtx.fillStyle = sg;
    fsCtx.beginPath();
    fsCtx.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2);
    fsCtx.fill();
  }
  // Scuff tracks
  fCtx.strokeStyle = "rgba(14,18,20,0.22)";
  fCtx.lineWidth = 1.5;
  for (let i = 0; i < 20; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    fCtx.beginPath();
    fCtx.moveTo(x, y);
    fCtx.lineTo(x + (Math.random() - 0.5) * 40, y + (Math.random() - 0.5) * 40);
    fCtx.stroke();
  }
  const concreteFloor = mgs2Tex(floorC, 9, 10);
  const concreteFloorSpec = mgs2Tex(floorSpecC, 9, 10, false, true);

  // 3. Industrial riveted horn subwoofer grille & ribbed acoustic cone
  const spkC = makeCanvas(128, 128);
  const sCtx = spkC.getContext("2d");
  sCtx.fillStyle = "#1b2124";
  sCtx.fillRect(0, 0, 128, 128);
  sCtx.strokeStyle = "#526068";
  sCtx.lineWidth = 4;
  sCtx.strokeRect(4, 4, 120, 120);
  [[10, 10], [118, 10], [10, 118], [118, 118]].forEach(([rx, ry]) => {
    sCtx.fillStyle = "#7e8a92";
    sCtx.beginPath();
    sCtx.arc(rx, ry, 3, 0, Math.PI * 2);
    sCtx.fill();
    sCtx.fillStyle = "#111517";
    sCtx.fillRect(rx - 1, ry - 1, 2, 2);
  });
  const cGrad = sCtx.createRadialGradient(64, 64, 4, 64, 64, 50);
  cGrad.addColorStop(0, "#0a0c0e");
  cGrad.addColorStop(0.24, "#31383e");
  cGrad.addColorStop(0.55, "#151a1d");
  cGrad.addColorStop(0.84, "#242b30");
  cGrad.addColorStop(1, "#090b0d");
  sCtx.fillStyle = cGrad;
  sCtx.beginPath();
  sCtx.arc(64, 64, 50, 0, Math.PI * 2);
  sCtx.fill();
  // Specular curved highlight inside dust cap
  sCtx.fillStyle = "rgba(195,212,224,0.18)";
  sCtx.beginPath();
  sCtx.ellipse(58, 56, 7, 4, -0.5, 0, Math.PI * 2);
  sCtx.fill();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    sCtx.fillStyle = "#6c767d";
    sCtx.beginPath();
    sCtx.arc(64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46, 2.2, 0, Math.PI * 2);
    sCtx.fill();
  }
  sCtx.fillStyle = "rgba(0,0,0,0.34)";
  for (let y = 0; y < 128; y += 4) sCtx.fillRect(0, y, 128, 1.5);
  for (let x = 0; x < 128; x += 6) sCtx.fillRect(x, 0, 1, 128);
  addNoise(sCtx, 128, 128, 16, 2);
  const speakerFront = mgs2Tex(spkC, 1, 1);

  // 4. Scaffold weathered steel catwalk diamond grate
  const grtC = makeCanvas(128, 128);
  const gCtx = grtC.getContext("2d");
  gCtx.fillStyle = "#242c30";
  gCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) {
    for (let x = 0; x < 128; x += 16) {
      const ox = ((y / 16) % 2) * 8;
      gCtx.fillStyle = "#56626a";
      gCtx.fillRect(x + ox, y, 8, 3);
      gCtx.fillStyle = "#101417";
      gCtx.fillRect(x + ox + 1, y + 6, 6, 6);
    }
  }
  gCtx.fillStyle = "rgba(96,52,32,0.22)";
  gCtx.fillRect(16, 36, 40, 26);
  addNoise(gCtx, 128, 128, 18, 2);
  const scaffoldGrate = mgs2Tex(grtC, 4, 2);

  // 5. Hazard steel beam / pillar collar texture with chipped edge wear
  const hazC = makeCanvas(128, 64);
  const hzCtx = hazC.getContext("2d");
  hzCtx.fillStyle = "#22292d";
  hzCtx.fillRect(0, 0, 128, 64);
  hzCtx.fillStyle = "#be7b26";
  for (let x = -64; x < 192; x += 32) {
    hzCtx.beginPath();
    hzCtx.moveTo(x, 64);
    hzCtx.lineTo(x + 16, 64);
    hzCtx.lineTo(x + 40, 0);
    hzCtx.lineTo(x + 24, 0);
    hzCtx.closePath();
    hzCtx.fill();
  }
  hzCtx.fillStyle = "rgba(18,22,24,0.34)";
  hzCtx.fillRect(0, 0, 128, 24);
  hzCtx.fillStyle = "rgba(210,220,228,0.16)";
  hzCtx.fillRect(0, 2, 128, 2);
  addNoise(hzCtx, 128, 64, 28, 2);
  const hazardSteel = mgs2Tex(hazC, 2, 1);

  // 6. DJ Booth armored military bulkhead fascia (Cold-War avionics / brutalist ordnance hardware)
  const boothC = makeCanvas(512, 128);
  const bCtx = boothC.getContext("2d");
  const bGrad = bCtx.createLinearGradient(0, 0, 0, 128);
  bGrad.addColorStop(0, "#2d383d");
  bGrad.addColorStop(0.45, "#212a2f");
  bGrad.addColorStop(1, "#101518");
  bCtx.fillStyle = bGrad;
  bCtx.fillRect(0, 0, 512, 128);
  addNoise(bCtx, 512, 128, 22, 2);
  // Armored plate seams & chamfer highlights
  [128, 256, 384].forEach((px) => {
    bCtx.fillStyle = "#0d1215";
    bCtx.fillRect(px, 0, 3, 128);
    bCtx.fillStyle = "rgba(180,204,214,0.14)";
    bCtx.fillRect(px + 3, 0, 1.5, 128);
  });
  // Hex armor bolts across all 4 plates
  for (let bx = 14; bx < 512; bx += 128) {
    for (const by of [14, 62, 108]) {
      bCtx.fillStyle = "#76828b";
      bCtx.fillRect(bx, by, 4, 4);
      bCtx.fillRect(bx + 98, by, 4, 4);
      bCtx.fillStyle = "#0b0e10";
      bCtx.fillRect(bx + 1, by + 1, 2, 2);
      bCtx.fillRect(bx + 99, by + 1, 2, 2);
    }
  }
  // Olive-drab military data plate left & right flanks
  bCtx.fillStyle = "#2b3324";
  bCtx.fillRect(26, 22, 86, 32);
  bCtx.strokeStyle = "#5c6852";
  bCtx.lineWidth = 1.2;
  bCtx.strokeRect(26, 22, 86, 32);
  bCtx.fillStyle = "#c8c2aa";
  bCtx.font = "bold 9px monospace";
  bCtx.fillText("ÜTIL // MK-IV", 32, 35);
  bCtx.fillText("ORDNANCE AUDIO", 32, 47);

  bCtx.fillStyle = "#2b3324";
  bCtx.fillRect(400, 22, 86, 32);
  bCtx.strokeRect(400, 22, 86, 32);
  bCtx.fillStyle = "#ff8c2a";
  bCtx.fillText("CAUTION: SPL", 406, 35);
  bCtx.fillStyle = "#c8c2aa";
  bCtx.fillText("STAND CLEAR", 406, 47);

  // Signal-orange top trim + hazard chevron foot-plate
  bCtx.fillStyle = "#e2451c";
  bCtx.fillRect(0, 0, 512, 5);
  bCtx.fillStyle = "#202528";
  bCtx.fillRect(0, 114, 512, 14);
  bCtx.fillStyle = "#b87922";
  for (let hx = -16; hx < 528; hx += 28) {
    bCtx.beginPath();
    bCtx.moveTo(hx, 128);
    bCtx.lineTo(hx + 12, 128);
    bCtx.lineTo(hx + 22, 114);
    bCtx.lineTo(hx + 10, 114);
    bCtx.closePath();
    bCtx.fill();
  }
  // Recessed center heat-sink intake grille
  bCtx.fillStyle = "#12171b";
  bCtx.fillRect(150, 28, 212, 68);
  bCtx.strokeStyle = "#4c5a62";
  bCtx.strokeRect(150, 28, 212, 68);
  bCtx.fillStyle = "rgba(150,170,180,0.22)";
  for (let ly = 36; ly <= 88; ly += 7) bCtx.fillRect(160, ly, 192, 2.2);
  const boothFront = mgs2Tex(boothC, 1, 1, true);

  // 7. Military-Avionics CDJ / 4ch Mixer Flight-Deck Top Plate
  const deckC = makeCanvas(512, 128);
  const dCtx = deckC.getContext("2d");
  dCtx.fillStyle = "#171d22";
  dCtx.fillRect(0, 0, 512, 128);
  addNoise(dCtx, 512, 128, 16, 2);
  // Subtle brushed aluminum panel borders & white cockpit legend ticks
  dCtx.strokeStyle = "rgba(195,212,224,0.16)";
  dCtx.lineWidth = 1;
  dCtx.strokeRect(6, 6, 500, 116);
  // Left & right CDJ bays
  [18, 366].forEach((ox) => {
    dCtx.fillStyle = "#0e1216";
    dCtx.fillRect(ox, 10, 128, 108);
    dCtx.strokeStyle = "#52626c";
    dCtx.lineWidth = 2;
    dCtx.strokeRect(ox, 10, 128, 108);
  });
  [82, 430].forEach((cx) => {
    dCtx.strokeStyle = "#d8e0e6";
    dCtx.lineWidth = 5;
    dCtx.beginPath();
    dCtx.arc(cx, 74, 33, 0, Math.PI * 2);
    dCtx.stroke();
    dCtx.fillStyle = "#262f36";
    dCtx.beginPath();
    dCtx.arc(cx, 74, 24, 0, Math.PI * 2);
    dCtx.fill();
    dCtx.strokeStyle = "#ff4a20";
    dCtx.lineWidth = 2;
    dCtx.beginPath();
    dCtx.arc(cx, 74, 15, 0, Math.PI * 1.4);
    dCtx.stroke();
    // Glowing amber/green waveform strip
    dCtx.fillStyle = "#060b0d";
    dCtx.fillRect(cx - 44, 14, 88, 22);
    dCtx.strokeStyle = "#3a504a";
    dCtx.lineWidth = 1;
    dCtx.strokeRect(cx - 44, 14, 88, 22);
    dCtx.fillStyle = "#ff4a20";
    for (let wx = 0; wx < 80; wx += 3) {
      const h = 4 + Math.floor(Math.random() * 15);
      dCtx.fillRect(cx - 40 + wx, 25 - h / 2, 2, h);
    }
    // Tactile cue/play pads
    dCtx.fillStyle = "#2ee884";
    dCtx.fillRect(cx - 46, 98, 14, 10);
    dCtx.fillStyle = "#ff8c24";
    dCtx.fillRect(cx - 28, 98, 14, 10);
  });
  // Center armored mixer bay with calibrated avionics scale ticks
  dCtx.fillStyle = "#1f272d";
  dCtx.fillRect(166, 10, 180, 108);
  dCtx.strokeStyle = "#5c6c76";
  dCtx.lineWidth = 2;
  dCtx.strokeRect(166, 10, 180, 108);
  for (let ch = 0; ch < 4; ch++) {
    const cx = 190 + ch * 42;
    for (let k = 0; k < 3; k++) {
      dCtx.fillStyle = "#0b0f12";
      dCtx.beginPath();
      dCtx.arc(cx, 26 + k * 17, 6.5, 0, Math.PI * 2);
      dCtx.fill();
      dCtx.strokeStyle = "#889aa4";
      dCtx.lineWidth = 1.2;
      dCtx.beginPath();
      dCtx.arc(cx, 26 + k * 17, 8.2, 0.75 * Math.PI, 2.25 * Math.PI);
      dCtx.stroke();
    }
    // Calibrated fader scale ticks
    dCtx.fillStyle = "rgba(216,226,232,0.55)";
    for (let ty = 74; ty <= 102; ty += 4) {
      dCtx.fillRect(cx - 10, ty, 4, 1);
      dCtx.fillRect(cx + 6, ty, 4, 1);
    }
    dCtx.fillStyle = ch === 1 || ch === 2 ? "#ff4019" : "#3ce28c";
    dCtx.fillRect(cx - 2, 74, 4, 30);
    dCtx.fillStyle = "#ece6dc";
    dCtx.fillRect(cx - 8, 82 + (ch % 2) * 10, 16, 6);
  }
  const deckTop = mgs2Tex(deckC, 1, 1, true);

  // 7b. Fighter-Jet Avionics Side-Console Instrument Panel (radar/scope + analog dials + annunciators)
  const cpC = makeCanvas(256, 128);
  const cpCtx = cpC.getContext("2d");
  cpCtx.fillStyle = "#151a1e";
  cpCtx.fillRect(0, 0, 256, 128);
  addNoise(cpCtx, 256, 128, 14, 2);
  cpCtx.strokeStyle = "#4a565e";
  cpCtx.lineWidth = 2;
  cpCtx.strokeRect(4, 4, 248, 120);
  // Left: green phosphor circular scope / radar vector display
  cpCtx.fillStyle = "#06140e";
  cpCtx.fillRect(12, 12, 86, 86);
  cpCtx.strokeStyle = "#22583c";
  cpCtx.lineWidth = 1.5;
  cpCtx.strokeRect(12, 12, 86, 86);
  cpCtx.strokeStyle = "rgba(56,240,140,0.45)";
  [14, 28, 38].forEach((r) => {
    cpCtx.beginPath();
    cpCtx.arc(55, 55, r, 0, Math.PI * 2);
    cpCtx.stroke();
  });
  cpCtx.beginPath();
  cpCtx.moveTo(15, 55); cpCtx.lineTo(95, 55);
  cpCtx.moveTo(55, 15); cpCtx.lineTo(55, 95);
  cpCtx.stroke();
  // Live-looking phosphor audio wave trace inside scope
  cpCtx.strokeStyle = "#5cffaa";
  cpCtx.lineWidth = 2;
  cpCtx.beginPath();
  for (let x = 16; x <= 94; x += 3) {
    const sy = 55 + Math.sin(x * 0.24) * 14 + Math.cos(x * 0.62) * 7;
    if (x === 16) cpCtx.moveTo(x, sy);
    else cpCtx.lineTo(x, sy);
  }
  cpCtx.stroke();
  cpCtx.fillStyle = "#5cffaa";
  cpCtx.font = "bold 8px monospace";
  cpCtx.fillText("SUB-OSC // LOCK", 15, 112);

  // Middle: twin circular military analog VU/pressure dials
  [[132, 40, "SPL"], [132, 92, "OIL"]].forEach(([gx, gy, lbl], idx) => {
    cpCtx.fillStyle = "#0c1013";
    cpCtx.beginPath();
    cpCtx.arc(gx, gy, 21, 0, Math.PI * 2);
    cpCtx.fill();
    cpCtx.strokeStyle = "#7a868e";
    cpCtx.lineWidth = 2;
    cpCtx.stroke();
    // Tick marks
    for (let a = -2.2; a <= 0.8; a += 0.35) {
      cpCtx.strokeStyle = a > 0.1 ? "#ff3e1a" : "#dce6ec";
      cpCtx.lineWidth = 1.2;
      cpCtx.beginPath();
      cpCtx.moveTo(gx + Math.cos(a) * 13, gy + Math.sin(a) * 13);
      cpCtx.lineTo(gx + Math.cos(a) * 18, gy + Math.sin(a) * 18);
      cpCtx.stroke();
    }
    // Orange needle
    const na = idx === 0 ? -0.35 : -0.95;
    cpCtx.strokeStyle = "#ff5522";
    cpCtx.lineWidth = 2;
    cpCtx.beginPath();
    cpCtx.moveTo(gx, gy);
    cpCtx.lineTo(gx + Math.cos(na) * 15, gy + Math.sin(na) * 15);
    cpCtx.stroke();
    cpCtx.fillStyle = "#c8d0d6";
    cpCtx.font = "bold 7px monospace";
    cpCtx.fillText(lbl, gx - 8, gy + 14);
  });

  // Right: Master Caution / Armament backlit annunciator matrix
  const tiles = [
    ["ARM", "#ff3e18"], ["SYN", "#38ee8c"],
    ["SUB", "#ffaa22"], ["HPF", "#38ee8c"],
    ["THR", "#ff621c"], ["LIM", "#ffaa22"],
    ["AUX", "#52a8ff"], ["RDY", "#38ee8c"],
  ];
  tiles.forEach(([txt, col], i) => {
    const c = i % 2;
    const r = Math.floor(i / 2);
    const tx = 166 + c * 40;
    const ty = 14 + r * 26;
    cpCtx.fillStyle = "#0c1012";
    cpCtx.fillRect(tx, ty, 35, 20);
    cpCtx.strokeStyle = col;
    cpCtx.lineWidth = 1.4;
    cpCtx.strokeRect(tx + 1, ty + 1, 33, 18);
    cpCtx.fillStyle = col;
    cpCtx.font = "bold 9px monospace";
    cpCtx.fillText(txt, tx + 7, ty + 13);
  });
  const cockpitPanel = mgs2Tex(cpC, 1, 1, true);

  // 7c. Translucent Green-Phosphor Fighter-Jet HUD Combiner Glass Texture
  const hudC = makeCanvas(256, 128);
  const hCtx2 = hudC.getContext("2d");
  hCtx2.clearRect(0, 0, 256, 128);
  hCtx2.fillStyle = "rgba(22, 84, 58, 0.24)";
  hCtx2.fillRect(0, 0, 256, 128);
  hCtx2.strokeStyle = "rgba(90, 255, 168, 0.88)";
  hCtx2.lineWidth = 2;
  // Pitch ladder & outer brackets
  hCtx2.beginPath();
  hCtx2.moveTo(26, 20); hCtx2.lineTo(14, 20); hCtx2.lineTo(14, 108); hCtx2.lineTo(26, 108);
  hCtx2.moveTo(230, 20); hCtx2.lineTo(242, 20); hCtx2.lineTo(242, 108); hCtx2.lineTo(230, 108);
  // Center horizon bar + velocity vector circle
  hCtx2.moveTo(64, 64); hCtx2.lineTo(106, 64);
  hCtx2.moveTo(150, 64); hCtx2.lineTo(192, 64);
  hCtx2.stroke();
  hCtx2.beginPath();
  hCtx2.arc(128, 64, 11, 0, Math.PI * 2);
  hCtx2.stroke();
  // Pitch ticks
  [36, 92].forEach((py) => {
    hCtx2.beginPath();
    hCtx2.moveTo(92, py); hCtx2.lineTo(114, py);
    hCtx2.moveTo(142, py); hCtx2.lineTo(164, py);
    hCtx2.stroke();
  });
  hCtx2.fillStyle = "rgba(110, 255, 178, 0.92)";
  hCtx2.font = "bold 12px monospace";
  hCtx2.fillText("LOCK // SYNC", 24, 34);
  hCtx2.fillText("THR // AB", 168, 34);
  hCtx2.fillText("ÜTIL-01", 98, 112);
  const hudGlass = mgs2Tex(hudC, 1, 1, true);

  // 7d. Tactical CDJ Waveform LCD Display Texture (crisp avionics audio telemetry!)
  const cdjC = makeCanvas(256, 64);
  const cdCtx = cdjC.getContext("2d");
  cdCtx.fillStyle = "#081012";
  cdCtx.fillRect(0, 0, 256, 64);
  cdCtx.strokeStyle = "rgba(180,220,210,0.22)";
  cdCtx.lineWidth = 1;
  cdCtx.strokeRect(2, 2, 252, 60);
  // Subtle beat-grid vertical dividers
  for (let gx = 16; gx < 256; gx += 32) {
    cdCtx.fillStyle = "rgba(140,185,175,0.16)";
    cdCtx.fillRect(gx, 16, 1, 34);
  }
  // Scrolling waveform bars
  for (let wx = 8; wx < 248; wx += 4) {
    const amp = 4 + Math.abs(Math.sin(wx * 0.085) * 14 + Math.cos(wx * 0.23) * 8);
    cdCtx.fillStyle = wx > 116 && wx < 138 ? "#ffffff" : "#ff6628";
    cdCtx.fillRect(wx, 34 - amp * 0.5, 2.5, amp);
  }
  // Playhead cursor line
  cdCtx.fillStyle = "#ffffff";
  cdCtx.fillRect(126, 14, 2, 40);
  // Top telemetry header
  cdCtx.fillStyle = "#6cffb4";
  cdCtx.font = "bold 10px monospace";
  cdCtx.fillText("DECK // SYNC", 8, 12);
  cdCtx.fillStyle = "#ff9638";
  cdCtx.fillText("120.0 BPM", 184, 12);
  cdCtx.fillStyle = "rgba(180,220,210,0.55)";
  cdCtx.fillRect(8, 54, 240, 4);
  cdCtx.fillStyle = "#ff4e1c";
  cdCtx.fillRect(8, 54, 118, 4);
  const cdjScreen = mgs2Tex(cdjC, 1, 1, true);

  // 8. Weathered industrial canvas skull monolith banner
  const banC = makeCanvas(512, 384);
  const bnCtx = banC.getContext("2d");
  const drawBannerFallback = () => {
    bnCtx.fillStyle = "#161d22";
    bnCtx.fillRect(0, 0, 512, 384);
    for (let x = 0; x < 512; x += 48) {
      const f = bnCtx.createLinearGradient(x, 0, x + 48, 0);
      f.addColorStop(0, "rgba(0,0,0,0.22)");
      f.addColorStop(0.5, "rgba(255,255,255,0.05)");
      f.addColorStop(1, "rgba(0,0,0,0.22)");
      bnCtx.fillStyle = f;
      bnCtx.fillRect(x, 0, 48, 384);
    }
    bnCtx.strokeStyle = "#46525a";
    bnCtx.lineWidth = 8;
    bnCtx.strokeRect(8, 8, 496, 368);
    [[24, 24], [488, 24], [24, 360], [488, 360]].forEach(([gx, gy]) => {
      bnCtx.fillStyle = "#6b7780";
      bnCtx.beginPath();
      bnCtx.arc(gx, gy, 8, 0, Math.PI * 2);
      bnCtx.fill();
      bnCtx.fillStyle = "#0e1215";
      bnCtx.beginPath();
      bnCtx.arc(gx, gy, 4, 0, Math.PI * 2);
      bnCtx.fill();
    });
    addNoise(bnCtx, 512, 384, 18, 2);
  };
  drawBannerFallback();
  const skullBanner = mgs2Tex(banC, 1, 1, true);

  const img = new Image();
  img.onload = () => {
    drawBannerFallback();
    // Centered iconic skull monolith mark only (NO wordmark text)
    const drawSize = 278;
    bnCtx.globalAlpha = 0.94;
    bnCtx.drawImage(img, 256 - drawSize / 2, 192 - drawSize / 2, drawSize, drawSize);
    bnCtx.globalAlpha = 1.0;
    addNoise(bnCtx, 512, 384, 12, 2);
    skullBanner.needsUpdate = true;
  };
  img.src = "./assets/util_skull_bone.png";

  // 9. EXIT illuminated bulkhead sign
  const exitC = makeCanvas(128, 64);
  const eCtx = exitC.getContext("2d");
  eCtx.fillStyle = "#1c0a08";
  eCtx.fillRect(0, 0, 128, 64);
  eCtx.strokeStyle = "#e03e1c";
  eCtx.lineWidth = 4;
  eCtx.strokeRect(4, 4, 120, 56);
  eCtx.fillStyle = "#ff522a";
  eCtx.font = "bold 40px Impact, Arial, sans-serif";
  eCtx.textAlign = "center";
  eCtx.textBaseline = "middle";
  eCtx.fillText("EXIT", 64, 34);
  addNoise(eCtx, 128, 64, 14, 2);
  const exitSign = mgs2Tex(exitC, 1, 1, true);

  // 10. Ghillie jute camo texture
  const ghC = makeCanvas(128, 128);
  const ghCtx = ghC.getContext("2d");
  const palette = ["#242f1c", "#3a452b", "#182014", "#4f4c32", "#121710", "#303a24"];
  for (let i = 0; i < 420; i++) {
    ghCtx.fillStyle = palette[Math.floor(Math.random() * palette.length)];
    ghCtx.fillRect(Math.random() * 128, Math.random() * 128, 3 + Math.random() * 14, 2 + Math.random() * 7);
  }
  addNoise(ghCtx, 128, 128, 20, 2);
  const ghillieCamo = mgs2Tex(ghC, 2, 2);

  // 11. Drink spill puddle decal (glossy meniscus highlight!)
  const pudC = makeCanvas(128, 128);
  const pCtx = pudC.getContext("2d");
  pCtx.clearRect(0, 0, 128, 128);
  pCtx.fillStyle = "rgba(212, 164, 48, 0.72)";
  pCtx.beginPath();
  pCtx.ellipse(64, 68, 48, 36, 0.25, 0, Math.PI * 2);
  pCtx.fill();
  pCtx.beginPath();
  pCtx.ellipse(36, 44, 18, 14, -0.3, 0, Math.PI * 2);
  pCtx.fill();
  pCtx.beginPath();
  pCtx.ellipse(98, 50, 14, 10, 0.5, 0, Math.PI * 2);
  pCtx.fill();
  pCtx.fillStyle = "rgba(255, 240, 194, 0.52)";
  pCtx.beginPath();
  pCtx.ellipse(54, 58, 16, 8, 0.2, 0, Math.PI * 2);
  pCtx.fill();
  const spillPuddle = mgs2Tex(pudC, 1, 1, true);

  // 12. Soft radial contact AO blob
  const aoC = makeCanvas(64, 64);
  const aoCtx = aoC.getContext("2d");
  const aoGrad = aoCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
  aoGrad.addColorStop(0, "rgba(0,0,0,0.78)");
  aoGrad.addColorStop(0.55, "rgba(0,0,0,0.38)");
  aoGrad.addColorStop(1, "rgba(0,0,0,0)");
  aoCtx.fillStyle = aoGrad;
  aoCtx.fillRect(0, 0, 64, 64);
  const contactAO = mgs2Tex(aoC, 1, 1, true);

  // 13. Brushed parkerized MGS2 sniper gunmetal
  const gmC = makeCanvas(128, 128);
  const gmCtx = gmC.getContext("2d");
  const gmGrad = gmCtx.createLinearGradient(0, 0, 0, 128);
  gmGrad.addColorStop(0, "#647078");
  gmGrad.addColorStop(0.35, "#3f4950");
  gmGrad.addColorStop(0.7, "#2a3136");
  gmGrad.addColorStop(1, "#1c2226");
  gmCtx.fillStyle = gmGrad;
  gmCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    gmCtx.fillStyle = y % 4 === 0 ? "rgba(218,234,244,0.09)" : "rgba(0,0,0,0.16)";
    gmCtx.fillRect(0, y, 128, 1);
  }
  gmCtx.fillStyle = "rgba(210,224,234,0.30)";
  gmCtx.fillRect(0, 2, 128, 2);
  gmCtx.fillRect(0, 62, 128, 2);
  for (let x = 14; x < 118; x += 22) {
    gmCtx.fillStyle = "#121619";
    gmCtx.fillRect(x, 22, 8, 8);
    gmCtx.fillStyle = "#88969f";
    gmCtx.fillRect(x + 1, 22, 5, 2);
  }
  gmCtx.fillStyle = "rgba(220,226,230,0.28)";
  gmCtx.font = "bold 9px monospace";
  gmCtx.fillText("RIG-01 // 980LM", 12, 92);
  addNoise(gmCtx, 128, 128, 16, 2);
  const gunMetal = mgs2Tex(gmC, 1, 1);

  // 14. Crisp curved 3-arc sound-wave icon (`)))`) with dark outline halo for dark/bright club contrast
  const yapC = makeCanvas(128, 128);
  const yCtx = yapC.getContext("2d");
  yCtx.clearRect(0, 0, 128, 128);
  yCtx.lineCap = "round";
  // Dark outer halo stroke keeps arcs readable against white shirts or bright spotlights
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
  const yapWave = mgs2Tex(yapC, 1, 1, true);

  // 15. Transparent diamond chain-link fence (BÜNKER DJ cage & catwalks)
  const clC = makeCanvas(128, 128);
  const clCtx = clC.getContext("2d");
  clCtx.clearRect(0, 0, 128, 128);
  clCtx.strokeStyle = "rgba(182, 188, 176, 0.72)";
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
  clCtx.strokeStyle = "rgba(24, 22, 18, 0.45)";
  clCtx.lineWidth = 1.2;
  for (let i = -128; i <= 256; i += 24) {
    clCtx.beginPath();
    clCtx.moveTo(i + 2, 0);
    clCtx.lineTo(i + 130, 128);
    clCtx.stroke();
  }
  const chainLink = mgs2Tex(clC, 4, 2, false);

  // 16. Dark post-industrial painted brick wall (MUTATOR factory)
  const brC = makeCanvas(256, 256);
  const brCtx = brC.getContext("2d");
  brCtx.fillStyle = "#16181c";
  brCtx.fillRect(0, 0, 256, 256);
  const rowH = 16;
  const brickW = 42;
  for (let r = 0; r < 16; r++) {
    const off = (r % 2) * (brickW / 2);
    for (let c = -1; c < 8; c++) {
      const bx = c * brickW + off + 1;
      const by = r * rowH + 1;
      const tone = 34 + Math.floor(Math.random() * 24);
      const warm = Math.floor(Math.random() * 14);
      brCtx.fillStyle = `rgb(${tone + warm}, ${tone + Math.floor(warm * 0.45)}, ${tone})`;
      brCtx.fillRect(bx, by, brickW - 2, rowH - 2);
      brCtx.fillStyle = "rgba(210, 195, 175, 0.05)";
      brCtx.fillRect(bx, by, brickW - 2, 2);
    }
  }
  // Peeling grime & damp water streaks
  for (let i = 0; i < 20; i++) {
    const sx = Math.random() * 256;
    const sh = 40 + Math.random() * 120;
    const sg = brCtx.createLinearGradient(0, 0, 0, sh);
    sg.addColorStop(0, "rgba(10, 12, 16, 0.36)");
    sg.addColorStop(1, "rgba(10, 12, 16, 0)");
    brCtx.fillStyle = sg;
    brCtx.fillRect(sx, 0, 6 + Math.random() * 14, sh);
  }
  addNoise(brCtx, 256, 256, 18, 2);
  const rawBrick = mgs2Tex(brC, 4, 2);

  // 17. Monumental vertical ribbed power-plant concrete (FRIEDKREUZ turbine hall)
  const tcC = makeCanvas(256, 256);
  const tcCtx = tcC.getContext("2d");
  const tcGrad = tcCtx.createLinearGradient(0, 0, 0, 256);
  tcGrad.addColorStop(0, "#1c242b");
  tcGrad.addColorStop(0.5, "#2f3b44");
  tcGrad.addColorStop(1, "#141a1f");
  tcCtx.fillStyle = tcGrad;
  tcCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 64) {
    tcCtx.fillStyle = "#0e1317";
    tcCtx.fillRect(x, 0, 4, 256);
    tcCtx.fillStyle = "rgba(190, 214, 232, 0.14)";
    tcCtx.fillRect(x + 4, 0, 2, 256);
    for (let y = 32; y < 256; y += 64) {
      tcCtx.fillStyle = "#0b0f13";
      tcCtx.beginPath();
      tcCtx.arc(x + 18, y, 2.5, 0, Math.PI * 2);
      tcCtx.arc(x + 48, y, 2.5, 0, Math.PI * 2);
      tcCtx.fill();
    }
  }
  tcCtx.fillStyle = "#101519";
  tcCtx.fillRect(0, 126, 256, 4);
  for (let i = 0; i < 26; i++) {
    const sx = Math.floor(Math.random() * 252);
    const sg = tcCtx.createLinearGradient(0, 0, 0, 130 + Math.random() * 110);
    sg.addColorStop(0, "rgba(6, 9, 12, 0.36)");
    sg.addColorStop(1, "rgba(6, 9, 12, 0)");
    tcCtx.fillStyle = sg;
    tcCtx.fillRect(sx, 0, 2 + Math.floor(Math.random() * 5), 240);
  }
  addNoise(tcCtx, 256, 256, 18, 2);
  const turbineConcrete = mgs2Tex(tcC, 5, 3);

  // 18. Raw concrete skull stencil (FRIEDKREUZ far monolith wall — skull mark only, no wordmark)
  const scC = makeCanvas(512, 384);
  const scCtx = scC.getContext("2d");
  const drawConcreteStencilBg = () => {
    const g = scCtx.createLinearGradient(0, 0, 0, 384);
    g.addColorStop(0, "#1c242b");
    g.addColorStop(0.5, "#263038");
    g.addColorStop(1, "#12171c");
    scCtx.fillStyle = g;
    scCtx.fillRect(0, 0, 512, 384);
    scCtx.fillStyle = "#0e1317";
    [0, 128, 256, 384].forEach((x) => scCtx.fillRect(x, 0, 4, 384));
    scCtx.fillRect(0, 190, 512, 4);
    addNoise(scCtx, 512, 384, 16, 2);
  };
  drawConcreteStencilBg();
  const skullConcrete = mgs2Tex(scC, 1, 1, true);
  const img2 = new Image();
  img2.onload = () => {
    drawConcreteStencilBg();
    const s = 290;
    scCtx.globalAlpha = 0.78;
    scCtx.drawImage(img2, 256 - s / 2, 192 - s / 2, s, s);
    scCtx.globalAlpha = 1.0;
    // Slight distressed concrete bleed streaks across stencil
    for (let i = 0; i < 18; i++) {
      scCtx.fillStyle = `rgba(18, 24, 30, ${0.18 + Math.random() * 0.25})`;
      scCtx.fillRect(Math.random() * 512, Math.random() * 384, 2 + Math.random() * 4, 18 + Math.random() * 70);
    }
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
