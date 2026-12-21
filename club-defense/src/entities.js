import * as THREE from "../vendor/three.module.min.js";
import { CLUB_BOUNDS } from "./club.js";
import { createBouncerAvatar, createCrowdDancer, resetCrowdLookDeck } from "./avatars.js";
import { applyPose, pickNextDance, sampleDancePose, sampleSpecialPose } from "./dances.js";
import { ENEMY_TYPES } from "./levels.js";

/**
 * Crowd, Enemy AI (Yapper contagion rings, Camerabug charge/interrupt,
 * Attention Seekers, Drink Spillers with hazardous puddles, Deck Rushers with
 * knockback), overhead spotlight pin FX, crowd shaming ripple, and Bouncer AI.
 */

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
  let spawnTimer = 1.0;
  let lastPhraseBar = -1;
  let camFlashAlpha = 0;
  let yapAudioCooldown = 0;
  let fanClackCooldown = 0;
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

  function clearAll() {
    dancers.forEach((d) => group.remove(d.avatar.rig.root));
    dancers = [];
    puddles.forEach((p) => puddleGroup.remove(p.mesh));
    puddles = [];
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
    bouncer.rig.root.position.set(-9.5, 0, 8.8);
    camFlashAlpha = 0;
    prevIsDrop = false;
  }

  function populateCrowd(count) {
    clearAll();
    resetCrowdLookDeck();
    const placed = [];
    for (let i = 0; i < count; i++) {
      let x = 0;
      let z = 3;
      let tries = 0;
      while (tries < 40) {
        const u = Math.pow(Math.random(), 0.85);
        z = CLUB_BOUNDS.floorMinZ + u * (CLUB_BOUNDS.floorMaxZ - CLUB_BOUNDS.floorMinZ - 0.6);
        const halfW = 9.4 - (1 - u) * 1.4;
        x = (Math.random() * 2 - 1) * halfW;
        const tooClose = placed.some((p) => dist2D(x, z, p.x, p.z) < 1.18);
        if (!insidePillar(x, z, 0.95) && !tooClose) break;
        tries++;
      }
      placed.push({ x, z });

      const zone = z < 2.2 ? "rail" : z < 9.5 && Math.abs(x) < 7.2 ? "mid" : "edge";
      const avatar = createCrowdDancer(i, textures);
      avatar.rig.root.position.set(x, 0, z);
      const baseYaw = Math.atan2(-x, -6.3 - z) + (Math.random() - 0.5) * 0.55;
      avatar.rig.root.rotation.y = baseYaw;

      const startDance = pickNextDance(zone, "");
      const dancer = {
        id: i,
        avatar,
        zone,
        homeX: x,
        homeZ: z,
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
      };
      dancers.push(dancer);
      group.add(avatar.rig.root);
    }
    spawnTimer = 1.6; // Let the first beat land before the first incident forms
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
    for (const d of dancers) {
      if (d.state !== "offending") continue;
      if (d.enemyType === "deck_rusher") activeRushers++;
      else if (d.enemyType === "the_plow") activePlows++;
      else if (d.enemyType === "mosh_bro") activeMosh++;
      else if (d.enemyType === "plur_raver") activePlur++;
    }
    const spawnWeights = { ...level.weights };
    if (activeRings.size >= maxRings) spawnWeights.yapper = 0;
    if (activeRushers >= maxRushers) spawnWeights.deck_rusher = 0;
    if (activePlows >= 1) spawnWeights.the_plow = 0;
    if (activeMosh >= maxMosh) spawnWeights.mosh_bro = 0;
    if (activePlur >= 2) spawnWeights.plur_raver = 0;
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

    if (enemyType === "yapper") {
      const lead = candidates[Math.floor(Math.random() * candidates.length)];
      let best = null;
      let bestDist = 3.0;
      for (const other of candidates) {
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
      const front = candidates.filter((d) => d.homeZ < 4.2);
      const pool = front.length ? front : candidates;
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
      const lead = candidates[Math.floor(Math.random() * candidates.length)];
      let victim = null;
      let bestDist = 3.6;
      for (const other of candidates) {
        if (other.id === lead.id) continue;
        const dd = dist2D(lead.homeX, lead.homeZ, other.homeX, other.homeZ);
        if (dd < bestDist) {
          bestDist = dd;
          victim = other;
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
      const edges = candidates.filter((d) => Math.abs(d.homeX) > 4.2);
      const pool = edges.length ? edges : candidates;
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
      const back = candidates.filter((d) => d.homeZ > 7.5);
      const pool = back.length ? back : candidates;
      const d = pool[Math.floor(Math.random() * pool.length)];
      d.state = "offending";
      d.isOffender = true;
      d.enemyType = "the_plow";
      initMultiHp(d, "the_plow");
      d.avatar.rig.root.scale.setScalar(d.avatar.baseScale * 1.28);
      d.stateTimer = ENEMY_TYPES.the_plow.activeDuration;
      callbacks.onEnemySpawn?.("the_plow");
      return;
    }

    if (enemyType === "wired") {
      const d = candidates[Math.floor(Math.random() * candidates.length)];
      d.state = "offending";
      d.isOffender = true;
      d.enemyType = "wired";
      initMultiHp(d, "wired");
      d.shadesOn = true;
      d.avatar.shadesArmorRimMat.color.setHex(0xa8ff28);
      d.wanderX = d.avatar.rig.root.position.x;
      d.wanderZ = d.avatar.rig.root.position.z;
      d.wanderTimer = 0.2;
      d.stateTimer = ENEMY_TYPES.wired.activeDuration;
      callbacks.onEnemySpawn?.("wired");
      return;
    }

    if (enemyType === "mosh_bro") {
      const mid = candidates.filter((d) => d.homeZ > 1.0 && d.homeZ < 10.5 && Math.abs(d.homeX) < 6.8);
      const pool = mid.length ? mid : candidates;
      const d = pool[Math.floor(Math.random() * pool.length)];
      d.state = "offending";
      d.isOffender = true;
      d.enemyType = "mosh_bro";
      initMultiHp(d, "mosh_bro");
      d.avatar.rig.root.scale.setScalar(d.avatar.baseScale * 1.12);
      d.stateTimer = ENEMY_TYPES.mosh_bro.activeDuration;
      callbacks.onEnemySpawn?.("mosh_bro");
      return;
    }

    if (enemyType === "plur_raver") {
      const mid = candidates.filter((d) => d.homeZ < 11.5);
      const pool = mid.length ? mid : candidates;
      const d = pool[Math.floor(Math.random() * pool.length)];
      d.state = "offending";
      d.isOffender = true;
      d.enemyType = "plur_raver";
      initMultiHp(d, "plur_raver");
      d.shadesOn = true;
      d.avatar.shadesArmorRimMat.color.setHex(0xff66cc);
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
      const front = candidates.filter((d) => d.homeZ < 8.5);
      const pool = front.length ? front : candidates;
      const d = pool[Math.floor(Math.random() * pool.length)];
      d.state = "offending";
      d.isOffender = true;
      d.enemyType = "doomscroller";
      initMultiHp(d, "doomscroller");
      d.stateTimer = ENEMY_TYPES.doomscroller.activeDuration;
      callbacks.onEnemySpawn?.("doomscroller");
      return;
    }

    const d = candidates[Math.floor(Math.random() * candidates.length)];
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
    d.avatar.raveFan.visible = false;
    d.avatar.hpGroup.visible = false;
    d.avatar.plurBubble.visible = false;
    d.avatar.rig.root.scale.setScalar(d.avatar.baseScale);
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

      // Multi-shot armor/stagger handling: chip HP & break shades/stagger before final KO!
      if (dancer.hp > 1) {
        const dmg = type === "the_plow" && ctx.onBeat && dancer.hp >= 2 ? 2 : 1;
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
            dancer.avatar.shadesArmor.visible = false;
            label = "GOGGLES OFF";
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
        ringBroken: false,
        ringSize: 1,
        worldPos: hitWorld,
      };

      // Camerabug flash interrupt check
      if (type === "pic_taker" && dancer.phoneCharging) {
        tags.flashDenied = true;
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

      const resolution = useEscort ? "BOUNCER" : "SHAMED";
      callbacks.onEnemyHit?.(type, beam, resolution, tags);
      return { kind: "enemy", type, resolution, tags };
    }

    if (dancer.state === "dancing" || dancer.state === "shaming_other") {
      dancer.state = "blinded";
      dancer.isOffender = false;
      dancer.stateTimer = 2.4;
      dancer.friendlyFlashTimer = 2.4;
      spawnSpotlightPin(dancer.avatar.rig.root.position.x, dancer.avatar.rig.root.position.z, 0xff2052, 0.9);
      callbacks.onFriendlyFire?.(beam, { worldPos: hitWorld });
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
    const { eqKill = false, flood = false, lowStrobe = false } = abilityState;
    const beatFloat = beat + beatPhase;
    camFlashAlpha = Math.max(0, camFlashAlpha - dt * 3.8);
    yapAudioCooldown = Math.max(0, yapAudioCooldown - dt);
    fanClackCooldown = Math.max(0, fanClackCooldown - dt);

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

    // Detect drop transition cue
    if (isPlaying && !audioState.loading) {
      if (isDrop && !prevIsDrop) {
        callbacks.onDropStart?.();
        // Energize the whole crowd on a drop slam!
        dancers.forEach((d) => {
          if (d.state === "dancing") d.hypeTimer = Math.max(d.hypeTimer, 2.5);
        });
      }
      prevIsDrop = isDrop;
    }

    const phraseTick = bar !== lastPhraseBar && bar % 4 === 0;
    if (phraseTick) lastPhraseBar = bar;

    // Spawn escalating offenders (tighter surges during drops!)
    if (isPlaying && level && !audioState.loading) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        trySpawnEnemy(level, progress, isDrop);
        const [startI, endI] = level.spawnInterval;
        const dropFactor = isDrop ? 0.78 : 1.0;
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
      // Default calm matte crowd baseline — offenders override with crisp silhouette rim lift!
      _setEmissive(rig, 0x0b0f13, 0.42);

      // Apply knockback impulse (e.g. Deck Rusher pushed backward off barrier)
      if (d.knockbackTimer > 0) {
        d.knockbackTimer = Math.max(0, d.knockbackTimer - dt);
        const damp = Math.exp(-3.8 * dt);
        rig.root.position.x = Math.max(-10.8, Math.min(10.8, rig.root.position.x + d.knockbackVx * dt));
        rig.root.position.z = Math.max(-4.6, Math.min(15.2, rig.root.position.z + d.knockbackVz * dt));
        d.knockbackVx *= damp;
        d.knockbackVz *= damp;
      }

      if (d.hypeTimer > 0) d.hypeTimer = Math.max(0, d.hypeTimer - dt);
      if (d.slipCooldown > 0) d.slipCooldown = Math.max(0, d.slipCooldown - dt);

      if (d.hitHaloTimer > 0) {
        d.hitHaloTimer = Math.max(0, d.hitHaloTimer - dt);
        d.avatar.hitHaloMat.opacity = (d.hitHaloTimer / 0.45) * 0.88;
      } else {
        d.avatar.hitHaloMat.opacity = 0;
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
      d.avatar.markerMat.opacity = 0;
      d.avatar.yapWaveA.visible = false;
      d.avatar.yapWaveB.visible = false;
      d.avatar.shadesArmor.visible = false;
      d.avatar.raveFan.visible = false;
      d.avatar.hpGroup.visible = false;
      d.avatar.plurBubble.visible = false;
      if (d.state !== "offending") {
        rig.root.scale.setScalar(d.avatar.baseScale);
      }
      if (!d.phoneCharging) {
        d.avatar.flashBulb.material.opacity = Math.max(0, d.avatar.flashBulb.material.opacity - dt * 6);
        d.avatar.flashBulb.scale.setScalar(1);
      }

      if (d.state === "dancing") {
        if (phraseTick && bar >= d.nextPhraseBars) {
          if (isDrop && d.zone !== "edge" && Math.random() < 0.5) {
            const dropMoves = ["double_drop_surge", "berghain_stomp", "hakken_step", "melbourne_shuffle"];
            d.currentDance = dropMoves[Math.floor(Math.random() * dropMoves.length)];
          } else {
            d.currentDance = pickNextDance(d.zone, d.currentDance);
          }
          d.nextPhraseBars = bar + 4 + Math.floor(Math.random() * 3) * 4;
        }
        const dx = d.homeX - rig.root.position.x;
        const dz = d.homeZ - rig.root.position.z;
        const dd = Math.hypot(dx, dz);
        if (dd > 0.12) {
          rig.root.position.x += (dx / dd) * Math.min(dd, 2.2 * dt);
          rig.root.position.z += (dz / dd) * Math.min(dd, 2.2 * dt);
        }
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
            { dirSign: d.dirSign, grooveEnergy: d.grooveEnergy * hypeBoost, seed: d.seed }
          );
          const danceBlend = dt > 0 ? 1 - Math.exp(-d.dampRate * dt) : 1;
          applyPose(rig, pose, danceBlend);
        }

        d.avatar.phoneGroup.visible = false;
        d.avatar.cup.visible = false;
        d.avatar.usbGroup.visible = false;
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
          rig.root.position.x = Math.max(-9.8, Math.min(9.8, rig.root.position.x + (awayX / len) * 0.45 * dt));
          rig.root.position.z = Math.max(-2.2, Math.min(14.2, rig.root.position.z + (awayZ / len) * 0.45 * dt));
        }
        rig.root.rotation.y = Math.atan2(awayX, awayZ);
        applyPose(rig, sampleSpecialPose("harassed_victim", elapsedSec, d.id), 1 - Math.exp(-14 * dt));
        // Subtle cool-white distress glow so the creep + victim pair reads instantly!
        _setEmissive(rig, 0x3b4e62, 0.78);
        if (flood) {
          d.avatar.ringMat.color.setHex(0xff7799);
          d.avatar.ringMat.opacity = 0.55;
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
        } else {
          d.avatar.ringMat.color.setHex(d.dispatchedTarget ? 0x38f0ff : 0xffffff);
          d.avatar.ringMat.opacity = (d.dispatchedTarget ? 0.85 : 0.55) * Math.max(0.25, Math.sin(elapsedSec * 22) * 0.5 + 0.5);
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
          rig.root.rotation.y = Math.atan2(dx, dz);
          applyPose(rig, sampleSpecialPose("escorted", elapsedSec, d.id), 0.22);
        }
        continue;
      }

      if (d.state === "escorted") {
        d.avatar.ringMat.color.setHex(0xf4efe8);
        d.avatar.ringMat.opacity = 0.4;
        applyPose(rig, sampleSpecialPose("escorted", elapsedSec, d.id), 0.28);
        continue;
      }

      if (d.state === "offending") {
        const def = ENEMY_TYPES[d.enemyType];
        d.stateTimer -= dt;
        // Yapper drain is computed once per ring above; broken ring recovery never drains vibe
        if (!d.ringBroken && d.enemyType !== "yapper") {
          vibeDrainPerSec += def.vibeDrain * (d.enemyType === "deck_rusher" ? 0.15 : 0.15);
        }

        const specBlend = dt > 0 ? 1 - Math.exp(-15 * dt) : 1;

        // Strong per-archetype silhouette glow + subtle fog-piercing overhead tell
        // (keeps the warehouse pitch-dark while killing the eyesight-test frustration!)
        if (d.armorFlashTimer > 0) d.armorFlashTimer = Math.max(0, d.armorFlashTimer - dt);
        if (d.wiredBoostTimer > 0) d.wiredBoostTimer = Math.max(0, d.wiredBoostTimer - dt);

        const plurHue = (elapsedSec * 0.55 + d.id * 0.23) % 1;
        let plurHex = 0xff66cc;
        if (d.enemyType === "plur_raver") {
          plurHex = _tmpColor.setHSL(plurHue, 0.95, 0.58).getHex();
        }
        if (d.armorFlashTimer > 0) {
          _setEmissive(rig, 0xf8fbff, 2.0);
        } else if (!d.ringBroken) {
          if (d.enemyType === "yapper") _setEmissive(rig, 0x994a0e, 1.45);
          else if (d.enemyType === "pic_taker") _setEmissive(rig, 0x2e6e99, 1.35);
          else if (d.enemyType === "attention_seeker") _setEmissive(rig, 0xb82e10, 1.55);
          else if (d.enemyType === "drink_spiller") _setEmissive(rig, 0x9c720c, 1.45);
          else if (d.enemyType === "creep") _setEmissive(rig, 0xb8103c, 1.65);
          else if (d.enemyType === "wannabe_dj") _setEmissive(rig, 0x0c88a8, 1.60);
          else if (d.enemyType === "deck_rusher") _setEmissive(rig, 0xc81808, 1.85);
          else if (d.enemyType === "the_plow") _setEmissive(rig, 0x687e96, 1.45);
          else if (d.enemyType === "wired") _setEmissive(rig, 0x6ca814, 1.55);
          else if (d.enemyType === "mosh_bro") _setEmissive(rig, 0xb83c0c, 1.55);
          else if (d.enemyType === "plur_raver") _setEmissive(rig, plurHex, 1.55);
          else if (d.enemyType === "fan_clacker") _setEmissive(rig, 0xa8189c, 1.55);
          else if (d.enemyType === "doomscroller") _setEmissive(rig, 0x8aa4c8, 1.35);
        }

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
          d.avatar.marker.rotation.y = elapsedSec * 3.4;
          d.avatar.marker.position.y = yPos + Math.sin(elapsedSec * 6.5 + d.id) * 0.08;
          d.avatar.marker.scale.setScalar(scale);
        };

        if (d.enemyType === "deck_rusher") {
          d.avatar.ringMat.color.setHex(def.color);
          d.avatar.ringMat.opacity = 0.88 * pulse;
          showMarker(def.color, 0.96 * pulse, 2.52, 1.15);
        } else if (d.enemyType === "yapper" && !d.ringBroken) {
          // Zero chevron on yappers — bright amber ground bounce + glowing warm bodies + high `)))` waves!
          d.avatar.ringMat.color.setHex(0xffa642);
          d.avatar.ringMat.opacity = (eqKill ? 0.78 : 0.44) * pulse;
        } else if (d.enemyType === "creep") {
          d.avatar.ringMat.color.setHex(0xff2855);
          d.avatar.ringMat.opacity = 0.76 * pulse;
          showMarker(0xff2855, 0.82 * pulse, 2.38, 0.72);
        } else if (d.enemyType === "attention_seeker") {
          d.avatar.ringMat.color.setHex(0xff4a18);
          d.avatar.ringMat.opacity = 0.68 * pulse;
          showMarker(0xff5a22, 0.78 * pulse, 2.58, 0.70);
        } else if (d.enemyType === "wannabe_dj") {
          d.avatar.ringMat.color.setHex(0x38f0ff);
          d.avatar.ringMat.opacity = 0.72 * pulse;
          showMarker(0x38f0ff, 0.88 * pulse, 2.40, 0.74);
        } else if (d.enemyType === "drink_spiller") {
          d.avatar.ringMat.color.setHex(0xffd24a);
          d.avatar.ringMat.opacity = 0.60 * pulse;
          showMarker(0xffd24a, 0.74 * pulse, 2.36, 0.64);
        } else if (d.enemyType === "pic_taker") {
          d.avatar.ringMat.color.setHex(0x88dcff);
          d.avatar.ringMat.opacity = 0.58 * pulse;
        } else if (d.enemyType === "the_plow") {
          d.avatar.ringMat.color.setHex(0xc8d6e8);
          d.avatar.ringMat.opacity = 0.82 * pulse;
          showMarker(0xc8d6e8, 0.86 * pulse, 2.66, 0.92);
        } else if (d.enemyType === "wired") {
          d.avatar.ringMat.color.setHex(0xa8ff28);
          d.avatar.ringMat.opacity = 0.76 * pulse;
          showMarker(0xa8ff28, 0.80 * pulse, 2.62, 0.68);
        } else if (d.enemyType === "mosh_bro") {
          d.avatar.ringMat.color.setHex(0xff6420);
          d.avatar.ringMat.opacity = 0.84 * pulse;
          showMarker(0xff6420, 0.84 * pulse, 2.62, 0.84);
        } else if (d.enemyType === "plur_raver") {
          d.avatar.ringMat.color.setHex(plurHex);
          d.avatar.ringMat.opacity = 0.78 * pulse;
        } else if (d.enemyType === "fan_clacker") {
          d.avatar.ringMat.color.setHex(0xff44ee);
          d.avatar.ringMat.opacity = 0.72 * pulse;
          showMarker(0xff44ee, 0.82 * pulse, 2.42, 0.68);
        } else if (d.enemyType === "doomscroller") {
          d.avatar.ringMat.color.setHex(0xe8f0ff);
          d.avatar.ringMat.opacity = 0.64 * pulse;
        }
        if (flood && !d.ringBroken) {
          d.avatar.ringMat.opacity = Math.max(d.avatar.ringMat.opacity, 0.85 * pulse);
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
            camFlashAlpha = Math.min(0.46, camFlashAlpha + 0.26);
            vibeDrainPerSec += 1.6;
            callbacks.onCameraFlash?.();
          }
        } else if (d.enemyType === "attention_seeker") {
          const pose = sampleSpecialPose("attention_seeking", elapsedSec, d.id);
          applyPose(rig, pose, specBlend);
          rig.root.rotation.y = d.baseYaw + pose.rootYaw;
        } else if (d.enemyType === "drink_spiller") {
          d.avatar.cup.visible = true;
          const swayX = Math.sin(elapsedSec * 1.6 + d.id) * 1.1;
          rig.root.position.x = Math.max(-9.6, Math.min(9.6, rig.root.position.x + swayX * dt * 0.65));
          rig.root.position.z = Math.max(-2.1, Math.min(14.0, rig.root.position.z + Math.cos(elapsedSec * 1.3 + d.id) * dt * 0.45));
          applyPose(rig, sampleSpecialPose("drink_spilling", elapsedSec, d.id), specBlend);
          d.spillTimer -= dt;
          if (d.spillTimer <= 0) {
            d.spillTimer = 2.6 + Math.random() * 0.9;
            spawnPuddle(rig.root.position.x, rig.root.position.z);
            callbacks.onSpill?.();
          }
        } else if (d.enemyType === "deck_rusher") {
          // Aim for LEFT or RIGHT front barrier gap (never duck behind DJ booth blind spot!).
          // Stopping at z = -3.10 keeps the rusher 100% visible & snipeable clear of the desk!
          const gapX = rig.root.position.x < 0 ? -2.05 : 2.05;
          const stopZ = CLUB_BOUNDS.barrierZ + 0.35; // -3.10 — fully clear of booth fascia (-4.80)!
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
            tx = sX * 8.9;
            tz = -2.8;
          } else if (curZ > -6.0) {
            tx = sX * 4.25;
            tz = -6.5;
          } else {
            tx = sX * 2.35; // Stay on visible riser flanks (clear of Forest & center CDJs!)
            tz = -6.0;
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
          // 1.28x tall tank marching straight back -> front rail, shoving dancers sideways!
          rig.root.scale.setScalar(d.avatar.baseScale * 1.28);
          const marchSpeed = d.armorFlashTimer > 0 ? 0.22 : 0.72;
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
              other.avatar.rig.root.position.x = Math.max(-9.8, Math.min(9.8, other.avatar.rig.root.position.x + side * 3.1 * dt));
              other.avatar.rig.root.position.z = Math.max(-2.2, Math.min(14.5, other.avatar.rig.root.position.z + (oz / Math.max(0.1, od)) * 0.9 * dt));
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
            d.wanderX = Math.max(-8.8, Math.min(8.8, d.homeX + (Math.random() - 0.5) * 7.5));
            d.wanderZ = Math.max(-1.6, Math.min(13.8, d.homeZ + (Math.random() - 0.5) * 5.8));
          }
          const wdx = d.wanderX - rig.root.position.x;
          const wdz = d.wanderZ - rig.root.position.z;
          const wlen = Math.hypot(wdx, wdz);
          const wSpeed = d.wiredBoostTimer > 0 ? 3.2 : 1.95;
          if (wlen > 0.08) {
            rig.root.position.x = Math.max(-9.8, Math.min(9.8, rig.root.position.x + (wdx / wlen) * wSpeed * dt));
            rig.root.position.z = Math.max(-2.0, Math.min(14.2, rig.root.position.z + (wdz / wlen) * wSpeed * dt));
            rig.root.rotation.y = Math.atan2(wdx, wdz);
          }
          applyPose(rig, sampleSpecialPose("wired_twitch", elapsedSec * (d.wiredBoostTimer > 0 ? 1.45 : 1.0), d.id), specBlend);
        } else if (d.enemyType === "mosh_bro") {
          // 1.12x broad flailer carving a dead hole in the crowd around him!
          rig.root.scale.setScalar(d.avatar.baseScale * 1.12);
          rig.root.position.x = Math.max(-9.4, Math.min(9.4, rig.root.position.x + Math.sin(elapsedSec * 2.1 + d.id) * 0.85 * dt));
          rig.root.position.z = Math.max(-1.8, Math.min(13.8, rig.root.position.z + Math.cos(elapsedSec * 1.8 + d.id) * 0.65 * dt));
          rig.root.rotation.y += 3.1 * dt;
          const mx = rig.root.position.x;
          const mz = rig.root.position.z;
          for (const other of dancers) {
            if (other.id === d.id || other.state !== "dancing") continue;
            const ox = other.avatar.rig.root.position.x - mx;
            const oz = other.avatar.rig.root.position.z - mz;
            const od = Math.hypot(ox, oz);
            if (od < 2.15 && od > 0.02) {
              other.avatar.rig.root.position.x = Math.max(-9.9, Math.min(9.9, other.avatar.rig.root.position.x + (ox / od) * 3.3 * dt));
              other.avatar.rig.root.position.z = Math.max(-2.2, Math.min(14.6, other.avatar.rig.root.position.z + (oz / od) * 3.3 * dt));
            }
          }
          applyPose(rig, sampleSpecialPose("mosh_flail", elapsedSec, d.id), specBlend);
        } else if (d.enemyType === "plur_raver") {
          // Rainbow bouncy raver with goggles armor + deadpan speech bubble!
          d.avatar.shadesArmor.visible = d.shadesOn;
          d.avatar.shadesArmorRimMat.color.setHex(0xff66cc);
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
            d.wanderX = Math.max(-8.2, Math.min(8.2, d.homeX + (Math.random() - 0.5) * 4.8));
            d.wanderZ = Math.max(-1.0, Math.min(12.8, d.homeZ + (Math.random() - 0.5) * 4.2));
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
          // Dead still scrolling bright lowered phone at chest height (NO flash!)
          d.avatar.phoneGroup.visible = true;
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
        }

        const persists =
          d.enemyType === "deck_rusher" ||
          d.enemyType === "creep" ||
          d.enemyType === "wannabe_dj" ||
          d.enemyType === "the_plow" ||
          d.enemyType === "wired" ||
          d.enemyType === "mosh_bro" ||
          d.enemyType === "plur_raver" ||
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

    updateBouncer(dt, elapsedSec);

    return {
      vibeDrain: vibeDrainPerSec * dt,
      rusherAlert,
      usbHijack,
      activeEnemies: activeOffenderCount(),
      camFlashAlpha,
      puddleCount: puddles.length,
    };
  }

  return {
    populateCrowd,
    clearAll,
    update,
    handleStrobeHit,
    dispatchBouncerTo,
    getDancers: () => dancers,
    getActiveCount: activeOffenderCount,
  };
}
