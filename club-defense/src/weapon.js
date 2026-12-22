import * as THREE from "../vendor/three.module.min.js";
import { STROBE_BEAM } from "./levels.js";
import { CLUB_BOUNDS } from "./club.js";

/**
 * First-person Prone Ghillie Nest + MGS PSG1/M24-inspired tactical Strobe Rifle.
 * Brushed parkerized steel texture, faceted scope rings/turrets, vented strobe
 * barrel shroud, folded bipod stubs, draped burlap ghillie strips, recessed
 * 6-cell battery bar, and fog-reactive volumetric discharge beam.
 */

export function createStrobeRifle(scene, camera, textures) {
  const view = new THREE.Group();
  camera.add(view);

  const ghillieMat = new THREE.MeshLambertMaterial({
    map: textures.ghillieCamo,
    color: 0xb4bc9c,
    emissive: 0x10140c,
    emissiveIntensity: 0.75,
    side: THREE.DoubleSide,
    flatShading: true,
  });

  // Subtle tattered burlap strips framing lower sniper nest edges
  [
    { x: -0.5, y: -0.34, z: -0.54, rz: 0.26, w: 0.3, h: 0.1 },
    { x: -0.35, y: -0.37, z: -0.49, rz: 0.08, w: 0.2, h: 0.08 },
    { x: 0.51, y: -0.34, z: -0.54, rz: -0.22, w: 0.28, h: 0.1 },
  ].forEach((s) => {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), ghillieMat);
    strip.position.set(s.x, s.y, s.z);
    strip.rotation.z = s.rz;
    view.add(strip);
  });

  // Soft cool rig bounce light illuminating gunmetal steel, scope rings, cheek riser & ghillie wrap
  const rigLight = new THREE.PointLight(0xc2d4de, 2.2, 3.2, 0);
  rigLight.position.set(-0.18, 0.36, -0.35);
  view.add(rigLight);

  const gunGroup = new THREE.Group();
  gunGroup.position.set(0.28, -0.24, -0.56);
  gunGroup.rotation.y = 0.12;
  view.add(gunGroup);

  const steelMat = new THREE.MeshPhongMaterial({
    map: textures.gunMetal,
    color: 0xcad6dc,
    specular: 0x5c6870,
    shininess: 26,
    emissive: 0x181f22,
    emissiveIntensity: 0.72,
  });
  const darkMetal = new THREE.MeshPhongMaterial({
    map: textures.gunMetal,
    color: 0x748088,
    specular: 0x424c52,
    shininess: 20,
    emissive: 0x101417,
    emissiveIntensity: 0.68,
  });
  const accentMat = new THREE.MeshBasicMaterial({ color: 0xff3c1a });

  // Cheek-rest stock extending toward camera shoulder
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.105, 0.28), darkMetal);
  stock.position.set(0, -0.025, 0.28);
  gunGroup.add(stock);
  const cheekPad = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.045, 0.16), steelMat);
  cheekPad.position.set(0, 0.042, 0.26);
  gunGroup.add(cheekPad);

  // Faceted main receiver chassis (chamfered octagonal block feel)
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.105, 0.44), steelMat);
  gunGroup.add(body);

  // Recessed picatinny upper rail & bolt handle
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.018, 0.34), darkMetal);
  rail.position.set(0, 0.062, -0.02);
  gunGroup.add(rail);
  const boltHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.055, 6), steelMat);
  boltHandle.rotation.z = Math.PI / 2 - 0.3;
  boltHandle.position.set(0.06, 0.02, 0.08);
  gunGroup.add(boltHandle);

  // Draped ghillie wrap sleeve around barrel jacket
  const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.064, 0.22, 7), ghillieMat);
  wrap.rotation.x = Math.PI / 2;
  wrap.position.set(0, 0.015, -0.22);
  gunGroup.add(wrap);

  // Heavy vented barrel & chunky cylindrical strobe projector shroud
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.038, 0.38, 8), darkMetal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.015, -0.38);
  gunGroup.add(barrel);

  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.04, 0.12, 8), steelMat);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.set(0, 0.015, -0.56);
  gunGroup.add(bezel);

  // Folded bipod legs underneath barrel
  [-0.045, 0.045].forEach((bx) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.008, 0.22, 5), darkMetal);
    leg.rotation.x = Math.PI / 2 + 0.08;
    leg.position.set(bx, -0.042, -0.36);
    gunGroup.add(leg);
  });

  // Glowing xenon lens element
  const lensMat = new THREE.MeshBasicMaterial({ color: 0xf0ece4 });
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.052, 8), lensMat);
  lens.position.set(0, 0.015, -0.625);
  lens.rotation.y = Math.PI;
  gunGroup.add(lens);

  // Tactical sniper scope with twin mount rings, elevation turret & bell hood
  const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.26, 8), darkMetal);
  scopeTube.rotation.x = Math.PI / 2;
  scopeTube.position.set(0, 0.105, -0.04);
  gunGroup.add(scopeTube);
  const scopeBell = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.025, 0.09, 8), steelMat);
  scopeBell.rotation.x = Math.PI / 2;
  scopeBell.position.set(0, 0.105, -0.2);
  gunGroup.add(scopeBell);
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.024, 6), steelMat);
  turret.position.set(0, 0.132, -0.05);
  gunGroup.add(turret);
  [-0.1, 0.02].forEach((rz) => {
    const ring = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.042, 0.022), darkMetal);
    ring.position.set(0, 0.085, rz);
    gunGroup.add(ring);
  });

  // Thin tactical strobe bezel stripe around projector collar
  const apRing = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.01, 0.016), accentMat);
  apRing.position.set(0, 0.062, -0.53);
  gunGroup.add(apRing);

  // Recessed rear capacitor housing + dynamic N-cell charge pips (scales per venue: 6 -> 8 -> 10 -> 12!)
  const gaugeTray = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.012, 0.026), new THREE.MeshBasicMaterial({ color: 0x101417 }));
  gaugeTray.position.set(0, 0.056, 0.15);
  gunGroup.add(gaugeTray);
  const pipGroup = new THREE.Group();
  gunGroup.add(pipGroup);
  let pipMats = [];
  let pipMeshes = [];

  function rebuildPipMeshes(count) {
    pipMeshes.forEach((m) => {
      pipGroup.remove(m);
      m.geometry.dispose();
    });
    pipMats.forEach((m) => m.dispose());
    pipMeshes = [];
    pipMats = [];
    const span = 0.086;
    const step = count > 1 ? span / (count - 1) : 0;
    const pipW = Math.max(0.0042, Math.min(0.0082, step * 0.62));
    for (let i = 0; i < count; i++) {
      const pm = new THREE.MeshBasicMaterial({ color: 0xbcb6ac });
      const pip = new THREE.Mesh(new THREE.BoxGeometry(pipW, 0.006, 0.014), pm);
      const x = count > 1 ? -span * 0.5 + i * step : 0;
      pip.position.set(x, 0.064, 0.15);
      pipGroup.add(pip);
      pipMats.push(pm);
      pipMeshes.push(pip);
    }
  }

  // World-space strobe beam discharge visual
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xf8f6f2,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamMesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.12, 1, 10, 1, true), beamMat);
  beamMesh.visible = false;
  scene.add(beamMesh);

  const haloBeamMat = new THREE.MeshBasicMaterial({
    color: 0xdfe6ea,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const haloBeam = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 0.25, 1, 10, 1, true), haloBeamMat);
  haloBeam.visible = false;
  scene.add(haloBeam);

  const impactLight = new THREE.PointLight(0xffffff, 0, 16, 0);
  scene.add(impactLight);

  const muzzleWorldPos = new THREE.Vector3();
  const beamDir = new THREE.Vector3();
  const upAxis = new THREE.Vector3(0, 1, 0);

  let beamTimer = 0;
  let recoil = 0;
  let maxAmmo = 6;
  let ammo = 6;
  let reloading = false;
  let reloadTimer = 0;
  let cooldownTimer = 0;
  let reloadDuration = 1.25;
  let packAStrobe = false;

  rebuildPipMeshes(maxAmmo);

  function setMaxAmmo(nextMax) {
    const clamped = Math.max(4, Math.min(18, Math.round(nextMax || 6)));
    if (clamped !== maxAmmo) {
      maxAmmo = clamped;
      rebuildPipMeshes(maxAmmo);
    }
    ammo = maxAmmo;
    reloading = false;
    reloadTimer = 0;
  }

  function setFastVent(enabled) {
    reloadDuration = enabled ? 0.56 : 1.25;
  }

  function setPackAStrobe(enabled) {
    packAStrobe = Boolean(enabled);
    accentMat.color.setHex(packAStrobe ? 0x38f6ff : 0xff3c1a);
    lensMat.color.setHex(packAStrobe ? 0xffe898 : 0xf0ece4);
  }

  function refillFull() {
    ammo = maxAmmo;
    reloading = false;
    reloadTimer = 0;
  }

  function startReload() {
    if (reloading || ammo >= maxAmmo) return false;
    reloading = true;
    reloadTimer = reloadDuration;
    return true;
  }

  function refundAmmo(amount = 1) {
    ammo = Math.min(maxAmmo, ammo + amount);
    if (reloading && ammo > 0) {
      reloading = false;
      reloadTimer = 0;
    }
  }

  function cutCooldown(maxRemaining = 0.08) {
    cooldownTimer = Math.min(cooldownTimer, maxRemaining);
  }

  function reset() {
    ammo = maxAmmo;
    reloading = false;
    reloadTimer = 0;
    cooldownTimer = 0;
    beamTimer = 0;
    recoil = 0;
    reloadDuration = 1.25;
    setPackAStrobe(false);
    beamMesh.visible = false;
    haloBeam.visible = false;
    impactLight.intensity = 0;
  }

  function fireVisual(hitPoint, beam, fogDensity, onBeat = false) {
    lens.getWorldPosition(muzzleWorldPos);
    const dist = muzzleWorldPos.distanceTo(hitPoint);
    const mid = muzzleWorldPos.clone().add(hitPoint).multiplyScalar(0.5);
    beamDir.copy(hitPoint).sub(muzzleWorldPos).normalize();

    const widthBoost = onBeat ? 1.28 : 1.0;
    const orient = (mesh, radiusFactor) => {
      mesh.position.copy(mid);
      mesh.quaternion.setFromUnitVectors(upAxis, beamDir);
      const r = beam.coneRadius * radiusFactor * widthBoost;
      mesh.scale.set(r, dist, r);
      mesh.visible = true;
    };

    orient(beamMesh, 1.0);
    orient(haloBeam, 1.65 + fogDensity * 18);

    beamMat.color.setHex(packAStrobe ? (onBeat ? 0xffe478 : 0x62f4ff) : (onBeat ? 0xfff0c8 : 0xf8f6f2));
    beamMat.opacity = onBeat ? 0.96 : 0.85;
    haloBeamMat.color.setHex(packAStrobe ? 0x58ecff : 0xdfe6ea);
    haloBeamMat.opacity = Math.min(0.52, (onBeat ? 0.24 : 0.16) + fogDensity * 3.8 + (packAStrobe ? 0.10 : 0));
    impactLight.color.setHex(packAStrobe ? 0xffe688 : (onBeat ? 0xffe8b0 : 0xffffff));
    impactLight.position.copy(hitPoint).add(new THREE.Vector3(0, 0.9, 0));
    impactLight.intensity = (onBeat ? 6.2 : 4.2) * beam.intensity;

    beamTimer = onBeat ? 0.22 : 0.17;
    recoil = onBeat ? 0.105 : 0.085;
  }

  /** Intersect ray with vertical concrete pillars in XZ so side-ledge flanking matters! */
  function intersectNearestPillar(ray, pillars) {
    if (!Array.isArray(pillars) || pillars.length === 0) return null;
    const ox = ray.origin.x;
    const oz = ray.origin.z;
    const dx = ray.direction.x;
    const dz = ray.direction.z;
    const a = dx * dx + dz * dz;
    if (a < 1e-6) return null;
    let bestT = Infinity;
    for (const p of pillars) {
      const r = p.r * 0.92;
      const fx = ox - p.x;
      const fz = oz - p.z;
      const b = 2 * (fx * dx + fz * dz);
      const c = fx * fx + fz * fz - r * r;
      const disc = b * b - 4 * a * c;
      if (disc < 0) continue;
      const sq = Math.sqrt(disc);
      const t = (-b - sq) / (2 * a);
      if (t > 0.35 && t < bestT) {
        const py = ray.origin.y + ray.direction.y * t;
        if (py >= 0 && py <= (CLUB_BOUNDS.ceilingY || 18)) {
          bestT = t;
        }
      }
    }
    if (!Number.isFinite(bestT)) return null;
    const pos = new THREE.Vector3();
    ray.at(bestT, pos);
    return { dist: bestT, pos };
  }

  function tryFire(cameraObj, dancers, fogDensity, onBeat = false, opts = {}) {
    if (reloading || cooldownTimer > 0) return { fired: false, reason: "busy" };
    const beam = STROBE_BEAM;
    if (ammo < beam.cost) return { fired: false, reason: "empty" };

    ammo -= beam.cost;
    cooldownTimer = beam.cooldown;

    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(0, 0), cameraObj);

    const chestPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.05);
    const hitPoint = new THREE.Vector3();
    if (!ray.ray.intersectPlane(chestPlane, hitPoint)) {
      ray.ray.at(28, hitPoint);
    }
    hitPoint.x = Math.max(CLUB_BOUNDS.roomMinX + 0.4, Math.min(CLUB_BOUNDS.roomMaxX - 0.4, hitPoint.x));
    hitPoint.z = Math.max(CLUB_BOUNDS.roomMinZ + 0.4, Math.min(CLUB_BOUNDS.roomMaxZ - 0.4, hitPoint.z));
    hitPoint.y = Math.max(0.2, Math.min((CLUB_BOUNDS.ceilingY || 12) - 0.5, hitPoint.y));

    const pillarHit = intersectNearestPillar(ray.ray, opts.pillars ?? CLUB_BOUNDS.pillars);
    const maxClearDist = pillarHit ? pillarHit.dist + 0.12 : Infinity;

    // Check mid-air thrown cans/bottles FIRST (generous 0.68m hit sphere for clutch intercepts!)
    if (Array.isArray(opts.projectiles) && opts.projectiles.length > 0) {
      const tmpProjClosest = new THREE.Vector3();
      let bestProj = null;
      let bestProjDist = Infinity;
      for (const proj of opts.projectiles) {
        if (!proj || proj.dead) continue;
        ray.ray.closestPointToPoint(proj.pos, tmpProjClosest);
        const along = tmpProjClosest.clone().sub(ray.ray.origin).dot(ray.ray.direction);
        if (along < 0.45) continue;
        const dRay = tmpProjClosest.distanceTo(proj.pos);
        const camDist = ray.ray.origin.distanceTo(proj.pos);
        if (dRay <= 0.68 && camDist <= maxClearDist && camDist < bestProjDist) {
          bestProjDist = camDist;
          bestProj = proj;
        }
      }
      if (bestProj) {
        hitPoint.copy(bestProj.pos);
        fireVisual(hitPoint, beam, fogDensity, true);
        return {
          fired: true,
          beam,
          onBeat,
          hits: [],
          hitProjectile: bestProj,
          hitPowerup: null,
          hitDj: false,
          blockedByPillar: false,
          hitPoint,
          autoReload: ammo === 0,
        };
      }
    }

    // Check shoot-to-collect Floating Floor Power-Ups (dropped by WIRED!)
    if (Array.isArray(opts.powerups) && opts.powerups.length > 0) {
      const tmpPuClosest = new THREE.Vector3();
      let bestPu = null;
      let bestPuDist = Infinity;
      for (const pu of opts.powerups) {
        if (!pu || pu.dead) continue;
        ray.ray.closestPointToPoint(pu.pos, tmpPuClosest);
        const along = tmpPuClosest.clone().sub(ray.ray.origin).dot(ray.ray.direction);
        if (along < 0.45) continue;
        const dRay = tmpPuClosest.distanceTo(pu.pos);
        const camDist = ray.ray.origin.distanceTo(pu.pos);
        if (dRay <= 0.78 && camDist <= maxClearDist && camDist < bestPuDist) {
          bestPuDist = camDist;
          bestPu = pu;
        }
      }
      if (bestPu) {
        hitPoint.copy(bestPu.pos);
        fireVisual(hitPoint, beam, fogDensity, true);
        return {
          fired: true,
          beam,
          onBeat,
          hits: [],
          hitProjectile: null,
          hitPowerup: bestPu,
          hitDj: false,
          blockedByPillar: false,
          hitPoint,
          autoReload: ammo === 0,
        };
      }
    }

    // Check DJ Forest hit first (all stages — especially tense on BÜNKER behind DJ!)
    let djHit = null;
    if (opts.dj?.rig?.root) {
      const djPos = opts.dj.rig.root.position;
      const djChest = new THREE.Vector3(djPos.x, djPos.y + 1.24, djPos.z);
      const djHead = new THREE.Vector3(djPos.x, djPos.y + 1.72, djPos.z);
      const tmpClosest = new THREE.Vector3();
      const fwdDir = ray.ray.direction;

      ray.ray.closestPointToPoint(djChest, tmpClosest);
      const tChest = tmpClosest.clone().sub(ray.ray.origin).dot(fwdDir);
      const dChest = tChest > 0.6 ? tmpClosest.distanceTo(djChest) : Infinity;

      ray.ray.closestPointToPoint(djHead, tmpClosest);
      const tHead = tmpClosest.clone().sub(ray.ray.origin).dot(fwdDir);
      const dHead = tHead > 0.6 ? tmpClosest.distanceTo(djHead) : Infinity;

      const distToDj = Math.min(dChest, dHead);
      if (distToDj <= 0.35) {
        const bestDjPt = dHead < dChest ? djHead : djChest;
        const djCamDist = ray.ray.origin.distanceTo(bestDjPt);
        if (djCamDist <= maxClearDist) {
          djHit = { distToRay: distToDj, camDist: djCamDist, hitPos: bestDjPt };
        }
      }
    }

    const hits = [];
    const chestPt = new THREE.Vector3();
    const headPt = new THREE.Vector3();
    const closestPt = new THREE.Vector3();
    const bestPt = new THREE.Vector3();

    for (const d of dancers) {
      if (d.state === "gone" || d.state === "escorted" || d.state === "exiting") continue;
      const rootPos = d.avatar.rig.root.position;
      const sy = (d.avatar.rig.root.scale?.y || 1) / (d.avatar.baseScale || 1);
      chestPt.set(rootPos.x, rootPos.y + 1.18 * sy, rootPos.z);
      headPt.set(rootPos.x, rootPos.y + 1.62 * sy, rootPos.z);

      ray.ray.closestPointToPoint(chestPt, closestPt);
      if (closestPt.distanceToSquared(ray.ray.origin) < 2.25) continue;
      const dChest = closestPt.distanceTo(chestPt);

      ray.ray.closestPointToPoint(headPt, closestPt);
      const dHead = closestPt.distanceTo(headPt);

      const distToRay = Math.min(dChest, dHead);
      const hitThreshold = beam.worldRadius + (d.isOffender ? 0.16 : -0.06);
      if (distToRay <= hitThreshold) {
        bestPt.copy(dHead < dChest ? headPt : chestPt);
        const camDist = ray.ray.origin.distanceTo(bestPt);
        if (camDist > maxClearDist) continue;
        hits.push({
          dancer: d,
          distToRay,
          camDist,
          isCrit: d.isOffender && distToRay <= beam.critRadius,
          hitPos: bestPt.clone(),
        });
      }
    }

    // Core-first, depth-aware sorting: foreground core targets block people
    // behind them; slightly off-axis bystanders don't steal tight offender aim.
    // With PACK-A-STROBE, the upgraded xenon beam pierces straight past innocent
    // bystanders to nail any offender lined up along the ray!
    hits.sort((a, b) => {
      if (packAStrobe && a.dancer.isOffender !== b.dancer.isOffender) {
        return a.dancer.isOffender ? -1 : 1;
      }
      const aCore = a.distToRay <= 0.36;
      const bCore = b.distToRay <= 0.36;
      if (aCore !== bCore) return aCore ? -1 : 1;
      if (aCore && bCore) {
        const dz = a.camDist - b.camDist;
        if (Math.abs(dz) > 0.75) return dz;
        if (a.dancer.isOffender !== b.dancer.isOffender) return a.dancer.isOffender ? -1 : 1;
      }
      return a.distToRay - b.distToRay;
    });

    // DJ Forest sits in front of the floor — if your beam passes through Forest first, you blind him!
    if (djHit && (hits.length === 0 || djHit.camDist < hits[0].camDist + 0.35)) {
      hitPoint.copy(djHit.hitPos);
      fireVisual(hitPoint, beam, fogDensity, false);
      return {
        fired: true,
        beam,
        onBeat: false,
        hits: [],
        hitDj: true,
        djHitPos: djHit.hitPos,
        blockedByPillar: false,
        hitPoint,
        autoReload: ammo === 0,
      };
    }

    let blockedByPillar = false;
    if (hits.length > 0) {
      hitPoint.copy(hits[0].hitPos);
    } else if (pillarHit) {
      const planeDist = ray.ray.origin.distanceTo(hitPoint);
      if (pillarHit.dist < planeDist) {
        hitPoint.copy(pillarHit.pos);
        blockedByPillar = true;
      }
    }

    fireVisual(hitPoint, beam, fogDensity, onBeat);

    return {
      fired: true,
      beam,
      onBeat,
      hits,
      hitDj: false,
      blockedByPillar,
      hitPoint,
      autoReload: ammo === 0,
    };
  }

  function update(dt, zoomAlpha, holdingBreath, elapsedSec, aspect = 1.77) {
    if (cooldownTimer > 0) cooldownTimer = Math.max(0, cooldownTimer - dt);
    if (reloading) {
      reloadTimer -= dt;
      if (reloadTimer <= 0) {
        reloading = false;
        ammo = maxAmmo;
      }
    }

    if (beamTimer > 0) {
      beamTimer -= dt;
      const k = Math.max(0, beamTimer / 0.17);
      beamMat.opacity = k * 0.85;
      haloBeamMat.opacity = k * 0.34;
      impactLight.intensity = k * 4.0;
      if (beamTimer <= 0) {
        beamMesh.visible = false;
        haloBeam.visible = false;
        impactLight.intensity = 0;
      }
    }

    recoil = Math.max(0, recoil - dt * 0.35);

    gunGroup.visible = zoomAlpha < 0.72;
    const swayAmt = holdingBreath ? 0.002 : 0.007;
    const swayX = Math.sin(elapsedSec * 1.45) * swayAmt;
    const swayY = Math.cos(elapsedSec * 2.15) * swayAmt;
    const reloadDrop = reloading ? Math.sin((1 - reloadTimer / reloadDuration) * Math.PI) * 0.18 : 0;

    const xBias = 0.28 * Math.min(1, Math.max(0.55, aspect / 1.2));
    gunGroup.position.set(
      xBias - zoomAlpha * (xBias * 0.64) + swayX,
      -0.24 + zoomAlpha * 0.04 - reloadDrop + swayY,
      -0.56 + recoil
    );
    gunGroup.rotation.x = recoil * 1.4 - reloadDrop * 1.2;

    for (let i = 0; i < maxAmmo; i++) {
      if (reloading) {
        pipMats[i].color.setHex(Math.sin(elapsedSec * 20 + i) > 0 ? (packAStrobe ? 0x38f6ff : 0xff3c1a) : 0x22282b);
      } else {
        pipMats[i].color.setHex(i < ammo ? (packAStrobe ? 0x8ef8ff : 0xbcb6ac) : 0x262c30);
      }
    }
  }

  return {
    tryFire,
    update,
    startReload,
    refundAmmo,
    cutCooldown,
    setMaxAmmo,
    setFastVent,
    setPackAStrobe,
    refillFull,
    reset,
    getState: () => ({
      ammo,
      maxAmmo,
      reloading,
      packAStrobe,
      reloadProgress: reloading ? 1 - reloadTimer / reloadDuration : 1,
      flashAlpha: beamTimer > 0 ? Math.min(1, beamTimer / 0.17) : 0,
    }),
  };
}
