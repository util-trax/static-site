import * as THREE from "../vendor/three.module.min.js";
import { BEAM_MODES, ENEMY_TYPES, LEVELS, computeGrade } from "./levels.js";
import { ClubAudioEngine } from "./audio.js";
import { createClubTextures } from "./textures.js";
import { CLUB_BOUNDS, buildClub } from "./club.js";
import { createDJAvatar } from "./avatars.js";
import { createClubEntities } from "./entities.js";
import { createStrobeRifle } from "./weapon.js";
import { createPS2Pipeline } from "./ps2.js";

/**
 * ÜTIL // CLUB DEFENSE — Main game loop & FPS controller.
 * Pure static ES module setup for Cloudflare Pages (/club-defense).
 */

const canvas = document.getElementById("game-canvas");
const scopeOverlay = document.getElementById("scope-overlay");
const crosshairEl = document.getElementById("crosshair");
const hudEl = document.getElementById("hud");
const feedEl = document.getElementById("callout-feed");
const hitmarkerEl = document.getElementById("hitmarker");
const titleOverlay = document.getElementById("title-overlay");
const pauseOverlay = document.getElementById("pause-overlay");
const summaryOverlay = document.getElementById("summary-overlay");
const gameoverOverlay = document.getElementById("gameover-overlay");

const ui = {
  trackCode: document.getElementById("hud-track-code"),
  trackTitle: document.getElementById("hud-track-title"),
  bpm: document.getElementById("hud-bpm"),
  timeLeft: document.getElementById("hud-time"),
  audioTag: document.getElementById("hud-audio-tag"),
  progressBar: document.getElementById("hud-progress-fill"),
  score: document.getElementById("hud-score"),
  combo: document.getElementById("hud-combo"),
  vibeVal: document.getElementById("hud-vibe-val"),
  vibeFill: document.getElementById("hud-vibe-fill"),
  fogVal: document.getElementById("hud-fog-val"),
  activeThreats: document.getElementById("hud-threats"),
  ammoPips: document.getElementById("hud-ammo-pips"),
  reloadLabel: document.getElementById("hud-reload"),
  beamLabel: document.getElementById("hud-beam-label"),
  apertureRing: document.getElementById("reticle-aperture"),
  scopeApertureRing: document.getElementById("scope-aperture"),
  breachBanner: document.getElementById("breach-banner"),
  muteBtn: document.getElementById("btn-mute"),
  sensSlider: document.getElementById("input-sens"),
  sensValue: document.getElementById("sens-value"),
  invertY: document.getElementById("input-invert-y"),
  // Summary fields
  sumCode: document.getElementById("sum-code"),
  sumTitle: document.getElementById("sum-title"),
  sumGrade: document.getElementById("sum-grade"),
  sumScore: document.getElementById("sum-score"),
  sumTotal: document.getElementById("sum-total"),
  sumVibe: document.getElementById("sum-vibe"),
  sumFriendly: document.getElementById("sum-friendly"),
  sumStats: document.getElementById("sum-stats"),
  nextBtn: document.getElementById("btn-next-track"),
  // Game over fields
  goTrack: document.getElementById("go-track"),
  goScore: document.getElementById("go-score"),
  goReason: document.getElementById("go-reason"),
};

// Build ammo pip DOM elements
for (let i = 0; i < 6; i++) {
  const pip = document.createElement("span");
  pip.className = "ammo-pip";
  ui.ammoPips.appendChild(pip);
}
const ammoPipEls = Array.from(ui.ammoPips.children);

// Renderer + Scene + Camera
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const ps2 = createPS2Pipeline(renderer, 854);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0c1114);
scene.fog = new THREE.FogExp2(0x11181c, 0.036);

const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.1, 80);
camera.rotation.order = "YXZ";
scene.add(camera);

const textures = createClubTextures();
const club = buildClub(scene, textures);
const dj = createDJAvatar(textures);
dj.rig.root.position.copy(CLUB_BOUNDS.djPos);
scene.add(dj.rig.root);

