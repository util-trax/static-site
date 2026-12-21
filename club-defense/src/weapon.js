import * as THREE from "../vendor/three.module.min.js";
import { BEAM_MODES } from "./levels.js";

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

  // Thin tactical aperture bezel ring stripe around strobe collar
  const apRing = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.01, 0.016), accentMat);
  apRing.position.set(0, 0.062, -0.53);
  gunGroup.add(apRing);

  // Recessed rear capacitor housing + 6 cleanly spaced compact charge pips
  const gaugeTray = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.012, 0.026), new THREE.MeshBasicMaterial({ color: 0x101417 }));
  gaugeTray.position.set(0, 0.056, 0.15);
  gunGroup.add(gaugeTray);
  const pipMats = [];
  for (let i = 0; i < 6; i++) {
    const pm = new THREE.MeshBasicMaterial({ color: 0xbcb6ac });
    const pip = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.006, 0.014), pm);
    pip.position.set(-0.036 + i * 0.0144, 0.064, 0.15);
    gunGroup.add(pip);
    pipMats.push(pm);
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
  const maxAmmo = 6;
  let ammo = 6;
  let reloading = false;
  let reloadTimer = 0;
  let cooldownTimer = 0;
  let modeIdx = 1;
  const reloadDuration = 1.25;

  function getMode() {
    return BEAM_MODES[modeIdx];
  }

  function setMode(idx) {
    modeIdx = ((idx % BEAM_MODES.length) + BEAM_MODES.length) % BEAM_MODES.length;
    const mode = BEAM_MODES[modeIdx];
    apRing.scale.x = modeIdx === 0 ? 0.6 : modeIdx === 1 ? 1.0 : 1.45;
    lensMat.color.setHex(modeIdx === 2 ? 0xffcfb4 : 0xf0ece4);
    return mode;
  }

  function startReload() {
    if (reloading || ammo >= maxAmmo) return false;
    reloading = true;
    reloadTimer = reloadDuration;
    return true;
  }

  function reset() {
    ammo = maxAmmo;
    reloading = false;
    reloadTimer = 0;
    cooldownTimer = 0;
    beamTimer = 0;
    recoil = 0;
    beamMesh.visible = false;
    haloBeam.visible = false;
    impactLight.intensity = 0;
  }

  function fireVisual(hitPoint, mode, fogDensity) {
    lens.getWorldPosition(muzzleWorldPos);
    const dist = muzzleWorldPos.distanceTo(hitPoint);
    const mid = muzzleWorldPos.clone().add(hitPoint).multiplyScalar(0.5);
    beamDir.copy(hitPoint).sub(muzzleWorldPos).normalize();

    const orient = (mesh, radiusFactor) => {
      mesh.position.copy(mid);
      mesh.quaternion.setFromUnitVectors(upAxis, beamDir);
      const r = mode.coneRadius * radiusFactor;
      mesh.scale.set(r, dist, r);
      mesh.visible = true;
    };

    orient(beamMesh, 1.0);
    orient(haloBeam, 1.65 + fogDensity * 18);

    beamMat.opacity = 0.85;
    haloBeamMat.opacity = Math.min(0.42, 0.16 + fogDensity * 3.8);
    impactLight.position.copy(hitPoint).add(new THREE.Vector3(0, 0.9, 0));
    impactLight.intensity = 4.2 * mode.intensity;

    beamTimer = 0.17;
    recoil = 0.08 + modeIdx * 0.025;
  }

  function tryFire(cameraObj, dancers, fogDensity) {
    if (reloading || cooldownTimer > 0) return { fired: false, reason: "busy" };
    const mode = getMode();
    if (ammo < mode.cost) return { fired: false, reason: "empty" };

    ammo -= mode.cost;
    cooldownTimer = mode.cooldown;

    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(0, 0), cameraObj);

    const chestPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.05);
    const hitPoint = new THREE.Vector3();
    if (!ray.ray.intersectPlane(chestPlane, hitPoint)) {
      ray.ray.at(24, hitPoint);
    }
    hitPoint.x = Math.max(-12.6, Math.min(12.6, hitPoint.x));
    hitPoint.z = Math.max(-12.2, Math.min(17.5, hitPoint.z));
    hitPoint.y = Math.max(0.2, Math.min(9.5, hitPoint.y));

    const hits = [];
    const targetPt = new THREE.Vector3();
    const closestPt = new THREE.Vector3();
    let bestDist = Infinity;

    for (const d of dancers) {
      if (d.state === "gone" || d.state === "escorted" || d.state === "exiting") continue;
      targetPt.copy(d.avatar.rig.root.position);
      targetPt.y += 1.25;
      ray.ray.closestPointToPoint(targetPt, closestPt);
      if (closestPt.distanceToSquared(ray.ray.origin) < 2.25) continue;
      const distToRay = closestPt.distanceTo(targetPt);
      const hitThreshold = mode.worldRadius + (d.isOffender ? 0.16 : -0.04);
      if (distToRay <= hitThreshold) {
        hits.push({ dancer: d, distToRay, camDist: ray.ray.origin.distanceTo(targetPt) });
        if (distToRay < bestDist) {
          bestDist = distToRay;
          hitPoint.copy(targetPt);
        }
      }
    }

    hits.sort((a, b) => a.distToRay - b.distToRay);
    fireVisual(hitPoint, mode, fogDensity);

    return {
      fired: true,
      mode,
      hits,
      hitPoint,
      autoReload: ammo === 0,
    };
  }

  function update(dt, zoomAlpha, holdingBreath, elapsedSec) {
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

    gunGroup.position.set(
      0.28 - zoomAlpha * 0.18 + swayX,
      -0.24 + zoomAlpha * 0.04 - reloadDrop + swayY,
      -0.56 + recoil
    );
    gunGroup.rotation.x = recoil * 1.4 - reloadDrop * 1.2;

    for (let i = 0; i < maxAmmo; i++) {
      if (reloading) {
        pipMats[i].color.setHex(Math.sin(elapsedSec * 20 + i) > 0 ? 0xff3c1a : 0x22282b);
      } else {
        pipMats[i].color.setHex(i < ammo ? 0xbcb6ac : 0x262c30);
      }
    }
  }

  return {
    tryFire,
    update,
    getMode,
    setMode,
    startReload,
    reset,
    getState: () => ({
      ammo,
      maxAmmo,
      reloading,
      reloadProgress: reloading ? 1 - reloadTimer / reloadDuration : 1,
      modeIdx,
      mode: BEAM_MODES[modeIdx],
      flashAlpha: beamTimer > 0 ? Math.min(1, beamTimer / 0.17) : 0,
    }),
  };
}
