import * as THREE from "../vendor/three.module.min.js";
import { VENUES } from "./venues.js";

/**
 * Multi-venue brutalist MGS2/PS2 underground club builder:
 *   - WAREHOUSE  : Original damp concrete starter room, ÜTIL skull banner, lattice trusses.
 *   - BÜNKER     : Low-ceiling industrial cage, chain-link booth framing, hazard beacons.
 *   - MUTATOR    : Wide raw-brick factory, sawtooth twilight skylights, floating circular LED ring.
 *   - FRIEDKREUZ : Monumental 18.2m Berlin turbine hall, 6 colossal columns, galleries,
 *                  stacked horn clusters, stenciled skull concrete monolith (FINAL LEVEL).
 *
 * `CLUB_BOUNDS` is mutated in-place whenever `setVenue()` runs so entities.js and main.js
 * automatically read the active venue's exact coordinates.
 */

export const CLUB_BOUNDS = {
  venueId: "warehouse",
  roomMinX: -13.0,
  roomMaxX: 13.0,
  roomMinZ: -13.0,
  roomMaxZ: 18.0,
  ceilingY: 10.6,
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
  scaffoldMinX: -3.2,
  scaffoldMaxX: 3.2,
  basePitch: -0.32,
  yawLimit: 0.92,
  pitchMin: -0.82,
  pitchMax: 0.28,
  maxAmmo: 6,
  moveSpeed: 5.4,
  catwalk: null,
  podiums: [],
  breachGaps: [-2.05, 2.05],
  usbFlankX: 8.9,
  usbStepX: 4.25,
  usbStepZ: -6.5,
  usbRiserX: 2.35,
  usbRiserZ: -6.0,
  exits: [
    new THREE.Vector3(-12.2, 0, 10.0),
    new THREE.Vector3(12.2, 0, 10.0),
  ],
  patrolPoints: [
    new THREE.Vector3(-9.5, 0, 8.8),
    new THREE.Vector3(0, 0, -2.1),
    new THREE.Vector3(9.5, 0, 8.8),
  ],
  pillars: [
    { x: -7.8, z: 3.5, r: 0.72 },
    { x: 7.8, z: 3.5, r: 0.72 },
    { x: -7.8, z: 11.2, r: 0.72 },
    { x: 7.8, z: 11.2, r: 0.72 },
  ],
};

function applyVenueToBounds(v) {
  CLUB_BOUNDS.venueId = v.id;
  CLUB_BOUNDS.roomMinX = v.roomMinX;
  CLUB_BOUNDS.roomMaxX = v.roomMaxX;
  CLUB_BOUNDS.roomMinZ = v.roomMinZ;
  CLUB_BOUNDS.roomMaxZ = v.roomMaxZ;
  CLUB_BOUNDS.ceilingY = v.ceilingY;
  CLUB_BOUNDS.floorMinX = v.floorMinX;
  CLUB_BOUNDS.floorMaxX = v.floorMaxX;
  CLUB_BOUNDS.floorMinZ = v.floorMinZ;
  CLUB_BOUNDS.floorMaxZ = v.floorMaxZ;
  CLUB_BOUNDS.barrierZ = v.barrierZ;
  CLUB_BOUNDS.boothFrontZ = v.boothFrontZ;
  CLUB_BOUNDS.djPos.set(v.djPos[0], v.djPos[1], v.djPos[2]);
  CLUB_BOUNDS.scaffoldY = v.scaffoldY;
  CLUB_BOUNDS.eyeY = v.eyeY;
  CLUB_BOUNDS.eyeZ = v.eyeZ;
  CLUB_BOUNDS.scaffoldMinX = v.scaffoldMinX;
  CLUB_BOUNDS.scaffoldMaxX = v.scaffoldMaxX;
  CLUB_BOUNDS.basePitch = v.basePitch;
  CLUB_BOUNDS.yawLimit = v.yawLimit;
  CLUB_BOUNDS.pitchMin = v.pitchMin;
  CLUB_BOUNDS.pitchMax = v.pitchMax;
  CLUB_BOUNDS.maxAmmo = v.maxAmmo || 6;
  CLUB_BOUNDS.moveSpeed = v.moveSpeed || 5.4;
  CLUB_BOUNDS.catwalk = v.catwalk ? { ...v.catwalk } : null;
  CLUB_BOUNDS.podiums = (v.podiums || []).map((pd) => ({ ...pd }));
  CLUB_BOUNDS.breachGaps = v.breachGaps.slice();
  CLUB_BOUNDS.usbFlankX = v.usbFlankX;
  CLUB_BOUNDS.usbStepX = v.usbStepX;
  CLUB_BOUNDS.usbStepZ = v.usbStepZ;
  CLUB_BOUNDS.usbRiserX = v.usbRiserX;
  CLUB_BOUNDS.usbRiserZ = v.usbRiserZ;
  CLUB_BOUNDS.exits = v.exits.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  CLUB_BOUNDS.patrolPoints = v.patrolPoints.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  CLUB_BOUNDS.pillars = v.pillars.map((p) => ({ x: p.x, z: p.z, r: p.r }));
}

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
        float edge = pow(abs(dot(n, v)), 2.2);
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

/** Stacked angled Funktion-One-inspired brutalist horn speaker cluster (FRIEDKREUZ) */
function makeHornCluster(speakerMat, steelMat, accentHex, tiers = 4) {
  const g = new THREE.Group();
  for (let r = 0; r < tiers; r++) {
    const y = 0.72 + r * 1.38;
    const isTop = r >= tiers - 2;
    const box = new THREE.Mesh(new THREE.BoxGeometry(isTop ? 1.55 : 1.72, 1.3, isTop ? 1.32 : 1.44), speakerMat);
    box.position.set(0, y, 0);
    g.add(box);
    // Signature recessed horn mouth
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(isTop ? 0.5 : 0.56, 0.22, 0.26, 8, 1, true), steelMat);
    horn.rotation.x = Math.PI / 2;
    horn.position.set(0, y, isTop ? 0.62 : 0.68);
    g.add(horn);
    if (r === tiers - 1) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.08, 1.4), new THREE.MeshBasicMaterial({ color: accentHex }));
      cap.position.set(0, y + 0.68, 0.1);
      g.add(cap);
    }
  }
  return g;
}

function disposeGroup(group, sharedTextures) {
  if (!group) return;
  const shared = new Set(Object.values(sharedTextures || {}));
  group.traverse((obj) => {
    if (obj.geometry && typeof obj.geometry.dispose === "function") {
      obj.geometry.dispose();
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (m.map && !shared.has(m.map) && typeof m.map.dispose === "function") {
          m.map.dispose();
        }
        if (typeof m.dispose === "function") m.dispose();
      });
    }
  });
}

