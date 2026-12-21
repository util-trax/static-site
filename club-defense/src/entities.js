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

function pickWeightedEnemy(weights, isDrop = false) {
  const entries = Object.entries(weights)
    .filter(([, w]) => w > 0)
    .map(([id, w]) => {
      let mult = 1.0;
      if (isDrop) {
        if (id === "deck_rusher") mult = 1.9;
        else if (id === "attention_seeker") mult = 1.75;
        else if (id === "pic_taker") mult = 1.45;
        else if (id === "drink_spiller") mult = 1.3;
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
  let nextGroupId = 1;
  let prevIsDrop = false;
  const groupRecruitTimers = new Map();
  const groupCentroids = new Map();

  const _tmpHead = new THREE.Vector3();
  const _tmpPartner = new THREE.Vector3();
  const _tmpDir = new THREE.Vector3();
  const _tmpCamRight = new THREE.Vector3();
  const _tmpCamUp = new THREE.Vector3();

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
        shameTargetPos: null,
        exitPos: null,
        hitHaloTimer: 0,
        breachWarned: false,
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
      new THREE.PlaneGeometry(1.55, 1.3),
      new THREE.MeshBasicMaterial({
        map: textures.spillPuddle,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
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
    const spawnWeights = activeRings.size >= maxRings
      ? { ...level.weights, yapper: 0 }
      : level.weights;
    const hasNonYapper = Object.values(spawnWeights).some((w) => w > 0);
    if (!hasNonYapper) return;

    const enemyType = pickWeightedEnemy(spawnWeights, isDrop);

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

    const d = candidates[Math.floor(Math.random() * candidates.length)];
    d.state = "offending";
    d.isOffender = true;
    d.enemyType = enemyType;
    d.stateTimer = ENEMY_TYPES[enemyType].activeDuration;
    d.flashTimer = 3.8 + Math.random() * 1.2;
    d.phoneCharging = false;
    d.phoneChargeWarned = false;
    d.spillTimer = 0.9;
    callbacks.onEnemySpawn?.(enemyType);
  }

  function handleStrobeHit(dancer, beam, _elapsedSec, ctx = {}) {
    dancer.hitHaloTimer = 0.45;
    const hitWorld = ctx.hitPos
      ? ctx.hitPos.clone()
      : dancer.avatar.rig.root.position.clone().add(new THREE.Vector3(0, 1.3, 0));

    if (dancer.state === "offending" && dancer.isOffender) {
      const type = dancer.enemyType;
      const def = ENEMY_TYPES[type];
      const tags = {
        onBeat: Boolean(ctx.onBeat),
        crit: Boolean(ctx.isCrit),
        isDrop: Boolean(ctx.isDrop),
        flashDenied: false,
        deckSaved: false,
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
      dancer.ringBroken = false;
      dancer.phoneCharging = false;
      dancer.phoneChargeWarned = false;
      dancer.avatar.phoneGroup.visible = false;
      dancer.avatar.cup.visible = false;
      dancer.avatar.flashBulb.material.opacity = 0;
      dancer.avatar.flashBulb.scale.setScalar(1);

      const pinColor = tags.onBeat || tags.crit || tags.flashDenied ? 0xffe28a : tags.ringBroken ? 0xff9a38 : 0xf8f4ec;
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
      spawnSpotlightPin(dancer.avatar.rig.root.position.x, dancer.avatar.rig.root.position.z, 0xff3614, 0.72);
      callbacks.onFriendlyFire?.(beam, { worldPos: hitWorld });
      return { kind: "friendly" };
    }

    return { kind: "ignore" };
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
    d.phoneCharging = false;
    d.phoneChargeWarned = false;
    d.knockbackTimer = 0;
    d.avatar.phoneGroup.visible = false;
    d.avatar.cup.visible = false;
    d.avatar.flashBulb.scale.setScalar(1);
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
      } else {
        targetPos = victim.avatar.rig.root.position;
        speed = 5.6;
        if (dist2D(bPos.x, bPos.z, targetPos.x, targetPos.z) < 0.95) {
          victim.state = "escorted";
          victim.exitPos = nearestExit(targetPos).clone();
          bouncerState.mode = "escort";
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

  function update(dt, audioState, level, isPlaying, camera = null) {
    const { beat, beatPhase, bar, energy, isDrop, elapsedSec, progress } = audioState;
    const beatFloat = beat + beatPhase;
    camFlashAlpha = Math.max(0, camFlashAlpha - dt * 3.8);
    yapAudioCooldown = Math.max(0, yapAudioCooldown - dt);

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
        const dropFactor = isDrop ? 0.66 : 1.0;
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
      vibeDrainPerSec += Math.min(1.15, puddles.length * 0.16);
    }

    for (const d of dancers) {
      const rig = d.avatar.rig;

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
        d.avatar.ringMat.color.setHex(0xffffff);
        d.avatar.ringMat.opacity = 0.55 * Math.max(0.2, Math.sin(elapsedSec * 22) * 0.5 + 0.5);
        applyPose(rig, sampleSpecialPose("blinded", elapsedSec, d.id), 0.3);
        if (d.stateTimer <= 0 && !bouncerState.queue.includes(d.id) && bouncerState.targetId !== d.id) {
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
          vibeDrainPerSec += def.vibeDrain * (d.enemyType === "deck_rusher" ? 0.16 : 0.19);
        }

        const specBlend = dt > 0 ? 1 - Math.exp(-15 * dt) : 1;

        if (d.enemyType === "deck_rusher") {
          const pulse = 0.55 + Math.sin(elapsedSec * 9 + d.id) * 0.35;
          d.avatar.ringMat.color.setHex(def.color);
          d.avatar.ringMat.opacity = 0.45 * pulse;
          d.avatar.markerMat.color.setHex(def.color);
          d.avatar.markerMat.opacity = 0.78 * pulse;
          d.avatar.marker.rotation.y = elapsedSec * 3.2;
          d.avatar.marker.position.y = 2.34 + Math.sin(elapsedSec * 6 + d.id) * 0.08;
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

            d.yapSwapTimer -= dt;
            if (d.yapSwapTimer <= 0) {
              d.yapRole = d.yapRole === "talk" ? "listen" : "talk";
              d.yapSwapTimer = 2.0 + Math.random() * 1.1;
              if (d.yapRole === "talk" && yapAudioCooldown <= 0) {
                yapAudioCooldown = 1.35;
                callbacks.onYap?.();
              }
            }
            const poseName = d.yapRole === "talk" ? "yapper_talk" : "yapper_listen";
            applyPose(rig, sampleSpecialPose(poseName, elapsedSec, d.id * 1.37), specBlend);

            if (d.yapRole === "talk") {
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
              const cy = _tmpHead.y + 0.16;
              const phaseA = ((elapsedSec * 1.65 + d.id * 0.37) % 1 + 1) % 1;
              const phaseB = (phaseA + 0.5) % 1;
              const burstEnv = 0.8 + 0.2 * Math.sin(elapsedSec * 3.1 + d.id * 1.7);

              const pA = worldToLocal(
                _tmpHead.x + _tmpDir.x * (0.18 + phaseA * 0.34),
                cy + 0.04,
                _tmpHead.z + _tmpDir.z * (0.18 + phaseA * 0.34),
                _tmpPartner
              );
              d.avatar.yapWaveA.position.copy(pA);
              d.avatar.yapWaveA.scale.setScalar(0.44 + phaseA * 0.26);
              d.avatar.yapWaveMatA.rotation = angScreen;
              d.avatar.yapWaveMatA.opacity = (0.4 + Math.sin(phaseA * Math.PI) * 0.56) * burstEnv;
              d.avatar.yapWaveA.visible = true;

              const pB = worldToLocal(
                _tmpHead.x + _tmpDir.x * (0.18 + phaseB * 0.34),
                cy + 0.04,
                _tmpHead.z + _tmpDir.z * (0.18 + phaseB * 0.34),
                _tmpPartner
              );
              d.avatar.yapWaveB.position.copy(pB);
              d.avatar.yapWaveB.scale.setScalar(0.36 + phaseB * 0.24);
              d.avatar.yapWaveMatB.rotation = angScreen;
              d.avatar.yapWaveMatB.opacity = (0.3 + Math.sin(phaseB * Math.PI) * 0.48) * burstEnv;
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
          const gapX = Math.abs(rig.root.position.x) < 1.1 ? 0 : rig.root.position.x < 0 ? -2.05 : 2.05;
          const targetZ = rig.root.position.z > CLUB_BOUNDS.barrierZ + 0.35 ? CLUB_BOUNDS.barrierZ : CLUB_BOUNDS.boothFrontZ + 0.35;
          const tx = targetZ === CLUB_BOUNDS.barrierZ ? gapX : gapX * 0.65;
          const dx = tx - rig.root.position.x;
          const dz = targetZ - rig.root.position.z;
          const len = Math.hypot(dx, dz);
          const rushSpeed = 1.7;
          if (len > 0.2) {
            rig.root.position.x += (dx / len) * rushSpeed * dt;
            rig.root.position.z += (dz / len) * rushSpeed * dt;
            rig.root.rotation.y = Math.atan2(dx, dz);
          }
          const proximity = Math.max(0, 1 - (rig.root.position.z - CLUB_BOUNDS.boothFrontZ) / 6.5);
          rusherAlert = Math.max(rusherAlert, proximity);
          applyPose(rig, sampleSpecialPose("deck_rushing", elapsedSec, d.id), specBlend);

          if (rig.root.position.z <= CLUB_BOUNDS.boothFrontZ + 0.65) {
            if (!d.breachWarned) {
              d.breachWarned = true;
              callbacks.onDeckBreach?.();
            }
            vibeDrainPerSec += 6.2;
          }
        }

        const persists =
          d.enemyType === "deck_rusher" ||
          (d.enemyType === "yapper" && !d.ringBroken && d.offenderGroupId != null);
        if (d.stateTimer <= 0 && !persists) {
          d.state = "dancing";
          d.isOffender = false;
          d.enemyType = null;
          d.offenderGroupId = null;
          d.ringBroken = false;
          d.phoneCharging = false;
          d.phoneChargeWarned = false;
          d.avatar.phoneGroup.visible = false;
          d.avatar.cup.visible = false;
        }
      }
    }

    updateBouncer(dt, elapsedSec);

    return {
      vibeDrain: vibeDrainPerSec * dt,
      rusherAlert,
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
    getDancers: () => dancers,
    getActiveCount: activeOffenderCount,
  };
}