const rifle = createStrobeRifle(scene, camera, textures);
const audio = new ClubAudioEngine();

// Camera & Input state
const BASE_YAW = Math.PI; // Facing +Z toward dancefloor & far skull banner
const BASE_PITCH = -0.32; // Downward overlook framing DJ, decks, rail, crowd & banner
const YAW_LIMIT = 0.92;
const PITCH_MIN = -0.82;
const PITCH_MAX = 0.28;

const input = {
  yaw: BASE_YAW,
  pitch: BASE_PITCH,
  railX: 0,
  sensitivity: 0.0022,
  invertY: false,
  adsHeld: false,
  adsToggle: false,
  holdBreath: false,
  keys: new Set(),
  pointerLocked: false,
  dragging: false,
  lastDragX: 0,
  lastDragY: 0,
  zoomAlpha: 0,
};

// Game state
let mode = "title"; // title | playing | paused | track_clear | game_over | victory
let levelIndex = 0;
let totalSetScore = 0;
let trackScore = 0;
let combo = 0;
let vibe = 100;
let friendlyHits = 0;
let shotsFired = 0;
let hitStats = {};
let postFlash = 0;
let postChroma = 0;
let postRedPulse = 0;
let hitmarkerTimer = 0;
let hitmarkerIsFriendly = false;
let calloutId = 0;
let breachFlashTimer = 0;

function resetHitStats() {
  hitStats = {
    yapper: 0,
    pic_taker: 0,
    attention_seeker: 0,
    drink_spiller: 0,
    deck_rusher: 0,
  };
}

function pushCallout(text, cls = "") {
  const el = document.createElement("div");
  el.className = "callout " + cls;
  el.textContent = text;
  el.dataset.id = String(++calloutId);
  feedEl.prepend(el);
  while (feedEl.children.length > 4) {
    feedEl.removeChild(feedEl.lastChild);
  }
  window.setTimeout(() => el.remove(), 2200);
}

const entities = createClubEntities(scene, textures, {
  onEnemySpawn(type) {
    if (type === "deck_rusher") {
      pushCallout("BREACH // DECK RUSHER", "warn");
      breachFlashTimer = 2.0;
    } else if (type === "drink_spiller") {
      pushCallout("SPILLER SPOTTED", "amber");
    }
  },
  onEnemyHit(type, beamMode, resolution) {
    const def = ENEMY_TYPES[type];
    combo += 1;
    const mult = 1 + Math.min(2.0, (combo - 1) * 0.15);
    const pts = Math.round(def.points * beamMode.precisionBonus * mult);
    trackScore += pts;
    hitStats[type] = (hitStats[type] || 0) + 1;
    vibe = Math.min(100, vibe + 4.5);
    hitmarkerTimer = 0.16;
    hitmarkerIsFriendly = false;
    audio.playHitConfirm(combo);
    pushCallout(`${def.label} // ${resolution} +${pts}`, "good");
  },
  onFriendlyFire(beamMode) {
    combo = 0;
    friendlyHits += 1;
    const pen = 120;
    trackScore = Math.max(0, trackScore - pen);
    vibe = Math.max(0, vibe - beamMode.friendlyDamage);
    postRedPulse = 0.85;
    hitmarkerTimer = 0.22;
    hitmarkerIsFriendly = true;
    audio.playFriendlyFire();
    pushCallout(`FRIENDLY BLINDED -${pen}`, "bad");
  },
  onCameraFlash() {
    audio.playShutter();
  },
  onDeckBreach() {
    audio.playDeckAlert();
    postRedPulse = 1.0;
    breachFlashTimer = 2.5;
    pushCallout("!! HANDS OFF THE DECKS !!", "bad");
  },
  onSpill() {
    // subtle atmospheric spill
  },
  onYap() {
    audio.playYapBurst();
  },
});