function buildVenueContents(scene, textures, venue) {
  const root = new THREE.Group();
  const lights = [];
  const addLight = (l) => {
    scene.add(l);
    lights.push(l);
    return l;
  };
  scene.add(root);

  const isBunker = venue.id === "bunker";
  const isMutator = venue.id === "mutator";
  const isFriedkreuz = venue.id === "friedkreuz";

  scene.background = new THREE.Color(venue.bgHex);
  if (scene.fog) scene.fog.color.setHex(venue.fogHex);

  const roomW = venue.roomMaxX - venue.roomMinX;
  const roomD = venue.roomMaxZ - venue.roomMinZ;
  const roomCenterZ = (venue.roomMinZ + venue.roomMaxZ) * 0.5;
  const ceilY = venue.ceilingY;
  const trussY = venue.trussY;

  // Materials tailored per venue (Silent Hill 2 desaturated damp concrete & oxidized steel)
  const wallTex = isFriedkreuz ? textures.turbineConcrete : isMutator ? textures.rawBrick : textures.concreteWall;
  const wallColor = isBunker ? 0x9c927f : isMutator ? 0x9e8f86 : isFriedkreuz ? 0x9eaab4 : 0xa6aaa2;
  const wallMat = new THREE.MeshPhongMaterial({ map: wallTex, color: wallColor, specular: 0x161918, shininess: isFriedkreuz ? 14 : 9 });
  const darkConcreteMat = new THREE.MeshPhongMaterial({
    map: isFriedkreuz ? textures.turbineConcrete : textures.concreteWall,
    color: isBunker ? 0x464138 : isFriedkreuz ? 0x48525a : 0x4c514d,
    specular: 0x141817,
    shininess: 8,
  });
  const floorMat = new THREE.MeshPhongMaterial({
    map: textures.concreteFloor,
    specularMap: textures.concreteFloorSpec,
    color: isBunker ? 0x968e80 : isFriedkreuz ? 0xa6b2bc : isMutator ? 0x969fa6 : 0xa0a69f,
    specular: isFriedkreuz ? 0x4e606e : 0x3b4442,
    shininess: isFriedkreuz ? 30 : 22,
  });
  const steelMat = new THREE.MeshPhongMaterial({
    map: textures.gunMetal,
    color: isBunker ? 0x867e70 : isFriedkreuz ? 0x8c98a2 : 0x848b8c,
    specular: 0x444c4e,
    shininess: 22,
  });
  const blackSteelMat = new THREE.MeshLambertMaterial({ color: isBunker ? 0x171512 : 0x131617 });
  const hazardMat = new THREE.MeshLambertMaterial({
    map: textures.hazardSteel,
    color: isBunker ? 0xd2ae62 : isMutator ? 0xb88a56 : 0xb2aea4,
  });
  const speakerMat = new THREE.MeshLambertMaterial({ color: isFriedkreuz ? 0x9ea8b0 : 0xa2a6a2, map: textures.speakerFront });
  const grateMat = new THREE.MeshPhongMaterial({ map: textures.scaffoldGrate, color: 0x9ea4a2, specular: 0x32393b, shininess: 18 });
  const boothFrontMat = new THREE.MeshLambertMaterial({
    map: textures.boothFront,
    color: isBunker ? 0xb8aa92 : isFriedkreuz ? 0xb4bcc2 : 0xbab8b0,
  });
  const deckTopMat = new THREE.MeshPhongMaterial({
    map: textures.deckTop,
    specular: 0x485054,
    shininess: 26,
    emissive: isBunker ? 0x241408 : isFriedkreuz ? 0x0e1822 : 0x22100a,
    emissiveIntensity: 0.40,
  });

  // 1. Floor & Ceiling
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(roomW, roomD), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, roomCenterZ);
  root.add(floor);

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(roomW, roomD),
    new THREE.MeshLambertMaterial({ color: isMutator ? 0x1a2634 : isFriedkreuz ? 0x10161c : 0x14191c, side: THREE.DoubleSide })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, ceilY, roomCenterZ);
  root.add(ceiling);

  // 2. Perimeter Walls
  const farWall = new THREE.Mesh(new THREE.BoxGeometry(roomW + 0.4, ceilY + 0.2, 0.5), wallMat);
  farWall.position.set(0, ceilY / 2, venue.roomMaxZ);
  root.add(farWall);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(roomW + 0.4, ceilY + 0.2, 0.5), wallMat);
  backWall.position.set(0, ceilY / 2, venue.roomMinZ);
  root.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.5, ceilY + 0.2, roomD + 0.4), wallMat);
  leftWall.position.set(venue.roomMinX, ceilY / 2, roomCenterZ);
  root.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.5, ceilY + 0.2, roomD + 0.4), wallMat);
  rightWall.position.set(venue.roomMaxX, ceilY / 2, roomCenterZ);
  root.add(rightWall);

  // Ceiling structural ribs & side ducts
  const ribSpacing = isBunker ? 4.2 : isFriedkreuz ? 6.4 : 6.0;
  for (let z = venue.roomMinZ + 3; z <= venue.roomMaxZ - 2; z += ribSpacing) {
    const beamH = isBunker ? 0.55 : isFriedkreuz ? 1.15 : 0.72;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(roomW, beamH, 0.72), darkConcreteMat);
    beam.position.set(0, ceilY - beamH / 2, z);
    root.add(beam);
  }
  [-1, 1].forEach((side) => {
    const duct = new THREE.Mesh(new THREE.CylinderGeometry(isFriedkreuz ? 0.46 : 0.32, isFriedkreuz ? 0.46 : 0.32, roomD - 1.0, 8), steelMat);
    duct.rotation.x = Math.PI / 2;
    duct.position.set(side * (venue.roomMaxX - 1.35), Math.min(ceilY - 1.1, isBunker ? 6.35 : isFriedkreuz ? 14.5 : 9.4), roomCenterZ);
    root.add(duct);
  });

  // 3. Venue-specific architectural landmarks
  const rotatingBeacons = [];
  let mutatorRing = null;
  let mutatorRingMat = null;
  const strips = [];

  if (isBunker) {
    // BÜNKER: hazard caution bands along walls, overhead blast pipes, amber rotating beacons
    [-1, 1].forEach((side) => {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, roomD - 0.6), hazardMat);
      band.position.set(side * (venue.roomMaxX - 0.28), 1.35, roomCenterZ);
      root.add(band);
      // Heavy industrial blast pipes hanging low on edges
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, roomD - 1.0, 8), hazardMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(side * (venue.roomMaxX - 2.3), 6.2, roomCenterZ);
      root.add(pipe);
    });
    const farBand = new THREE.Mesh(new THREE.BoxGeometry(roomW - 0.6, 0.42, 0.08), hazardMat);
    farBand.position.set(0, 1.35, venue.roomMaxZ - 0.28);
    root.add(farBand);

    // Chain-link cage framing FLANKS around the DJ booth (center sightline stays 100% open!)
    const cageMat = new THREE.MeshBasicMaterial({
      map: textures.chainLink,
      transparent: true,
      alphaTest: 0.15,
      side: THREE.DoubleSide,
      color: 0xd0c29e,
    });
    [-3.75, 3.75].forEach((cx) => {
      const frameTop = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 3.2), hazardMat);
      frameTop.position.set(cx, 3.85, -6.5);
      root.add(frameTop);
      const postF = new THREE.Mesh(new THREE.BoxGeometry(0.11, 3.9, 0.11), blackSteelMat);
      postF.position.set(cx, 1.95, -4.95);
      root.add(postF);
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 3.6), cageMat);
      panel.rotation.y = Math.PI / 2;
      panel.position.set(cx, 2.0, -6.5);
      root.add(panel);
    });
    // Overhead cage truss crossbar above Forest (Y = 5.92, completely clear of far sightline!)
    const archBar = makeLatticeTruss(8.2, 0.24, hazardMat, "x");
    archBar.position.set(0, 5.92, -5.0);
    root.add(archBar);
    [-3.75, 3.75].forEach((cx) => {
      const riserPost = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.1, 0.11), blackSteelMat);
      riserPost.position.set(cx, 4.9, -4.95);
      root.add(riserPost);
    });

    // Amber industrial warning beacons bolted on side walls
    [[-10.8, 4.2, 2.8], [10.8, 4.2, 2.8], [-10.8, 4.2, 10.4], [10.8, 4.2, 10.4]].forEach(([bx, by, bz], i) => {
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.24, 8), blackSteelMat);
      housing.position.set(bx, by, bz);
      root.add(housing);
      const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffa824 });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), bulbMat);
      bulb.position.set(bx, by + 0.14, bz);
      root.add(bulb);
      const bl = addLight(new THREE.PointLight(0xff9c18, 0.85, 16, 0));
      bl.position.set(bx < 0 ? bx + 0.55 : bx - 0.55, by + 0.2, bz);
      rotatingBeacons.push({ mat: bulbMat, light: bl, phase: i * 1.57 });
    });
  } else if (isMutator) {
    // MUTATOR: sawtooth clerestory pre-dawn skylights leaking arctic-blue twilight!
    const skyMat = new THREE.MeshBasicMaterial({ color: 0x3b6894 });
    [-4.5, 4.5, 12.0].forEach((wz) => {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(roomW - 4.0, 2.1), skyMat);
      win.position.set(0, ceilY - 1.35, wz);
      win.rotation.x = 0.28;
      win.rotation.y = Math.PI;
      root.add(win);
      // Window mullions
      for (let mx = -10; mx <= 10; mx += 4) {
        const mul = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.2, 0.16), blackSteelMat);
        mul.position.set(mx, ceilY - 1.35, wz - 0.08);
        root.add(mul);
      }
    });
    // Industrial stair run climbing up into the Right (-X) balcony deck at y = 5.0
    const towerX = -12.6;
    for (let s = 0; s < 10; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 0.5), steelMat);
      step.position.set(towerX, 0.4 + s * 0.46, 15.2 - s * 0.56);
      root.add(step);
    }
    // Giant suspended circular steel LED sculpture ring over the dancefloor!
    mutatorRing = new THREE.Group();
    mutatorRing.position.set(0, 8.6, 6.8);
    const ringFrame = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.16, 6, 32), blackSteelMat);
    ringFrame.rotation.x = Math.PI / 2;
    mutatorRing.add(ringFrame);
    mutatorRingMat = new THREE.MeshBasicMaterial({ color: 0xff6222 });
    const ringGlow = new THREE.Mesh(new THREE.TorusGeometry(4.42, 0.09, 6, 32), mutatorRingMat);
    ringGlow.rotation.x = Math.PI / 2;
    mutatorRing.add(ringGlow);
    // Suspension cables
    [0, Math.PI / 2, Math.PI, Math.PI * 1.5].forEach((a) => {
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 4.2, 4), steelMat);
      cable.position.set(Math.cos(a) * 4.5, 2.1, Math.sin(a) * 4.5);
      mutatorRing.add(cable);
    });
    root.add(mutatorRing);
    // Cool pre-dawn skylight top fill
    const dawnTop = addLight(new THREE.DirectionalLight(0x5588b8, 0.48));
    dawnTop.position.set(0, 18, 16);
  } else if (isFriedkreuz) {
    // FRIEDKREUZ: Berghain-inspired Kraftwerk Berlin turbine hall!
    // 1. Tall industrial cathedral slit windows high up along both upper concrete walls
    [-1, 1].forEach((side) => {
      const slitMat = new THREE.MeshBasicMaterial({ color: 0x223c54 });
      [0.5, 8.5, 16.5].forEach((wz) => {
        const slit = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 6.8), slitMat);
        slit.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
        slit.position.set(side * (venue.roomMaxX - 0.30), 12.8, wz);
        root.add(slit);
        // Dark steel window mullions
        [-0.7, 0.7].forEach((mz) => {
          const mul = new THREE.Mesh(new THREE.BoxGeometry(0.12, 6.9, 0.14), blackSteelMat);
          mul.position.set(side * (venue.roomMaxX - 0.34), 12.8, wz + mz);
          root.add(mul);
        });
      });
    });

    // 2. Iconic Berghain Steel Entrance Staircase & Mezzanine Landing at the far concrete bay!
    const stairGroup = new THREE.Group();
    const stairWellGlow = addLight(new THREE.PointLight(0x5d84a6, 1.35, 16, 0));
    stairWellGlow.position.set(0, 2.6, 23.2);
    // Dark recessed steel stairwell pit framing
    const pitBack = new THREE.Mesh(new THREE.BoxGeometry(8.8, 4.6, 0.35), darkConcreteMat);
    pitBack.position.set(0, 2.3, 24.95);
    stairGroup.add(pitBack);
    // Twin heavy industrial steel stringers & 14 grate treads climbing up to the upper landing
    const stairSteps = 12;
    for (let s = 0; s < stairSteps; s++) {
      const sy = 0.24 + s * 0.27;
      const sz = 21.1 + s * 0.27;
      const tread = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.08, 0.30), grateMat);
      tread.position.set(0, sy, sz);
      stairGroup.add(tread);
    }
    [-2.18, 2.18].forEach((sx) => {
      const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 4.5), blackSteelMat);
      stringer.position.set(sx, 1.75, 22.65);
      stringer.rotation.x = -Math.PI / 4;
      stairGroup.add(stringer);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 4.5), steelMat);
      rail.position.set(sx, 2.72, 22.65);
      rail.rotation.x = -Math.PI / 4;
      stairGroup.add(rail);
    });
    // Raised steel mid-landing platform + upper flight leading up toward the side gallery (Panorama Bar stairs feel!)
    const landing = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.24, 1.6), grateMat);
    landing.position.set(0, 3.45, 24.45);
    stairGroup.add(landing);
    const landingRail = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.09, 0.09), steelMat);
    landingRail.position.set(0, 4.52, 23.68);
    stairGroup.add(landingRail);
    [-4.1, -2.15, 2.15, 4.1].forEach((px) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.10, 4.55, 0.10), blackSteelMat);
      post.position.set(px, 2.275, 23.68);
      stairGroup.add(post);
    });
    // Side steel flight rising from landing toward the left upper mezzanine
    for (let s = 0; s < 9; s++) {
      const tread = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 1.45), grateMat);
      tread.position.set(4.5 + s * 0.82, 3.72 + s * 0.24, 24.25);
      stairGroup.add(tread);
    }
    root.add(stairGroup);

    // 3. Raised Concrete Berghain Dance Podiums along the outer column aisles!
    (venue.podiums || []).forEach((pd) => {
      const block = new THREE.Mesh(new THREE.BoxGeometry(pd.w, pd.y, pd.d), darkConcreteMat);
      block.position.set(pd.x, pd.y * 0.5, pd.z);
      root.add(block);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(pd.w + 0.06, 0.07, pd.d + 0.06), steelMat);
      trim.position.set(pd.x, pd.y - 0.035, pd.z);
      root.add(trim);
    });

    // 4. Overhead industrial bridge crane girder across the colossal 18.4m turbine nave
    const crane = new THREE.Mesh(new THREE.BoxGeometry(roomW - 0.8, 0.95, 1.25), blackSteelMat);
    crane.position.set(0, 15.8, 8.4);
    root.add(crane);
    const craneStripe = new THREE.Mesh(new THREE.BoxGeometry(roomW - 1.2, 0.14, 0.08), hazardMat);
    craneStripe.position.set(0, 15.38, 7.75);
    root.add(craneStripe);
  }

  // 4. Structural Columns / Pillars matching venue.pillars
  venue.pillars.forEach(({ x, z, r }) => {
    const pSize = r * (isFriedkreuz ? 2.15 : 1.48);
    const p = new THREE.Mesh(new THREE.BoxGeometry(pSize, ceilY, pSize), isFriedkreuz ? darkConcreteMat : wallMat);
    p.position.set(x, ceilY / 2, z);
    root.add(p);

    const collar = new THREE.Mesh(new THREE.BoxGeometry(pSize + 0.18, isBunker ? 1.1 : 0.85, pSize + 0.18), hazardMat);
    collar.position.set(x, isBunker ? 0.55 : 0.425, z);
    root.add(collar);

    const half = pSize / 2 + 0.02;
    [[-half, -half], [half, -half], [-half, half], [half, half]].forEach(([cx, cz]) => {
      const iron = new THREE.Mesh(new THREE.BoxGeometry(0.1, ceilY, 0.1), blackSteelMat);
      iron.position.set(x + cx, ceilY / 2, z + cz);
      root.add(iron);
    });

    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, ceilY, 6), steelMat);
    pipe.position.set(x + (x < 0 ? half + 0.05 : -(half + 0.05)), ceilY / 2, z);
    root.add(pipe);

    if (isFriedkreuz) {
      // Stark vertical brutalist light slabs bolted straight onto the turbine columns
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 6.2, 0.16),
        new THREE.MeshBasicMaterial({ color: venue.accentHex })
      );
      slab.position.set(x + (x < 0 ? half + 0.12 : -(half + 0.12)), 4.6, z - half * 0.5);
      root.add(slab);
      strips.push(slab);
    }

    const ao = new THREE.Mesh(
      new THREE.PlaneGeometry(pSize * 2.5, pSize * 2.5),
      new THREE.MeshBasicMaterial({ map: textures.contactAO, transparent: true, opacity: 0.72, depthWrite: false })
    );
    ao.rotation.x = -Math.PI / 2;
    ao.position.set(x, 0.015, z);
    root.add(ao);
  });

  // 5. Far Wall ÜTIL Skull Monolith (horizontally stretched banner or concrete stencil) + flanking light strips
  const bannerScale = isFriedkreuz ? 1.52 : isBunker ? 0.88 : 1.0;
  const bannerY = isFriedkreuz ? 9.6 : isBunker ? 4.35 : 5.4;
  if (!isFriedkreuz) {
    const bannerFrame = new THREE.Mesh(new THREE.BoxGeometry(9.5 * bannerScale, 6.5 * bannerScale, 0.3), blackSteelMat);
    bannerFrame.position.set(0, bannerY, venue.farBannerZ + 0.18);
    root.add(bannerFrame);
  }
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(8.8 * bannerScale, 6.0 * bannerScale),
    new THREE.MeshBasicMaterial({
      map: isFriedkreuz ? textures.skullConcrete : textures.skullBanner,
      color: isBunker ? 0xded0b6 : isFriedkreuz ? 0xcfdbe6 : 0xe4dfd4,
    })
  );
  banner.rotation.y = Math.PI;
  banner.position.set(0, bannerY, venue.farBannerZ);
  root.add(banner);

  if (isBunker) {
    // Chain-link grate frame strips flanking banner
    const stripX = [-4.6, 4.6, -8.8, 8.8];
    stripX.forEach((sx) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 5.4, 0.12), new THREE.MeshBasicMaterial({ color: venue.accentHex }));
      strip.position.set(sx, 3.8, venue.farBannerZ + 0.18);
      root.add(strip);
      strips.push(strip);
    });
  } else if (!isFriedkreuz) {
    const span = isMutator ? [6.0, 11.4] : [5.2, 10.4];
    [-span[0], span[0], -span[1], span[1]].forEach((sx) => {
      const hH = isMutator ? 9.6 : 7.8;
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.26, hH, 0.2), blackSteelMat);
      housing.position.set(sx, hH * 0.62, venue.farBannerZ + 0.3);
      root.add(housing);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.14, hH - 0.3, 0.12), new THREE.MeshBasicMaterial({ color: venue.accentHex }));
      strip.position.set(sx, hH * 0.62, venue.farBannerZ + 0.2);
      root.add(strip);
      strips.push(strip);
    });
  } else {
    // FRIEDKREUZ far monolith framing light bars
    [-7.6, 7.6].forEach((sx) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.26, 13.0, 0.18), new THREE.MeshBasicMaterial({ color: venue.accentHex }));
      strip.position.set(sx, 7.8, venue.farBannerZ + 0.1);
      root.add(strip);
      strips.push(strip);
    });
  }

  // 6. Recessed Steel Exit Doors matching venue.exits
  venue.exits.forEach((exitPos, i) => {
    const side = i === 0 ? -1 : 1;
    const wallX = side * (venue.roomMaxX - 0.34);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.9, 2.35), steelMat);
    frame.position.set(wallX, 1.45, exitPos.z);
    root.add(frame);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.65, 2.0), blackSteelMat);
    door.position.set(wallX + (side < 0 ? 0.07 : -0.07), 1.325, exitPos.z);
    root.add(door);
    const pushBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.3), steelMat);
    pushBar.position.set(wallX + (side < 0 ? 0.22 : -0.22), 1.15, exitPos.z);
    root.add(pushBar);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.56), new THREE.MeshBasicMaterial({ map: textures.exitSign }));
    sign.position.set(wallX + (side < 0 ? 0.16 : -0.16), 3.2, exitPos.z);
    sign.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    root.add(sign);
  });

  // 7. Side Bar Alcove
  const barX = venue.roomMinX + 1.2;
  const barCounter = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.15, 6.8), darkConcreteMat);
  barCounter.position.set(barX, 0.575, 1.2);
  root.add(barCounter);
  const barTop = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 7.0), steelMat);
  barTop.position.set(barX, 1.18, 1.2);
  root.add(barTop);
  const barGlow = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 6.5), new THREE.MeshBasicMaterial({ color: isFriedkreuz ? 0x6ea0c8 : 0xc89a2c }));
  barGlow.position.set(barX + 0.68, 1.06, 1.2);
  root.add(barGlow);
  const barLight = addLight(new THREE.PointLight(isFriedkreuz ? 0x5c90bc : 0xd99b2a, isFriedkreuz ? 0.9 : 1.25, 12, 0));
  barLight.position.set(barX + 1.0, 2.4, 1.2);

  // 8. Military Fighter-Jet Cockpit / Club DJ Console on Brutalist Riser (consistent hero anchor!)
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

  // Heavy military hardware materials
  const oliveArmorMat = new THREE.MeshPhongMaterial({
    map: textures.gunMetal,
    color: isBunker ? 0x56543c : isFriedkreuz ? 0x3b484e : 0x424c38,
    specular: 0x526058,
    shininess: 24,
  });
  const anodizedMat = new THREE.MeshPhongMaterial({
    color: 0x151a1f,
    specular: 0x62727e,
    shininess: 42,
  });
  const cockpitPanelMat = new THREE.MeshBasicMaterial({
    map: textures.cockpitPanel,
    color: 0xe6f0ec,
  });
  const hudGlassMat = new THREE.MeshBasicMaterial({
    map: textures.hudGlass,
    color: 0x72ffb8,
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Main armored console bulkhead + recessed flight-deck top plate
  const desk = new THREE.Mesh(new THREE.BoxGeometry(4.1, 1.06, 0.96), boothFrontMat);
  desk.position.set(0, 1.53, -5.28);
  root.add(desk);
  const deckSurface = new THREE.Mesh(new THREE.PlaneGeometry(3.88, 0.80), deckTopMat);
  deckSurface.rotation.x = -Math.PI / 2;
  deckSurface.position.set(0, 2.068, -5.28);
  root.add(deckSurface);

  // Stealth-faceted ballistic glare-shield coaming along front edge (low profile: clears all sightlines!)
  const coaming = new THREE.Mesh(new THREE.BoxGeometry(4.16, 0.10, 0.16), oliveArmorMat);
  coaming.position.set(0, 2.11, -4.84);
  coaming.rotation.x = 0.26;
  root.add(coaming);
  [-1.7, 1.7].forEach((rx) => {
    const lipCheek = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.11, 0.18), steelMat);
    lipCheek.position.set(rx, 2.115, -4.85);
    lipCheek.rotation.x = 0.24;
    root.add(lipCheek);
  });

  // Wrap-around canted Fighter-Jet Avionics Side Wings (angled 25° inward around DJ, clear of usbRiserX = ±2.35!)
  const cockpitStatusMats = [];
  [-1, 1].forEach((side) => {
    const wing = new THREE.Group();
    wing.position.set(side * 1.94, 1.53, -5.54);
    wing.rotation.y = side * 0.44;

    const wingBody = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.04, 0.84), oliveArmorMat);
    wing.add(wingBody);
    const wingTrim = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.88), blackSteelMat);
    wingTrim.position.y = 0.52;
    wing.add(wingTrim);

    // Sloped cockpit instrumentation pod tilted cleanly UP & BACK toward DJ & sniper!
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.14, 0.56), anodizedMat);
    pod.position.set(0, 0.60, 0.04);
    pod.rotation.x = -0.32;
    wing.add(pod);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.44), cockpitPanelMat);
    panel.rotation.order = "YXZ";
    panel.rotation.y = Math.PI;
    panel.rotation.x = -(Math.PI / 2 - 0.32);
    panel.position.set(0, 0.678, 0.02);
    wing.add(panel);

    // Anti-glare avionics sun-hood framing upper front edge of side instrument panel
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.07, 0.10), blackSteelMat);
    hood.position.set(0, 0.74, 0.27);
    wing.add(hood);

    // Physical brushed-metal fighter-jet toggle switches & flip-up RED missile safety covers!
    for (let t = 0; t < 4; t++) {
      const sw = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.010, 0.045, 5), steelMat);
      sw.position.set(-0.18 + t * 0.12, 0.61, -0.28);
      sw.rotation.x = t % 2 === 0 ? 0.35 : -0.35;
      wing.add(sw);
    }
    const redGuardMat = new THREE.MeshBasicMaterial({ color: 0xff3614 });
    [-0.14, 0.14].forEach((gx) => {
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.045, 0.065), redGuardMat);
      guard.position.set(gx, 0.62, -0.18);
      guard.rotation.x = -0.35;
      wing.add(guard);
    });

    // Armored grab-rail handle bolted along outer flank of cockpit wing
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.66, 6), steelMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(side * 0.37, 0.46, 0.0);
    wing.add(rail);

    // Pulsing avionics status lamps
    for (let l = 0; l < 2; l++) {
      const lm = new THREE.MeshBasicMaterial({ color: l === 0 ? 0x38ee8c : 0xff7a1e });
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.025, 0.035), lm);
      lamp.position.set(-0.12 + l * 0.24, 0.66, -0.33);
      wing.add(lamp);
      cockpitStatusMats.push(lm);
    }

    root.add(wing);
  });

  // Armored umbilical cable conduits snaking out rear of console into riser floor junction boxes
  [-1.05, 1.05].forEach((cx) => {
    const jBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.24), oliveArmorMat);
    jBox.position.set(cx, 1.07, -5.92);
    root.add(jBox);
    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx, 1.56, -5.74),
      new THREE.Vector3(cx * 1.06, 1.32, -5.88),
      new THREE.Vector3(cx, 1.12, -5.92),
    ]);
    const cable = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 8, 0.036, 6, false), blackSteelMat);
    root.add(cable);
  });

  // Center 4-Channel Club Mixer Chassis (tactile 3D rotary EQ knobs, faders, crossfader & VU bridge)
  const mixerChassis = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.085, 0.72), anodizedMat);
  mixerChassis.position.set(0, 2.095, -5.28);
  root.add(mixerChassis);
  // Brushed aluminum rack side rails framing mixer
  [-0.49, 0.49].forEach((mx) => {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.10, 0.74), steelMat);
    ear.position.set(mx, 2.10, -5.28);
    root.add(ear);
  });
  // 12 physical 3D rotary EQ knobs + 4 channel fader caps + crossfader
  const knobGeo = new THREE.CylinderGeometry(0.020, 0.023, 0.034, 7);
  const faderCapGeo = new THREE.BoxGeometry(0.056, 0.026, 0.028);
  const faderCaps = [];
  for (let ch = 0; ch < 4; ch++) {
    const kx = -0.30 + ch * 0.20;
    for (let row = 0; row < 3; row++) {
      const knob = new THREE.Mesh(knobGeo, row === 0 ? steelMat : blackSteelMat);
      knob.position.set(kx, 2.15, -5.06 - row * 0.11);
      root.add(knob);
    }
    const fader = new THREE.Mesh(faderCapGeo, ch === 1 || ch === 2 ? steelMat : oliveArmorMat);
    fader.position.set(kx, 2.15, -5.45 - (ch % 2) * 0.07);
    root.add(fader);
    faderCaps.push(fader);
  }
  const crossfader = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.028, 0.062), steelMat);
  crossfader.position.set(0, 2.15, -5.58);
  root.add(crossfader);

  // Translucent Green-Phosphor Fighter-Jet HUD Combiner Glass mounted low above center mixer!
  const hudFrameGroup = new THREE.Group();
  hudFrameGroup.position.set(0, 2.16, -4.93);
  [-0.26, 0.26].forEach((hx) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.14, 0.028), steelMat);
    post.position.set(hx, 0.05, 0);
    hudFrameGroup.add(post);
  });
  const hudBaseBar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.026, 0.042), anodizedMat);
  hudBaseBar.position.set(0, 0.0, 0);
  hudFrameGroup.add(hudBaseBar);
  const hudPane = new THREE.Mesh(new THREE.PlaneGeometry(0.50, 0.21), hudGlassMat);
  hudPane.rotation.order = "YXZ";
  hudPane.rotation.y = Math.PI;
  hudPane.rotation.x = -0.26;
  hudPane.position.set(0, 0.125, -0.02);
  hudFrameGroup.add(hudPane);
  root.add(hudFrameGroup);

  // HERO MILITARY PIECE: Large Fighter-Jet Accelerator / Throttle Quadrant Lever!
  // Mounted at x = +0.58, z = -5.48 (screen-left of mixer, aligned cleanly with DJ's +X palm!)
  const throttleBase = new THREE.Group();
  throttleBase.position.set(0.58, 2.08, -5.48);
  const quadHousing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.48), oliveArmorMat);
  quadHousing.position.y = 0.055;
  throttleBase.add(quadHousing);
  const quadBezel = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.50), steelMat);
  quadBezel.position.y = 0.115;
  throttleBase.add(quadBezel);
  // Dark recessed detent slot down center of throttle quadrant
  const quadSlot = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.04, 0.38), blackSteelMat);
  quadSlot.position.y = 0.122;
  throttleBase.add(quadSlot);
  // Flanking graduated amber/orange thrust scale LEDs along the throttle track
  const throttleLedMats = [];
  for (let i = 0; i < 5; i++) {
    const lm = new THREE.MeshBasicMaterial({ color: i >= 3 ? 0xff3614 : 0xffaa24 });
    const pip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.012, 0.048), lm);
    // z runs from -0.15 (IDLE / pulled back) to +0.15 (AFTERBURNER / slammed forward)
    pip.position.set(-0.075, 0.134, -0.15 + i * 0.075);
    throttleBase.add(pip);
    throttleLedMats.push(lm);
  }
  const afterburnerLampMat = new THREE.MeshBasicMaterial({ color: 0xff3614 });
  const afterburnerLamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.020, 0.042), afterburnerLampMat);
  afterburnerLamp.position.set(0, 0.135, 0.21);
  throttleBase.add(afterburnerLamp);

  // Pivoting heavy fighter-jet accelerator arm & T-bar throttle grip!
  const throttlePivot = new THREE.Group();
  throttlePivot.position.set(0, 0.10, 0);
  // Twin heavy steel linkage struts rising out of the slot
  [-0.045, 0.045].forEach((sx) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.26, 0.042), steelMat);
    arm.position.set(sx, 0.13, 0);
    throttlePivot.add(arm);
  });
  // Contoured black/gunmetal horizontal fighter-jet T-bar throttle handle
  const tGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.24, 10), anodizedMat);
  tGrip.rotation.z = Math.PI / 2;
  tGrip.position.set(0, 0.27, 0.01);
  throttlePivot.add(tGrip);
  // Machined metallic end-caps & bold signal-orange safety detent band
  [-0.12, 0.12].forEach((ex) => {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.040, 0.024, 10), steelMat);
    cap.rotation.z = Math.PI / 2;
    cap.position.set(ex, 0.27, 0.01);
    throttlePivot.add(cap);
  });
  const detentStripe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.039, 0.039, 0.048, 10),
    new THREE.MeshBasicMaterial({ color: 0xff3614 })
  );
  detentStripe.rotation.z = Math.PI / 2;
  detentStripe.position.set(0, 0.27, 0.01);
  throttlePivot.add(detentStripe);
  // Tactical finger-lift afterburner trigger paddle on front of grip
  const triggerPaddle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.024), steelMat);
  triggerPaddle.position.set(0, 0.23, 0.048);
  throttlePivot.add(triggerPaddle);
  throttleBase.add(throttlePivot);
  root.add(throttleBase);

  // Twin Military-Spec CDJ Decks (armored flight bumpers, rotating platters, tilted waveform screens!)
  const cdjPlatters = [];
  const cdjScreenMats = [];
  [-1.28, 1.28].forEach((cx) => {
    const cdjBody = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.095, 0.66), anodizedMat);
    cdjBody.position.set(cx, 2.095, -5.28);
    root.add(cdjBody);
    // Protective brushed-steel side bumper bars (military rack guards)
    [-0.41, 0.41].forEach((bx) => {
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.11, 0.64), steelMat);
      bumper.position.set(cx + bx, 2.11, -5.28);
      root.add(bumper);
    });

    // Rotating jog platter group with live beat-synced orange tempo marker!
    const platterGroup = new THREE.Group();
    platterGroup.position.set(cx, 2.15, -5.33);
    const jog = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.225, 0.042, 14), steelMat);
    platterGroup.add(jog);
    const jogCenter = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.046, 12), blackSteelMat);
    platterGroup.add(jogCenter);
    const jogMarker = new THREE.Mesh(
      new THREE.BoxGeometry(0.026, 0.050, 0.095),
      new THREE.MeshBasicMaterial({ color: 0xff451f })
    );
    jogMarker.position.set(0, 0.004, 0.145);
    platterGroup.add(jogMarker);
    root.add(platterGroup);
    cdjPlatters.push(platterGroup);

    const jogGlow = new THREE.Mesh(
      new THREE.TorusGeometry(0.21, 0.013, 5, 16),
      new THREE.MeshBasicMaterial({ color: 0xe8e2d8 })
    );
    jogGlow.rotation.x = Math.PI / 2;
    jogGlow.position.set(cx, 2.158, -5.33);
    root.add(jogGlow);

    // Tilted tactical waveform LCD display angled UP & BACK toward DJ & sniper!
    const scrFrame = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.15, 0.045), blackSteelMat);
    scrFrame.position.set(cx, 2.195, -5.02);
    scrFrame.rotation.x = 0.52;
    root.add(scrFrame);
    const scrMat = new THREE.MeshBasicMaterial({
      map: textures.cdjScreen,
      color: cx < 0 ? 0xffd0b0 : 0xc0ffe2,
    });
    const scrGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.105), scrMat);
    scrGlow.rotation.order = "YXZ";
    scrGlow.rotation.y = Math.PI;
    scrGlow.rotation.x = -0.52;
    scrGlow.position.set(cx, 2.208, -5.048);
    root.add(scrGlow);
    cdjScreenMats.push(scrMat);

    // Tactile backlit PLAY / CUE buttons
    const playPad = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.024, 0.06), new THREE.MeshBasicMaterial({ color: 0x38ee8c }));
    playPad.position.set(cx - 0.25, 2.148, -5.52);
    root.add(playPad);
    const cuePad = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.024, 0.06), new THREE.MeshBasicMaterial({ color: 0xff8c24 }));
    cuePad.position.set(cx - 0.14, 2.148, -5.52);
    root.add(cuePad);
  });

  // Upgraded armored wedge booth monitors with steel roll-cages
  const wooferMeshes = [];
  [-2.74, 2.74].forEach((mx) => {
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.16, 0.38, 6), oliveArmorMat);
    stand.position.set(mx, 1.19, -5.68);
    root.add(stand);
    const mon = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.70, 0.62), speakerMat);
    mon.position.set(mx, 1.58, -5.68);
    mon.rotation.y = mx < 0 ? 0.56 : -0.56;
    mon.rotation.x = -0.22;
    root.add(mon);
    const cage = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.05, 0.66), steelMat);
    cage.position.set(mx, 1.94, -5.68);
    cage.rotation.y = mx < 0 ? 0.56 : -0.56;
    cage.rotation.x = -0.22;
    root.add(cage);
    wooferMeshes.push(mon);
  });

  // Crisp recessed 8-channel stereo LED VU meter bridge on center mixer
  const eqBars = [];
  const eqBarGeo = new THREE.BoxGeometry(0.036, 0.018, 0.17);
  for (let i = 0; i < 8; i++) {
    const barCol = i >= 6 ? 0xff3614 : i >= 4 ? 0xffa824 : 0x3ce88c;
    const m = new THREE.MeshBasicMaterial({ color: barCol });
    const bar = new THREE.Mesh(eqBarGeo, m);
    bar.position.set(-0.28 + i * 0.08, 2.144, -5.30);
    root.add(bar);
    eqBars.push(bar);
  }

  const boothAlertMat = new THREE.MeshBasicMaterial({ color: venue.accentHex, transparent: true, opacity: 0.25 });
  const boothAlertStrip = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.075, 0.10), boothAlertMat);
  boothAlertStrip.position.set(0, 2.05, -4.78);
  root.add(boothAlertStrip);

  // 9. Front Crowd Barrier Rail (built around venue.breachGaps!)
  const [gapL, gapR] = venue.breachGaps;
  const gHalf = 0.44;
  [
    [-4.8, gapL - gHalf],
    [gapL + gHalf, -0.45],
    [0.45, gapR - gHalf],
    [gapR + gHalf, 4.8],
  ].forEach(([x0, x1]) => {
    const w = x1 - x0;
    if (w < 0.2) return;
    const cx = (x0 + x1) / 2;
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, w, 6), steelMat);
    topBar.rotation.z = Math.PI / 2;
    topBar.position.set(cx, 1.12, venue.barrierZ);
    root.add(topBar);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(w, 0.92, 0.06), blackSteelMat);
    panel.position.set(cx, 0.56, venue.barrierZ);
    root.add(panel);
    [x0 + 0.08, x1 - 0.08].forEach((px) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.12, 0.09), steelMat);
      post.position.set(px, 0.56, venue.barrierZ);
      root.add(post);
    });
  });

  // 10. Subwoofer Stacks (or Berghain 4-Corner Quadraphonic Funktion-One horn arrays in FRIEDKREUZ!)
  if (isFriedkreuz) {
    [
      { x: -8.6, z: -3.2, ry: 0.44, tiers: 3 },
      { x: 8.6, z: -3.2, ry: -0.44, tiers: 3 },
      { x: -8.8, z: 16.4, ry: Math.PI - 0.48, tiers: 4 },
      { x: 8.8, z: 16.4, ry: -Math.PI + 0.48, tiers: 4 },
    ].forEach(({ x, z, ry, tiers }) => {
      const hc = makeHornCluster(speakerMat, steelMat, venue.accentHex, tiers);
      hc.position.set(x, 0, z);
      hc.rotation.y = ry;
      root.add(hc);
      wooferMeshes.push(hc);
    });
  } else {
    const stackX = Math.min(6.2, venue.roomMaxX - 5.4);
    const sideX = venue.roomMaxX - 2.1;
    [
      { x: -stackX, z: -5.2, ry: 0.24, cols: 2, rows: isBunker ? 2 : 3 },
      { x: stackX, z: -5.2, ry: -0.24, cols: 2, rows: isBunker ? 2 : 3 },
      { x: -sideX, z: 7.4, ry: Math.PI / 2 - 0.18, cols: 1, rows: isBunker ? 2 : 3 },
      { x: sideX, z: 7.4, ry: -Math.PI / 2 + 0.18, cols: 1, rows: isBunker ? 2 : 3 },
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
  }

  // 11. Sniper Catwalk Scaffold OR Continuous U-Shaped Mezzanine Gallery (MUTATOR & FRIEDKREUZ!)
  const scaffold = new THREE.Group();
  if (venue.catwalk) {
    const cw = venue.catwalk;
    const deckY = cw.scaffoldY - 0.14;
    const deckH = isFriedkreuz ? 0.24 : 0.20;
    const deckMat = isFriedkreuz ? darkConcreteMat : grateMat;
    // Inner lip sits just 0.46m inside the camera rail so looking down onto the dancefloor is 100% open!
    const innerEdgeAbs = cw.cornerX - 0.46;
    const backFrontZ = cw.backZ + 0.48;
    const backDepth = Math.max(2.0, backFrontZ - (venue.roomMinZ + 0.25));
    const backDeckZ = backFrontZ - backDepth * 0.5;
    const backW = (venue.roomMaxX - 0.25) * 2;

    // Rear transverse balcony deck connecting Left & Right galleries behind DJ
    const backDeck = new THREE.Mesh(new THREE.BoxGeometry(backW, deckH, backDepth), deckMat);
    backDeck.position.set(0, deckY, backDeckZ);
    scaffold.add(backDeck);
    const backLip = new THREE.Mesh(new THREE.BoxGeometry(innerEdgeAbs * 2, 0.08, 0.10), isFriedkreuz ? steelMat : hazardMat);
    backLip.position.set(0, cw.scaffoldY + 0.02, backFrontZ - 0.04);
    scaffold.add(backLip);

    // Left (+X) and Right (-X) continuous side balconies extending down the club walls!
    const wingStartZ = backFrontZ;
    const wingEndZ = cw.wingMaxZ + 1.6;
    const wingLen = Math.max(4.0, wingEndZ - wingStartZ);
    const wingCenterZ = (wingStartZ + wingEndZ) * 0.5;
    const wingW = Math.max(1.8, (venue.roomMaxX - 0.25) - innerEdgeAbs);
    const wingCenterXAbs = innerEdgeAbs + wingW * 0.5;

    [-1, 1].forEach((side) => {
      const wingDeck = new THREE.Mesh(new THREE.BoxGeometry(wingW, deckH, wingLen), deckMat);
      wingDeck.position.set(side * wingCenterXAbs, deckY, wingCenterZ);
      scaffold.add(wingDeck);
      const innerEdgeX = side * innerEdgeAbs;
      const wingLip = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, wingLen), isFriedkreuz ? steelMat : hazardMat);
      wingLip.position.set(innerEdgeX, cw.scaffoldY + 0.02, wingCenterZ);
      scaffold.add(wingLip);
      // Support columns tucked underneath the gallery wings
      [wingStartZ + 0.4, wingCenterZ, wingEndZ - 0.5].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.20, cw.scaffoldY - 0.14, 0.20), blackSteelMat);
        leg.position.set(side * (innerEdgeAbs + 0.18), (cw.scaffoldY - 0.14) * 0.5, lz);
        scaffold.add(leg);
      });
    });
  } else {
    const scaffW = (venue.scaffoldMaxX - venue.scaffoldMinX) + 1.6;
    const scaffZ = venue.eyeZ - 0.85;
    const scaffDeck = new THREE.Mesh(new THREE.BoxGeometry(scaffW, 0.22, 2.8), grateMat);
    scaffDeck.position.set(0, venue.scaffoldY - 0.11, scaffZ);
    scaffold.add(scaffDeck);
    const frontLip = new THREE.Mesh(new THREE.BoxGeometry(scaffW, 0.1, 0.14), hazardMat);
    frontLip.position.set(0, venue.scaffoldY + 0.12, scaffZ + 1.32);
    scaffold.add(frontLip);
    [-scaffW / 2 + 0.2, 0, scaffW / 2 - 0.2].forEach((px) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.08), steelMat);
      post.position.set(px, venue.scaffoldY + 0.08, scaffZ + 1.32);
      scaffold.add(post);
    });
    [-scaffW / 2 + 0.2, scaffW / 2 - 0.2].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, venue.scaffoldY, 0.18), blackSteelMat);
      leg.position.set(lx, venue.scaffoldY / 2, scaffZ + 1.3);
      scaffold.add(leg);
    });
  }
  root.add(scaffold);

  // 12. Open Cross-Braced Metal Lattice Trusses
  const trussZs = isFriedkreuz ? [-1.8, 5.8, 13.4, 20.4] : [-1.8, 5.2, venue.roomMaxZ - 5.8];
  trussZs.forEach((tz) => {
    const t = makeLatticeTruss(roomW - 4.0, 0.34, steelMat, "x");
    t.position.set(0, trussY, tz);
    root.add(t);
  });
  const trussSpan = isFriedkreuz ? 26.0 : roomD - 8.5;
  [-venue.roomMaxX + 3.4, venue.roomMaxX - 3.4].forEach((tx) => {
    const t = makeLatticeTruss(trussSpan, 0.34, steelMat, "z");
    t.position.set(tx, trussY, roomCenterZ + 1.8);
    root.add(t);
  });

  // 13. Moving-Head Beams & Volumetric Light Cones
  const movingHeads = [];
  const headSpreadX = Math.min(7.4, venue.roomMaxX - 4.2);
  const coneLen = isFriedkreuz ? 19.5 : isBunker ? 10.5 : 13.5;
  const headDefs = [
    { x: -headSpreadX, z: trussZs[0], color: 0xe8e2d8, basePitch: -0.35, phase: 0.0 },
    { x: headSpreadX, z: trussZs[0], color: venue.accentHex, basePitch: -0.38, phase: 1.4 },
    { x: -headSpreadX * 0.62, z: trussZs[1], color: 0xbacbd6, basePitch: -0.1, phase: 2.3 },
    { x: headSpreadX * 0.62, z: trussZs[1], color: 0xe8e2d8, basePitch: -0.12, phase: 3.7 },
    { x: -headSpreadX, z: trussZs[trussZs.length - 1], color: venue.accentHex, basePitch: 0.2, phase: 4.8 },
    { x: headSpreadX, z: trussZs[trussZs.length - 1], color: 0xe8e2d8, basePitch: 0.22, phase: 5.5 },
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
    const cone = makeBeamCone(def.color, coneLen, isFriedkreuz ? 2.9 : 2.35, 0.068);
    cone.position.y = -0.18;
    pivot.add(cone);
    root.add(pivot);
    movingHeads.push({ pivot, cone, lens, def });
  });

  // 14. Ceiling Strobe Fixtures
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

  // 15. Drifting Low-Lying Fog Cards
  const hazeCanvas = document.createElement("canvas");
  hazeCanvas.width = 64;
  hazeCanvas.height = 64;
  const hCtx = hazeCanvas.getContext("2d");
  const grad = hCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  const hazeRgb = isBunker ? "190,175,148" : isFriedkreuz ? "168,192,216" : isMutator ? "162,184,210" : "170,185,192";
  grad.addColorStop(0, `rgba(${hazeRgb},0.22)`);
  grad.addColorStop(1, `rgba(${hazeRgb},0)`);
  hCtx.fillStyle = grad;
  hCtx.fillRect(0, 0, 64, 64);
  const hazeTex = new THREE.CanvasTexture(hazeCanvas);

  const fogPlanes = [];
  const fogCount = isFriedkreuz ? 22 : 16;
  for (let i = 0; i < fogCount; i++) {
    const mat = new THREE.MeshBasicMaterial({
      map: hazeTex,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(11, 5.5), mat);
    plane.position.set(
      (Math.random() - 0.5) * (roomW - 8),
      1.2 + Math.random() * (isFriedkreuz ? 4.4 : 2.8),
      -2.0 + Math.random() * (venue.floorMaxZ + 1.0)
    );
    root.add(plane);
    fogPlanes.push({
      mesh: plane,
      baseX: plane.position.x,
      speed: 0.15 + Math.random() * 0.25,
      phase: Math.random() * Math.PI * 2,
    });
  }

  // 16. Venue Baseline Lighting (all decay = 0; dark Silent Hill warehouse with crisp face-catching chiaroscuro)
  const hemiSky = isBunker ? 0x605444 : isMutator ? 0x52687c : isFriedkreuz ? 0x485a6a : 0x4b524c;
  const hemiLight = addLight(new THREE.HemisphereLight(hemiSky, 0x090b0b, isMutator ? 0.46 : 0.38));
  // Lower front-quarter moody key light aimed into crowd faces so eyes, noses, cheekbones & hands read crisply!
  const archFill = addLight(new THREE.DirectionalLight(isBunker ? 0xb49674 : isFriedkreuz ? 0x9cb2c6 : 0xafa99a, 0.88));
  archFill.position.set(-4.5, 5.4, -14);
  // Subtle smoky cool rim behind crowd to carve silhouettes off the dark fog wall
  const crowdRim = addLight(new THREE.DirectionalLight(isFriedkreuz ? 0x9ab4cc : 0x8c9898, 0.44));
  crowdRim.position.set(8, 10, 18);
  // Low front-of-booth stage bounce lighting crowd faces & hands across the dancefloor
  const floorFill = addLight(new THREE.PointLight(isBunker ? 0xcfa064 : isFriedkreuz ? 0x9cb8d4 : 0xc8b298, 0.96, isFriedkreuz ? 48 : 36, 0));
  floorFill.position.set(0, 2.95, -2.8);

  const djSpot = addLight(new THREE.SpotLight(0xf0e9dc, 2.45, 24, Math.PI / 2.8, 0.72, 0));
  djSpot.position.set(0, Math.min(7.2, ceilY - 0.45), -4.2);
  djSpot.target.position.set(0, 1.85, -6.20);
  scene.add(djSpot.target);
  lights.push(djSpot.target);

  // Neutral cool-bone overhead rear rim so Forest's standard black bomber & pumping arms pop cleanly against dark riser!
  const djRim = addLight(new THREE.PointLight(isFriedkreuz ? 0xa6c8e4 : isBunker ? 0xe0ba84 : 0xd6d2c8, 2.35, 13, 0));
  djRim.position.set(0, 3.6, -7.9);
  const boothBounce = addLight(new THREE.PointLight(isBunker ? 0xe0ac64 : isFriedkreuz ? 0x8cb4d4 : 0xd8ae8a, 1.15, 8.0, 0));
  boothBounce.position.set(0, 2.85, -5.25);

  const leftWash = addLight(new THREE.PointLight(venue.accentHex, 0.35, isFriedkreuz ? 42 : 28, 0));
  leftWash.position.set(-6.2, Math.min(6.4, ceilY - 0.9), isFriedkreuz ? 9.5 : 5.2);
  const rightWash = addLight(new THREE.PointLight(isFriedkreuz ? 0xbfd8f2 : 0xb8ceda, 0.35, isFriedkreuz ? 42 : 28, 0));
  rightWash.position.set(6.2, Math.min(6.4, ceilY - 0.9), isFriedkreuz ? 9.5 : 5.2);

  const strobeLight = addLight(new THREE.PointLight(0xffffff, 0, isFriedkreuz ? 58 : 42, 0));
  strobeLight.position.set(0, Math.min(8.2, ceilY - 0.65), isFriedkreuz ? 8.0 : 3.0);

  const bannerLight = addLight(new THREE.PointLight(isFriedkreuz ? 0xcfe4f8 : 0xe8e2d8, isFriedkreuz ? 1.85 : 1.25, isFriedkreuz ? 28 : 22, 0));
  bannerLight.position.set(0, bannerY + 0.2, venue.farBannerZ - 3.6);

  return {
    root,
    lights,
    venue,
    strips,
    wooferMeshes,
    eqBars,
    throttlePivot,
    throttleLedMats,
    afterburnerLampMat,
    hudGlassMat,
    cdjPlatters,
    cdjScreenMats,
    cockpitStatusMats,
    crossfader,
    boothAlertMat,
    movingHeads,
    strobeBars,
    fogPlanes,
    rotatingBeacons,
    mutatorRing,
    mutatorRingMat,
    hemiLight,
    floorFill,
    djSpot,
    djRim,
    boothBounce,
    leftWash,
    rightWash,
    strobeLight,
    bannerLight,
  };
}

