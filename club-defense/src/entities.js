import * as THREE from "../vendor/three.module.min.js";
import { CLUB_BOUNDS } from "./club.js";
import {
  createBouncerAvatar,
  createCrowdDancer,
  resetCrowdLookDeck,
  updatePlurRainbowEffect,
} from "./avatars.js";
import { applyPose, pickNextDance, sampleDancePose, sampleSpecialPose } from "./dances.js";
import { ENEMY_TYPES, POWERUP_TYPES } from "./levels.js";

/**
 * Crowd, Enemy AI (Yapper contagion rings, Camerabug charge/interrupt,
 * Attention Seekers, Drink Spillers with hazardous puddles, Deck Rushers with
 * knockback), overhead spotlight pin FX, crowd shaming ripple, and Bouncer AI.
 */

function setRigScale(rig, mult = 1.0) {
  const sx = (rig.baseScaleX || 1.0) * mult;
  const sy = (rig.baseScaleY || 1.0) * mult;
  const sz = (rig.baseScaleZ || 1.0) * mult;
  rig.root.scale.set(sx, sy, sz);
}

function dist2D(ax, az, bx, bz) {
  return Math.hypot(ax - bx, az - bz);
}

function insidePillar(x, z, pad = 0.85) {
  return CLUB_BOUNDS.pillars.some((p) => dist2D(x, z, p.x, p.z) < p.r + pad);
}

function nearestExit(pos) {
  const e0 = CLUB_BOUNDS.exits[0];
  const e1 = CLUB_BOUNDS.exits[1];
  return dist2D(pos.x, pos.z, e0.x, e0.z) <= dist2D(pos.x, pos.z, e1.x, e1.z) ? e0 : e1;
}

const PLUR_LINES = [
  "THAT DROP SUCKED!",
  "WHO HAS MOLLY?",
  "WHERE'S THE EDM STAGE?",
  "WHO IS THIS GUY?",
  "PLAY JOHN SUMMIT!",
  "IT'S TOO DARK IN HERE!",
  "DOES THIS SONG HAVE WORDS?",
  "MY FEET HURT!",
];

function pickWeightedEnemy(weights, isDrop = false) {
  const entries = Object.entries(weights)
    .filter(([, w]) => w > 0)
    .map(([id, w]) => {
      let mult = 1.0;
      if (isDrop) {
        if (id === "deck_rusher") mult = 1.9;
        else if (id === "wannabe_dj") mult = 1.6;
        else if (id === "attention_seeker") mult = 1.75;
        else if (id === "creep") mult = 1.3;
        else if (id === "pic_taker") mult = 1.45;
        else if (id === "drink_spiller") mult = 1.3;
        else if (id === "the_plow") mult = 1.2;
        else if (id === "mosh_bro") mult = 1.45;
        else if (id === "wired") mult = 1.35;
        else if (id === "fan_clacker") mult = 1.15;
        else if (id === "plur_raver") mult = 1.1;
        else if (id === "laser_pen") mult = 1.35;
        else if (id === "smoke_blower") mult = 1.15;
        else if (id === "doomscroller") mult = 0.7;
        else if (id === "yapper") mult = 0.6;
      }
      return [id, w * mult];
    });
  const sum = entries.reduce((acc, [, w]) => acc + w, 0);
  let r = Math.random() * sum;
  for (const [id, w] of entries) {
    r -= w;
    if (r <= 0) return id;
  }
  return entries[0]?.[0] || "yapper";
}

function makePinCone(colorHex = 0xf8f4ec) {
  const geo = new THREE.ConeGeometry(1.15, 8.6, 20, 1, true);
  geo.translate(0, -4.3, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: 0 },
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
        float edge = pow(abs(dot(normalize(vNormalV), normalize(vViewPos))), 1.75);
        float vert = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.90, vUv.y);
        gl_FragColor = vec4(uColor, edge * vert * uOpacity);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 8.6;
  return { mesh, mat };
}