function setOverlayVisible(active) {
  titleOverlay.hidden = active !== "title";
  pauseOverlay.hidden = active !== "pause";
  summaryOverlay.hidden = active !== "summary";
  gameoverOverlay.hidden = active !== "gameover";
  hudEl.hidden = active !== "none";
  crosshairEl.hidden = active !== "none";
}

function lockPointerSafe() {
  if (canvas.requestPointerLock) {
    try {
      const p = canvas.requestPointerLock();
      if (p && typeof p.catch === "function") p.catch(() => {});
    } catch (_) {
      // Fallback drag aim remains active
    }
  }
}

function unlockPointerSafe() {
  if (document.pointerLockElement && document.exitPointerLock) {
    try {
      document.exitPointerLock();
    } catch (_) {}
  }
}

function startLevel(idx) {
  levelIndex = Math.max(0, Math.min(LEVELS.length - 1, idx));
  const level = LEVELS[levelIndex];
  trackScore = 0;
  combo = 0;
  vibe = 100;
  friendlyHits = 0;
  shotsFired = 0;
  resetHitStats();
  postFlash = 0;
  postChroma = 0;
  postRedPulse = 0;
  breachFlashTimer = 0;
  input.yaw = BASE_YAW;
  input.pitch = BASE_PITCH;
  input.railX = 0;
  input.adsHeld = false;
  input.adsToggle = false;
  feedEl.replaceChildren();

  rifle.reset();
  rifle.setMode(1);
  entities.populateCrowd(level.crowdCount);
  audio.startTrack(level);
  mode = "playing";
  setOverlayVisible("none");
  lockPointerSafe();
  pushCallout(`${level.code} // ${level.title} (${level.bpmLabel || level.bpm} BPM)`, "bone");
}

function pauseGame() {
  if (mode !== "playing") return;
  mode = "paused";
  audio.setPaused(true);
  input.adsHeld = false;
  input.holdBreath = false;
  unlockPointerSafe();
  setOverlayVisible("pause");
}

function resumeGame() {
  if (mode !== "paused") return;
  mode = "playing";
  audio.setPaused(false);
  setOverlayVisible("none");
  lockPointerSafe();
}

function finishTrack() {
  const level = LEVELS[levelIndex];
  audio.playTrackClear();
  audio.stopTrack();
  unlockPointerSafe();

  const clearBonus = Math.round(vibe * 12);
  trackScore += clearBonus;
  totalSetScore += trackScore;
  const grade = computeGrade(trackScore, friendlyHits, vibe);

  ui.sumCode.textContent = `${level.code} COMPLETE`;
  ui.sumTitle.textContent = level.title;
  ui.sumGrade.textContent = grade;
  ui.sumScore.textContent = String(trackScore);
  ui.sumTotal.textContent = String(totalSetScore);
  ui.sumVibe.textContent = `${Math.round(vibe)}%`;
  ui.sumFriendly.textContent = String(friendlyHits);

  ui.sumStats.replaceChildren();
  [
    ["YAPPERS", hitStats.yapper],
    ["CAMERABUGS", hitStats.pic_taker],
    ["MAIN CHARS", hitStats.attention_seeker],
    ["SPILLERS", hitStats.drink_spiller],
    ["DECK RUSHERS", hitStats.deck_rusher],
    ["CLEAR BONUS", `+${clearBonus}`],
  ].forEach(([label, val]) => {
    const row = document.createElement("div");
    row.className = "stat-row";
    row.innerHTML = `<span>${label}</span><span>${val}</span>`;
    ui.sumStats.appendChild(row);
  });

  if (levelIndex >= LEVELS.length - 1) {
    mode = "victory";
    ui.nextBtn.textContent = "REPLAY SET";
  } else {
    mode = "track_clear";
    const nextLvl = LEVELS[levelIndex + 1];
    audio.preloadTrack(nextLvl);
    ui.nextBtn.textContent = `NEXT // ${nextLvl.title}`;
  }
  setOverlayVisible("summary");
}