export function buildClub(scene, textures, initialVenue = VENUES.warehouse) {
  let state = null;
  const tmpColor = new THREE.Color();

  const DMX_PRESETS = [
    [0.58, -0.26],
    [-0.56, 0.08],
    [0.02, -0.04],
    [-0.34, 0.24],
  ];

  function setVenue(venue) {
    const target = venue || VENUES.warehouse;
    applyVenueToBounds(target);
    if (state) {
      scene.remove(state.root);
      state.lights.forEach((l) => scene.remove(l));
      disposeGroup(state.root, textures);
    }
    state = buildVenueContents(scene, textures, target);
    return target;
  }

  setVenue(initialVenue);

  function update(audioState, level, elapsedSec, rusherAlert = 0, camera, fxOpts = {}) {
    if (!state) return;
    const {
      venue, strips, wooferMeshes, eqBars,
      throttlePivot, throttleLedMats, afterburnerLampMat, hudGlassMat,
      cdjPlatters, cdjScreenMats, cockpitStatusMats, crossfader,
      boothAlertMat,
      movingHeads, strobeBars, fogPlanes, rotatingBeacons,
      mutatorRing, mutatorRingMat,
      hemiLight, floorFill, djSpot, djRim, boothBounce,
      leftWash, rightWash, strobeLight, bannerLight,
    } = state;
    const { beat, bar, kickEnv, hatEnv, energy, isDrop, beatPhase } = audioState;
    const { eqKill = false, flood = false, lowStrobe = false, usbHijack = 0, encoreRed = false, djConsole = null } = fxOpts;
    const accentHex = encoreRed ? 0xff1e00 : (level?.venueAccent ? venue.accentHex : (level?.accentHex ?? venue.accentHex));
    const beatInBar = ((beat % 4) + 4) % 4;
    const barIn8 = ((bar % 8) + 8) % 8;
    const beatFloat = beat + beatPhase;
    const alarmActive = rusherAlert > 0.35 || usbHijack > 0.1 || encoreRed;

    const fogMult = venue.fogMult || 1.0;
    const baseFog = ((level ? level.fogDensity : 0.032) + (isDrop ? level?.fogDropBoost || 0.012 : 0)) * fogMult;
    // [C] AIR CANNON slashes room fog down to 16% so back-row targets read crystal-clear!
    const targetFog = flood ? baseFog * 0.16 : baseFog;
    if (scene.fog) {
      scene.fog.density += (targetFog - scene.fog.density) * (flood ? 0.28 : 0.06);
    }

    const bump = eqKill ? 1.0 : 1 + kickEnv * 0.06;
    wooferMeshes.forEach((m) => {
      m.scale.set(bump, 1, bump);
    });

    eqBars.forEach((barMesh, i) => {
      const env = eqKill ? 0.05 : (i % 2 === 0 ? kickEnv : hatEnv);
      const h = eqKill ? 0.14 : 0.20 + env * (0.95 + energy * 1.15) * (0.68 + ((i * 3) % 4) * 0.14);
      barMesh.scale.set(1, 1, h);
    });

    // Fighter-jet cockpit DJ console live actuation: throttle lever, afterburner LEDs, HUD & spinning CDJs!
    const leverPos = djConsole?.leverPos != null ? djConsole.leverPos : (eqKill ? 0.08 : isDrop ? 0.92 : 0.56);
    if (throttlePivot) {
      // -0.58 rad (pulled back toward DJ) -> +0.62 rad (slammed forward into afterburner!)
      throttlePivot.rotation.x = -0.58 + leverPos * 1.20;
    }
    if (throttleLedMats) {
      throttleLedMats.forEach((lm, idx) => {
        const thresh = idx / 4.4;
        const lit = leverPos >= thresh;
        const baseHex = idx >= 3 ? 0xff3614 : 0xffaa24;
        lm.color.setHex(baseHex).multiplyScalar(lit ? (0.85 + kickEnv * 0.35) : 0.12);
      });
    }
    if (afterburnerLampMat) {
      const abHot = leverPos > 0.72 && !eqKill;
      const abBlink = abHot ? (0.75 + kickEnv * 0.55) : (alarmActive ? (Math.sin(elapsedSec * 18) > 0 ? 1.2 : 0.15) : 0.14);
      afterburnerLampMat.color.setHex(abHot || alarmActive ? 0xff3614 : 0x552214).multiplyScalar(abBlink);
    }
    if (hudGlassMat) {
      hudGlassMat.color.setHex(alarmActive ? 0xff3614 : eqKill ? 0x265a44 : (leverPos > 0.78 ? 0xa8ffd2 : 0x5effa8));
      hudGlassMat.opacity = eqKill ? 0.22 : (0.40 + kickEnv * 0.24 + (isDrop ? 0.12 : 0));
    }
    if (cdjPlatters) {
      cdjPlatters.forEach((pl, idx) => {
        pl.rotation.y = -(beatFloat * (idx === 0 ? 1.57 : 1.57) + idx * 1.1);
      });
    }
    if (cdjScreenMats) {
      cdjScreenMats.forEach((sm, idx) => {
        const pulse = eqKill ? 0.35 : (0.78 + (idx === 0 ? kickEnv : hatEnv) * 0.32);
        sm.color.setHex(alarmActive ? 0xff3a22 : (idx === 0 ? 0xffd2b8 : 0xc6ffe4)).multiplyScalar(pulse);
      });
    }
    if (cockpitStatusMats) {
      cockpitStatusMats.forEach((cm, idx) => {
        const on = eqKill ? false : ((beatInBar + idx) % 2 === 0 || isDrop);
        cm.color.setHex(alarmActive ? 0xff2810 : idx % 2 === 0 ? 0x38ee8c : 0xff7a1e).multiplyScalar(on ? 1.0 : 0.24);
      });
    }
    if (crossfader) {
      crossfader.position.x = audioState.crossfadeActive
        ? Math.sin(elapsedSec * 1.8) * 0.16
        : Math.sin(beatFloat * 0.25) * 0.04;
    }

    // BÜNKER rotating amber warning beacons
    if (rotatingBeacons.length) {
      rotatingBeacons.forEach((b) => {
        const pulse = eqKill ? 0.08 : (alarmActive ? (Math.sin(elapsedSec * 20 + b.phase) > 0 ? 1.0 : 0.12) : 0.35 + Math.max(0, Math.sin(elapsedSec * 3.4 + b.phase)) * 0.75);
        b.mat.color.setHex(alarmActive ? 0xff2810 : 0xffa824).multiplyScalar(pulse);
        b.light.color.setHex(alarmActive ? 0xff2208 : 0xff9a18);
        b.light.intensity = pulse * (isDrop ? 1.6 : 0.95);
      });
    }

    // MUTATOR floating circular LED ring sculpture
    if (mutatorRing && mutatorRingMat) {
      mutatorRing.rotation.z = Math.sin(elapsedSec * 0.45) * 0.09;
      mutatorRing.rotation.x = Math.cos(elapsedSec * 0.32) * 0.06;
      mutatorRingMat.color.setHex(eqKill ? 0x1a1e24 : flood ? 0xf6f8ff : accentHex);
    }

    const eighthStep = Math.floor(beatFloat * 2);
    const sixteenthFlash = Math.floor(beatFloat * 4) % 2 === 0;
    const hardKick = beatPhase < 0.14 ? 1 : 0;
    const isBuildFill = (bar % 4 === 3) && beatInBar >= 2;
    const isBlinderProg = !isDrop && (barIn8 === 6 || barIn8 === 7);

    let strobeFire = 0;
    if (flood) {
      // Air Cannon gives a crisp steady visibility wash (no seizure strobe!)
      strobeFire = lowStrobe ? 0.35 : 0.48;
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

    tmpColor.setHex(alarmActive ? 0xff1e00 : flood ? 0xf6f8ff : accentHex);
    strips.forEach((s, idx) => {
      if (eqKill) {
        s.material.color.setHex(accentHex).multiplyScalar(0.08);
      } else if (strobeFire > 0.2) {
        s.material.color.setHex(alarmActive ? 0xff1e00 : 0xf4f2ee).multiplyScalar(1.35);
      } else if (isBlinderProg) {
        const leftOn = eighthStep % 2 === 0;
        const isLeft = idx % 2 === 0;
        s.material.color.copy(tmpColor).multiplyScalar((isLeft === leftOn) ? 1.25 : 0.04);
      } else {
        const isChase = idx % 4 === beatInBar || (strips.length - 1 - (idx % strips.length)) === beatInBar;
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
          : (isDrop ? 0.55 : 0.82) + hardKick * (isDrop ? 2.8 : 1.35);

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
      if (rusherAlert > 0.35 || usbHijack > 0.1) {
        goalZ = isLeft ? -0.45 : 0.45;
        goalX = pairIdx === 0 ? -0.25 : pairIdx === 1 ? -0.58 : -0.78;
      } else if (flood) {
        goalZ = sideSign * 0.14;
        goalX = def.basePitch;
      } else if (barIn8 < 2 && !isDrop) {
        goalZ = sideSign * (0.48 + pairIdx * 0.12);
        goalX = def.basePitch - 0.08;
      } else {
        goalZ = targetZ * sideSign * (pairIdx === 1 ? -1 : 1);
        goalX = def.basePitch + targetX * (pairIdx === 2 ? 0.65 : 1.0);
      }

      const snapRate = alarmActive ? 0.45 : isDrop ? 0.55 : 0.34;
      pivot.rotation.z += (goalZ - pivot.rotation.z) * snapRate;
      pivot.rotation.x += (goalX - pivot.rotation.x) * snapRate;

      let shutter = 0;
      if (eqKill) shutter = 0.02;
      else if (flood) shutter = lowStrobe ? 0.95 : (strobeFire > 0.2 ? 1.0 : 0.12);
      else if (alarmActive) shutter = strobeFire > 0.2 ? 1.0 : 0.08;
      else if (strobeFire > 0.2) shutter = 1.0;
      else if (isBlinderProg || isBuildFill) shutter = (isLeft === (eighthStep % 2 === 0)) ? 1.0 : 0.015;
      else if (isDrop) shutter = hardKick ? 0.92 : ((eighthStep + (isLeft ? 0 : 1)) % 2 === 0 ? 0.42 : 0.015);
      else if (barIn8 < 2) shutter = 0.24 + hardKick * 0.36;
      else shutter = (isLeft === (beatInBar % 2 === 0)) ? (hardKick ? 0.86 : 0.30) : 0.04;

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

    strobeLight.color.setHex(alarmActive ? 0xff1e00 : 0xf4f8ff);
    strobeLight.intensity = strobeFire * (lowStrobe ? 10.0 : 28.0);
    strobeBars.forEach((b, i) => {
      const lit = strobeFire > 0.15 && (flood || isDrop || alarmActive || i === beatInBar % 3);
      b.material.color.setHex(lit ? (alarmActive ? 0xff2810 : 0xffffff) : 0x101417);
    });

    const leftOn = isBlinderProg ? (eighthStep % 2 === 0) : (beatInBar % 2 === 0);
    leftWash.color.setHex(alarmActive ? 0xff1e00 : accentHex);
    rightWash.color.setHex(alarmActive ? 0xff1e00 : (venue.id === "friedkreuz" ? 0xbfd8f2 : 0xb8ceda));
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

    djSpot.intensity = eqKill ? 1.8 : (2.25 + kickEnv * (isDrop ? 1.1 : 0.6));
    djRim.color.setHex(alarmActive ? 0xff2a14 : venue.id === "friedkreuz" ? 0xa6c8e4 : venue.id === "bunker" ? 0xe0ba84 : 0xd6d2c8);
    djRim.intensity = eqKill ? 1.7 : (2.15 + kickEnv * (isDrop ? 1.45 : 0.65));
    boothBounce.intensity = eqKill ? 0.72 : (0.95 + kickEnv * 0.55);

    hemiLight.intensity = eqKill ? 0.24 : (flood ? 0.78 : (strobeFire > 0.2 ? 0.64 : (venue.id === "mutator" ? 0.46 : 0.38)));
    floorFill.intensity = eqKill ? 0.36 : (flood ? 1.55 : (0.86 + hardKick * (isDrop ? 0.85 : 0.40)));

    if (rusherAlert > 0.35 || usbHijack > 0.1) {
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
      fp.mesh.material.opacity = flood ? baseOp * 0.10 : eqKill ? baseOp * 0.55 : baseOp;
      if (camera) {
        fp.mesh.lookAt(camera.position);
      }
    });
  }

  return {
    get root() { return state?.root; },
    get venue() { return state?.venue; },
    setVenue,
    update,
  };
}