export function createClubEntities(scene, textures, callbacks) {
  const group = new THREE.Group();
  scene.add(group);

  const puddleGroup = new THREE.Group();
  scene.add(puddleGroup);

  // Localized 3D Vape Smoke Cloud group (cleared by [C] AIR CANNON!)
  const smokeGroup = new THREE.Group();
  scene.add(smokeGroup);
  const smokeCanvas = document.createElement("canvas");
  smokeCanvas.width = 96;
  smokeCanvas.height = 96;
  const sCtx = smokeCanvas.getContext("2d");
  const sGrad = sCtx.createRadialGradient(48, 48, 6, 48, 48, 44);
  sGrad.addColorStop(0.0, "rgba(198,214,228,0.88)");
  sGrad.addColorStop(0.55, "rgba(148,168,186,0.62)");
  sGrad.addColorStop(1.0, "rgba(110,128,144,0)");
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 96, 96);
  const smokeTex = new THREE.CanvasTexture(smokeCanvas);

  // Floor Score Lure (white-powder ziplock baggie grenade) group
  const lureGroup = new THREE.Group();
  scene.add(lureGroup);

  // Hostile <33% Vibe thrown Cans & Glass Bottles group
  const projGroup = new THREE.Group();
  scene.add(projGroup);

  // Shoot-to-collect Floating Floor Power-Up Pickups (dropped exclusively by WIRED!)
  const powerupGroup = new THREE.Group();
  scene.add(powerupGroup);
  const powerupLabelCache = new Map();

  function getPowerupLabelTex(text, hexColor) {
    const key = `${text}_${hexColor}`;
    if (powerupLabelCache.has(key)) return powerupLabelCache.get(key);
    const c = document.createElement("canvas");
    c.width = 320;
    c.height = 84;
    const ctx = c.getContext("2d");
    const cssHex = `#${hexColor.toString(16).padStart(6, "0")}`;
    ctx.fillStyle = "rgba(6, 10, 14, 0.90)";
    ctx.strokeStyle = cssHex;
    ctx.lineWidth = 5;
    ctx.fillRect(6, 6, 308, 72);
    ctx.strokeRect(6, 6, 308, 72);
    ctx.fillStyle = cssHex;
    ctx.font = "bold 34px Impact, 'Arial Narrow Bold', Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 160, 44, 290);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    powerupLabelCache.set(key, tex);
    return tex;
  }

  // Volumetric emerald Laser Pointer beam (shared world-space cylinder from laser_pen hand -> perch)
  const laserBeamMat = new THREE.MeshBasicMaterial({
    color: 0x36ff68,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  const laserBeamMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 1, 6, 1, true), laserBeamMat);
  laserBeamMesh.visible = false;
  scene.add(laserBeamMesh);

  const laserCoreMat = new THREE.MeshBasicMaterial({
    color: 0xd8ffe4,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const laserCoreMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 1, 6, 1, true), laserCoreMat);
  laserCoreMesh.visible = false;
  scene.add(laserCoreMesh);

  // Reusable overhead spotlight pin + ground shock ring pool (4 concurrent impacts)
  const fxGroup = new THREE.Group();
  scene.add(fxGroup);
  const pinPool = [];
  for (let i = 0; i < 4; i++) {
    const holder = new THREE.Group();
    const { mesh: cone, mat: coneMat } = makePinCone(0xf8f4ec);
    const shockMat = new THREE.MeshBasicMaterial({
      color: 0xf8f4ec,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const shock = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.56, 22), shockMat);
    shock.rotation.x = -Math.PI / 2;
    shock.position.y = 0.05;

    const poolDiscMat = new THREE.MeshBasicMaterial({
      color: 0xfff0d4,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const poolDisc = new THREE.Mesh(new THREE.CircleGeometry(0.88, 20), poolDiscMat);
    poolDisc.rotation.x = -Math.PI / 2;
    poolDisc.position.y = 0.035;

    holder.add(cone, shock, poolDisc);
    holder.visible = false;
    fxGroup.add(holder);
    pinPool.push({ holder, coneMat, shock, shockMat, poolDiscMat, timer: 0, dur: 1.1 });
  }
  let pinCursor = 0;

  function spawnSpotlightPin(x, z, colorHex = 0xf8f4ec, dur = 1.1) {
    const slot = pinPool[pinCursor];
    pinCursor = (pinCursor + 1) % pinPool.length;
    slot.holder.position.set(x, 0, z);
    slot.holder.visible = true;
    slot.coneMat.uniforms.uColor.value.setHex(colorHex);
    slot.coneMat.uniforms.uOpacity.value = 0.34;
    slot.shockMat.color.setHex(colorHex);
    slot.shockMat.opacity = 0.92;
    slot.shock.scale.setScalar(0.5);
    slot.poolDiscMat.color.setHex(colorHex);
    slot.poolDiscMat.opacity = 0.44;
    slot.dur = dur;
    slot.timer = dur;
  }

  const bouncer = createBouncerAvatar(textures);
  bouncer.rig.root.position.set(-10.5, 0, 9.6);
  bouncer.rig.root.rotation.y = Math.PI / 2;
  scene.add(bouncer.rig.root);

  const bouncerState = {
    mode: "patrol",
    targetId: null,
    dispatchBoost: false,
    queue: [],
    patrolIdx: 0,
    patrolPoints: [
      new THREE.Vector3(-9.5, 0, 8.8),
      new THREE.Vector3(-6.2, 0, 1.5),
      new THREE.Vector3(0, 0, -2.1),
      new THREE.Vector3(6.2, 0, 1.5),
      new THREE.Vector3(9.5, 0, 8.8),
    ],
  };

  let dancers = [];
  let puddles = [];
  let smokeClouds = [];
  let activeLures = [];
  let projectiles = [];
  let powerups = [];
  let spawnTimer = 1.0;
  let breatherTimer = 0;
  let lastPhraseBar = -1;
  let lastDanceBpm = 120;
  let camFlashAlpha = 0;
  let laserGlareAlpha = 0;
  let yapAudioCooldown = 0;
  let fanClackCooldown = 0;
  let throwCooldown = 2.0;
  let rallyCount = 0;
  let rallyWindowTimer = 0;
  let nextGroupId = 1;
  let prevIsDrop = false;
  const groupRecruitTimers = new Map();
  const groupCentroids = new Map();

  const _tmpHead = new THREE.Vector3();
  const _tmpPartner = new THREE.Vector3();
  const _tmpDir = new THREE.Vector3();
  const _tmpCamRight = new THREE.Vector3();
  const _tmpCamUp = new THREE.Vector3();
  const _tmpColor = new THREE.Color();
  const _tmpLaserFrom = new THREE.Vector3();
  const _tmpLaserTo = new THREE.Vector3();
  const _tmpLaserMid = new THREE.Vector3();
  const _tmpLaserDir = new THREE.Vector3();
  const _upAxis = new THREE.Vector3(0, 1, 0);

  const LURABLE_TYPES = new Set([
    "yapper",
    "wired",
    "plur_raver",
    "attention_seeker",
    "drink_spiller",
    "doomscroller",
    "fan_clacker",
    "smoke_blower",
    "mosh_bro",
  ]);

  function disposeObject(obj) {
    if (!obj) return;
    obj.traverse?.((ch) => {
      if (ch.geometry && typeof ch.geometry.dispose === "function") ch.geometry.dispose();
      if (ch.material) {
        const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
        mats.forEach((m) => {
          if (typeof m.dispose === "function") m.dispose();
        });
      }
    });
  }

  function clearAll() {
    dancers.forEach((d) => group.remove(d.avatar.rig.root));
    dancers = [];
    puddles.forEach((p) => puddleGroup.remove(p.mesh));
    puddles = [];
    smokeClouds.forEach((c) => {
      smokeGroup.remove(c.group);
      disposeObject(c.group);
    });
    smokeClouds = [];
    activeLures.forEach((l) => {
      lureGroup.remove(l.group);
      disposeObject(l.group);
    });
    activeLures = [];
    projectiles.forEach((p) => {
      projGroup.remove(p.mesh);
      disposeObject(p.mesh);
    });
    projectiles = [];
    powerups.forEach((pu) => {
      powerupGroup.remove(pu.group);
      disposeObject(pu.group);
    });
    powerups = [];
    laserBeamMesh.visible = false;
    laserCoreMesh.visible = false;
    pinPool.forEach((s) => {
      s.timer = 0;
      s.holder.visible = false;
    });
    groupRecruitTimers.clear();
    groupCentroids.clear();
    bouncerState.mode = "patrol";
    bouncerState.targetId = null;
    bouncerState.dispatchBoost = false;
    bouncerState.queue = [];
    bouncerState.patrolPoints = CLUB_BOUNDS.patrolPoints.map((p) => p.clone());
    bouncerState.patrolIdx = 0;
    bouncer.rig.root.position.copy(CLUB_BOUNDS.patrolPoints[0]);
    camFlashAlpha = 0;
    laserGlareAlpha = 0;
    breatherTimer = 0;
    throwCooldown = 2.0;
    rallyCount = 0;
    rallyWindowTimer = 0;
    prevIsDrop = false;
  }

  function populateCrowd(count, initialBpm = 120) {
    clearAll();
    resetCrowdLookDeck();
    lastDanceBpm = initialBpm || 120;
    lastPhraseBar = -1;
    const placed = [];
    const maxHalfW = Math.max(4, CLUB_BOUNDS.floorMaxX - 1.0);
    const podiums = Array.isArray(CLUB_BOUNDS.podiums) ? CLUB_BOUNDS.podiums : [];
    const insidePodium = (px, pz, pad = 0.55) =>
      podiums.some((pd) => Math.abs(px - pd.x) < pd.w * 0.5 + pad && Math.abs(pz - pd.z) < pd.d * 0.5 + pad);

    // Reserve a small curated crew dancing on raised Berghain concrete podiums when present
    const podiumSlots = [];
    podiums.forEach((pd) => {
      const slotsHere = pd.slots || 2;
      for (let s = 0; s < slotsHere; s++) {
        const frac = slotsHere === 1 ? 0 : (s / (slotsHere - 1)) * 2 - 1;
        const px = pd.x + (Math.random() - 0.5) * Math.max(0.2, pd.w * 0.32);
        const pz = pd.z + frac * Math.max(0.35, pd.d * 0.30);
        podiumSlots.push({ x: px, y: pd.y, z: pz });
      }
    });

    for (let i = 0; i < count; i++) {
      let x = 0;
      let y = 0;
      let z = 3;
      let onPodium = false;

      if (i < podiumSlots.length) {
        x = podiumSlots[i].x;
        y = podiumSlots[i].y;
        z = podiumSlots[i].z;
        onPodium = true;
      } else {
        let tries = 0;
        while (tries < 44) {
          const u = Math.pow(Math.random(), 0.85);
          z = CLUB_BOUNDS.floorMinZ + u * (CLUB_BOUNDS.floorMaxZ - CLUB_BOUNDS.floorMinZ - 0.6);
          const halfW = maxHalfW - (1 - u) * 1.4;
          x = (Math.random() * 2 - 1) * halfW;
          const tooClose = placed.some((p) => dist2D(x, z, p.x, p.z) < 1.18);
          if (!insidePillar(x, z, 0.95) && !insidePodium(x, z, 0.5) && !tooClose) break;
          tries++;
        }
      }
      placed.push({ x, z });

      const zone = onPodium
        ? "rail"
        : z < 2.2
          ? "rail"
          : z < (CLUB_BOUNDS.floorMaxZ * 0.62) && Math.abs(x) < maxHalfW * 0.78
            ? "mid"
            : "edge";
      const avatar = createCrowdDancer(i, textures);
      avatar.rig.root.position.set(x, y, z);
      const baseYaw = Math.atan2(-x, -6.3 - z) + (Math.random() - 0.5) * 0.55;
      avatar.rig.root.rotation.y = baseYaw;

      const startDance = pickNextDance(zone, "", lastDanceBpm, false);
      const dancer = {
        id: i,
        avatar,
        zone,
        homeX: x,
        homeY: y,
        homeZ: z,
        onPodium,
        baseYaw,
        currentDance: startDance,
        nextPhraseBars: 4 + Math.floor(Math.random() * 3) * 4,
        phaseOffset: (Math.random() - 0.5) * 0.088, // Human pocket feel (not clone lock!)
        grooveEnergy: 0.86 + Math.random() * 0.36,
        dampRate: 13 + Math.random() * 9,
        dirSign: Math.random() < 0.5 ? 1 : -1,
        seed: Math.random() * Math.PI * 2,
        hypeTimer: 0,
        slipTimer: 0,
        slipCooldown: 0,
        knockbackVx: 0,
        knockbackVz: 0,
        knockbackTimer: 0,
        state: "dancing", // dancing | offending | blinded | shamed | escorted | exiting | gone | shaming_other
        enemyType: null,
        isOffender: false,
        offenderGroupId: null,
        ringBroken: false,
        yapRole: "talk",
        yapSwapTimer: 0,
        phoneCharging: false,
        phoneChargeWarned: false,
        stateTimer: 0,
        flashTimer: 0,
        spillTimer: 0,
        partnerId: null,
        victimId: null,
        harasserId: null,
        harassTimer: 0,
        flankSide: 1,
        hijackWarned: false,
        dispatchedTarget: false,
        friendlyFlashTimer: 0,
        shameTargetPos: null,
        exitPos: null,
        hitHaloTimer: 0,
        breachWarned: false,
        hp: 1,
        maxHp: 1,
        shadesOn: false,
        clackTimer: 0,
        plurLineTimer: 0,
        plurLineIdx: 0,
        wiredBoostTimer: 0,
        armorFlashTimer: 0,
        wanderX: x,
        wanderZ: z,
        wanderTimer: 0,
        laserLockTimer: 0,
        laserWarned: false,
        laserAimTarget: new THREE.Vector3(),
        laserLockPos: new THREE.Vector3(),
        vapeTimer: 0,
        luredByLure: false,
        wasFriendlyFired: false,
        trustLostTimer: 0,
        gatekeepTimer: 0,
        gatekeepSupportGlow: 0,
      };
      dancers.push(dancer);
      group.add(avatar.rig.root);
    }
    spawnTimer = 1.6; // Let the first beat land before the first incident forms
  }

  function spawnSmokeCloud(x, z) {
    if (smokeClouds.length >= 5) {
      const oldest = smokeClouds.shift();
      smokeGroup.remove(oldest.group);
      disposeObject(oldest.group);
    }
    const cg = new THREE.Group();
    cg.position.set(x, 0, z);
    const puffs = [];
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: smokeTex,
        color: i % 2 === 0 ? 0xc2d4e4 : 0x9ab0c4,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      });
      const size = 2.8 + Math.random() * 1.3;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size * 0.85), mat);
      const ox = (Math.random() - 0.5) * 1.9;
      const oy = 1.25 + i * 0.48 + Math.random() * 0.25;
      const oz = (Math.random() - 0.5) * 1.7;
      mesh.position.set(ox, oy, oz);
      cg.add(mesh);
      puffs.push({ mesh, mat, baseX: ox, baseY: oy, baseZ: oz, phase: Math.random() * Math.PI * 2 });
    }
    smokeGroup.add(cg);
    smokeClouds.push({ group: cg, puffs, x, z, age: 0, maxAge: 11.5, blowingOut: false, blowVx: (Math.random() - 0.5) * 8, blowVz: 8.5 });
  }

  function clearSmokeClouds() {
    let count = 0;
    smokeClouds.forEach((c) => {
      if (!c.blowingOut) {
        c.blowingOut = true;
        c.age = Math.max(c.age, c.maxAge - 0.6);
        count++;
      }
    });
    return count;
  }

  function throwFloorScore(originPos, targetPos) {
    const tx = Math.max(CLUB_BOUNDS.floorMinX + 0.9, Math.min(CLUB_BOUNDS.floorMaxX - 0.9, targetPos.x));
    const tz = Math.max(CLUB_BOUNDS.floorMinZ + 0.9, Math.min(CLUB_BOUNDS.floorMaxZ - 0.9, targetPos.z));
    const start = originPos.clone();
    const end = new THREE.Vector3(tx, 0.06, tz);

    const g = new THREE.Group();
    g.position.copy(start);

    // Crisp 3D glowing white-powder ziplock baggie ("FLOOR SCORE" grenade!)
    const bagGroup = new THREE.Group();
    const pouch = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.26, 0.045),
      new THREE.MeshBasicMaterial({ color: 0xeaf4ff, transparent: true, opacity: 0.72, fog: false })
    );
    const powder = new THREE.Mesh(
      new THREE.BoxGeometry(0.20, 0.13, 0.052),
      new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false })
    );
    powder.position.y = -0.045;
    const zipRed = new THREE.Mesh(
      new THREE.BoxGeometry(0.245, 0.028, 0.055),
      new THREE.MeshBasicMaterial({ color: 0xff3614, fog: false })
    );
    zipRed.position.y = 0.085;
    const bagHalo = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 8, 8),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      })
    );
    bagGroup.add(pouch, powder, zipRed, bagHalo);
    bagGroup.position.y = 0.14;
    g.add(bagGroup);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.64, 24), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    g.add(ring);

    lureGroup.add(g);
    activeLures.push({
      group: g,
      bagGroup,
      ring,
      ringMat,
      start,
      end,
      pos: start.clone(),
      flightT: 0,
      flightDur: 0.46,
      landed: false,
      life: 6.8,
      maxLife: 6.8,
    });
  }

  function spawnHostileProjectile(camera) {
    if (projectiles.length >= 2) return;
    const throwers = dancers.filter((d) => d.state === "offending" || d.state === "dancing");
    if (throwers.length === 0) return;
    const offendersOnly = throwers.filter((d) => d.state === "offending");
    const pool = offendersOnly.length > 0 && Math.random() < 0.7 ? offendersOnly : throwers;
    const thrower = pool[Math.floor(Math.random() * pool.length)];
    const sp = thrower.avatar.rig.root.position;
    const start = new THREE.Vector3(sp.x, sp.y + 1.65, sp.z);

    // 80% hurled at DJ Forest / the stage decks, 20% hurled toward the player's perch!
    const aimAtPlayer = camera && Math.random() < 0.22;
    const target = aimAtPlayer
      ? camera.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, -0.25, 0))
      : new THREE.Vector3(
          CLUB_BOUNDS.djPos.x + (Math.random() - 0.5) * 1.4,
          CLUB_BOUNDS.djPos.y + 1.35,
          CLUB_BOUNDS.djPos.z + 0.35
        );

    const kind = Math.random() < 0.55 ? "bottle" : "can";
    const g = new THREE.Group();
    if (kind === "bottle") {
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.095, 0.30, 8),
        new THREE.MeshBasicMaterial({ color: 0x36c858, fog: false })
      );
      const neck = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.075, 0.16, 8),
        new THREE.MeshBasicMaterial({ color: 0x58ee7c, fog: false })
      );
      neck.position.y = 0.22;
      g.add(body, neck);
    } else {
      const can = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.085, 0.24, 8),
        new THREE.MeshBasicMaterial({ color: 0xe6e8ec, fog: false })
      );
      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.088, 0.088, 0.09, 8),
        new THREE.MeshBasicMaterial({ color: 0xff3614, fog: false })
      );
      g.add(can, stripe);
    }
    // Bright spinning rim halo so mid-air cans/bottles read unmistakably for clutch intercepts!
    const aura = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 8, 8),
      new THREE.MeshBasicMaterial({
        color: kind === "bottle" ? 0xffe468 : 0xff6238,
        transparent: true,
        opacity: 0.44,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      })
    );
    g.add(aura);
    g.position.copy(start);
    projGroup.add(g);

    const proj = {
      id: Math.random(),
      kind,
      mesh: g,
      start,
      target,
      pos: start.clone(),
      peakY: Math.max(start.y, target.y) + 2.4 + Math.random() * 0.9,
      t: 0,
      dur: 1.65,
      aimAtPlayer,
      dead: false,
      spinX: (Math.random() < 0.5 ? -1 : 1) * (8 + Math.random() * 5),
      spinZ: (Math.random() - 0.5) * 7,
    };
    projectiles.push(proj);
    callbacks.onProjectileThrown?.(kind, start.clone());
  }

  function removeProjectile(proj) {
    proj.dead = true;
    projGroup.remove(proj.mesh);
    disposeObject(proj.mesh);
    projectiles = projectiles.filter((p) => p !== proj);
  }

  function interceptProjectile(proj, onBeat = false) {
    if (!proj || proj.dead) return null;
    const hitPos = proj.pos.clone();
    const kind = proj.kind;
    removeProjectile(proj);
    spawnSpotlightPin(hitPos.x, hitPos.z, 0xffe28a, 0.9);

    rallyCount += 1;
    rallyWindowTimer = 11.0;
    const rallyTriggered = rallyCount >= 3;
    if (rallyTriggered) {
      rallyCount = 0;
      rallyWindowTimer = 0;
      // Clear any other mid-air cans/bottles & hype the entire club!
      projectiles.slice().forEach((other) => removeProjectile(other));
      dancers.forEach((d) => {
        if (d.state === "dancing") d.hypeTimer = Math.max(d.hypeTimer, 3.6);
      });
    }
    return { kind, pos: hitPos, onBeat, rallyTriggered, rallyCount };
  }

  function deflectAllProjectiles() {
    const count = projectiles.length;
    projectiles.slice().forEach((p) => {
      spawnSpotlightPin(p.pos.x, p.pos.z, 0xb8e6ff, 0.7);
      removeProjectile(p);
    });
    return count;
  }

  function spawnPowerupDrop(x, z) {
    if (powerups.length >= 2) {
      const oldest = powerups.shift();
      oldest.dead = true;
      powerupGroup.remove(oldest.group);
      disposeObject(oldest.group);
    }
    const keys = Object.keys(POWERUP_TYPES);
    const kind = keys[Math.floor(Math.random() * keys.length)];
    const def = POWERUP_TYPES[kind];

    const g = new THREE.Group();
    const px = Math.max(CLUB_BOUNDS.floorMinX + 1.0, Math.min(CLUB_BOUNDS.floorMaxX - 1.0, x));
    const pz = Math.max(CLUB_BOUNDS.floorMinZ + 1.0, Math.min(CLUB_BOUNDS.floorMaxZ - 1.0, z));
    g.position.set(px, 1.65, pz);

    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshBasicMaterial({ color: def.color, fog: false })
    );
    const wire = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 0),
      new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.75, fog: false })
    );
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 10, 10),
      new THREE.MeshBasicMaterial({
        color: def.color,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      })
    );
    const labelMat = new THREE.SpriteMaterial({
      map: getPowerupLabelTex(def.label, def.color),
      transparent: true,
      fog: false,
      depthWrite: false,
    });
    const labelSprite = new THREE.Sprite(labelMat);
    labelSprite.position.set(0, 0.74, 0);
    labelSprite.scale.set(1.85, 0.48, 1);
    labelSprite.renderOrder = 3;

    g.add(core, wire, halo, labelSprite);
    powerupGroup.add(g);

    const pu = {
      id: Math.random(),
      kind,
      def,
      group: g,
      core,
      wire,
      halo,
      pos: new THREE.Vector3(px, 1.65, pz),
      baseY: 1.65,
      life: 14.0,
      dead: false,
    };
    powerups.push(pu);
    callbacks.onPowerupDropped?.(kind, pu.pos.clone());
  }

  function collectPowerup(pu) {
    if (!pu || pu.dead) return null;
    pu.dead = true;
    const out = { kind: pu.kind, def: pu.def, pos: pu.pos.clone() };
    powerupGroup.remove(pu.group);
    disposeObject(pu.group);
    powerups = powerups.filter((x) => x !== pu);
    spawnSpotlightPin(out.pos.x, out.pos.z, out.def.color, 1.15);
    return out;
  }

  function sweepAllOffenders() {
    let cleared = 0;
    for (const d of dancers) {
      if (d.state !== "offending" || !d.isOffender) continue;
      if (d.enemyType === "creep" && d.victimId != null) {
        const victim = dancers.find((x) => x.id === d.victimId);
        if (victim && victim.state === "harassed") {
          victim.state = "dancing";
          victim.harasserId = null;
          victim.hypeTimer = 2.0;
        }
        d.victimId = null;
      }
      d.isOffender = false;
      d.offenderGroupId = null;
      d.partnerId = null;
      d.hijackWarned = false;
      d.ringBroken = false;
      resetEnemyProps(d);
      d.avatar.rig.root.position.y = 0;
      d.state = "shamed";
      d.stateTimer = 1.2;
      d.exitPos = nearestExit(d.avatar.rig.root.position).clone();
      cleared++;
    }
    groupRecruitTimers.clear();
    return cleared;
  }

  function triggerBreather(dur = 4.2) {
    breatherTimer = Math.max(breatherTimer, dur);
  }

  function spawnPuddle(x, z) {
    if (puddles.length >= 16) {
      const oldest = puddles.shift();
      puddleGroup.remove(oldest.mesh);
    }
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.65, 1.38),
      new THREE.MeshBasicMaterial({
        map: textures.spillPuddle,
        color: 0xffd060,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        fog: false,
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = Math.random() * Math.PI * 2;
    mesh.position.set(x, 0.025, z);
    puddleGroup.add(mesh);
    puddles.push({ mesh, x, z, age: 0 });
  }

  function activeOffenderCount() {
    let n = 0;
    for (const d of dancers) {
      if (d.state === "offending" && !d.ringBroken) n++;
    }
    return n;
  }

  function activeIncidentCount() {
    const groups = new Set();
    let count = 0;
    for (const d of dancers) {
      if (d.state !== "offending" || d.ringBroken) continue;
      if (d.enemyType === "yapper" && d.offenderGroupId != null) {
        if (!groups.has(d.offenderGroupId)) {
          groups.add(d.offenderGroupId);
          count++;
        }
      } else {
        count++;
      }
    }
    return count;
  }

  function trySpawnEnemy(level, _progress, isDrop) {
    if (activeIncidentCount() >= level.maxConcurrent) return;
    const candidates = dancers.filter((d) => d.state === "dancing");
    if (candidates.length < 4) return;

    // Cap simultaneous yapper rings so the floor stays readable (max 2 on TRK 01-04)
    const maxRings = level.maxConcurrent >= 7 ? 3 : 2;
    const activeRings = new Set();
    for (const d of dancers) {
      if (d.state === "offending" && d.enemyType === "yapper" && !d.ringBroken && d.offenderGroupId != null) {
        activeRings.add(d.offenderGroupId);
      }
    }
    // Cap simultaneous deck rushers, plows, mosh bros & plur ravers so silhouettes stay readable!
    const maxRushers = level.maxConcurrent >= 7 ? 2 : 1;
    const maxMosh = level.maxConcurrent >= 7 ? 2 : 1;
    let activeRushers = 0;
    let activePlows = 0;
    let activeMosh = 0;
    let activePlur = 0;
    let activeLasers = 0;
    let activeSmokers = 0;
    for (const d of dancers) {
      if (d.state !== "offending") continue;
      if (d.enemyType === "deck_rusher") activeRushers++;
      else if (d.enemyType === "the_plow") activePlows++;
      else if (d.enemyType === "mosh_bro") activeMosh++;
      else if (d.enemyType === "plur_raver") activePlur++;
      else if (d.enemyType === "laser_pen") activeLasers++;
      else if (d.enemyType === "smoke_blower") activeSmokers++;
    }
    const spawnWeights = { ...level.weights };
    if (activeRings.size >= maxRings) spawnWeights.yapper = 0;
    if (activeRushers >= maxRushers) spawnWeights.deck_rusher = 0;
    if (activePlows >= 1) spawnWeights.the_plow = 0;
    if (activeMosh >= maxMosh) spawnWeights.mosh_bro = 0;
    if (activePlur >= 2) spawnWeights.plur_raver = 0;
    if (activeLasers >= 1) spawnWeights.laser_pen = 0;
    if (activeSmokers >= 2) spawnWeights.smoke_blower = 0;
    const hasAny = Object.values(spawnWeights).some((w) => w > 0);
    if (!hasAny) return;

    const enemyType = pickWeightedEnemy(spawnWeights, isDrop);
    const initMultiHp = (d, t) => {
      const mhp = ENEMY_TYPES[t].maxHp || 1;
      d.hp = mhp;
      d.maxHp = mhp;
      d.shadesOn = false;
      d.armorFlashTimer = 0;
      d.wiredBoostTimer = 0;
      d.wanderTimer = 0;
      d.clackTimer = 0;
      d.plurLineTimer = 0;
    };

    const floorCandidates = candidates.filter((d) => !d.onPodium);
    const groundPool = floorCandidates.length >= 4 ? floorCandidates : candidates;
    const males = groundPool.filter((d) => d.avatar.rig.look?.gender === "m");
    const females = groundPool.filter((d) => d.avatar.rig.look?.gender === "f");

    if (enemyType === "yapper") {
      const lead = groundPool[Math.floor(Math.random() * groundPool.length)];
      let best = null;
      let bestDist = 3.0;
      for (const other of groundPool) {
        if (other.id === lead.id) continue;
        const dd = dist2D(lead.homeX, lead.homeZ, other.homeX, other.homeZ);
        if (dd < bestDist) {
          bestDist = dd;
          best = other;
        }
      }
      if (!best) return;
      const gId = nextGroupId++;
      groupRecruitTimers.set(gId, 12.0 + Math.random() * 3.0);
      [lead, best].forEach((d, idx) => {
        d.state = "offending";
        d.isOffender = true;
        d.enemyType = "yapper";
        d.offenderGroupId = gId;
        d.ringBroken = false;
        d.partnerId = idx === 0 ? best.id : lead.id;
        d.yapRole = idx === 0 ? "talk" : "listen";
        d.yapSwapTimer = 0.65 + Math.random() * 0.55 + idx * 1.4;
        d.stateTimer = ENEMY_TYPES.yapper.activeDuration;
      });
      callbacks.onEnemySpawn?.("yapper");
      return;
    }

    if (enemyType === "deck_rusher") {
      const front = groundPool.filter((d) => d.homeZ < 4.2);
      const pool = front.length ? front : groundPool;
      const d = pool[Math.floor(Math.random() * pool.length)];
      d.state = "offending";
      d.isOffender = true;
      d.enemyType = "deck_rusher";
      d.stateTimer = ENEMY_TYPES.deck_rusher.activeDuration;
      d.breachWarned = false;
      callbacks.onEnemySpawn?.("deck_rusher");
      return;
    }

    if (enemyType === "creep") {
      // Creep is ALWAYS male and preferentially targets a nearby female dancer!
      if (males.length === 0) return;
      const lead = males[Math.floor(Math.random() * males.length)];
      let victim = null;
      let bestDist = 4.2;
      for (const other of females) {
        if (other.id === lead.id) continue;
        const dd = dist2D(lead.homeX, lead.homeZ, other.homeX, other.homeZ);
        if (dd < bestDist) {
          bestDist = dd;
          victim = other;
        }
      }
      if (!victim) {
        for (const other of groundPool) {
          if (other.id === lead.id) continue;
          const dd = dist2D(lead.homeX, lead.homeZ, other.homeX, other.homeZ);
          if (dd < bestDist) {
            bestDist = dd;
            victim = other;
          }
        }
      }
      if (!victim) return;
      lead.state = "offending";
      lead.isOffender = true;
      lead.enemyType = "creep";
      lead.victimId = victim.id;
      lead.harassTimer = 0;
      lead.stateTimer = ENEMY_TYPES.creep.activeDuration;
      victim.state = "harassed";
      victim.harasserId = lead.id;
      callbacks.onEnemySpawn?.("creep");
      return;
    }

    if (enemyType === "wannabe_dj") {
      // USB Wannabe is ALWAYS male!
      if (males.length === 0) return;
      const edges = males.filter((d) => Math.abs(d.homeX) > 4.0);
      const pool = edges.length ? edges : males;
      const d = pool[Math.floor(Math.random() * pool.length)];
      d.state = "offending";
      d.isOffender = true;
      d.enemyType = "wannabe_dj";
      initMultiHp(d, "wannabe_dj");
      d.flankSide = d.avatar.rig.root.position.x < 0 ? -1 : 1;
      d.hijackWarned = false;
      d.stateTimer = ENEMY_TYPES.wannabe_dj.activeDuration;
      callbacks.onEnemySpawn?.("wannabe_dj");
      return;
    }

    if (enemyType === "the_plow") {
      // The Plow (Giant) is ALWAYS male!
      if (males.length === 0) return;
      const back = males.filter((d) => d.homeZ > 7.5);
      const pool = back.length ? back : males;
      const d = pool[Math.floor(Math.random() * pool.length)];
      d.state = "offending";
      d.isOffender = true;
      d.enemyType = "the_plow";
      initMultiHp(d, "the_plow");
      setRigScale(d.avatar.rig, 1.32);
      d.stateTimer = ENEMY_TYPES.the_plow.activeDuration;
      callbacks.onEnemySpawn?.("the_plow");
      return;
    }

    if (enemyType === "wired") {
      const d = groundPool[Math.floor(Math.random() * groundPool.length)];
      d.state = "offending";
      d.isOffender = true;
      d.enemyType = "wired";
      initMultiHp(d, "wired");
      d.shadesOn = true;
      d.avatar.shadesArmorRimMat.color.setHex(0xb4ff28);
      d.wanderX = d.avatar.rig.root.position.x;
      d.wanderZ = d.avatar.rig.root.position.z;
      d.wanderTimer = 0.2;
      d.stateTimer = ENEMY_TYPES.wired.activeDuration;
      callbacks.onEnemySpawn?.("wired");
      return;
    }

    if (enemyType === "mosh_bro") {
      // Mosh Bro is ALWAYS male!
      if (males.length === 0) return;
      const mid = males.filter((d) => d.homeZ > 1.0 && d.homeZ < 10.5 && Math.abs(d.homeX) < 6.8);
      const pool = mid.length ? mid : males;
      const d = pool[Math.floor(Math.random() * pool.length)];
      d.state = "offending";
      d.isOffender = true;
      d.enemyType = "mosh_bro";
      initMultiHp(d, "mosh_bro");
      setRigScale(d.avatar.rig, 1.15);
      d.stateTimer = ENEMY_TYPES.mosh_bro.activeDuration;
      callbacks.onEnemySpawn?.("mosh_bro");
      return;
    }

    if (enemyType === "plur_raver") {
      // PLUR Raver is ALWAYS female — dressed in glowing rainbow mini-skirt, crop top & glasses!
      if (females.length === 0) return;
      const shortBot = females.filter((d) => d.homeZ < 12.0 && d.avatar.rig.look?.bottom !== "midi_skirt");
      const midF = females.filter((d) => d.homeZ < 12.0);
      const pool = shortBot.length ? shortBot : midF.length ? midF : females;
      const d = pool[Math.floor(Math.random() * pool.length)];
      d.state = "offending";
      d.isOffender = true;
      d.enemyType = "plur_raver";
      initMultiHp(d, "plur_raver");
      d.shadesOn = true;
      d.plurLineIdx = Math.floor(Math.random() * PLUR_LINES.length);
      d.plurLineTimer = 3.2 + Math.random() * 1.4;
      d.avatar.setPlurText(PLUR_LINES[d.plurLineIdx]);
      d.wanderX = d.avatar.rig.root.position.x;
      d.wanderZ = d.avatar.rig.root.position.z;
      d.wanderTimer = 0.4;
      d.stateTimer = ENEMY_TYPES.plur_raver.activeDuration;
      callbacks.onEnemySpawn?.("plur_raver");
      return;
    }

    if (enemyType === "fan_clacker") {
      const d = candidates[Math.floor(Math.random() * candidates.length)];
      d.state = "offending";
      d.isOffender = true;
      d.enemyType = "fan_clacker";
      initMultiHp(d, "fan_clacker");
      d.clackTimer = 0.65 + Math.random() * 0.5;
      d.stateTimer = ENEMY_TYPES.fan_clacker.activeDuration;
      callbacks.onEnemySpawn?.("fan_clacker");
      return;
    }

    if (enemyType === "doomscroller") {
      const front = groundPool.filter((d) => d.homeZ < 8.5);
      const pool = front.length ? front : groundPool;
      const d = pool[Math.floor(Math.random() * pool.length)];
      d.state = "offending";
      d.isOffender = true;
      d.enemyType = "doomscroller";
      initMultiHp(d, "doomscroller");
      d.stateTimer = ENEMY_TYPES.doomscroller.activeDuration;
      callbacks.onEnemySpawn?.("doomscroller");
      return;
    }

    if (enemyType === "laser_pen") {
      // Laser Pointer Guy is ALWAYS male — prefers mid/back floor so green beam slices across club!
      if (males.length === 0) return;
      const midBack = males.filter((d) => d.homeZ > 3.2);
      const pool = midBack.length ? midBack : males;
      const d = pool[Math.floor(Math.random() * pool.length)];
      d.state = "offending";
      d.isOffender = true;
      d.enemyType = "laser_pen";
      initMultiHp(d, "laser_pen");
      d.laserLockTimer = 2.45;
      d.laserWarned = false;
      d.laserAimTarget.set(0, CLUB_BOUNDS.eyeY, CLUB_BOUNDS.eyeZ);
      d.laserLockPos.set(0, CLUB_BOUNDS.eyeY, CLUB_BOUNDS.eyeZ);
      d.stateTimer = ENEMY_TYPES.laser_pen.activeDuration;
      callbacks.onEnemySpawn?.("laser_pen");
      return;
    }

    if (enemyType === "smoke_blower") {
      const mid = groundPool.filter((d) => d.homeZ > 0.5 && d.homeZ < 11.5);
      const pool = mid.length ? mid : groundPool;
      const d = pool[Math.floor(Math.random() * pool.length)];
      d.state = "offending";
      d.isOffender = true;
      d.enemyType = "smoke_blower";
      initMultiHp(d, "smoke_blower");
      d.vapeTimer = 1.3;
      d.stateTimer = ENEMY_TYPES.smoke_blower.activeDuration;
      callbacks.onEnemySpawn?.("smoke_blower");
      return;
    }

    const d = (enemyType === "drink_spiller" ? groundPool : candidates)[
      Math.floor(Math.random() * (enemyType === "drink_spiller" ? groundPool.length : candidates.length))
    ];
    d.state = "offending";
    d.isOffender = true;
    d.enemyType = enemyType;
    initMultiHp(d, enemyType);
    d.stateTimer = ENEMY_TYPES[enemyType].activeDuration;
    d.flashTimer = 3.8 + Math.random() * 1.2;
    d.phoneCharging = false;
    d.phoneChargeWarned = false;
    d.spillTimer = 0.9;
    callbacks.onEnemySpawn?.(enemyType);
  }

  function resetEnemyProps(d) {
    d.hp = 1;
    d.maxHp = 1;
    d.shadesOn = false;
    d.clackTimer = 0;
    d.plurLineTimer = 0;
    d.wiredBoostTimer = 0;
    d.armorFlashTimer = 0;
    d.phoneCharging = false;
    d.phoneChargeWarned = false;
    d.avatar.phoneGroup.visible = false;
    d.avatar.cup.visible = false;
    d.avatar.usbGroup.visible = false;
    d.avatar.shadesArmor.visible = false;
    d.avatar.plurTopGroup.visible = false;
    d.avatar.plurSkirtMesh.visible = false;
    d.avatar.plurGlasses.visible = false;
    d.avatar.raveFan.visible = false;
    d.avatar.laserPenGroup.visible = false;
    d.avatar.vapeGroup.visible = false;
    d.avatar.doomFaceGlow.visible = false;
    d.avatar.hpGroup.visible = false;
    d.avatar.plurBubble.visible = false;
    d.luredByLure = false;
    d.laserLockTimer = 0;
    d.laserWarned = false;
    d.vapeTimer = 0;
    d.gatekeepTimer = 0;
    setRigScale(d.avatar.rig, 1.0);
    d.avatar.flashBulb.material.opacity = 0;
    d.avatar.flashBulb.scale.setScalar(1);
  }

  function handleStrobeHit(dancer, beam, _elapsedSec, ctx = {}) {
    dancer.hitHaloTimer = 0.45;
    const hitWorld = ctx.hitPos
      ? ctx.hitPos.clone()
      : dancer.avatar.rig.root.position.clone().add(new THREE.Vector3(0, 1.3, 0));

    if (dancer.state === "offending" && dancer.isOffender) {
      const type = dancer.enemyType;
      const def = ENEMY_TYPES[type];
      const maxHp = dancer.maxHp || def.maxHp || 1;

      // Multi-shot armor/stagger handling: BLACKOUT insta-kills; OVERCLOCK adds +1 armor crack!
      if (dancer.hp > 1 && !ctx.instaKill) {
        let dmg = type === "the_plow" && ctx.onBeat && dancer.hp >= 2 ? 2 : 1;
        if (ctx.overclock) dmg += 1;
        dancer.hp = Math.max(0, dancer.hp - dmg);
        if (dancer.hp > 0) {
          let label = `ARMOR -${dmg}`;
          if (type === "wired") {
            dancer.shadesOn = false;
            dancer.avatar.shadesArmor.visible = false;
            dancer.wiredBoostTimer = 2.0;
            label = "SHADES OFF";
          } else if (type === "plur_raver") {
            dancer.shadesOn = false;
            dancer.avatar.plurGlasses.visible = false;
            label = "GLASSES OFF";
          } else if (type === "the_plow") {
            dancer.knockbackVx = (Math.random() - 0.5) * 0.9;
            dancer.knockbackVz = 3.2;
            dancer.knockbackTimer = 0.36;
            label = dmg >= 2 ? "CRIT STAGGER -2" : "STAGGERED -1";
          } else if (type === "mosh_bro") {
            dancer.knockbackVx = (Math.random() - 0.5) * 2.2;
            dancer.knockbackVz = 2.8;
            dancer.knockbackTimer = 0.32;
            label = "SHOVED BACK";
          }
          dancer.armorFlashTimer = 0.28;
          spawnSpotlightPin(
            dancer.avatar.rig.root.position.x,
            dancer.avatar.rig.root.position.z,
            def.color,
            0.55
          );
          callbacks.onEnemyArmorHit?.(type, beam, {
            worldPos: hitWorld,
            onBeat: Boolean(ctx.onBeat),
            crit: Boolean(ctx.isCrit),
            hpLeft: dancer.hp,
            maxHp,
            label,
          });
          return { kind: "enemy_armor", type, hpLeft: dancer.hp, maxHp, label };
        }
      } else {
        dancer.hp = 0;
      }

      const tags = {
        onBeat: Boolean(ctx.onBeat),
        crit: Boolean(ctx.isCrit),
        isDrop: Boolean(ctx.isDrop),
        eqKill: Boolean(ctx.eqKill),
        flashDenied: false,
        deckSaved: false,
        protectedVictim: false,
        usbBlocked: false,
        plowStopped: type === "the_plow",
        deShaded: type === "wired",
        backToEdc: type === "plur_raver",
        fanBanned: type === "fan_clacker" && Boolean(ctx.onBeat),
        touchGrass: type === "doomscroller",
        beamCut: type === "laser_pen",
        vapeCleared: type === "smoke_blower",
        floorScore: Boolean(dancer.luredByLure),
        ringBroken: false,
        ringSize: 1,
        worldPos: hitWorld,
      };

      // Camerabug flash interrupt check (+ FRIEDKREUZ NO PHOTOS bonus)
      if (type === "pic_taker" && dancer.phoneCharging) {
        tags.flashDenied = true;
      }
      if (type === "pic_taker" && ctx.noPhotosBonus) {
        tags.noPhotos = true;
      }

      // Deck rusher mid-rush knockback + save bonus
      if (type === "deck_rusher") {
        if (dancer.avatar.rig.root.position.z <= 0.6) {
          tags.deckSaved = true;
        }
        dancer.knockbackVx = (Math.random() - 0.5) * 1.4;
        dancer.knockbackVz = 5.4;
        dancer.knockbackTimer = 0.42;
      }

      // Creep caught: free victim back onto the beat!
      if (type === "creep" && dancer.victimId != null) {
        const victim = dancers.find((x) => x.id === dancer.victimId);
        if (victim && victim.state === "harassed") {
          victim.state = "dancing";
          victim.harasserId = null;
          victim.hypeTimer = 2.0;
          tags.protectedVictim = true;
        }
        dancer.victimId = null;
        dancer.knockbackVx = (Math.random() - 0.5) * 2.0;
        dancer.knockbackVz = 3.6;
        dancer.knockbackTimer = 0.35;
      }

      // Wannabe DJ knocked off the side steps / riser!
      if (type === "wannabe_dj") {
        tags.usbBlocked = !dancer.hijackWarned;
        dancer.hijackWarned = false;
        dancer.knockbackVx = dancer.flankSide * 3.8;
        dancer.knockbackVz = 4.6;
        dancer.knockbackTimer = 0.46;
        dancer.avatar.rig.root.position.y = 0;
      }

      // Multi-shot heavies sent reeling on final KO
      if (type === "the_plow") {
        dancer.knockbackVx = (Math.random() - 0.5) * 1.4;
        dancer.knockbackVz = 4.6;
        dancer.knockbackTimer = 0.44;
      } else if (type === "mosh_bro") {
        dancer.knockbackVx = (Math.random() - 0.5) * 2.8;
        dancer.knockbackVz = 3.8;
        dancer.knockbackTimer = 0.38;
      }

      // Drink spiller neutralized: mop/fade the 2 newest puddles quickly
      if (type === "drink_spiller" && puddles.length > 0) {
        for (let i = Math.max(0, puddles.length - 2); i < puddles.length; i++) {
          puddles[i].age = Math.max(puddles[i].age, 18.0);
        }
      }

      // Vape blower neutralized: rapidly thin the newest smoke cloud
      if (type === "smoke_blower" && smokeClouds.length > 0) {
        const newest = smokeClouds[smokeClouds.length - 1];
        newest.age = Math.max(newest.age, newest.maxAge - 1.4);
      }

      // Break entire yapper ring if hitting any member!
      if (type === "yapper" && dancer.offenderGroupId != null && !dancer.ringBroken) {
        const gId = dancer.offenderGroupId;
        const ringMembers = dancers.filter(
          (x) => x.state === "offending" && x.enemyType === "yapper" && !x.ringBroken && x.offenderGroupId === gId
        );
        tags.ringSize = ringMembers.length;
        if (ringMembers.length >= 2) {
          tags.ringBroken = true;
        }
        groupRecruitTimers.delete(gId);
        ringMembers.forEach((m) => {
          if (m.id !== dancer.id) {
            m.ringBroken = true;
            m.offenderGroupId = null;
            m.partnerId = null;
            m.stateTimer = 1.45;
            m.yapRole = "lost";
          }
        });
        // Hype ripple: nearby crowd snaps back harder onto the beat!
        const cx = dancer.avatar.rig.root.position.x;
        const cz = dancer.avatar.rig.root.position.z;
        dancers.forEach((other) => {
          if (other.state === "dancing" && dist2D(other.avatar.rig.root.position.x, other.avatar.rig.root.position.z, cx, cz) < 4.4) {
            other.hypeTimer = Math.max(other.hypeTimer, 1.8);
          }
        });
      }

      dancer.isOffender = false;
      dancer.offenderGroupId = null;
      dancer.partnerId = null;
      dancer.victimId = null;
      dancer.dispatchedTarget = false;
      dancer.ringBroken = false;
      resetEnemyProps(dancer);

      const pinColor = tags.usbBlocked
        ? 0x38f0ff
        : tags.protectedVictim
          ? 0xff2855
          : tags.plowStopped
            ? 0xc8d6e8
            : tags.deShaded
              ? 0xa8ff28
              : tags.backToEdc
                ? 0xff66cc
                : type === "mosh_bro"
                  ? 0xff6420
                  : type === "fan_clacker"
                    ? 0xff44ee
                    : type === "doomscroller"
                      ? 0xe8f0ff
                      : tags.onBeat || tags.crit || tags.flashDenied
                        ? 0xffe28a
                        : tags.ringBroken
                          ? 0xff9a38
                          : 0xf8f4ec;
      spawnSpotlightPin(dancer.avatar.rig.root.position.x, dancer.avatar.rig.root.position.z, pinColor, tags.ringBroken ? 1.35 : 1.05);

      const nearby = dancers.filter(
        (other) =>
          other.id !== dancer.id &&
          other.state === "dancing" &&
          dist2D(
            other.avatar.rig.root.position.x,
            other.avatar.rig.root.position.z,
            dancer.avatar.rig.root.position.x,
            dancer.avatar.rig.root.position.z
          ) < 3.4
      );
      const useEscort = Math.random() < def.escortChance || nearby.length < 2;

      if (useEscort) {
        dancer.state = "blinded";
        dancer.stateTimer = 4.8;
        dancer.exitPos = nearestExit(dancer.avatar.rig.root.position).clone();
        if (!bouncerState.queue.includes(dancer.id)) {
          bouncerState.queue.push(dancer.id);
        }
      } else {
        dancer.state = "shamed";
        dancer.stateTimer = 1.5;
        dancer.exitPos = nearestExit(dancer.avatar.rig.root.position).clone();
        nearby.slice(0, 6).forEach((n) => {
          n.state = "shaming_other";
          n.stateTimer = 2.0;
          n.shameTargetPos = dancer.avatar.rig.root.position.clone();
        });
      }

      // WIRED ("the drug guy", hardest slippery target) drops a shoot-to-collect Floor Power-Up!
      if (type === "wired") {
        spawnPowerupDrop(dancer.avatar.rig.root.position.x, dancer.avatar.rig.root.position.z);
      }

      const resolution = useEscort ? "BOUNCER" : "SHAMED";
      callbacks.onEnemyHit?.(type, beam, resolution, tags);
      return { kind: "enemy", type, resolution, tags };
    }

    if (dancer.state === "dancing" || dancer.state === "shaming_other") {
      dancer.state = "blinded";
      dancer.isOffender = false;
      dancer.stateTimer = 2.4;
      dancer.friendlyFlashTimer = 2.4;
      dancer.wasFriendlyFired = true;
      // Nearby crowd witnesses lose trust in you briefly and won't Gatekeep for 14s!
      const fx = dancer.avatar.rig.root.position.x;
      const fz = dancer.avatar.rig.root.position.z;
      let shookWitnesses = 0;
      for (const other of dancers) {
        if (other.id !== dancer.id && other.state === "dancing" && dist2D(other.avatar.rig.root.position.x, other.avatar.rig.root.position.z, fx, fz) < 3.6) {
          other.trustLostTimer = Math.max(other.trustLostTimer, 14.0);
          shookWitnesses++;
        }
      }
      spawnSpotlightPin(fx, fz, 0xff2052, 0.9);
      callbacks.onFriendlyFire?.(beam, { worldPos: hitWorld, shookWitnesses });
      return { kind: "friendly" };
    }

    return { kind: "ignore" };
  }

  function dispatchBouncerTo(targetDancer) {
    if (!targetDancer || targetDancer.state === "gone" || targetDancer.state === "escorted") return false;
    // Neutralize immediately if still offending so Security drags them straight out!
    const wasOffending = targetDancer.state === "offending" && targetDancer.isOffender;
    const type = targetDancer.enemyType || "yapper";
    if (wasOffending) {
      if (type === "creep" && targetDancer.victimId != null) {
        const victim = dancers.find((x) => x.id === targetDancer.victimId);
        if (victim && victim.state === "harassed") {
          victim.state = "dancing";
          victim.harasserId = null;
        }
        targetDancer.victimId = null;
      }
      if (type === "yapper" && targetDancer.offenderGroupId != null && !targetDancer.ringBroken) {
        const gId = targetDancer.offenderGroupId;
        dancers.forEach((m) => {
          if (m.id !== targetDancer.id && m.offenderGroupId === gId && m.state === "offending") {
            m.ringBroken = true;
            m.offenderGroupId = null;
            m.partnerId = null;
            m.stateTimer = 1.45;
            m.yapRole = "lost";
          }
        });
        groupRecruitTimers.delete(gId);
      }
      targetDancer.isOffender = false;
      targetDancer.offenderGroupId = null;
      targetDancer.partnerId = null;
      targetDancer.hijackWarned = false;
      resetEnemyProps(targetDancer);
      targetDancer.avatar.rig.root.position.y = 0;
      targetDancer.state = "blinded";
      targetDancer.stateTimer = 6.0;
      if (type === "wired") {
        spawnPowerupDrop(targetDancer.avatar.rig.root.position.x, targetDancer.avatar.rig.root.position.z);
      }
    }

    targetDancer.dispatchedTarget = true;
    targetDancer.exitPos = nearestExit(targetDancer.avatar.rig.root.position).clone();
    bouncerState.queue = bouncerState.queue.filter((id) => id !== targetDancer.id);
    bouncerState.targetId = targetDancer.id;
    bouncerState.mode = "approach";
    bouncerState.dispatchBoost = true;
    spawnSpotlightPin(targetDancer.avatar.rig.root.position.x, targetDancer.avatar.rig.root.position.z, 0x38f0ff, 1.3);
    callbacks.onBouncerDispatch?.();
    return { dispatched: true, wasOffending, type };
  }

  function respawnDancerLater(d) {
    const exit = nearestExit(d.avatar.rig.root.position);
    d.avatar.rig.root.position.set(exit.x * 0.92, 0, exit.z + (Math.random() - 0.5) * 1.4);
    d.state = "dancing";
    d.enemyType = null;
    d.isOffender = false;
    d.offenderGroupId = null;
    d.ringBroken = false;
    d.partnerId = null;
    d.victimId = null;
    d.harasserId = null;
    d.hijackWarned = false;
    d.dispatchedTarget = false;
    d.friendlyFlashTimer = 0;
    d.knockbackTimer = 0;
    resetEnemyProps(d);
    d.avatar.ringMat.opacity = 0;
    d.avatar.markerMat.opacity = 0;
  }

  function updateBouncer(dt, elapsedSec) {
    const bPos = bouncer.rig.root.position;
    let targetPos = null;
    let speed = 3.4;

    if (bouncerState.mode === "patrol") {
      if (bouncerState.queue.length > 0) {
        bouncerState.targetId = bouncerState.queue.shift();
        bouncerState.mode = "approach";
        callbacks.onBouncerDispatch?.();
      } else {
        targetPos = bouncerState.patrolPoints[bouncerState.patrolIdx];
        speed = 2.1;
        if (dist2D(bPos.x, bPos.z, targetPos.x, targetPos.z) < 0.6) {
          bouncerState.patrolIdx = (bouncerState.patrolIdx + 1) % bouncerState.patrolPoints.length;
        }
      }
    }

    if (bouncerState.mode === "approach") {
      const victim = dancers.find((d) => d.id === bouncerState.targetId);
      if (!victim || victim.state === "gone" || victim.state === "dancing") {
        bouncerState.mode = "patrol";
        bouncerState.targetId = null;
        bouncerState.dispatchBoost = false;
      } else {
        targetPos = victim.avatar.rig.root.position;
        speed = bouncerState.dispatchBoost ? 7.4 : 5.6;
        if (dist2D(bPos.x, bPos.z, targetPos.x, targetPos.z) < 0.98) {
          victim.state = "escorted";
          victim.dispatchedTarget = false;
          victim.exitPos = nearestExit(targetPos).clone();
          victim.avatar.rig.root.position.y = 0;
          bouncerState.mode = "escort";
          bouncerState.dispatchBoost = false;
        }
      }
    }

    if (bouncerState.mode === "escort") {
      const victim = dancers.find((d) => d.id === bouncerState.targetId);
      if (!victim) {
        bouncerState.mode = "patrol";
      } else {
        targetPos = victim.exitPos;
        speed = 4.8;
        const angle = Math.atan2(targetPos.x - bPos.x, targetPos.z - bPos.z);
        victim.avatar.rig.root.position.set(
          bPos.x + Math.sin(angle) * 0.62,
          0,
          bPos.z + Math.cos(angle) * 0.62
        );
        victim.avatar.rig.root.rotation.y = angle;
        if (dist2D(bPos.x, bPos.z, targetPos.x, targetPos.z) < 1.1) {
          victim.state = "gone";
          victim.stateTimer = 4.5;
          victim.avatar.rig.root.visible = false;
          bouncerState.mode = "patrol";
          bouncerState.targetId = null;
        }
      }
    }

    if (targetPos) {
      const dx = targetPos.x - bPos.x;
      const dz = targetPos.z - bPos.z;
      const len = Math.hypot(dx, dz);
      if (len > 0.05) {
        bPos.x += (dx / len) * Math.min(len, speed * dt);
        bPos.z += (dz / len) * Math.min(len, speed * dt);
        bouncer.rig.root.rotation.y = Math.atan2(dx, dz);
      }
      const stride = Math.sin(elapsedSec * (speed * 2.4));
      const bn = bouncer.rig.bones;
      bn.hips.position.y = bouncer.rig.baseBodyY - Math.abs(stride) * 0.03;
      bn.lHip.rotation.x = stride * 0.36;
      bn.lKnee.rotation.x = Math.max(0, -stride) * 0.42 + 0.08;
      bn.rHip.rotation.x = -stride * 0.36;
      bn.rKnee.rotation.x = Math.max(0, stride) * 0.42 + 0.08;
      bn.rShoulder.rotation.x = -0.88;
      bn.rElbow.rotation.x = -0.32;
      bn.lShoulder.rotation.x = bouncerState.mode === "escort" ? -1.15 : -stride * 0.25;
      bn.lElbow.rotation.x = -0.36;
      bn.chest.rotation.x = 0.06;
      bn.spine.rotation.x = 0.04;
    }
  }

  function update(dt, audioState, level, isPlaying, camera = null, abilityState = {}) {
    const { beat, beatPhase, bar, energy, isDrop, elapsedSec, progress } = audioState;
    const currentBpm = audioState.bpm || level?.bpm || 120;
    const {
      eqKill = false,
      flood = false,
      lowStrobe = false,
      picTakerDrainMult = 1.0,
      zoomAlpha = 0,
      vibe = 100,
      gatekeepersActive = false,
    } = abilityState;
    const beatFloat = beat + beatPhase;
    updatePlurRainbowEffect(elapsedSec);
    camFlashAlpha = Math.max(0, camFlashAlpha - dt * 3.8);
    laserGlareAlpha = Math.max(0, laserGlareAlpha - dt * 2.2);
    if (breatherTimer > 0) breatherTimer = Math.max(0, breatherTimer - dt);
    yapAudioCooldown = Math.max(0, yapAudioCooldown - dt);
    fanClackCooldown = Math.max(0, fanClackCooldown - dt);
    if (rallyWindowTimer > 0) {
      rallyWindowTimer = Math.max(0, rallyWindowTimer - dt);
      if (rallyWindowTimer <= 0) rallyCount = 0;
    }

    if (camera) {
      _tmpCamRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
      _tmpCamUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
    } else {
      _tmpCamRight.set(-1, 0, 0);
      _tmpCamUp.set(0, 1, 0);
    }

    // Update spotlight pin FX pool
    for (const slot of pinPool) {
      if (slot.timer <= 0) continue;
      slot.timer -= dt;
      if (slot.timer <= 0) {
        slot.holder.visible = false;
        continue;
      }
      const k = slot.timer / slot.dur;
      const easeOut = 1 - Math.pow(1 - k, 2.2);
      slot.coneMat.uniforms.uOpacity.value = easeOut * 0.34;
      slot.poolDiscMat.opacity = easeOut * 0.44;
      const expand = 1 - k;
      slot.shock.scale.setScalar(0.55 + expand * 2.15);
      slot.shockMat.opacity = Math.max(0, k * k * 0.92);
    }

    // Detect drop start AND post-drop breakdown breather windows!
    if (isPlaying && !audioState.loading) {
      if (isDrop && !prevIsDrop) {
        callbacks.onDropStart?.();
        // Energize the whole crowd on a drop slam!
        dancers.forEach((d) => {
          if (d.state === "dancing") d.hypeTimer = Math.max(d.hypeTimer, 2.5);
        });
      } else if (!isDrop && prevIsDrop) {
        // Exiting a drop into a breakdown -> automatic 5.0s breather to reload & spend Cash!
        breatherTimer = Math.max(breatherTimer, 5.0);
        callbacks.onBreatherStart?.("BREAKDOWN BREATHER");
      }
      prevIsDrop = isDrop;
    }

    const barChanged = bar !== lastPhraseBar;
    if (barChanged) lastPhraseBar = bar;

    // Detect tempo shifts (e.g. Trench 85->110 BPM or track crossfades) and stagger floor re-rolls!
    if (Math.abs(currentBpm - lastDanceBpm) >= 8) {
      lastDanceBpm = currentBpm;
      dancers.forEach((d) => {
        if (d.state === "dancing") {
          d.nextPhraseBars = Math.min(d.nextPhraseBars, bar + 1 + Math.floor(Math.random() * 3));
        }
      });
    }

    // Spawn escalating offenders (paused during breathers, relaxed during quiet musical breakdowns!)
    if (isPlaying && level && !audioState.loading && breatherTimer <= 0) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        trySpawnEnemy(level, progress, isDrop);
        const [startI, endI] = level.spawnInterval;
        const dropFactor = isDrop ? 0.78 : (energy < 0.34 ? 1.45 : 1.0);
        spawnTimer = (startI + (endI - startI) * progress) * dropFactor + (Math.random() - 0.5) * 0.45;
      }
    }

    // Group active yapper rings & run contagion recruitment
    groupCentroids.clear();
    const ringMap = new Map();
    for (const d of dancers) {
      if (d.state === "offending" && d.enemyType === "yapper" && !d.ringBroken && d.offenderGroupId != null) {
        let arr = ringMap.get(d.offenderGroupId);
        if (!arr) {
          arr = [];
          ringMap.set(d.offenderGroupId, arr);
        }
        arr.push(d);
      }
    }
    ringMap.forEach((members, gId) => {
      let cx = 0;
      let cz = 0;
      for (const m of members) {
        cx += m.avatar.rig.root.position.x;
        cz += m.avatar.rig.root.position.z;
      }
      cx /= members.length;
      cz /= members.length;
      groupCentroids.set(gId, { x: cx, z: cz, members });

      if (isPlaying && !audioState.loading && members.length < 4) {
        const nextT = (groupRecruitTimers.get(gId) ?? 10.0) - dt * (isDrop ? 0.72 : 1.0);
        if (nextT <= 0) {
          let recruit = null;
          let bestDist = 3.6;
          for (const c of dancers) {
            if (c.state !== "dancing") continue;
            const dd = dist2D(c.avatar.rig.root.position.x, c.avatar.rig.root.position.z, cx, cz);
            if (dd < bestDist && !insidePillar(c.avatar.rig.root.position.x, c.avatar.rig.root.position.z, 0.7)) {
              bestDist = dd;
              recruit = c;
            }
          }
          if (recruit) {
            recruit.state = "offending";
            recruit.isOffender = true;
            recruit.enemyType = "yapper";
            recruit.offenderGroupId = gId;
            recruit.ringBroken = false;
            recruit.partnerId = members[0].id;
            recruit.yapRole = "listen";
            recruit.yapSwapTimer = 1.4 + Math.random() * 1.1;
            recruit.stateTimer = ENEMY_TYPES.yapper.activeDuration;
            members.push(recruit);
            callbacks.onYapRecruit?.(members.length, new THREE.Vector3(cx, 1.9, cz));
          }
          groupRecruitTimers.set(gId, 12.0 + Math.random() * 3.0);
        } else {
          groupRecruitTimers.set(gId, nextT);
        }
      }
    });

    let vibeDrainPerSec = 0;
    let rusherAlert = 0;
    let usbHijack = 0;

    // Diminishing per-ring drain for yappers (scales cleanly as rings grow 2->3->4)
    ringMap.forEach((members) => {
      const n = members.length;
      const mult = n <= 2 ? 0.25 : n === 3 ? 0.42 : 0.62;
      vibeDrainPerSec += ENEMY_TYPES.yapper.vibeDrain * mult;
    });

    // Age drink spill puddles — active spills now genuinely drain floor integrity!
    for (let i = puddles.length - 1; i >= 0; i--) {
      const p = puddles[i];
      p.age += dt;
      p.mesh.material.opacity = Math.max(0.22, 0.9 - p.age * 0.028);
      if (p.age > 24) {
        puddleGroup.remove(p.mesh);
        puddles.splice(i, 1);
      }
    }
    if (puddles.length > 0) {
      vibeDrainPerSec += Math.min(0.65, puddles.length * 0.10);
    }

    // Update localized 3D Vape Smoke Clouds
    for (let i = smokeClouds.length - 1; i >= 0; i--) {
      const c = smokeClouds[i];
      c.age += dt;
      if (c.blowingOut) {
        c.group.position.x += c.blowVx * dt;
        c.group.position.z += c.blowVz * dt;
        c.group.position.y += 4.2 * dt;
      }
      const fadeIn = Math.min(1, c.age / 0.85);
      const fadeOut = Math.max(0, Math.min(1, (c.maxAge - c.age) / (c.blowingOut ? 0.55 : 2.2)));
      const op = fadeIn * fadeOut * 0.72;
      c.puffs.forEach((pf) => {
        pf.mesh.position.x = pf.baseX + Math.sin(elapsedSec * 0.65 + pf.phase) * 0.45;
        pf.mesh.position.y = pf.baseY + c.age * 0.06;
        pf.mat.opacity = op;
        if (camera) pf.mesh.lookAt(camera.position);
      });
      if (c.age >= c.maxAge) {
        smokeGroup.remove(c.group);
        disposeObject(c.group);
        smokeClouds.splice(i, 1);
      }
    }

    // Update Floor Score Lure baggies (parabolic toss -> landed beacon attracting offenders!)
    for (let i = activeLures.length - 1; i >= 0; i--) {
      const l = activeLures[i];
      if (!l.landed) {
        l.flightT += dt / l.flightDur;
        const u = Math.min(1, l.flightT);
        l.pos.lerpVectors(l.start, l.end, u);
        l.pos.y += Math.sin(u * Math.PI) * 2.2;
        l.group.position.copy(l.pos);
        l.bagGroup.rotation.x += dt * 11;
        l.bagGroup.rotation.y += dt * 8;
        if (u >= 1) {
          l.landed = true;
          l.pos.copy(l.end);
          l.group.position.copy(l.end);
          l.bagGroup.rotation.set(0.2, 0, 0);
          spawnSpotlightPin(l.end.x, l.end.z, 0xffffff, 0.9);
        }
      } else {
        l.life -= dt;
        l.bagGroup.rotation.y += dt * 2.6;
        l.bagGroup.position.y = 0.14 + Math.sin(elapsedSec * 5.0) * 0.04;
        const ringCycle = (elapsedSec * 1.4) % 1;
        l.ring.scale.setScalar(0.8 + ringCycle * 3.8);
        const lifeFade = Math.min(1, l.life / 1.0);
        l.ringMat.opacity = (1 - ringCycle) * 0.75 * lifeFade;
        if (l.life <= 0) {
          lureGroup.remove(l.group);
          disposeObject(l.group);
          activeLures.splice(i, 1);
        }
      }
    }

    // Hostile <33% Vibe Crowd: throw cans & glass bottles at the stage / player!
    if (isPlaying && vibe < 33 && !audioState.loading) {
      throwCooldown -= dt;
      if (throwCooldown <= 0) {
        spawnHostileProjectile(camera);
        const pressureT = Math.max(0, Math.min(1, (33 - vibe) / 25));
        throwCooldown = 2.45 - pressureT * 0.85 + (Math.random() - 0.5) * 0.35;
      }
    } else {
      throwCooldown = Math.min(throwCooldown, 1.4);
    }

    // Advance flying cans & bottles
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      if (p.dead) {
        projectiles.splice(i, 1);
        continue;
      }
      p.t += dt / p.dur;
      const u = Math.min(1, p.t);
      const lx = p.start.x + (p.target.x - p.start.x) * u;
      const lz = p.start.z + (p.target.z - p.start.z) * u;
      const baseLineY = p.start.y + (p.target.y - p.start.y) * u;
      const arcBoost = 4 * u * (1 - u) * Math.max(0.8, p.peakY - Math.max(p.start.y, p.target.y));
      p.pos.set(lx, baseLineY + arcBoost, lz);
      p.mesh.position.copy(p.pos);
      p.mesh.rotation.x += p.spinX * dt;
      p.mesh.rotation.z += p.spinZ * dt;
      if (u >= 1) {
        const hitInfo = { kind: p.kind, pos: p.pos.clone(), aimAtPlayer: p.aimAtPlayer };
        removeProjectile(p);
        callbacks.onProjectileImpact?.(hitInfo);
      }
    }

    // Animate floating Floor Power-Up pickups (dropped by WIRED)
    for (let i = powerups.length - 1; i >= 0; i--) {
      const pu = powerups[i];
      if (pu.dead) {
        powerups.splice(i, 1);
        continue;
      }
      pu.life -= dt;
      pu.pos.y = pu.baseY + Math.sin(elapsedSec * 3.8 + pu.id * 6) * 0.16;
      pu.group.position.copy(pu.pos);
      pu.core.rotation.y += dt * 2.4;
      pu.core.rotation.x += dt * 1.1;
      pu.wire.rotation.y -= dt * 1.9;
      pu.group.visible = pu.life > 3.5 || Math.sin(elapsedSec * 22) > 0;
      if (pu.life <= 0) {
        pu.dead = true;
        powerupGroup.remove(pu.group);
        disposeObject(pu.group);
        powerups.splice(i, 1);
      }
    }

    let anyLaserActive = false;
    const landedLures = activeLures.filter((l) => l.landed);
    const GATEKEEP_SHAMEABLE = new Set(["yapper", "doomscroller", "pic_taker", "fan_clacker", "smoke_blower"]);

    const _setEmissive = (rig, hex, intensity) => {
      if (rig.bodyMesh?.material?.emissive) {
        rig.bodyMesh.material.emissive.setHex(hex);
        rig.bodyMesh.material.emissiveIntensity = intensity;
      }
      if (rig.extrasMesh?.material?.emissive) {
        rig.extrasMesh.material.emissive.setHex(hex);
        rig.extrasMesh.material.emissiveIntensity = intensity;
      }
    };

    for (const d of dancers) {
      const rig = d.avatar.rig;
      // Default dark-warehouse matte crowd baseline — offenders override with crisp silhouette rim lift!
      _setEmissive(rig, 0x050607, 0.24);

      // Apply knockback impulse (e.g. Deck Rusher pushed backward off barrier)
      if (d.knockbackTimer > 0) {
        d.knockbackTimer = Math.max(0, d.knockbackTimer - dt);
        const damp = Math.exp(-3.8 * dt);
        rig.root.position.x = Math.max(CLUB_BOUNDS.floorMinX - 0.3, Math.min(CLUB_BOUNDS.floorMaxX + 0.3, rig.root.position.x + d.knockbackVx * dt));
        rig.root.position.z = Math.max(CLUB_BOUNDS.barrierZ - 1.0, Math.min(CLUB_BOUNDS.floorMaxZ + 0.4, rig.root.position.z + d.knockbackVz * dt));
        d.knockbackVx *= damp;
        d.knockbackVz *= damp;
      }

      if (d.hypeTimer > 0) d.hypeTimer = Math.max(0, d.hypeTimer - dt);
      if (d.slipCooldown > 0) d.slipCooldown = Math.max(0, d.slipCooldown - dt);
      if (d.trustLostTimer > 0) d.trustLostTimer = Math.max(0, d.trustLostTimer - dt);
      if (d.gatekeepSupportGlow > 0) d.gatekeepSupportGlow = Math.max(0, d.gatekeepSupportGlow - dt * 2.5);

      if (d.hitHaloTimer > 0) {
        d.hitHaloTimer = Math.max(0, d.hitHaloTimer - dt);
        d.avatar.hitHaloMat.opacity = (d.hitHaloTimer / 0.45) * 0.88;
        d.avatar.hitHalo.visible = d.avatar.hitHaloMat.opacity > 0.01;
      } else {
        d.avatar.hitHaloMat.opacity = 0;
        d.avatar.hitHalo.visible = false;
      }

      if (d.state === "gone") {
        d.stateTimer -= dt;
        if (d.stateTimer <= 0) {
          rig.root.visible = true;
          respawnDancerLater(d);
        }
        continue;
      }

      d.avatar.ringMat.opacity = 0;
      d.avatar.ring.visible = false;
      d.avatar.markerMat.opacity = 0;
      d.avatar.marker.visible = false;
      d.avatar.yapWaveA.visible = false;
      d.avatar.yapWaveB.visible = false;
      d.avatar.shadesArmor.visible = false;
      d.avatar.plurTopGroup.visible = false;
      d.avatar.plurSkirtMesh.visible = false;
      d.avatar.plurGlasses.visible = false;
      d.avatar.raveFan.visible = false;
      d.avatar.laserPenGroup.visible = false;
      d.avatar.vapeGroup.visible = false;
      d.avatar.doomFaceGlow.visible = false;
      d.avatar.hpGroup.visible = false;
      d.avatar.plurBubble.visible = false;
      d.luredByLure = false;
      if (d.state !== "offending") {
        setRigScale(rig, 1.0);
      }
      if (!d.phoneCharging) {
        d.avatar.flashBulb.material.opacity = Math.max(0, d.avatar.flashBulb.material.opacity - dt * 6);
        d.avatar.flashBulb.scale.setScalar(1);
        d.avatar.flashBulb.visible = d.avatar.flashBulb.material.opacity > 0.01;
      }

      if (d.state === "dancing") {
        if (barChanged && bar >= d.nextPhraseBars) {
          d.currentDance = pickNextDance(d.zone, d.currentDance, currentBpm, isDrop);
          d.nextPhraseBars = bar + 4 + Math.floor(Math.random() * 3) * 4;
        }
        const dx = d.homeX - rig.root.position.x;
        const dz = d.homeZ - rig.root.position.z;
        const dd = Math.hypot(dx, dz);
        if (dd > 0.12) {
          rig.root.position.x += (dx / dd) * Math.min(dd, 2.2 * dt);
          rig.root.position.z += (dz / dd) * Math.min(dd, 2.2 * dt);
        }
        const targetY = d.homeY || 0;
        rig.root.position.y += (targetY - rig.root.position.y) * Math.min(1, dt * 8);
        rig.root.rotation.y += (d.baseYaw + rig.yawOffset - rig.root.rotation.y) * (1 - Math.exp(-8 * dt));

        // Puddle slip comedy for dancers standing near active spills
        if (d.slipTimer > 0) {
          d.slipTimer -= dt;
          applyPose(rig, sampleSpecialPose("slipping", elapsedSec, d.id), 1 - Math.exp(-16 * dt));
        } else {
          if (puddles.length > 0 && d.slipCooldown <= 0 && dt > 0) {
            for (const p of puddles) {
              if (dist2D(rig.root.position.x, rig.root.position.z, p.x, p.z) < 1.02) {
                if (Math.random() < dt * 0.45) {
                  d.slipTimer = 0.72;
                  d.slipCooldown = 4.0;
                }
                break;
              }
            }
          }
          const hypeBoost = d.hypeTimer > 0 ? 1.18 : 1.0;
          const pose = sampleDancePose(
            d.currentDance,
            beatFloat + d.phaseOffset,
            energy,
            isDrop,
            { dirSign: d.dirSign, grooveEnergy: d.grooveEnergy * hypeBoost, seed: d.seed, bpm: currentBpm }
          );
          const danceBlend = dt > 0 ? 1 - Math.exp(-d.dampRate * dt) : 1;
          applyPose(rig, pose, danceBlend);
        }

        d.avatar.phoneGroup.visible = false;
        d.avatar.cup.visible = false;
        d.avatar.usbGroup.visible = false;
        if (d.gatekeepSupportGlow > 0.05) {
          d.avatar.ringMat.color.setHex(0xeef6ff);
          d.avatar.ringMat.opacity = Math.min(0.45, d.gatekeepSupportGlow * 0.45);
          d.avatar.ring.visible = true;
        }
        continue;
      }

      if (d.state === "harassed") {
        // Victim stiffens off-beat, pulls arms tight across chest, glances back!
        const harasser = d.harasserId != null ? dancers.find((x) => x.id === d.harasserId) : null;
        if (!harasser || harasser.state !== "offending" || harasser.enemyType !== "creep") {
          d.state = "dancing";
          d.harasserId = null;
          continue;
        }
        const awayX = rig.root.position.x - harasser.avatar.rig.root.position.x;
        const awayZ = rig.root.position.z - harasser.avatar.rig.root.position.z;
        const len = Math.max(0.01, Math.hypot(awayX, awayZ));
        if (len < 0.72) {
          rig.root.position.x = Math.max(CLUB_BOUNDS.floorMinX + 0.6, Math.min(CLUB_BOUNDS.floorMaxX - 0.6, rig.root.position.x + (awayX / len) * 0.45 * dt));
          rig.root.position.z = Math.max(CLUB_BOUNDS.floorMinZ + 0.6, Math.min(CLUB_BOUNDS.floorMaxZ - 0.8, rig.root.position.z + (awayZ / len) * 0.45 * dt));
        }
        rig.root.rotation.y = Math.atan2(awayX, awayZ);
        applyPose(rig, sampleSpecialPose("harassed_victim", elapsedSec, d.id), 1 - Math.exp(-14 * dt));
        // Subtle cool-white distress glow so the creep + victim pair reads instantly!
        _setEmissive(rig, 0x3b4e62, 0.78);
        if (flood) {
          d.avatar.ringMat.color.setHex(0xff7799);
          d.avatar.ringMat.opacity = 0.55;
          d.avatar.ring.visible = true;
        }
        continue;
      }

      if (d.state === "shaming_other") {
        d.stateTimer -= dt;
        if (d.shameTargetPos) {
          const ang = Math.atan2(
            d.shameTargetPos.x - rig.root.position.x,
            d.shameTargetPos.z - rig.root.position.z
          );
          rig.root.rotation.y += (ang - rig.root.rotation.y) * 0.2;
        }
        applyPose(rig, sampleSpecialPose("shaming", elapsedSec, d.id), 0.25);
        if (d.stateTimer <= 0) d.state = "dancing";
        continue;
      }

      if (d.state === "blinded") {
        d.stateTimer -= dt;
        if (d.friendlyFlashTimer > 0) {
          d.friendlyFlashTimer = Math.max(0, d.friendlyFlashTimer - dt);
          const blinkHz = lowStrobe ? 6 : 22;
          const phaseWhite = Math.sin(elapsedSec * blinkHz) > 0;
          const fade = Math.min(1, d.friendlyFlashTimer / 0.65);
          if (phaseWhite) {
            _setEmissive(rig, 0xf4f8ff, 1.85 * fade);
            d.avatar.ringMat.color.setHex(0xffffff);
          } else {
            _setEmissive(rig, 0xff2052, 1.75 * fade);
            d.avatar.ringMat.color.setHex(0xff2052);
          }
          d.avatar.ringMat.opacity = 0.92 * fade;
          d.avatar.ring.visible = d.avatar.ringMat.opacity > 0.01;
        } else {
          d.avatar.ringMat.color.setHex(d.dispatchedTarget ? 0x38f0ff : 0xffffff);
          d.avatar.ringMat.opacity = (d.dispatchedTarget ? 0.85 : 0.55) * Math.max(0.25, Math.sin(elapsedSec * 22) * 0.5 + 0.5);
          d.avatar.ring.visible = true;
        }
        applyPose(rig, sampleSpecialPose("blinded", elapsedSec, d.id), 0.3);
        if (d.stateTimer <= 0 && !bouncerState.queue.includes(d.id) && bouncerState.targetId !== d.id) {
          d.friendlyFlashTimer = 0;
          d.state = "dancing";
        }
        continue;
      }

      if (d.state === "shamed") {
        d.stateTimer -= dt;
        d.avatar.ringMat.color.setHex(0xff3614);
        d.avatar.ringMat.opacity = 0.72;
        d.avatar.ring.visible = true;
        applyPose(rig, sampleSpecialPose("blinded", elapsedSec, d.id), 0.25);
        if (d.stateTimer <= 0) d.state = "exiting";
        continue;
      }

      if (d.state === "exiting") {
        const ep = d.exitPos || nearestExit(rig.root.position);
        const dx = ep.x - rig.root.position.x;
        const dz = ep.z - rig.root.position.z;
        const len = Math.hypot(dx, dz);
        if (len < 0.9) {
          d.state = "gone";
          d.stateTimer = 5.0;
          rig.root.visible = false;
        } else {
          rig.root.position.x += (dx / len) * 3.9 * dt;
          rig.root.position.z += (dz / len) * 3.9 * dt;
          rig.root.position.y += (0 - rig.root.position.y) * Math.min(1, dt * 10);
          rig.root.rotation.y = Math.atan2(dx, dz);
          applyPose(rig, sampleSpecialPose("escorted", elapsedSec, d.id), 0.22);
        }
        continue;
      }

      if (d.state === "escorted") {
        d.avatar.ringMat.color.setHex(0xf4efe8);
        d.avatar.ringMat.opacity = 0.4;
        d.avatar.ring.visible = true;
        applyPose(rig, sampleSpecialPose("escorted", elapsedSec, d.id), 0.28);
        continue;
      }

      if (d.state === "offending") {
        const def = ENEMY_TYPES[d.enemyType];
        d.stateTimer -= dt;

        // Check if pulled by an active landed Floor Score ziplock baggie!
        let activeLure = null;
        if (landedLures.length > 0 && !d.ringBroken && LURABLE_TYPES.has(d.enemyType)) {
          let bestLd = 6.6;
          for (const l of landedLures) {
            const ld = dist2D(rig.root.position.x, rig.root.position.z, l.end.x, l.end.z);
            if (ld < bestLd) {
              bestLd = ld;
              activeLure = l;
            }
          }
        }
        d.luredByLure = Boolean(activeLure);

        // GATEKEEPERS Crowd Support: un-friendly-fired regulars standing nearby back you up!
        let supportCount = 0;
        const supporters = [];
        if (!d.ringBroken && !d.luredByLure) {
          const ox = rig.root.position.x;
          const oz = rig.root.position.z;
          for (const other of dancers) {
            if (
              other.id !== d.id &&
              other.state === "dancing" &&
              !other.wasFriendlyFired &&
              other.trustLostTimer <= 0 &&
              dist2D(other.avatar.rig.root.position.x, other.avatar.rig.root.position.z, ox, oz) < 2.75
            ) {
              supportCount++;
              supporters.push(other);
              if (gatekeepersActive) {
                other.gatekeepSupportGlow = 1.0;
              }
            }
          }
        }
        const gatekeepDrainMult = gatekeepersActive && supportCount >= 1
          ? 0.48
          : supportCount >= 2
            ? 0.85
            : 1.0;
        const gatekeepSlow = gatekeepersActive && supportCount >= 1 ? 0.62 : 1.0;

        // With GATEKEEPERS active, 2+ un-hit regulars next to a 1-HP nuisance shame them right out!
        if (gatekeepersActive && supportCount >= 2 && !d.ringBroken && !d.luredByLure && GATEKEEP_SHAMEABLE.has(d.enemyType)) {
          d.gatekeepTimer += dt;
          if (d.gatekeepTimer >= 4.5) {
            const gType = d.enemyType;
            const gPos = rig.root.position.clone();
            gPos.y += 1.4;
            if (gType === "yapper" && d.offenderGroupId != null) {
              const gId = d.offenderGroupId;
              groupRecruitTimers.delete(gId);
              dancers.forEach((m) => {
                if (m.id !== d.id && m.offenderGroupId === gId && m.state === "offending") {
                  m.ringBroken = true;
                  m.offenderGroupId = null;
                  m.partnerId = null;
                  m.stateTimer = 1.3;
                  m.yapRole = "lost";
                }
              });
            }
            d.isOffender = false;
            d.offenderGroupId = null;
            d.partnerId = null;
            d.ringBroken = false;
            resetEnemyProps(d);
            d.state = "shamed";
            d.stateTimer = 1.4;
            d.exitPos = nearestExit(rig.root.position).clone();
            supporters.slice(0, 4).forEach((s) => {
              s.state = "shaming_other";
              s.stateTimer = 1.6;
              s.shameTargetPos = rig.root.position.clone();
            });
            spawnSpotlightPin(rig.root.position.x, rig.root.position.z, 0xf4efe8, 0.9);
            callbacks.onGatekept?.(gType, gPos);
            continue;
          }
        } else {
          d.gatekeepTimer = Math.max(0, d.gatekeepTimer - dt * 0.8);
        }

        // Yapper drain is computed once per ring above; lured offenders pause vibe drain!
        if (!d.ringBroken && !d.luredByLure && d.enemyType !== "yapper") {
          const picMult = d.enemyType === "pic_taker" ? picTakerDrainMult : 1.0;
          vibeDrainPerSec += def.vibeDrain * 0.15 * picMult * gatekeepDrainMult;
        }

        const specBlend = dt > 0 ? 1 - Math.exp(-15 * dt) : 1;

        // Prop-first readability + subtle dark-club enemy glow + crisp ADS Scope Threat-Optics!
        if (d.armorFlashTimer > 0) d.armorFlashTimer = Math.max(0, d.armorFlashTimer - dt);
        if (d.wiredBoostTimer > 0) d.wiredBoostTimer = Math.max(0, d.wiredBoostTimer - dt);

        const plurHue = (elapsedSec * 0.55 + d.id * 0.23) % 1;
        let plurHex = 0xff66cc;
        if (d.enemyType === "plur_raver") {
          plurHex = _tmpColor.setHSL(plurHue, 0.95, 0.58).getHex();
        }
        const inScope = zoomAlpha > 0.12;
        if (d.armorFlashTimer > 0) {
          _setEmissive(rig, 0xf8fbff, 1.9);
        } else if (!d.ringBroken) {
          if (inScope) {
            // Crisp tactical scope glow so EVERY offender pops cleanly off innocents standing in front!
            const scopeHex = d.enemyType === "plur_raver" ? plurHex : def.color;
            _setEmissive(rig, scopeHex, 0.62 + zoomAlpha * 0.78);
          } else {
            // Subtle dark-club rim glow (item-holders stay restrained so held items lead!)
            if (d.enemyType === "yapper") _setEmissive(rig, 0x4c2408, 0.74);
            else if (d.enemyType === "attention_seeker") _setEmissive(rig, 0x5c1a0a, 0.76);
            else if (d.enemyType === "creep") _setEmissive(rig, 0x4d0b20, 0.72);
            else if (d.enemyType === "deck_rusher") _setEmissive(rig, 0x6e1008, 0.92);
            else if (d.enemyType === "the_plow") _setEmissive(rig, 0x344658, 0.68);
            else if (d.enemyType === "mosh_bro") _setEmissive(rig, 0x56200a, 0.70);
            else if (d.enemyType === "plur_raver") _setEmissive(rig, 0x161b22, 0.48); // keep her body natural matte!
            else _setEmissive(rig, 0x1e2c3a, 0.54); // subtle cool silhouette lift on item-holders
          }
        }

        // Slight distance scale boost on held fog:false props at back of club so items stay crisp!
        const backScale = rig.root.position.z > 8.5 ? 1.0 + Math.min(0.32, (rig.root.position.z - 8.5) * 0.03) : 1.0;
        d.avatar.phoneGroup.scale.setScalar(backScale);
        d.avatar.cup.scale.setScalar(backScale);
        d.avatar.usbGroup.scale.setScalar(backScale);
        d.avatar.laserPenGroup.scale.setScalar(backScale);
        d.avatar.vapeGroup.scale.setScalar(backScale);

        // Floating armor/HP pip bar for multi-shot targets
        if (d.maxHp > 1 && !d.ringBroken) {
          d.avatar.hpGroup.visible = true;
          if (camera) d.avatar.hpGroup.lookAt(camera.position);
          const pipColor = d.enemyType === "plur_raver" ? plurHex : def.color;
          for (let i = 0; i < 3; i++) {
            const mesh = d.avatar.hpPipMeshes[i];
            if (i < d.maxHp) {
              mesh.visible = true;
              mesh.position.x = (i - (d.maxHp - 1) / 2) * 0.20;
              d.avatar.hpPipMats[i].color.setHex(i < d.hp ? pipColor : 0x1c2024);
            } else {
              mesh.visible = false;
            }
          }
        }

        const pulse = 0.68 + Math.sin(elapsedSec * 7.5 + d.id) * 0.30;
        const showMarker = (hex, opacity, yPos, scale = 0.85) => {
          d.avatar.markerMat.color.setHex(hex);
          d.avatar.markerMat.opacity = opacity;
          d.avatar.marker.visible = opacity > 0.01;
          d.avatar.marker.rotation.y = elapsedSec * 3.4;
          d.avatar.marker.position.y = yPos + Math.sin(elapsedSec * 6.5 + d.id) * 0.08;
          d.avatar.marker.scale.setScalar(scale);
        };

        // Diegetic rings / markers: item-holders rely on glowing prop; [C] AIR CANNON & ADS Scope reveal rings!
        if (d.enemyType === "deck_rusher") {
          d.avatar.ringMat.color.setHex(def.color);
          d.avatar.ringMat.opacity = 0.85 * pulse;
          showMarker(def.color, 0.94 * pulse, 2.52, 1.12);
        } else if (d.enemyType === "yapper" && !d.ringBroken) {
          d.avatar.ringMat.color.setHex(0xffa642);
          d.avatar.ringMat.opacity = (eqKill ? 0.78 : 0.34) * pulse;
        } else if (d.enemyType === "creep") {
          d.avatar.ringMat.color.setHex(0xff2855);
          d.avatar.ringMat.opacity = 0.62 * pulse;
        } else if (d.enemyType === "attention_seeker") {
          d.avatar.ringMat.color.setHex(0xff4a18);
          d.avatar.ringMat.opacity = 0.42 * pulse;
        } else if (d.enemyType === "the_plow") {
          d.avatar.ringMat.color.setHex(0xc8d6e8);
          d.avatar.ringMat.opacity = 0.56 * pulse;
        } else if (d.enemyType === "mosh_bro") {
          d.avatar.ringMat.color.setHex(0xff6420);
          d.avatar.ringMat.opacity = 0.62 * pulse;
        } else {
          d.avatar.ringMat.color.setHex(d.enemyType === "plur_raver" ? plurHex : def.color);
          d.avatar.ringMat.opacity = 0;
        }
        if ((flood || zoomAlpha > 0.12) && !d.ringBroken) {
          const revealOp = flood ? 0.88 : Math.min(0.88, 0.36 + zoomAlpha * 0.56);
          d.avatar.ringMat.opacity = Math.max(d.avatar.ringMat.opacity, revealOp * pulse);
        }
        d.avatar.ring.visible = d.avatar.ringMat.opacity > 0.01;

        // If lured by a landed Floor Score baggie, walk straight to it and huddle hunched down!
        if (activeLure) {
          if (d.enemyType === "plur_raver") {
            d.avatar.plurTopGroup.visible = true;
            d.avatar.plurSkirtMesh.visible = true;
            d.avatar.plurGlasses.visible = d.shadesOn;
          } else if (d.enemyType === "wired") {
            d.avatar.shadesArmor.visible = d.shadesOn;
          } else if (d.enemyType === "drink_spiller") {
            d.avatar.cup.visible = true;
          } else if (d.enemyType === "fan_clacker") {
            d.avatar.raveFan.visible = true;
          } else if (d.enemyType === "smoke_blower") {
            d.avatar.vapeGroup.visible = true;
          } else if (d.enemyType === "doomscroller") {
            d.avatar.phoneGroup.visible = true;
            d.avatar.doomFaceGlow.visible = true;
          }
          const slotAng = (d.id * 1.93) % (Math.PI * 2);
          const tx = activeLure.end.x + Math.cos(slotAng) * 0.95;
          const tz = activeLure.end.z + Math.sin(slotAng) * 0.95;
          const ldx = tx - rig.root.position.x;
          const ldz = tz - rig.root.position.z;
          const ldist = Math.hypot(ldx, ldz);
          if (ldist > 0.16) {
            const step = Math.min(ldist, 2.75 * dt);
            rig.root.position.x += (ldx / ldist) * step;
            rig.root.position.z += (ldz / ldist) * step;
          }
          rig.root.rotation.y = Math.atan2(activeLure.end.x - rig.root.position.x, activeLure.end.z - rig.root.position.z);
          d.avatar.ringMat.color.setHex(0xffffff);
          d.avatar.ringMat.opacity = Math.max(d.avatar.ringMat.opacity, 0.55 * pulse);
          d.avatar.ring.visible = true;
          applyPose(rig, sampleSpecialPose("floor_score_huddle", elapsedSec, d.id), specBlend);
          continue;
        }

        if (d.enemyType === "yapper") {
          const info = !d.ringBroken && d.offenderGroupId != null ? groupCentroids.get(d.offenderGroupId) : null;
          if (info && info.members.length >= 2) {
            const idx = info.members.indexOf(d);
            const count = info.members.length;
            const ringR = count === 2 ? 0.44 : count === 3 ? 0.62 : 0.74;
            const slotAng = (idx / count) * Math.PI * 2 + (d.offenderGroupId * 0.9);
            const tx = info.x + Math.cos(slotAng) * ringR;
            const tz = info.z + Math.sin(slotAng) * ringR;
            const sdx = tx - rig.root.position.x;
            const sdz = tz - rig.root.position.z;
            const sd = Math.hypot(sdx, sdz);
            if (sd > 0.06) {
              const step = Math.min(sd, 1.85 * dt);
              rig.root.position.x += (sdx / sd) * step;
              rig.root.position.z += (sdz / sd) * step;
            }
            // Face straight toward the ring centroid (dead circle ignoring DJ!)
            const ang = Math.atan2(info.x - rig.root.position.x, info.z - rig.root.position.z);
            let diff = ang - rig.root.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            rig.root.rotation.y += diff * (1 - Math.exp(-8 * dt));

            d.yapSwapTimer -= dt * (eqKill ? 1.8 : 1.0);
            if (d.yapSwapTimer <= 0) {
              d.yapRole = d.yapRole === "talk" ? "listen" : "talk";
              d.yapSwapTimer = (eqKill ? 1.1 : 2.0) + Math.random() * 0.9;
              if (d.yapRole === "talk" && yapAudioCooldown <= 0) {
                yapAudioCooldown = eqKill ? 0.45 : 1.35;
                callbacks.onYap?.();
              }
            }
            const poseName = d.yapRole === "talk" ? "yapper_talk" : "yapper_listen";
            applyPose(rig, sampleSpecialPose(poseName, elapsedSec, d.id * 1.37), specBlend);

            if (d.yapRole === "talk" || eqKill) {
              rig.bones.head.getWorldPosition(_tmpHead);
              _tmpPartner.set(info.x, _tmpHead.y, info.z);
              _tmpDir.copy(_tmpPartner).sub(_tmpHead);
              const dirLen = Math.max(0.01, _tmpDir.length());
              _tmpDir.divideScalar(dirLen);
              const angScreen = Math.atan2(_tmpDir.dot(_tmpCamUp), _tmpDir.dot(_tmpCamRight));

              const worldToLocal = (wx, wy, wz, out) => {
                out.set(wx, wy, wz);
                rig.root.worldToLocal(out);
                return out;
              };
              const cy = _tmpHead.y + 0.32;
              const phaseA = ((elapsedSec * (eqKill ? 2.4 : 1.75) + d.id * 0.37) % 1 + 1) % 1;
              const phaseB = (phaseA + 0.5) % 1;
              const burstEnv = eqKill ? 1.0 : 0.88 + 0.12 * Math.sin(elapsedSec * 3.1 + d.id * 1.7);
              const waveBoost = eqKill ? 1.62 : 1.38;

              const pA = worldToLocal(
                _tmpHead.x + _tmpDir.x * (0.18 + phaseA * 0.34),
                cy + 0.04,
                _tmpHead.z + _tmpDir.z * (0.18 + phaseA * 0.34),
                _tmpPartner
              );
              d.avatar.yapWaveA.position.copy(pA);
              d.avatar.yapWaveA.scale.setScalar((0.44 + phaseA * 0.26) * waveBoost);
              d.avatar.yapWaveMatA.rotation = angScreen;
              d.avatar.yapWaveMatA.opacity = Math.min(1, (0.4 + Math.sin(phaseA * Math.PI) * 0.56) * burstEnv * waveBoost);
              d.avatar.yapWaveA.visible = true;

              const pB = worldToLocal(
                _tmpHead.x + _tmpDir.x * (0.18 + phaseB * 0.34),
                cy + 0.04,
                _tmpHead.z + _tmpDir.z * (0.18 + phaseB * 0.34),
                _tmpPartner
              );
              d.avatar.yapWaveB.position.copy(pB);
              d.avatar.yapWaveB.scale.setScalar((0.36 + phaseB * 0.24) * waveBoost);
              d.avatar.yapWaveMatB.rotation = angScreen;
              d.avatar.yapWaveMatB.opacity = Math.min(1, (0.3 + Math.sin(phaseB * Math.PI) * 0.48) * burstEnv * waveBoost);
              d.avatar.yapWaveB.visible = true;
            }
          } else {
            applyPose(rig, sampleSpecialPose("yapper_lost", elapsedSec, d.id * 1.37), specBlend);
          }
        } else if (d.enemyType === "pic_taker") {
          d.avatar.phoneGroup.visible = true;
          rig.root.rotation.y += (d.baseYaw - rig.root.rotation.y) * (1 - Math.exp(-8 * dt));
          applyPose(rig, sampleSpecialPose("pic_taking", elapsedSec, d.id), specBlend);
          d.flashTimer -= dt;
          if (d.flashTimer <= 1.35 && d.flashTimer > 0) {
            d.phoneCharging = true;
            if (!d.phoneChargeWarned) {
              d.phoneChargeWarned = true;
              callbacks.onPhoneCharge?.();
            }
            const chargeT = 1 - d.flashTimer / 1.35;
            const blink = 0.72 + Math.sin(elapsedSec * (16 + chargeT * 26)) * 0.28;
            d.avatar.flashBulb.material.color.setHex(chargeT > 0.7 ? 0xffffff : 0xbde8ff);
            d.avatar.flashBulb.material.opacity = (0.28 + chargeT * 0.64) * blink;
            d.avatar.flashBulb.scale.setScalar(0.65 + chargeT * 0.95);
            d.avatar.flashBulb.visible = true;
          } else {
            d.phoneCharging = false;
          }
          if (d.flashTimer <= 0) {
            d.flashTimer = 3.8 + Math.random() * 1.2;
            d.phoneCharging = false;
            d.phoneChargeWarned = false;
            d.avatar.flashBulb.material.color.setHex(0xffffff);
            d.avatar.flashBulb.material.opacity = 1.0;
            d.avatar.flashBulb.scale.setScalar(1.9);
            d.avatar.flashBulb.visible = true;
            camFlashAlpha = Math.min(0.46, camFlashAlpha + 0.26);
            vibeDrainPerSec += 1.6 * picTakerDrainMult;
            callbacks.onCameraFlash?.();
          }
        } else if (d.enemyType === "attention_seeker") {
          const pose = sampleSpecialPose("attention_seeking", elapsedSec, d.id);
          applyPose(rig, pose, specBlend);
          rig.root.rotation.y = d.baseYaw + pose.rootYaw;
        } else if (d.enemyType === "drink_spiller") {
          d.avatar.cup.visible = true;
          const swayX = Math.sin(elapsedSec * 1.6 + d.id) * 1.1;
          rig.root.position.x = Math.max(CLUB_BOUNDS.floorMinX + 0.8, Math.min(CLUB_BOUNDS.floorMaxX - 0.8, rig.root.position.x + swayX * dt * 0.65));
          rig.root.position.z = Math.max(CLUB_BOUNDS.floorMinZ + 0.7, Math.min(CLUB_BOUNDS.floorMaxZ - 1.0, rig.root.position.z + Math.cos(elapsedSec * 1.3 + d.id) * dt * 0.45));
          applyPose(rig, sampleSpecialPose("drink_spilling", elapsedSec, d.id), specBlend);
          d.spillTimer -= dt;
          if (d.spillTimer <= 0) {
            d.spillTimer = 2.6 + Math.random() * 0.9;
            spawnPuddle(rig.root.position.x, rig.root.position.z);
            callbacks.onSpill?.();
          }
        } else if (d.enemyType === "deck_rusher") {
          // Aim for LEFT or RIGHT front barrier gap from active venue bounds!
          const gapX = rig.root.position.x < 0 ? CLUB_BOUNDS.breachGaps[0] : CLUB_BOUNDS.breachGaps[1];
          const stopZ = CLUB_BOUNDS.barrierZ + 0.35;
          const dx = gapX - rig.root.position.x;
          const dz = stopZ - rig.root.position.z;
          const len = Math.hypot(dx, dz);
          const rushSpeed = 1.32;
          if (len > 0.18) {
            rig.root.position.x += (dx / len) * rushSpeed * dt;
            rig.root.position.z += (dz / len) * rushSpeed * dt;
            rig.root.rotation.y = Math.atan2(dx, dz);
          } else {
            rig.root.rotation.y = Math.PI; // Face booth shaking the barrier rail!
          }
          const proximity = Math.max(0, 1 - (rig.root.position.z - stopZ) / 6.5);
          rusherAlert = Math.max(rusherAlert, proximity);
          applyPose(rig, sampleSpecialPose("deck_rushing", elapsedSec, d.id), specBlend);

          if (rig.root.position.z <= stopZ + 0.35) {
            if (!d.breachWarned) {
              d.breachWarned = true;
              callbacks.onDeckBreach?.();
            }
            vibeDrainPerSec += 3.4;
          }
        } else if (d.enemyType === "creep") {
          const victim = d.victimId != null ? dancers.find((x) => x.id === d.victimId) : null;
          if (victim && victim.state === "harassed") {
            const vdx = victim.avatar.rig.root.position.x - rig.root.position.x;
            const vdz = victim.avatar.rig.root.position.z - rig.root.position.z;
            const vd = Math.hypot(vdx, vdz);
            if (vd > 0.58) {
              rig.root.position.x += (vdx / vd) * Math.min(vd - 0.54, 1.35 * dt);
              rig.root.position.z += (vdz / vd) * Math.min(vd - 0.54, 1.35 * dt);
            }
            rig.root.rotation.y = Math.atan2(vdx, vdz);
            d.harassTimer += dt;
            if (d.harassTimer >= 9.5) {
              victim.state = "exiting";
              victim.harasserId = null;
              victim.exitPos = nearestExit(victim.avatar.rig.root.position).clone();
              d.victimId = null;
              vibeDrainPerSec += 5.0 / Math.max(0.001, dt);
              callbacks.onVictimFled?.(victim.avatar.rig.root.position.clone());
            }
          } else {
            // Find another dancing target if victim escaped!
            const nextV = dancers.find(
              (c) => c.state === "dancing" && dist2D(c.avatar.rig.root.position.x, c.avatar.rig.root.position.z, rig.root.position.x, rig.root.position.z) < 3.4
            );
            if (nextV) {
              nextV.state = "harassed";
              nextV.harasserId = d.id;
              d.victimId = nextV.id;
              d.harassTimer = 0;
            }
          }
          applyPose(rig, sampleSpecialPose("creep_lurk", elapsedSec, d.id), specBlend);
        } else if (d.enemyType === "wannabe_dj") {
          // Blinking cyan USB stick held out stealthily while flanking outer walls -> side steps!
          d.avatar.usbGroup.visible = true;
          const blink = Math.sin(elapsedSec * 14 + d.id) > 0.1 ? 1.0 : 0.18;
          d.avatar.usbLedMat.color.setHex(blink > 0.5 ? 0x55f6ff : 0x0c3440);
          d.avatar.usbHaloMat.opacity = (flood ? 0.95 : 0.72) * blink;
          d.avatar.usbHalo.scale?.setScalar?.(flood ? 1.6 : 1.0);

          const sX = d.flankSide;
          const curZ = rig.root.position.z;
          // Waypoints: outer wall flank -> booth side stairs (x=±3.95, z=-6.6) -> riser behind CDJs!
          let tx;
          let tz;
          let ty = 0;
          if (curZ > -2.5) {
            tx = sX * CLUB_BOUNDS.usbFlankX;
            tz = CLUB_BOUNDS.floorMinZ;
          } else if (curZ > CLUB_BOUNDS.usbRiserZ) {
            tx = sX * CLUB_BOUNDS.usbStepX;
            tz = CLUB_BOUNDS.usbStepZ;
          } else {
            tx = sX * CLUB_BOUNDS.usbRiserX;
            tz = CLUB_BOUNDS.usbRiserZ;
            ty = 1.0;
          }
          const dx = tx - rig.root.position.x;
          const dz = tz - rig.root.position.z;
          const len = Math.hypot(dx, dz);
          if (len > 0.22) {
            const sneakSpeed = 1.15;
            rig.root.position.x += (dx / len) * sneakSpeed * dt;
            rig.root.position.z += (dz / len) * sneakSpeed * dt;
            rig.root.rotation.y = Math.atan2(dx, dz);
          }
          rig.root.position.y += (ty - rig.root.position.y) * Math.min(1, dt * 6);
          applyPose(rig, sampleSpecialPose("usb_sneak", elapsedSec, d.id), specBlend);

          if (rig.root.position.z <= -5.65 && Math.abs(rig.root.position.x) < 2.8) {
            usbHijack = 1.0;
            if (!d.hijackWarned) {
              d.hijackWarned = true;
              callbacks.onUsbHijack?.();
            }
            vibeDrainPerSec += 6.5;
          } else if (rig.root.position.z <= -2.8) {
            usbHijack = Math.max(usbHijack, 0.42);
          }
        } else if (d.enemyType === "the_plow") {
          // 1.32x towering male tank marching straight back -> front rail, shoving dancers sideways!
          setRigScale(rig, 1.32);
          const marchSpeed = (d.armorFlashTimer > 0 ? 0.22 : 0.72) * gatekeepSlow;
          const stopZ = -2.1;
          if (rig.root.position.z > stopZ) {
            rig.root.position.z = Math.max(stopZ, rig.root.position.z - marchSpeed * dt);
            rig.root.rotation.y = Math.PI;
          } else {
            const patrolX = Math.sin(elapsedSec * 0.45 + d.id) * 4.5;
            const pdx = patrolX - rig.root.position.x;
            rig.root.position.x += Math.sign(pdx) * Math.min(Math.abs(pdx), 0.75 * dt);
            rig.root.rotation.y = Math.PI + Math.sign(pdx) * 0.3;
            vibeDrainPerSec += 2.2;
          }
          // Shove nearby dancing crowd out of his lane
          const px = rig.root.position.x;
          const pz = rig.root.position.z;
          for (const other of dancers) {
            if (other.id === d.id || other.state !== "dancing") continue;
            const ox = other.avatar.rig.root.position.x - px;
            const oz = other.avatar.rig.root.position.z - pz;
            const od = Math.hypot(ox, oz);
            if (od < 1.35) {
              const side = ox >= 0 ? 1 : -1;
              other.avatar.rig.root.position.x = Math.max(CLUB_BOUNDS.floorMinX + 0.6, Math.min(CLUB_BOUNDS.floorMaxX - 0.6, other.avatar.rig.root.position.x + side * 3.1 * dt));
              other.avatar.rig.root.position.z = Math.max(CLUB_BOUNDS.floorMinZ + 0.6, Math.min(CLUB_BOUNDS.floorMaxZ - 0.5, other.avatar.rig.root.position.z + (oz / Math.max(0.1, od)) * 0.9 * dt));
            }
          }
          applyPose(rig, sampleSpecialPose("plow_march", elapsedSec, d.id), specBlend);
        } else if (d.enemyType === "wired") {
          // 2x-tempo jitterer darting erratically across the floor (shades armor popped on hit 1!)
          d.avatar.shadesArmor.visible = d.shadesOn;
          d.avatar.shadesArmorRimMat.color.setHex(0xa8ff28);
          d.wanderTimer -= dt;
          if (d.wanderTimer <= 0 || dist2D(rig.root.position.x, rig.root.position.z, d.wanderX, d.wanderZ) < 0.45) {
            d.wanderTimer = (d.wiredBoostTimer > 0 ? 0.55 : 0.9) + Math.random() * 0.5;
            d.wanderX = Math.max(CLUB_BOUNDS.floorMinX + 1.4, Math.min(CLUB_BOUNDS.floorMaxX - 1.4, d.homeX + (Math.random() - 0.5) * 7.5));
            d.wanderZ = Math.max(CLUB_BOUNDS.floorMinZ + 1.2, Math.min(CLUB_BOUNDS.floorMaxZ - 1.2, d.homeZ + (Math.random() - 0.5) * 5.8));
          }
          const wdx = d.wanderX - rig.root.position.x;
          const wdz = d.wanderZ - rig.root.position.z;
          const wlen = Math.hypot(wdx, wdz);
          const wSpeed = (d.wiredBoostTimer > 0 ? 3.2 : 1.95) * gatekeepSlow;
          if (wlen > 0.08) {
            rig.root.position.x = Math.max(CLUB_BOUNDS.floorMinX + 0.6, Math.min(CLUB_BOUNDS.floorMaxX - 0.6, rig.root.position.x + (wdx / wlen) * wSpeed * dt));
            rig.root.position.z = Math.max(CLUB_BOUNDS.floorMinZ + 0.8, Math.min(CLUB_BOUNDS.floorMaxZ - 0.8, rig.root.position.z + (wdz / wlen) * wSpeed * dt));
            rig.root.rotation.y = Math.atan2(wdx, wdz);
          }
          applyPose(rig, sampleSpecialPose("wired_twitch", elapsedSec * (d.wiredBoostTimer > 0 ? 1.45 : 1.0), d.id), specBlend);
        } else if (d.enemyType === "mosh_bro") {
          // 1.15x broad male flailer carving a dead hole in the crowd around him!
          setRigScale(rig, 1.15);
          rig.root.position.x = Math.max(CLUB_BOUNDS.floorMinX + 1.0, Math.min(CLUB_BOUNDS.floorMaxX - 1.0, rig.root.position.x + Math.sin(elapsedSec * 2.1 + d.id) * 0.85 * dt));
          rig.root.position.z = Math.max(CLUB_BOUNDS.floorMinZ + 1.0, Math.min(CLUB_BOUNDS.floorMaxZ - 1.2, rig.root.position.z + Math.cos(elapsedSec * 1.8 + d.id) * 0.65 * dt));
          rig.root.rotation.y += 3.1 * dt;
          const mx = rig.root.position.x;
          const mz = rig.root.position.z;
          for (const other of dancers) {
            if (other.id === d.id || other.state !== "dancing") continue;
            const ox = other.avatar.rig.root.position.x - mx;
            const oz = other.avatar.rig.root.position.z - mz;
            const od = Math.hypot(ox, oz);
            if (od < 2.15 && od > 0.02) {
              other.avatar.rig.root.position.x = Math.max(CLUB_BOUNDS.floorMinX + 0.5, Math.min(CLUB_BOUNDS.floorMaxX - 0.5, other.avatar.rig.root.position.x + (ox / od) * 3.3 * dt));
              other.avatar.rig.root.position.z = Math.max(CLUB_BOUNDS.floorMinZ + 0.6, Math.min(CLUB_BOUNDS.floorMaxZ - 0.4, other.avatar.rig.root.position.z + (oz / od) * 3.3 * dt));
            }
          }
          applyPose(rig, sampleSpecialPose("mosh_flail", elapsedSec, d.id), specBlend);
        } else if (d.enemyType === "plur_raver") {
          // Raver girl wearing ONLY glowing rainbow mini-skirt, crop top & glasses + speech bubble!
          d.avatar.plurTopGroup.visible = true;
          d.avatar.plurSkirtMesh.visible = true;
          d.avatar.plurGlasses.visible = d.shadesOn;
          d.avatar.plurBubble.position.y = 2.86;
          d.avatar.plurBubble.visible = true;
          d.plurLineTimer -= dt;
          if (d.plurLineTimer <= 0) {
            d.plurLineIdx = (d.plurLineIdx + 1) % PLUR_LINES.length;
            d.avatar.setPlurText(PLUR_LINES[d.plurLineIdx]);
            d.plurLineTimer = 3.6 + Math.random() * 0.8;
          }
          d.wanderTimer -= dt;
          if (d.wanderTimer <= 0 || dist2D(rig.root.position.x, rig.root.position.z, d.wanderX, d.wanderZ) < 0.4) {
            d.wanderTimer = 2.0 + Math.random() * 1.4;
            d.wanderX = Math.max(CLUB_BOUNDS.floorMinX + 1.8, Math.min(CLUB_BOUNDS.floorMaxX - 1.8, d.homeX + (Math.random() - 0.5) * 4.8));
            d.wanderZ = Math.max(CLUB_BOUNDS.floorMinZ + 1.8, Math.min(CLUB_BOUNDS.floorMaxZ - 2.0, d.homeZ + (Math.random() - 0.5) * 4.2));
          }
          const pdx = d.wanderX - rig.root.position.x;
          const pdz = d.wanderZ - rig.root.position.z;
          const plen = Math.hypot(pdx, pdz);
          if (plen > 0.1) {
            rig.root.position.x += (pdx / plen) * 1.05 * dt;
            rig.root.position.z += (pdz / plen) * 1.05 * dt;
            rig.root.rotation.y = Math.atan2(pdx, pdz);
          }
          applyPose(rig, sampleSpecialPose("plur_bounce", elapsedSec, d.id), specBlend);
        } else if (d.enemyType === "fan_clacker") {
          // Off-beat giant magenta folding rave fan snapping sharply over the techno!
          d.avatar.raveFan.visible = true;
          const snap = Math.pow(Math.max(0, Math.sin(elapsedSec * 7.85 + d.id)), 4);
          d.avatar.raveFan.scale.set(0.75 + snap * 0.55, 0.85 + snap * 0.3, 1);
          rig.root.rotation.y += (d.baseYaw - rig.root.rotation.y) * (1 - Math.exp(-8 * dt));
          d.clackTimer -= dt;
          if (d.clackTimer <= 0) {
            d.clackTimer = 1.9 + Math.random() * 0.6;
            if (fanClackCooldown <= 0) {
              fanClackCooldown = 1.15;
              callbacks.onFanClack?.();
            }
          }
          applyPose(rig, sampleSpecialPose("fan_clack", elapsedSec, d.id), specBlend);
        } else if (d.enemyType === "doomscroller") {
          // Dead still scrolling bright lowered phone at chest height (NO flash!) + upward face glow!
          d.avatar.phoneGroup.visible = true;
          d.avatar.doomFaceGlow.visible = true;
          d.avatar.flashBulb.material.opacity = 0;
          rig.root.rotation.y += (d.baseYaw - rig.root.rotation.y) * (1 - Math.exp(-8 * dt));
          for (const other of dancers) {
            if (other.id === d.id || other.state !== "dancing") continue;
            const ox = other.avatar.rig.root.position.x - rig.root.position.x;
            const oz = other.avatar.rig.root.position.z - rig.root.position.z;
            const od = Math.hypot(ox, oz);
            if (od < 0.85 && od > 0.02) {
              other.avatar.rig.root.position.x += (ox / od) * 0.9 * dt;
              other.avatar.rig.root.position.z += (oz / od) * 0.9 * dt;
            }
          }
          applyPose(rig, sampleSpecialPose("doomscroll", elapsedSec, d.id), specBlend);
        } else if (d.enemyType === "laser_pen") {
          // Male offender sweeping a vivid green laser pointer right at your scope/perch!
          d.avatar.laserPenGroup.visible = true;
          const camP = camera ? camera.position : _tmpLaserTo.set(0, CLUB_BOUNDS.eyeY, CLUB_BOUNDS.eyeZ);
          const ang = Math.atan2(camP.x - rig.root.position.x, camP.z - rig.root.position.z);
          rig.root.rotation.y += (ang - rig.root.rotation.y) * (1 - Math.exp(-9 * dt));
          applyPose(rig, sampleSpecialPose("laser_aim", elapsedSec, d.id), specBlend);

          if (camera) {
            anyLaserActive = true;
            d.avatar.lpTip.getWorldPosition(_tmpLaserFrom);
            if (d.laserLockTimer > 0) {
              if (!d.laserWarned) {
                d.laserWarned = true;
                callbacks.onLaserWarn?.();
              }
              d.laserLockTimer -= dt;
              const tLeft = Math.max(0, d.laserLockTimer / 2.45);
              // Slower, fairer sweeping green beam closing smoothly onto your camera perch!
              d.laserAimTarget.set(
                camera.position.x + Math.sin(elapsedSec * 4.4 + d.id) * tLeft * 3.1,
                camera.position.y - 0.15 + Math.cos(elapsedSec * 3.8) * tLeft * 1.5,
                camera.position.z + 0.35
              );
              if (d.laserLockTimer <= 0) {
                d.laserLockPos.copy(camera.position);
              }
            } else {
              // Locked beam tracks player gently (0.78 m/s) — easy to out-strafe with A/D!
              const chaseDir = _tmpDir.copy(camera.position).sub(d.laserLockPos);
              const chaseDist = chaseDir.length();
              if (chaseDist > 1.85) {
                d.laserLockTimer = 2.05;
                d.laserWarned = false;
                callbacks.onLaserDodged?.();
              } else {
                if (chaseDist > 0.05) {
                  d.laserLockPos.addScaledVector(chaseDir.divideScalar(chaseDist), Math.min(chaseDist, 0.78 * dt));
                }
                d.laserAimTarget.copy(d.laserLockPos);
                if (chaseDist < 1.25) {
                  const maxGlare = lowStrobe ? 0.46 : 0.76;
                  laserGlareAlpha = Math.min(maxGlare, laserGlareAlpha + dt * 1.45);
                }
              }
            }

            // Position & orient volumetric emerald laser beam from pen tip to aim target
            const beamLen = _tmpLaserFrom.distanceTo(d.laserAimTarget);
            _tmpLaserMid.addVectors(_tmpLaserFrom, d.laserAimTarget).multiplyScalar(0.5);
            _tmpLaserDir.subVectors(d.laserAimTarget, _tmpLaserFrom).normalize();
            laserBeamMesh.position.copy(_tmpLaserMid);
            laserBeamMesh.quaternion.setFromUnitVectors(_upAxis, _tmpLaserDir);
            laserBeamMesh.scale.set(1, beamLen, 1);
            laserBeamMesh.visible = true;
            laserCoreMesh.position.copy(_tmpLaserMid);
            laserCoreMesh.quaternion.setFromUnitVectors(_upAxis, _tmpLaserDir);
            laserCoreMesh.scale.set(1, beamLen, 1);
            laserCoreMesh.visible = true;
            const lockedPulse = d.laserLockTimer <= 0 ? 0.92 : 0.55 + Math.sin(elapsedSec * 18) * 0.25;
            laserBeamMat.opacity = lockedPulse * 0.72;
            laserCoreMat.opacity = lockedPulse * 0.92;
          }
        } else if (d.enemyType === "smoke_blower") {
          // Glowing cyan-violet vape pen blowing thick localized 3D smoke clouds over the floor!
          d.avatar.vapeGroup.visible = true;
          const vapePulse = 0.55 + Math.sin(elapsedSec * 4.8 + d.id) * 0.45;
          d.avatar.vapeHaloMat.opacity = 0.42 + vapePulse * 0.44;
          rig.root.rotation.y += (d.baseYaw - rig.root.rotation.y) * (1 - Math.exp(-8 * dt));
          applyPose(rig, sampleSpecialPose("vape_puff", elapsedSec, d.id), specBlend);
          d.vapeTimer -= dt;
          if (d.vapeTimer <= 0) {
            d.vapeTimer = 4.2 + Math.random() * 1.0;
            spawnSmokeCloud(rig.root.position.x, rig.root.position.z);
          }
        }

        const persists =
          d.enemyType === "deck_rusher" ||
          d.enemyType === "creep" ||
          d.enemyType === "wannabe_dj" ||
          d.enemyType === "the_plow" ||
          d.enemyType === "wired" ||
          d.enemyType === "mosh_bro" ||
          d.enemyType === "plur_raver" ||
          d.enemyType === "laser_pen" ||
          (d.enemyType === "yapper" && !d.ringBroken && d.offenderGroupId != null);
        if (d.stateTimer <= 0 && !persists) {
          d.state = "dancing";
          d.isOffender = false;
          d.enemyType = null;
          d.offenderGroupId = null;
          d.ringBroken = false;
          resetEnemyProps(d);
        }
      }
    }

    if (!anyLaserActive) {
      laserBeamMesh.visible = false;
      laserCoreMesh.visible = false;
    }

    updateBouncer(dt, elapsedSec);

    return {
      vibeDrain: vibeDrainPerSec * dt,
      rusherAlert,
      usbHijack,
      activeEnemies: activeOffenderCount(),
      camFlashAlpha,
      laserGlareAlpha,
      breatherLeft: breatherTimer,
      puddleCount: puddles.length,
      smokeCount: smokeClouds.length,
      activeProjectiles: projectiles.length,
      activePowerups: powerups.length,
    };
  }

  return {
    populateCrowd,
    clearAll,
    update,
    handleStrobeHit,
    dispatchBouncerTo,
    clearSmokeClouds,
    throwFloorScore,
    getActiveProjectiles: () => projectiles,
    interceptProjectile,
    deflectAllProjectiles,
    getActivePowerups: () => powerups,
    collectPowerup,
    sweepAllOffenders,
    triggerBreather,
    getDancers: () => dancers,
    getActiveCount: activeOffenderCount,
  };
}