function failTrack() {
  const level = LEVELS[levelIndex];
  audio.playDeckAlert();
  audio.stopTrack();
  unlockPointerSafe();
  mode = "game_over";
  ui.goTrack.textContent = `${level.code} // ${level.title}`;
  ui.goScore.textContent = String(trackScore);
  ui.goReason.textContent =
    breachFlashTimer > 0 ? "DECKS COMPROMISED. SET ABORTED." : "FLOOR LOST. CROWD WALKED.";
  setOverlayVisible("gameover");
}

function fireWeapon() {
  if (mode !== "playing") return;
  const level = LEVELS[levelIndex];
  const res = rifle.tryFire(camera, entities.getDancers(), level.fogDensity);
  if (!res.fired) {
    if (res.reason === "empty") {
      audio.playDryClick();
      if (rifle.startReload()) audio.playReload();
    }
    return;
  }

  shotsFired += 1;
  audio.playStrobeShot(res.mode);
  postFlash = Math.min(0.68, 0.24 + res.mode.intensity * 0.16);
  postChroma = Math.min(1.0, 0.35 + res.mode.intensity * 0.25);

  if (res.hits.length === 0) {
    // Miss — brief floor light blast only
    if (res.autoReload && rifle.startReload()) audio.playReload();
    return;
  }

  // Narrow beam strikes strictly closest target; STD/FLOOD can sweep multiple inside cone
  const targets = res.mode.id === "narrow" ? [res.hits[0]] : res.hits;
  let struckEnemy = false;
  for (const h of targets) {
    const out = entities.handleStrobeHit(h.dancer, res.mode, audio.state.elapsedSec);
    if (out.kind === "enemy") struckEnemy = true;
  }
  if (!struckEnemy) {
    postRedPulse = Math.max(postRedPulse, 0.72);
  }
  if (res.autoReload && rifle.startReload()) audio.playReload();
}

function switchAperture(idx) {
  const m = rifle.setMode(idx);
  audio.playApertureSwitch(idx);
  pushCallout(`APERTURE // ${m.label}`, "bone");
}

// Resize handling
function handleResize() {
  ps2.resize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", handleResize);
handleResize();

// Seed live background crowd for title screen attract mode
entities.populateCrowd(LEVELS[0].crowdCount);
audio.level = LEVELS[0];
audio.active = false;
setOverlayVisible("title");

// --- Pointer / Keyboard Controls ---
document.addEventListener("pointerlockchange", () => {
  const locked = document.pointerLockElement === canvas;
  const wasLocked = input.pointerLocked;
  input.pointerLocked = locked;
  if (wasLocked && !locked && mode === "playing") {
    pauseGame();
  }
});

canvas.addEventListener("mousedown", (e) => {
  if (mode !== "playing") return;
  audio.ensureContext();
  if (!input.pointerLocked) {
    lockPointerSafe();
  }
  if (e.button === 0) {
    fireWeapon();
    input.dragging = true;
    input.lastDragX = e.clientX;
    input.lastDragY = e.clientY;
  } else if (e.button === 2) {
    input.adsHeld = true;
  }
});

window.addEventListener("mouseup", (e) => {
  if (e.button === 0) input.dragging = false;
  if (e.button === 2) input.adsHeld = false;
});

canvas.addEventListener("contextmenu", (e) => e.preventDefault());

window.addEventListener("mousemove", (e) => {
  if (mode !== "playing") return;
  const zoomScale = THREE.MathUtils.lerp(1.0, 0.36, input.zoomAlpha);
  const signY = input.invertY ? -1 : 1;

  if (input.pointerLocked) {
    input.yaw -= e.movementX * input.sensitivity * zoomScale;
    input.pitch -= e.movementY * input.sensitivity * zoomScale * signY;
  } else if (input.dragging || e.buttons > 0) {
    const dx = e.clientX - input.lastDragX;
    const dy = e.clientY - input.lastDragY;
    input.lastDragX = e.clientX;
    input.lastDragY = e.clientY;
    input.yaw -= dx * input.sensitivity * 1.1 * zoomScale;
    input.pitch -= dy * input.sensitivity * 1.1 * zoomScale * signY;
  } else {
    // Soft mouse-look fallback if pointer lock is unavailable
    const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    input.yaw = BASE_YAW - nx * 0.72;
    input.pitch = BASE_PITCH - ny * 0.34 * signY;
  }

  input.yaw = Math.max(BASE_YAW - YAW_LIMIT, Math.min(BASE_YAW + YAW_LIMIT, input.yaw));
  input.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, input.pitch));
});

