import * as THREE from "../vendor/three.module.min.js";
import { CLUB_BOUNDS } from "./club.js";
import { createBouncerAvatar, createCrowdDancer, resetCrowdLookDeck } from "./avatars.js";
import { applyPose, pickNextDance, sampleDancePose, sampleSpecialPose } from "./dances.js";
import { ENEMY_TYPES } from "./levels.js";

/**
 * Crowd, Enemy AI (Yappers, Pic Takers, Attention Seekers, Drink Spillers,
 * Deck Rushers), crowd shaming ripple, Bouncer escort AI, and spill puddles.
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

function pickWeightedEnemy(weights) {
  const entries = Object.entries(weights).filter(([, w]) => w > 0);
  const sum = entries.reduce((acc, [, w]) => acc + w, 0);
  let r = Math.random() * sum;
  for (const [id, w] of entries) {
    r -= w;
    if (r <= 0) return id;
  }
  return entries[0]?.[0] || "yapper";
}

export function createClubEntities(scene, textures, callbacks) {
  const group = new THREE.Group();
  scene.add(group);

  const puddleGroup = new THREE.Group();
  scene.add(puddleGroup);

  const bouncer = createBouncerAvatar(textures);
  bouncer.rig.root.position.set(-10.5, 0, 9.6);
  bouncer.rig.root.rotation.y = Math.PI / 2;
  scene.add(bouncer.rig.root);

  const bouncerState = {
    mode: "patrol", // patrol | approach | escort | return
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
  let spawnTimer = 3.0;
  let lastPhraseBar = -1;
  let camFlashAlpha = 0;
  let yapAudioCooldown = 0;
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
    bouncerState.mode = "patrol";
    bouncerState.targetId = null;
    bouncerState.queue = [];
    bouncer.rig.root.position.set(-9.5, 0, 8.8);
    camFlashAlpha = 0;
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
        // Pack slightly denser near front barrier, looser toward back wall
        const u = Math.pow(Math.random(), 0.85);
        z = CLUB_BOUNDS.floorMinZ + u * (CLUB_BOUNDS.floorMaxZ - CLUB_BOUNDS.floorMinZ - 0.6);
        const halfW = 9.4 - (1 - u) * 1.4;
        x = (Math.random() * 2 - 1) * halfW;
        // Keep side exits & center aisle faintly navigable
        const tooClose = placed.some((p) => dist2D(x, z, p.x, p.z) < 1.18);
        if (!insidePillar(x, z, 0.95) && !tooClose) break;
        tries++;
      }
      placed.push({ x, z });

      const zone = z < 2.2 ? "rail" : z < 9.5 && Math.abs(x) < 7.2 ? "mid" : "edge";
      const avatar = createCrowdDancer(i, textures);
      avatar.rig.root.position.set(x, 0, z);
      // Naturally face toward DJ booth (-Z) with slight angle variation
      const baseYaw = Math.atan2(-x, -6.3 - z) + (Math.random() - 0.5) * 0.45;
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
        nextPhraseBars: 4 + Math.floor(Math.random() * 3) * 4, // 4, 8, or 12 bars
        phaseOffset: (Math.random() - 0.5) * 0.028, // Razor-tight tempo lock (±6ms feel!)
        speedMult: 1.0,
        state: "dancing", // dancing | offending | blinded | shamed | escorted | exiting | gone | shaming_other
        enemyType: null,
        isOffender: false,
        offenderGroupId: null,
        yapRole: "talk",
        yapSwapTimer: 0,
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
    spawnTimer = 1.6;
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
      if (d.state === "offending") n++;
    }
    return n;
  }

  function trySpawnEnemy(level, progress) {
    if (activeOffenderCount() >= level.maxConcurrent) return;
    const candidates = dancers.filter((d) => d.state === "dancing");
    if (candidates.length < 4) return;

    const enemyType = pickWeightedEnemy(level.weights);

    if (enemyType === "yapper") {
      // Pick two adjacent dancers so they visibly turn face-to-face and yap!
      const lead = candidates[Math.floor(Math.random() * candidates.length)];
      let best = null;
      let bestDist = 2.8;
      for (const other of candidates) {
        if (other.id === lead.id) continue;
        const dd = dist2D(lead.homeX, lead.homeZ, other.homeX, other.homeZ);
        if (dd < bestDist) {
          bestDist = dd;
          best = other;
        }
      }
      if (!best) return;
      const gId = Math.random();
      [lead, best].forEach((d, idx) => {
        d.state = "offending";
        d.isOffender = true;
        d.enemyType = "yapper";
        d.offenderGroupId = gId;
        d.partnerId = idx === 0 ? best.id : lead.id;
        d.yapRole = idx === 0 ? "talk" : "listen";
        d.yapSwapTimer = 2.6 + Math.random() * 0.9;
        d.stateTimer = ENEMY_TYPES.yapper.activeDuration;
      });
      callbacks.onEnemySpawn?.("yapper");
      return;
    }

    if (enemyType === "deck_rusher") {
      // Pick someone near the front rows to push through the barrier gaps!
      const front = candidates.filter((d) => d.homeZ < 3.6);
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
    d.flashTimer = 1.6 + Math.random() * 1.1;
    d.spillTimer = 0.85;
    callbacks.onEnemySpawn?.(enemyType);
  }

  function handleStrobeHit(dancer, mode, elapsedSec) {
    dancer.hitHaloTimer = 0.42;

    if (dancer.state === "offending" && dancer.isOffender) {
      const def = ENEMY_TYPES[dancer.enemyType];
      dancer.isOffender = false;
      dancer.avatar.phoneGroup.visible = false;
      dancer.avatar.cup.visible = false;
      dancer.avatar.flashBulb.material.opacity = 0;

      // Decide crowd shaming vs. bouncer escort
      const nearby = dancers.filter(
        (other) =>
          other.id !== dancer.id &&
          other.state === "dancing" &&
          dist2D(
            other.avatar.rig.root.position.x,
            other.avatar.rig.root.position.z,
            dancer.avatar.rig.root.position.x,
            dancer.avatar.rig.root.position.z
          ) < 3.2
      );
      const useEscort = Math.random() < def.escortChance || nearby.length < 2;

      if (useEscort) {
        dancer.state = "blinded";
        dancer.stateTimer = 4.8; // Stays blinded while bouncer heads over
        dancer.exitPos = nearestExit(dancer.avatar.rig.root.position).clone();
        if (!bouncerState.queue.includes(dancer.id)) {
          bouncerState.queue.push(dancer.id);
        }
      } else {
        // Immediate crowd shaming ripple!
        dancer.state = "shamed";
        dancer.stateTimer = 1.6;
        dancer.exitPos = nearestExit(dancer.avatar.rig.root.position).clone();
        nearby.slice(0, 4).forEach((n) => {
          n.state = "shaming_other";
          n.stateTimer = 2.0;
          n.shameTargetPos = dancer.avatar.rig.root.position.clone();
        });
      }

      // If this was a yapper pair, break up the partner too (stun them gently into dancing or shorter yap)
      if (dancer.enemyType === "yapper" && dancer.partnerId != null) {
        const partner = dancers.find((x) => x.id === dancer.partnerId);
        if (partner && partner.state === "offending" && partner.enemyType === "yapper") {
          partner.stateTimer = Math.min(partner.stateTimer, 3.8);
          partner.partnerId = null;
        }
      }

      callbacks.onEnemyHit?.(dancer.enemyType, mode, useEscort ? "BOUNCER" : "SHAMED");
      return { kind: "enemy", type: dancer.enemyType, resolution: useEscort ? "BOUNCER" : "SHAMED" };
    }

    if (dancer.state === "dancing" || dancer.state === "shaming_other") {
      // Friendly fire on innocent crowd member!
      dancer.state = "blinded";
      dancer.isOffender = false;
      dancer.stateTimer = 2.4;
      callbacks.onFriendlyFire?.(mode);
      return { kind: "friendly" };
    }

    return { kind: "ignore" };
  }

  function respawnDancerLater(d) {
    // Slip fresh dancer back in from an exit edge so floor stays packed over long sets
    const exit = nearestExit(d.avatar.rig.root.position);
    d.avatar.rig.root.position.set(exit.x * 0.92, 0, exit.z + (Math.random() - 0.5) * 1.4);
    d.state = "dancing";
    d.enemyType = null;
    d.isOffender = false;
    d.partnerId = null;
    d.avatar.phoneGroup.visible = false;
    d.avatar.cup.visible = false;
    d.avatar.ringMat.opacity = 0;
    d.avatar.markerMat.opacity = 0;
  }

  function updateBouncer(dt, elapsedSec) {
    const bPos = bouncer.rig.root.position;
    let targetPos = null;
    let speed = 3.2;

    if (bouncerState.mode === "patrol") {
      if (bouncerState.queue.length > 0) {
        bouncerState.targetId = bouncerState.queue.shift();
        bouncerState.mode = "approach";
      } else {
        targetPos = bouncerState.patrolPoints[bouncerState.patrolIdx];
        speed = 2.0;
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
        speed = 5.4;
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
        speed = 4.6;
        // Drag victim alongside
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

    // Trigger coordinated phrase switches on 4-bar boundaries
    const phraseTick = bar !== lastPhraseBar && bar % 4 === 0;
    if (phraseTick) lastPhraseBar = bar;

    // Spawn escalating offenders during active track play (hold during audio decode)
    if (isPlaying && level && !audioState.loading) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        trySpawnEnemy(level, progress);
        const [startI, endI] = level.spawnInterval;
        spawnTimer = startI + (endI - startI) * progress + (Math.random() - 0.5) * 0.6;
      }
    }

    let vibeDrainPerSec = 0;
    let rusherAlert = 0;

    // Age drink spill puddles (slowly drain nearby vibe slightly if neglected)
    for (let i = puddles.length - 1; i >= 0; i--) {
      const p = puddles[i];
      p.age += dt;
      p.mesh.material.opacity = Math.max(0.25, 0.9 - p.age * 0.025);
      if (p.age > 26) {
        puddleGroup.remove(p.mesh);
        puddles.splice(i, 1);
      }
    }

    for (const d of dancers) {
      const rig = d.avatar.rig;

      // Hit strobe halo fade
      if (d.hitHaloTimer > 0) {
        d.hitHaloTimer = Math.max(0, d.hitHaloTimer - dt);
        d.avatar.hitHaloMat.opacity = (d.hitHaloTimer / 0.42) * 0.85;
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

      // Reset default indicator visibility
      d.avatar.ringMat.opacity = 0;
      d.avatar.markerMat.opacity = 0;
      d.avatar.yapWaveA.visible = false;
      d.avatar.yapWaveB.visible = false;
      d.avatar.flashBulb.material.opacity = Math.max(0, d.avatar.flashBulb.material.opacity - dt * 6);

      if (d.state === "dancing") {
        if (phraseTick && bar >= d.nextPhraseBars) {
          d.currentDance = isDrop && d.zone !== "edge" && Math.random() < 0.45
            ? "double_drop_step"
            : pickNextDance(d.zone, d.currentDance);
          d.nextPhraseBars = bar + 4 + Math.floor(Math.random() * 3) * 4;
        }
        // Drift smoothly back to home spot after leaving or shaming
        const dx = d.homeX - rig.root.position.x;
        const dz = d.homeZ - rig.root.position.z;
        const dd = Math.hypot(dx, dz);
        if (dd > 0.12) {
          rig.root.position.x += (dx / dd) * Math.min(dd, 2.1 * dt);
          rig.root.position.z += (dz / dd) * Math.min(dd, 2.1 * dt);
        }
        rig.root.rotation.y += (d.baseYaw + rig.yawOffset - rig.root.rotation.y) * (1 - Math.exp(-10 * dt));
        const pose = sampleDancePose(d.currentDance, beatFloat + d.phaseOffset, energy, isDrop);
        const danceBlend = dt > 0 ? 1 - Math.exp(-26 * dt) : 1;
        applyPose(rig, pose, danceBlend);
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
        if (d.stateTimer <= 0) {
          d.state = "dancing";
        }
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
        if (d.stateTimer <= 0) {
          d.state = "exiting";
        }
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
          rig.root.position.x += (dx / len) * 3.8 * dt;
          rig.root.position.z += (dz / len) * 3.8 * dt;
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
        vibeDrainPerSec += def.vibeDrain * (d.enemyType === "deck_rusher" ? 0.2 : 0.28);

        const specBlend = dt > 0 ? 1 - Math.exp(-15 * dt) : 1;

        // Only urgent deck rushers show a tactical alert ring/chevron.
        // Yappers have ZERO glowing marker or orange ring — their stillness &
        // face-to-face non-dancing posture against the pulsing crowd IS the cue!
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
          const partner = d.partnerId != null ? dancers.find((x) => x.id === d.partnerId) : null;
          if (partner && partner.state === "offending") {
            const pdx = partner.avatar.rig.root.position.x - rig.root.position.x;
            const pdz = partner.avatar.rig.root.position.z - rig.root.position.z;
            const pdist = Math.hypot(pdx, pdz);
            // Step closer into personal space (unmistakable face-to-face ear shouting)
            if (pdist > 0.84) {
              const step = Math.min(pdist - 0.82, 1.55 * dt);
              rig.root.position.x += (pdx / pdist) * step;
              rig.root.position.z += (pdz / pdist) * step;
            }
            const ang = Math.atan2(pdx, pdz);
            let diff = ang - rig.root.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            rig.root.rotation.y += diff * (1 - Math.exp(-8 * dt));

            // Alternate talker / listener roles naturally off-beat
            d.yapSwapTimer -= dt;
            if (d.yapSwapTimer <= 0) {
              d.yapRole = d.yapRole === "talk" ? "listen" : "talk";
              d.yapSwapTimer = 2.4 + Math.random() * 1.1;
              if (d.yapRole === "talk" && yapAudioCooldown <= 0) {
                yapAudioCooldown = 1.6;
                callbacks.onYap?.();
              }
            }
            const poseName = d.yapRole === "talk" ? "yapper_talk" : "yapper_listen";
            applyPose(rig, sampleSpecialPose(poseName, elapsedSec, d.id * 1.37), specBlend);

            // Subtle pulsing `)))` sound-wave icons shooting right out of the TALKER's mouth!
            if (d.yapRole === "talk") {
              rig.bones.head.getWorldPosition(_tmpHead);
              partner.avatar.rig.bones.head.getWorldPosition(_tmpPartner);
              _tmpDir.copy(_tmpPartner).sub(_tmpHead);
              const dirLen = Math.max(0.01, _tmpDir.length());
              _tmpDir.divideScalar(dirLen);
              // Screen-space angle so the curved `)))` arcs point straight at partner's ear
              const angScreen = Math.atan2(_tmpDir.dot(_tmpCamUp), _tmpDir.dot(_tmpCamRight));

              const worldToLocal = (wx, wy, wz, out) => {
                out.set(wx, wy, wz);
                rig.root.worldToLocal(out);
                return out;
              };
              const cy = _tmpHead.y + 0.16;
              const phaseA = ((elapsedSec * 1.55 + d.id * 0.37) % 1 + 1) % 1;
              const phaseB = (phaseA + 0.5) % 1;
              // Crisp rhythmic speech pulses clearly visible over dark club floor & fog
              const burstEnv = 0.78 + 0.22 * Math.sin(elapsedSec * 3.1 + d.id * 1.7);

              const pA = worldToLocal(
                _tmpHead.x + _tmpDir.x * (0.18 + phaseA * 0.34),
                cy + 0.04,
                _tmpHead.z + _tmpDir.z * (0.18 + phaseA * 0.34),
                _tmpPartner
              );
              d.avatar.yapWaveA.position.copy(pA);
              d.avatar.yapWaveA.scale.setScalar(0.42 + phaseA * 0.26);
              d.avatar.yapWaveMatA.rotation = angScreen;
              d.avatar.yapWaveMatA.opacity = (0.38 + Math.sin(phaseA * Math.PI) * 0.57) * burstEnv;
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
              d.avatar.yapWaveMatB.opacity = (0.28 + Math.sin(phaseB * Math.PI) * 0.48) * burstEnv;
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
          if (d.flashTimer <= 0) {
            d.flashTimer = 2.0 + Math.random() * 1.1;
            d.avatar.flashBulb.material.opacity = 1.0;
            camFlashAlpha = Math.min(0.45, camFlashAlpha + 0.24);
            vibeDrainPerSec += 1.8; // Flash burst penalty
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
          // Sprint toward closest gap in barrier rail then straight up to the DJ desk!
          const gapX = Math.abs(rig.root.position.x) < 1.1 ? 0 : rig.root.position.x < 0 ? -2.05 : 2.05;
          const targetZ = rig.root.position.z > CLUB_BOUNDS.barrierZ + 0.35 ? CLUB_BOUNDS.barrierZ : CLUB_BOUNDS.boothFrontZ + 0.35;
          const tx = targetZ === CLUB_BOUNDS.barrierZ ? gapX : gapX * 0.65;
          const dx = tx - rig.root.position.x;
          const dz = targetZ - rig.root.position.z;
          const len = Math.hypot(dx, dz);
          const rushSpeed = 1.65;
          if (len > 0.2) {
            rig.root.position.x += (dx / len) * rushSpeed * dt;
            rig.root.position.z += (dz / len) * rushSpeed * dt;
            rig.root.rotation.y = Math.atan2(dx, dz);
          }
          const proximity = Math.max(0, 1 - (rig.root.position.z - CLUB_BOUNDS.boothFrontZ) / 6.5);
          rusherAlert = Math.max(rusherAlert, proximity);
          applyPose(rig, sampleSpecialPose("deck_rushing", elapsedSec, d.id), specBlend);

          // Reaching the DJ decks!
          if (rig.root.position.z <= CLUB_BOUNDS.boothFrontZ + 0.65) {
            if (!d.breachWarned) {
              d.breachWarned = true;
              callbacks.onDeckBreach?.();
            }
            vibeDrainPerSec += 6.5;
          }
        }

        if (d.stateTimer <= 0 && d.enemyType !== "deck_rusher") {
          // Slipped back into the crowd unpunished
          d.state = "dancing";
          d.isOffender = false;
          d.enemyType = null;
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
