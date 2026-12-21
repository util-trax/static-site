import * as THREE from "../vendor/three.module.min.js";

/**
 * Brutalist MGS1/MGS2-inspired underground warehouse club environment:
 * Open lattice cross-braced metal trusses, riveted concrete columns with hazard
 * collars & cable conduits, angled CDJ-1000/mixer booth, horn subwoofer stacks,
 * recessed EXIT bulkheads, grounded contact AO, and heavy volumetric light cones.
 */

export const CLUB_BOUNDS = {
  floorMinX: -10.4,
  floorMaxX: 10.4,
  floorMinZ: -2.8,
  floorMaxZ: 15.0,
  barrierZ: -3.45,
  boothFrontZ: -5.05,
  djPos: new THREE.Vector3(0, 1.0, -6.35),
  scaffoldY: 4.6,
  eyeY: 5.42,
  eyeZ: -9.85,
  scaffoldMinX: -2.8,
  scaffoldMaxX: 2.8,
  exits: [
    new THREE.Vector3(-12.2, 0, 10.0),
    new THREE.Vector3(12.2, 0, 10.0),
  ],
  pillars: [
    { x: -7.8, z: 3.5, r: 0.72 },
    { x: 7.8, z: 3.5, r: 0.72 },
    { x: -7.8, z: 11.2, r: 0.72 },
    { x: 7.8, z: 11.2, r: 0.72 },
  ],
};