window.addEventListener("wheel", (e) => {
  if (mode !== "playing") return;
  const dir = e.deltaY > 0 ? 1 : -1;
  const cur = rifle.getState().modeIdx;
  const next = Math.max(0, Math.min(BEAM_MODES.length - 1, cur + dir));
  if (next !== cur) switchAperture(next);
}, { passive: true });

window.addEventListener("keydown", (e) => {
  const code = e.code;
  input.keys.add(code);

  if (code === "ShiftLeft" || code === "ShiftRight") {
    input.holdBreath = true;
  }
  if (code === "KeyM") {
    const muted = audio.toggleMute();
    ui.muteBtn.textContent = muted ? "AUDIO: OFF" : "AUDIO: ON";
  }

  if (mode === "playing") {
    if (code === "KeyP" || code === "Escape") {
      pauseGame();
    } else if (code === "KeyR") {
      if (rifle.startReload()) audio.playReload();
    } else if (code === "KeyF" || code === "Space") {
      e.preventDefault();
      input.adsToggle = !input.adsToggle;
    } else if (code === "Digit1") {
      switchAperture(0);
    } else if (code === "Digit2") {
      switchAperture(1);
    } else if (code === "Digit3") {
      switchAperture(2);
    }
  } else if (mode === "paused" && (code === "KeyP" || code === "Escape")) {
    resumeGame();
  }
});

window.addEventListener("keyup", (e) => {
  input.keys.delete(e.code);
  if (e.code === "ShiftLeft" || e.code === "ShiftRight") {
    input.holdBreath = false;
  }
});

// UI Button Bindings
document.getElementById("btn-start").addEventListener("click", () => {
  totalSetScore = 0;
  startLevel(0);
});
document.getElementById("btn-resume").addEventListener("click", resumeGame);
document.getElementById("btn-restart-pause").addEventListener("click", () => startLevel(levelIndex));
document.getElementById("btn-retry-go").addEventListener("click", () => startLevel(levelIndex));
document.getElementById("btn-retry-sum").addEventListener("click", () => {
  totalSetScore = Math.max(0, totalSetScore - trackScore);
  startLevel(levelIndex);
});
document.getElementById("btn-next-track").addEventListener("click", () => {
  if (mode === "victory") {
    totalSetScore = 0;
    startLevel(0);
  } else {
    startLevel(levelIndex + 1);
  }
});
document.getElementById("btn-quit-title").addEventListener("click", () => {
  audio.stopTrack();
  unlockPointerSafe();
  mode = "title";
  entities.populateCrowd(LEVELS[0].crowdCount);
  setOverlayVisible("title");
});
ui.muteBtn.addEventListener("click", () => {
  const muted = audio.toggleMute();
  ui.muteBtn.textContent = muted ? "AUDIO: OFF" : "AUDIO: ON";
});
ui.sensSlider.addEventListener("input", () => {
  const v = Number(ui.sensSlider.value);
  input.sensitivity = 0.0008 + v * 0.00032;
  ui.sensValue.textContent = v.toFixed(1);
});
ui.invertY.addEventListener("change", () => {
  input.invertY = ui.invertY.checked;
});

// Populate level select pills on title screen
const levelPicker = document.getElementById("level-picker");
LEVELS.forEach((lvl) => {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "lvl-btn";
  btn.textContent = `${lvl.code} · ${lvl.title}`;
  btn.addEventListener("click", () => {
    totalSetScore = 0;
    startLevel(lvl.index);
  });
  levelPicker.appendChild(btn);
});

// --- Main Loop ---
let prevTime = performance.now();
let clockSec = 0;

function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

function updateHUD(level, audioState, entState) {
  const rState = rifle.getState();
  ui.trackCode.textContent = level.code;
  ui.trackTitle.textContent = level.title;
  ui.bpm.textContent = `${audioState.bpm || level.bpm} BPM`;
  if (ui.audioTag) ui.audioTag.textContent = audioState.audioMode || "READY";
  ui.timeLeft.textContent = formatTime(level.durationSec - audioState.elapsedSec);
  ui.progressBar.style.width = `${Math.round(audioState.progress * 100)}%`;
  ui.score.textContent = String(trackScore);
  ui.combo.textContent = combo > 1 ? `x${(1 + Math.min(2.0, (combo - 1) * 0.15)).toFixed(2)}` : "x1.00";
  ui.vibeVal.textContent = `${Math.round(vibe)}%`;
  ui.vibeFill.style.width = `${Math.round(vibe)}%`;
  ui.vibeFill.classList.toggle("danger", vibe < 35);
  ui.fogVal.textContent = `${Math.round(Math.min(100, scene.fog.density * 1000))}%`;
  ui.activeThreats.textContent = String(entState.activeEnemies);
  ui.beamLabel.textContent = `${rState.mode.label} [${rState.mode.key}]`;

  ui.reloadLabel.hidden = !rState.reloading;
  ammoPipEls.forEach((el, i) => {
    el.classList.toggle("filled", !rState.reloading && i < rState.ammo);
    el.classList.toggle("reloading", rState.reloading);
  });

  // Scale reticle ring to reflect beam thickness
  const pxSize = rState.modeIdx === 0 ? 18 : rState.modeIdx === 1 ? 36 : 64;
  ui.apertureRing.style.width = `${pxSize}px`;
  ui.apertureRing.style.height = `${pxSize}px`;
  const scopePx = rState.modeIdx === 0 ? 34 : rState.modeIdx === 1 ? 76 : 140;
  ui.scopeApertureRing.style.width = `${scopePx}px`;
  ui.scopeApertureRing.style.height = `${scopePx}px`;

  ui.breachBanner.hidden = breachFlashTimer <= 0 && entState.rusherAlert < 0.35;

  // Hitmarker flash
  hitmarkerEl.hidden = hitmarkerTimer <= 0;
  hitmarkerEl.classList.toggle("friendly", hitmarkerIsFriendly);
}