function makeBeamCone(colorHex, length = 14, radius = 2.4, opacity = 0.08) {
  const geo = new THREE.ConeGeometry(radius, length, 24, 1, true);
  geo.translate(0, -length / 2, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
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
        vec3 n = normalize(vNormalV);
        vec3 v = normalize(vViewPos);
        // Soft cylindrical Fresnel edge fade eliminates hard triangle seams!
        float edge = pow(abs(dot(n, v)), 2.2);
        // Fade from nozzle (vUv.y=1) down into floor haze (vUv.y=0)
        float vert = smoothstep(0.0, 0.72, vUv.y) * smoothstep(1.0, 0.90, vUv.y);
        float alpha = edge * vert * uOpacity * 2.1;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  return new THREE.Mesh(geo, mat);
}

/** Open cross-braced industrial steel box truss (pure MGS2 Tanker feel) */
function makeLatticeTruss(length, size, mat, axis = "x") {
  const group = new THREE.Group();
  const railGeo = new THREE.BoxGeometry(axis === "x" ? length : 0.055, 0.055, axis === "x" ? 0.055 : length);
  const half = size / 2;
  [[-half, -half], [half, -half], [-half, half], [half, half]].forEach(([a, b]) => {
    const rail = new THREE.Mesh(railGeo, mat);
    if (axis === "x") rail.position.set(0, a, b);
    else rail.position.set(a, b, 0);
    group.add(rail);
  });
  const bays = Math.max(4, Math.floor(length / 1.4));
  const step = length / bays;
  const diagLen = Math.hypot(step, size);
  const diagGeo = new THREE.BoxGeometry(diagLen, 0.035, 0.035);
  for (let i = 0; i < bays; i++) {
    const pos = -length / 2 + step * (i + 0.5);
    const diag = new THREE.Mesh(diagGeo, mat);
    const angle = Math.atan2(size, step) * (i % 2 === 0 ? 1 : -1);
    if (axis === "x") {
      diag.position.set(pos, 0, half);
      diag.rotation.z = angle;
    } else {
      diag.position.set(half, 0, pos);
      diag.rotation.y = Math.PI / 2;
      diag.rotation.z = angle;
    }
    group.add(diag);
  }
  return group;
}

export function buildClub(scene, textures) {
  const root = new THREE.Group();
  scene.add(root);

  const wallMat = new THREE.MeshPhongMaterial({ map: textures.concreteWall, color: 0xc8d2d6, specular: 0x222c30, shininess: 14 });
  const darkConcreteMat = new THREE.MeshPhongMaterial({ map: textures.concreteWall, color: 0x626e74, specular: 0x1e282c, shininess: 12 });
  const floorMat = new THREE.MeshPhongMaterial({
    map: textures.concreteFloor,
    specularMap: textures.concreteFloorSpec,
    color: 0xc0ccd2,
    specular: 0x3b4d56,
    shininess: 24,
  });
  const steelMat = new THREE.MeshPhongMaterial({ map: textures.gunMetal, color: 0xa4b2ba, specular: 0x627078, shininess: 32 });
  const blackSteelMat = new THREE.MeshLambertMaterial({ color: 0x1d2328 });
  const hazardMat = new THREE.MeshLambertMaterial({ map: textures.hazardSteel, color: 0xd0ccc4 });
  const speakerMat = new THREE.MeshLambertMaterial({ map: textures.speakerFront, color: 0xc8d0d4 });
  const grateMat = new THREE.MeshPhongMaterial({ map: textures.scaffoldGrate, color: 0xc4ccd0, specular: 0x455058, shininess: 24 });
  const boothFrontMat = new THREE.MeshLambertMaterial({ map: textures.boothFront, color: 0xdcdad4 });
  const deckTopMat = new THREE.MeshPhongMaterial({
    map: textures.deckTop,
    specular: 0x667078,
    shininess: 36,
    emissive: 0x2e1610,
    emissiveIntensity: 0.52,
  });

  // 1. Floor & Ceiling
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(26, 31), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 2.5);
  root.add(floor);

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 31),
    new THREE.MeshLambertMaterial({ color: 0x14191c, side: THREE.DoubleSide })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, 10.6, 2.5);
  root.add(ceiling);

  // 2. Perimeter Concrete Walls + horizontal industrial pipe conduits
  const farWall = new THREE.Mesh(new THREE.BoxGeometry(26.4, 10.8, 0.5), wallMat);
  farWall.position.set(0, 5.4, 18.0);
  root.add(farWall);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(26.4, 10.8, 0.5), wallMat);
  backWall.position.set(0, 5.4, -13.0);
  root.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.5, 10.8, 31.4), wallMat);
  leftWall.position.set(-13.0, 5.4, 2.5);
  root.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.5, 10.8, 31.4), wallMat);
  rightWall.position.set(13.0, 5.4, 2.5);
  root.add(rightWall);

  // Ceiling concrete ribs & overhead ventilation ducts
  for (let z = -8; z <= 16; z += 6) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(26.0, 0.72, 0.72), darkConcreteMat);
    beam.position.set(0, 10.24, z);
    root.add(beam);
  }
  [-11.6, 11.6].forEach((px) => {
    const duct = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 30, 8), steelMat);
    duct.rotation.x = Math.PI / 2;
    duct.position.set(px, 8.9, 2.5);
    root.add(duct);
  });

  // 3. Structural concrete pillars with hazard steel collars, I-beam flanges & contact AO
  CLUB_BOUNDS.pillars.forEach(({ x, z }) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.06, 10.6, 1.06), wallMat);
    p.position.set(x, 5.3, z);
    root.add(p);
    // Hazard steel collar band
    const collar = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.85, 1.22), hazardMat);
    collar.position.set(x, 0.425, z);
    root.add(collar);
    // Steel corner angle irons
    [[-0.54, -0.54], [0.54, -0.54], [-0.54, 0.54], [0.54, 0.54]].forEach(([cx, cz]) => {
      const iron = new THREE.Mesh(new THREE.BoxGeometry(0.08, 10.6, 0.08), blackSteelMat);
      iron.position.set(x + cx, 5.3, z + cz);
      root.add(iron);
    });
    // Vertical conduit pipe running down side of pillar
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 10.6, 6), steelMat);
    pipe.position.set(x + (x < 0 ? 0.58 : -0.58), 5.3, z);
    root.add(pipe);
    // Ground contact AO
    const ao = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2.6),
      new THREE.MeshBasicMaterial({ map: textures.contactAO, transparent: true, opacity: 0.72, depthWrite: false })
    );
    ao.rotation.x = -Math.PI / 2;
    ao.position.set(x, 0.015, z);
    root.add(ao);
  });

  // 4. Far wall weathered ÜTIL Skull Monolith Banner + steel hanging rig
  const bannerFrame = new THREE.Mesh(new THREE.BoxGeometry(9.0, 6.7, 0.3), blackSteelMat);
  bannerFrame.position.set(0, 5.4, 17.6);
  root.add(bannerFrame);

  const bannerMat = new THREE.MeshBasicMaterial({
    map: textures.skullBanner,
    color: 0xf0ebe2,
  });
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(8.3, 6.15), bannerMat);
  banner.rotation.y = Math.PI;
  banner.position.set(0, 5.4, 17.42);
  root.add(banner);

  // Vertical industrial fluorescent strip bars flanking the banner
  const strips = [];
  [-5.2, 5.2, -10.4, 10.4].forEach((sx) => {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.26, 7.8, 0.2), blackSteelMat);
    housing.position.set(sx, 4.9, 17.72);
    root.add(housing);
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 7.5, 0.12),
      new THREE.MeshBasicMaterial({ color: 0xff3614 })
    );
    strip.position.set(sx, 4.9, 17.62);
    root.add(strip);
    strips.push(strip);
  });

  // 5. Recessed Steel Exit Doors + illuminated EXIT bulkheads
  [-1, 1].forEach((side) => {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.9, 2.35), steelMat);
    frame.position.set(side * 12.66, 1.45, 10.0);
    root.add(frame);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.65, 2.0), blackSteelMat);
    door.position.set(side * 12.59, 1.325, 10.0);
    root.add(door);
    const pushBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.3), steelMat);
    pushBar.position.set(side * 12.44, 1.15, 10.0);
    root.add(pushBar);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 0.56),
      new THREE.MeshBasicMaterial({ map: textures.exitSign })
    );
    sign.position.set(side * 12.5, 3.2, 10.0);
    sign.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    root.add(sign);
  });

  // 6. Side Bar Alcove
  const barCounter = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.15, 6.8), darkConcreteMat);
  barCounter.position.set(-11.8, 0.575, 1.2);
  root.add(barCounter);
  const barTop = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 7.0), steelMat);
  barTop.position.set(-11.8, 1.18, 1.2);
  root.add(barTop);
  const barGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.1, 6.5),
    new THREE.MeshBasicMaterial({ color: 0xc89a2c })
  );
  barGlow.position.set(-11.12, 1.06, 1.2);
  root.add(barGlow);
  const barLight = new THREE.PointLight(0xd99b2a, 1.25, 12, 0);
  barLight.position.set(-10.8, 2.4, 1.2);
  root.add(barLight);

  // 7. DJ Booth Monolith Riser, Steel Rails, & Tactile CDJ/Mixer Deck
  const riser = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.0, 3.0), darkConcreteMat);
  riser.position.set(0, 0.5, -6.5);
  root.add(riser);
  const riserEdge = new THREE.Mesh(new THREE.BoxGeometry(7.26, 0.12, 0.12), hazardMat);
  riserEdge.position.set(0, 0.96, -5.0);
  root.add(riserEdge);

  [-3.95, 3.95].forEach((sx) => {
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 2.0), darkConcreteMat);
    step.position.set(sx, 0.25, -6.6);
    root.add(step);
  });

  // Booth concrete desk
  const desk = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.06, 0.96), boothFrontMat);
  desk.position.set(0, 1.53, -5.28);
  root.add(desk);

  const deckSurface = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.78), deckTopMat);
  deckSurface.rotation.x = -Math.PI / 2;
  deckSurface.position.set(0, 2.075, -5.28);
  root.add(deckSurface);

  // Physical raised 3D CDJ jog wheel discs + angled mixer console block
  [-1.24, 1.24].forEach((cx) => {
    const cdjBody = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.08, 0.62), blackSteelMat);
    cdjBody.position.set(cx, 2.09, -5.28);
    root.add(cdjBody);
    const jog = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.04, 12), steelMat);
    jog.position.set(cx, 2.13, -5.24);
    root.add(jog);
    const jogGlow = new THREE.Mesh(
      new THREE.TorusGeometry(0.2, 0.012, 4, 14),
      new THREE.MeshBasicMaterial({ color: 0xe8e2d8 })
    );
    jogGlow.rotation.x = Math.PI / 2;
    jogGlow.position.set(cx, 2.14, -5.24);
    root.add(jogGlow);
  });

  // Booth monitor wedges flanking DJ on angled steel stands
  const wooferMeshes = [];
  [-2.75, 2.75].forEach((mx) => {
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 0.36, 6), blackSteelMat);
    stand.position.set(mx, 1.18, -5.65);
    root.add(stand);
    const mon = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.68, 0.6), speakerMat);
    mon.position.set(mx, 1.56, -5.65);
    mon.rotation.y = mx < 0 ? 0.55 : -0.55;
    mon.rotation.x = -0.22;
    root.add(mon);
    wooferMeshes.push(mon);
  });

  // Mixer animated LED bars facing UP toward sniper
  const eqBars = [];
  const eqBarGeo = new THREE.BoxGeometry(0.075, 0.04, 0.16);
  for (let i = 0; i < 6; i++) {
    const m = new THREE.MeshBasicMaterial({ color: i > 3 ? 0xff3c1a : 0xe8e2d8 });
    const bar = new THREE.Mesh(eqBarGeo, m);
    bar.position.set(-0.28 + i * 0.11, 2.12, -5.36);
    root.add(bar);
    eqBars.push(bar);
  }

  // Danger zone glow strip along front of booth deck (flashes on Deck Rusher!)
  const boothAlertMat = new THREE.MeshBasicMaterial({ color: 0xff3614, transparent: true, opacity: 0.25 });
  const boothAlertStrip = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.08, 0.12), boothAlertMat);
  boothAlertStrip.position.set(0, 2.06, -4.8);
  root.add(boothAlertStrip);

  // 8. Front Crowd Barrier Rail (with 3 breach gaps for Deck Rushers)
  [[-4.8, -2.5], [-1.65, -0.45], [0.45, 1.65], [2.5, 4.8]].forEach(([x0, x1]) => {
    const w = x1 - x0;
    const cx = (x0 + x1) / 2;
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, w, 6), steelMat);
    topBar.rotation.z = Math.PI / 2;
    topBar.position.set(cx, 1.12, CLUB_BOUNDS.barrierZ);
    root.add(topBar);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(w, 0.92, 0.06), blackSteelMat);
    panel.position.set(cx, 0.56, CLUB_BOUNDS.barrierZ);
    root.add(panel);
    // Corner stanchions
    [x0 + 0.08, x1 - 0.08].forEach((px) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.12, 0.09), steelMat);
      post.position.set(px, 0.56, CLUB_BOUNDS.barrierZ);
      root.add(post);
    });
  });

  // 9. Industrial Subwoofer Stacks with steel framing + contact AO
  [
    { x: -6.2, z: -5.2, ry: 0.24, cols: 2, rows: 3 },
    { x: 6.2, z: -5.2, ry: -0.24, cols: 2, rows: 3 },
    { x: -10.8, z: 7.4, ry: Math.PI / 2 - 0.18, cols: 1, rows: 3 },
    { x: 10.8, z: 7.4, ry: -Math.PI / 2 + 0.18, cols: 1, rows: 3 },
  ].forEach(({ x, z, ry, cols, rows }) => {
    const stack = new THREE.Group();
    stack.position.set(x, 0, z);
    stack.rotation.y = ry;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(1.32, 1.26, 1.18), speakerMat);
        box.position.set((c - (cols - 1) / 2) * 1.38, 0.65 + r * 1.3, 0);
        stack.add(box);
        wooferMeshes.push(box);
      }
    }
    const ao = new THREE.Mesh(
      new THREE.PlaneGeometry(cols * 2.2 + 0.8, 2.4),
      new THREE.MeshBasicMaterial({ map: textures.contactAO, transparent: true, opacity: 0.72, depthWrite: false })
    );
    ao.rotation.x = -Math.PI / 2;
    ao.position.y = 0.015;
    stack.add(ao);
    root.add(stack);
  });

  // 10. Overhead Sniper Catwalk Scaffold (MGS2 grated steel deck + low curb lip)
  const scaffold = new THREE.Group();
  const scaffDeck = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.22, 2.8), grateMat);
  scaffDeck.position.set(0, CLUB_BOUNDS.scaffoldY - 0.11, -10.7);
  scaffold.add(scaffDeck);
  const frontLip = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.1, 0.14), hazardMat);
  frontLip.position.set(0, CLUB_BOUNDS.scaffoldY + 0.12, -9.38);
  scaffold.add(frontLip);
  [-3.4, -1.7, 0, 1.7, 3.4].forEach((px) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.08), steelMat);
    post.position.set(px, CLUB_BOUNDS.scaffoldY + 0.08, -9.38);
    scaffold.add(post);
  });
  [-3.4, 3.4].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, CLUB_BOUNDS.scaffoldY, 0.18), blackSteelMat);
    leg.position.set(lx, CLUB_BOUNDS.scaffoldY / 2, -9.4);
    scaffold.add(leg);
  });
  root.add(scaffold);

  // 11. Open Cross-Braced Metal Lattice Trusses (high at Y = 8.65, unobstructed!)
  const trussY = 8.65;
  [-1.8, 5.2, 12.2].forEach((tz) => {
    const t = makeLatticeTruss(22.0, 0.34, steelMat, "x");
    t.position.set(0, trussY, tz);
    root.add(t);
  });
  [-9.5, 9.5].forEach((tx) => {
    const t = makeLatticeTruss(22.0, 0.34, steelMat, "z");
    t.position.set(tx, trussY, 4.2);
    root.add(t);
  });

  // 12. Moving-Head Beams & Volumetric Light Cones
  const movingHeads = [];
  const headDefs = [
    { x: -6.8, z: -1.8, color: 0xe8e2d8, basePitch: -0.35, phase: 0.0 },
    { x: 6.8, z: -1.8, color: 0xff3614, basePitch: -0.38, phase: 1.4 },
    { x: -4.2, z: 5.2, color: 0xbacbd6, basePitch: -0.1, phase: 2.3 },
    { x: 4.2, z: 5.2, color: 0xe8e2d8, basePitch: -0.12, phase: 3.7 },
    { x: -7.0, z: 12.2, color: 0xff3614, basePitch: 0.2, phase: 4.8 },
    { x: 7.0, z: 12.2, color: 0xe8e2d8, basePitch: 0.22, phase: 5.5 },
  ];
  headDefs.forEach((def) => {
    const pivot = new THREE.Group();
    pivot.position.set(def.x, trussY - 0.16, def.z);
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.34, 8), blackSteelMat);
    pivot.add(housing);
    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.16, 8),
      new THREE.MeshBasicMaterial({ color: def.color, side: THREE.DoubleSide })
    );
    lens.rotation.x = Math.PI / 2;
    lens.position.y = -0.18;
    pivot.add(lens);
    const cone = makeBeamCone(def.color, 13.5, 2.35, 0.068);
    cone.position.y = -0.18;
    pivot.add(cone);
    root.add(pivot);
    movingHeads.push({ pivot, cone, lens, def });
  });

  // 13. Ceiling Strobe Fixtures
  const strobeBars = [];
  [-3.8, 0, 3.8].forEach((sx) => {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.18, 0.22),
      new THREE.MeshBasicMaterial({ color: 0x333a3d })
    );
    bar.position.set(sx, trussY - 0.22, -1.8);
    root.add(bar);
    strobeBars.push(bar);
  });

  // 14. Drifting Low-Lying Fog Cards
  const hazeCanvas = document.createElement("canvas");
  hazeCanvas.width = 64;
  hazeCanvas.height = 64;
  const hCtx = hazeCanvas.getContext("2d");
  const grad = hCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, "rgba(170,185,192,0.22)");
  grad.addColorStop(1, "rgba(110,125,132,0)");
  hCtx.fillStyle = grad;
  hCtx.fillRect(0, 0, 64, 64);
  const hazeTex = new THREE.CanvasTexture(hazeCanvas);

  const fogPlanes = [];
  for (let i = 0; i < 16; i++) {
    const mat = new THREE.MeshBasicMaterial({
      map: hazeTex,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(11, 5.5), mat);
    plane.position.set(
      (Math.random() - 0.5) * 18,
      1.2 + Math.random() * 2.8,
      -2.0 + Math.random() * 17.5
    );
    root.add(plane);
    fogPlanes.push({
      mesh: plane,
      baseX: plane.position.x,
      speed: 0.15 + Math.random() * 0.25,
      phase: Math.random() * Math.PI * 2,
    });
  }

  // 15. High-contrast underground club baseline (decay = 0) so strobes slash sharply out of darkness!
  const hemiLight = new THREE.HemisphereLight(0x526a7a, 0x0b1014, 0.44);
  scene.add(hemiLight);

  const archFill = new THREE.DirectionalLight(0x6e8898, 0.24);
  archFill.position.set(-7, 13, -10);
  scene.add(archFill);

  const crowdRim = new THREE.DirectionalLight(0x9ab4c4, 0.38);
  crowdRim.position.set(8, 10, 14);
  scene.add(crowdRim);

  const floorFill = new THREE.PointLight(0x708c9e, 0.16, 34, 0);
  floorFill.position.set(0, 6.8, 9.5);
  scene.add(floorFill);

  const djSpot = new THREE.SpotLight(0xf2ece2, 1.85, 24, Math.PI / 4.5, 0.72, 0);
  djSpot.position.set(0, 7.2, -4.6);
  djSpot.target.position.set(0, 1.9, -6.35);
  scene.add(djSpot);
  scene.add(djSpot.target);

  const djRim = new THREE.PointLight(0xff5226, 2.4, 12, 0);
  djRim.position.set(0, 3.1, -8.0);
  scene.add(djRim);

  const boothBounce = new THREE.PointLight(0xff9c70, 0.85, 6.5, 0);
  boothBounce.position.set(0, 2.75, -5.25);
  scene.add(boothBounce);

  const leftWash = new THREE.PointLight(0xff3614, 0.35, 28, 0);
  leftWash.position.set(-6.2, 6.4, 5.2);
  scene.add(leftWash);

  const rightWash = new THREE.PointLight(0xb8ceda, 0.35, 28, 0);
  rightWash.position.set(6.2, 6.4, 5.2);
  scene.add(rightWash);

  const strobeLight = new THREE.PointLight(0xffffff, 0, 42, 0);
  strobeLight.position.set(0, 8.2, 3.0);
  scene.add(strobeLight);

  const bannerLight = new THREE.PointLight(0xe8e2d8, 1.25, 22, 0);
  bannerLight.position.set(0, 5.6, 13.8);
  scene.add(bannerLight);

  const tmpColor = new THREE.Color();

  // Symmetrical DMX truss presets for mirrored L/R pairs: [zAngle, xAngle]
  const DMX_PRESETS = [
    [0.58, -0.26], // Wide cathedral V fan
    [-0.56, 0.08], // Razor X-cross
    [0.02, -0.04], // Parallel vertical stab
    [-0.34, 0.24], // Tight center funnel
  ];

  function update(audioState, level, elapsedSec, rusherAlert = 0, camera, fxOpts = {}) {
    const { beat, bar, kickEnv, hatEnv, energy, isDrop, beatPhase } = audioState;
    const { eqKill = false, flood = false, lowStrobe = false, usbHijack = 0 } = fxOpts;
    const accentHex = level ? level.accentHex : 0xff3614;
    const beatInBar = ((beat % 4) + 4) % 4;
    const barIn8 = ((bar % 8) + 8) % 8;
    const beatFloat = beat + beatPhase;
    const alarmActive = rusherAlert > 0.35 || usbHijack > 0.1;

    // Suppress fog temporarily during Shutter Strobe Flood so hidden silhouettes pop!
    const baseFog = (level ? level.fogDensity : 0.032) + (isDrop ? level?.fogDropBoost || 0.012 : 0);
    const targetFog = flood ? baseFog * 0.42 : baseFog;
    if (scene.fog) {
      scene.fog.density += (targetFog - scene.fog.density) * (flood ? 0.22 : 0.08);
    }

    // Subwoofer thump (freezes during EQ Bass Kill!)
    const bump = eqKill ? 1.0 : 1 + kickEnv * 0.06;
    wooferMeshes.forEach((m) => {
      m.scale.set(bump, 1, bump);
    });

    // Mixer EQ bars (kill down to faint red tick during EQ Kill!)
    eqBars.forEach((barMesh, i) => {
      const env = eqKill ? 0.05 : (i % 2 === 0 ? kickEnv : hatEnv);
      const h = eqKill ? 0.16 : 0.22 + env * (0.95 + energy * 1.15) * (0.7 + ((i * 3) % 4) * 0.14);
      barMesh.scale.set(1, 1, h);
    });

    // Hard DMX shutter oscillators (sharp ON/OFF cuts — zero muddy sine drift!)
    const eighthStep = Math.floor(beatFloat * 2);
    const sixteenthFlash = Math.floor(beatFloat * 4) % 2 === 0;
    const hardKick = beatPhase < 0.14 ? 1 : 0;
    const isBuildFill = (bar % 4 === 3) && beatInBar >= 2;
    const isBlinderProg = !isDrop && (barIn8 === 6 || barIn8 === 7);

    // Rapid strobe shutter trigger (safety-capped when lowStrobe is enabled)
    let strobeFire = 0;
    if (flood) {
      strobeFire = lowStrobe ? 0.72 : (Math.sin(elapsedSec * 72) > -0.15 ? 1.35 : 0.06);
    } else if (eqKill) {
      strobeFire = 0;
    } else if (alarmActive) {
      strobeFire = (Math.floor(elapsedSec * (lowStrobe ? 4 : 10)) % 2 === 0) ? 0.95 : 0;
    } else if (isDrop) {
      const dropCut = (sixteenthFlash && beatPhase < 0.11) || (beatInBar === 3 && Math.abs(beatPhase - 0.5) < 0.09);
      strobeFire = dropCut ? (lowStrobe ? 0.38 : 1.0) * (level?.strobePower || 1.2) : 0;
    } else if (isBuildFill) {
      strobeFire = ((beatPhase < 0.09) || (Math.abs(beatPhase - 0.5) < 0.08))
        ? (lowStrobe ? 0.32 : 0.85) * (level?.strobePower || 1.1)
        : 0;
    }

    // Rear monolith chase strips: crisp binary chase on beat, all-slam white/orange on strobe!
    tmpColor.setHex(alarmActive ? 0xff1e00 : flood ? 0xf6f8ff : accentHex);
    strips.forEach((s, idx) => {
      if (eqKill) {
        s.material.color.setHex(accentHex).multiplyScalar(0.08);
      } else if (strobeFire > 0.2) {
        s.material.color.setHex(alarmActive ? 0xff1e00 : 0xf4f2ee).multiplyScalar(1.35);
      } else if (isBlinderProg) {
        const leftOn = eighthStep % 2 === 0;
        const isLeft = idx < 2;
        s.material.color.copy(tmpColor).multiplyScalar((isLeft === leftOn) ? 1.25 : 0.04);
      } else {
        const isChase = idx === beatInBar || idx === (3 - beatInBar);
        s.material.color.copy(tmpColor).multiplyScalar(isChase ? (hardKick ? 1.35 : 0.38) : 0.04);
      }
    });

    bannerLight.color.setHex(alarmActive ? 0xff1e00 : flood ? 0xffffff : (isDrop && hardKick ? accentHex : 0xdce4ea));
    bannerLight.intensity = eqKill
      ? 0.22
      : flood
        ? 4.6
        : strobeFire > 0.2
          ? 5.2
          : (isDrop ? 0.45 : 0.68) + hardKick * (isDrop ? 2.8 : 1.25);

    // Symmetrical mirrored L/R DMX truss choreography (snaps crisply on beats!)
    const presetIdx = isDrop
      ? (beatInBar + (bar % 2) * 2) % DMX_PRESETS.length
      : Math.floor(bar / 2 + beatInBar * 0.5) % DMX_PRESETS.length;
    const [targetZ, targetX] = DMX_PRESETS[presetIdx];

    movingHeads.forEach((mh, idx) => {
      const { pivot, cone, lens, def } = mh;
      const isLeft = idx % 2 === 0;
      const sideSign = isLeft ? 1 : -1;
      const pairIdx = Math.floor(idx / 2);

      let goalZ;
      let goalX;
      if (alarmActive) {
        // Lock all 6 heads straight onto DJ booth!
        goalZ = isLeft ? -0.45 : 0.45;
        goalX = pairIdx === 0 ? -0.25 : pairIdx === 1 ? -0.58 : -0.78;
      } else if (flood) {
        goalZ = sideSign * 0.14;
        goalX = def.basePitch;
      } else if (barIn8 < 2 && !isDrop) {
        // FAN_HOLD breakdown: locked cathedral fan, subtle dim breathe
        goalZ = sideSign * (0.48 + pairIdx * 0.12);
        goalX = def.basePitch - 0.08;
      } else {
        // X_SNAP / strobe preset: crisp servo whip lock
        goalZ = targetZ * sideSign * (pairIdx === 1 ? -1 : 1);
        goalX = def.basePitch + targetX * (pairIdx === 2 ? 0.65 : 1.0);
      }

      const snapRate = alarmActive ? 0.45 : isDrop ? 0.55 : 0.34;
      pivot.rotation.z += (goalZ - pivot.rotation.z) * snapRate;
      pivot.rotation.x += (goalX - pivot.rotation.x) * snapRate;

      // Hard shutter gating (no mushy fades!)
      let shutter = 0;
      if (eqKill) {
        shutter = 0.02;
      } else if (flood) {
        shutter = lowStrobe ? 0.95 : (strobeFire > 0.2 ? 1.0 : 0.12);
      } else if (alarmActive) {
        shutter = strobeFire > 0.2 ? 1.0 : 0.08;
      } else if (strobeFire > 0.2) {
        shutter = 1.0;
      } else if (isBlinderProg || isBuildFill) {
        const leftBank = eighthStep % 2 === 0;
        shutter = (isLeft === leftBank) ? 1.0 : 0.015;
      } else if (isDrop) {
        shutter = hardKick ? 0.92 : ((eighthStep + (isLeft ? 0 : 1)) % 2 === 0 ? 0.42 : 0.015);
      } else if (barIn8 < 2) {
        shutter = 0.24 + hardKick * 0.36;
      } else {
        shutter = (isLeft === (beatInBar % 2 === 0)) ? (hardKick ? 0.86 : 0.30) : 0.04;
      }

      const coneOpacity = shutter * (isDrop || flood ? 0.19 : 0.14) * (level ? 0.9 + level.fogDensity * 6 : 1);
      cone.material.uniforms.uOpacity.value = Math.min(0.24, coneOpacity);

      const beamHex = alarmActive
        ? 0xff1e00
        : flood || strobeFire > 0.2
          ? 0xf4f8ff
          : (def.color !== 0xe8e2d8 && def.color !== 0xbacbd6 ? accentHex : def.color);
      cone.material.uniforms.uColor.value.setHex(beamHex);
      lens.material.color.setHex(beamHex).multiplyScalar(0.12 + shutter * 1.35);
    });

    // Ceiling strobe bars + room xenon flash (sharp contrast out of dark shadows!)
    strobeLight.color.setHex(alarmActive ? 0xff1e00 : 0xf4f8ff);
    strobeLight.intensity = strobeFire * (lowStrobe ? 10.0 : 28.0);
    strobeBars.forEach((b, i) => {
      const lit = strobeFire > 0.15 && (flood || isDrop || alarmActive || i === beatInBar % 3);
      b.material.color.setHex(lit ? (alarmActive ? 0xff2810 : 0xffffff) : 0x101417);
    });

    // Crisp alternating L/R washes (die completely dark during EQ Kill!)
    const leftOn = isBlinderProg ? (eighthStep % 2 === 0) : (beatInBar % 2 === 0);
    leftWash.color.setHex(alarmActive ? 0xff1e00 : accentHex);
    rightWash.color.setHex(alarmActive ? 0xff1e00 : 0xb8ceda);
    if (eqKill) {
      leftWash.intensity = 0.06;
      rightWash.intensity = 0.06;
    } else if (flood) {
      leftWash.intensity = strobeFire > 0.2 ? 3.8 : 0.9;
      rightWash.intensity = strobeFire > 0.2 ? 3.8 : 0.9;
    } else {
      leftWash.intensity = leftOn ? (hardKick ? (isDrop ? 4.4 : 2.8) : 0.95) : 0.08;
      rightWash.intensity = !leftOn ? (hardKick ? (isDrop ? 4.2 : 2.6) : 0.95) : 0.08;
    }

    // Forest's DJ booth always reads cleanly — even in EQ Kill!
    djSpot.intensity = eqKill ? 1.45 : (1.55 + kickEnv * (isDrop ? 1.2 : 0.65));
    djRim.color.setHex(alarmActive ? 0xff1e00 : 0xff5226);
    djRim.intensity = eqKill ? 1.9 : (1.7 + kickEnv * (isDrop ? 2.4 : 1.0));
    boothBounce.intensity = eqKill ? 0.55 : (0.55 + kickEnv * 0.65);

    // Deep floor baseline — pops up cleanly on kicks & strobes instead of muddy constant gray
    hemiLight.intensity = eqKill ? 0.26 : (flood ? 0.85 : (strobeFire > 0.2 ? 0.72 : 0.42));
    floorFill.intensity = eqKill ? 0.04 : (flood ? 1.35 : (0.10 + hardKick * (isDrop ? 0.95 : 0.42)));

    if (alarmActive) {
      const blink = Math.sin(elapsedSec * 24) > 0 ? 1.0 : 0.15;
      boothAlertMat.opacity = (0.4 + Math.max(rusherAlert, usbHijack) * 0.6) * blink;
      boothAlertMat.color.setHex(usbHijack > rusherAlert ? 0x38f0ff : 0xff1e00);
    } else {
      boothAlertMat.opacity = eqKill ? 0.08 : (0.08 + hardKick * 0.36);
      boothAlertMat.color.setHex(accentHex);
    }

    const fogFactor = Math.min(1, (level?.fogDensity || 0.032) * 10);
    fogPlanes.forEach((fp) => {
      fp.mesh.position.x = fp.baseX + Math.sin(elapsedSec * fp.speed + fp.phase) * 2.2;
      const baseOp = (0.07 + fogFactor * 0.20) * (isDrop ? 1.18 : 0.88);
      fp.mesh.material.opacity = flood ? baseOp * 0.32 : eqKill ? baseOp * 0.55 : baseOp;
      if (camera) {
        fp.mesh.lookAt(camera.position);
      }
    });
  }

  return { root, update };
}