function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - prevTime) / 1000);
  prevTime = now;
  clockSec += dt;

  const activeLevel = LEVELS[levelIndex];
  const isPlaying = mode === "playing";

  // Update audio clock (runs gently in attract mode on title screen too)
  if (mode === "title") {
    audio.state.elapsedSec = clockSec;
    const b = clockSec * (activeLevel.bpm / 60);
    audio.state.beat = Math.floor(b);
    audio.state.beatPhase = b - Math.floor(b);
    audio.state.bar = Math.floor(b / 4);
    audio.state.barPhase = (b / 4) - Math.floor(b / 4);
    audio.state.bpm = activeLevel.bpm;
    audio.state.kickEnv = Math.pow(Math.max(0, 1 - audio.state.beatPhase * 2.8), 2.1);
    audio.state.hatEnv = Math.pow(Math.max(0, 1 - Math.abs(audio.state.beatPhase - 0.5) * 4.5), 2.0);
    audio.state.energy = 0.65;
    audio.state.isDrop = Math.sin(clockSec * 0.25) > 0.6;
  } else {
    audio.update(dt);
  }

  // Prone lateral scaffold slide with A/D (or arrows)
  if (isPlaying) {
    let moveX = 0;
    if (input.keys.has("KeyA") || input.keys.has("ArrowLeft")) moveX += 1; // Facing +Z, +X is left
    if (input.keys.has("KeyD") || input.keys.has("ArrowRight")) moveX -= 1;
    input.railX = Math.max(
      CLUB_BOUNDS.scaffoldMinX,
      Math.min(CLUB_BOUNDS.scaffoldMaxX, input.railX + moveX * 3.1 * dt)
    );
  }

  // Scope ADS zoom interpolation
  const wantZoom = isPlaying && (input.adsHeld || input.adsToggle);
  input.zoomAlpha += ((wantZoom ? 1 : 0) - input.zoomAlpha) * Math.min(1, dt * 13);
  camera.fov = THREE.MathUtils.lerp(64, 30, input.zoomAlpha);
  camera.updateProjectionMatrix();

  // Gentle breathing sway when zoomed (stabilized with Shift)
  const swayAmp = input.zoomAlpha * (input.holdBreath ? 0.0014 : 0.0075);
  const swayYaw = isPlaying ? Math.sin(clockSec * 1.1) * swayAmp : 0;
  const swayPitch = isPlaying ? Math.cos(clockSec * 1.6) * swayAmp * 1.25 : 0;

  // Also verify booth camera framing on attract screen
  if (mode === "title") {
    // Cinematic slow pan across Forest DJing & live packed club floor
    camera.position.set(
      Math.sin(clockSec * 0.16) * 2.1,
      CLUB_BOUNDS.eyeY + 0.18,
      CLUB_BOUNDS.eyeZ
    );
    camera.rotation.y = BASE_YAW + Math.sin(clockSec * 0.16) * 0.22;
    camera.rotation.x = BASE_PITCH + 0.04;
  } else {
    camera.position.set(input.railX, CLUB_BOUNDS.eyeY, CLUB_BOUNDS.eyeZ);
    camera.rotation.y = input.yaw + swayYaw;
    camera.rotation.x = input.pitch + swayPitch;
  }

  const entState = entities.update(isPlaying ? dt : mode === "title" ? dt : 0, audio.state, activeLevel, isPlaying, camera);
  dj.update(audio.state, clockSec, entState.rusherAlert);
  club.update(audio.state, activeLevel, clockSec, entState.rusherAlert, camera);
  rifle.update(dt, input.zoomAlpha, input.holdBreath, clockSec);

  if (isPlaying) {
    if (entState.vibeDrain > 0) {
      vibe = Math.max(0, vibe - entState.vibeDrain);
    }
    if (breachFlashTimer > 0) breachFlashTimer = Math.max(0, breachFlashTimer - dt);
    if (hitmarkerTimer > 0) hitmarkerTimer = Math.max(0, hitmarkerTimer - dt);

    updateHUD(activeLevel, audio.state, entState);

    if (vibe <= 0) {
      failTrack();
    } else if (!audio.state.loading && audio.state.elapsedSec >= audio.state.durationSec) {
      finishTrack();
    }
  }

  // Scope overlay visibility
  scopeOverlay.style.opacity = isPlaying ? String(Math.max(0, (input.zoomAlpha - 0.35) / 0.65)) : "0";
  crosshairEl.style.opacity = isPlaying ? String(Math.max(0, 1 - input.zoomAlpha * 1.4)) : "0";

  // Decay transient screen effects
  postFlash = Math.max(0, postFlash - dt * 2.9);
  postChroma = Math.max(0, postChroma - dt * 3.1);
  postRedPulse = Math.max(0, postRedPulse - dt * 1.6);

  const dropKick = audio.state.isDrop ? audio.state.kickEnv * 0.22 : 0;
  ps2.render(scene, camera, {
    time: clockSec,
    flash: Math.max(postFlash, entState.camFlashAlpha),
    chroma: postChroma + dropKick,
    redPulse: Math.max(postRedPulse, entState.rusherAlert * 0.35 * (Math.sin(clockSec * 14) * 0.5 + 0.5)),
    zoom: input.zoomAlpha,
  });
}

requestAnimationFrame(tick);
