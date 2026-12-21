import * as THREE from "../vendor/three.module.min.js";
import { ENEMY_TYPES, LEVELS, STROBE_BEAM, computeGrade } from "./levels.js";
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
const worldPopsEl = document.getElementById("world-pops");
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
  breachBanner: document.getElementById("breach-banner"),
  dropBanner: document.getElementById("drop-banner"),
  beatRing: document.getElementById("beat-ring"),
  scopeBeatRing: document.getElementById("scope-beat-ring"),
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
let hitmarkerIsCrit = false;
let calloutId = 0;
let breachFlashTimer = 0;
let dropBannerTimer = 0;
let hitstopTimer = 0;
let recoilPitch = 0;
let recoilRoll = 0;
let recoilFov = 0;
const _popProj = new THREE.Vector3();

function isOnBeat(audioState) {
  if (!audioState || audioState.loading) return false;
  const p = ((audioState.beatPhase % 1) + 1) % 1;
  return Math.min(p, 1 - p) <= STROBE_BEAM.onBeatWindow;
}

function spawnWorldPop(worldPos, mainText, subText = "", cls = "") {
  if (!worldPos || !worldPopsEl) return;
  _popProj.copy(worldPos);
  _popProj.y += 0.65;
  _popProj.project(camera);
  if (_popProj.z < -1 || _popProj.z > 1) return;
  const x = Math.max(80, Math.min(window.innerWidth - 80, (_popProj.x * 0.5 + 0.5) * window.innerWidth));
  const y = Math.max(70, Math.min(window.innerHeight - 90, (-_popProj.y * 0.5 + 0.5) * window.innerHeight));

  const el = document.createElement("div");
  el.className = "world-pop " + cls;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  const mainEl = document.createElement("div");
  mainEl.className = "pop-pts";
  mainEl.textContent = mainText;
  el.appendChild(mainEl);
  if (subText) {
    const subEl = document.createElement("div");
    subEl.className = "pop-tag";
    subEl.textContent = subText;
    el.appendChild(subEl);
  }
  worldPopsEl.appendChild(el);
  window.setTimeout(() => el.remove(), 960);
}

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
  onEnemyHit(type, _beam, resolution, tags = {}) {
    const def = ENEMY_TYPES[type];
    combo += 1;
    const comboMult = 1 + Math.min(2.0, (combo - 1) * 0.15);
    const beatMult = tags.onBeat ? STROBE_BEAM.onBeatMult : 1.0;
    const critMult = tags.crit ? STROBE_BEAM.critMult : 1.0;
    const dropMult = tags.isDrop ? STROBE_BEAM.dropMult : 1.0;
    let bonus = 0;
    const labelParts = [];

    if (tags.onBeat) {
      labelParts.push("ON BEAT");
      rifle.refundAmmo(1);
      rifle.cutCooldown(0.08);
    }
    if (tags.crit) labelParts.push("PINNED");
    if (tags.isDrop) labelParts.push("DROP 2×");
    if (tags.flashDenied) {
      bonus += 120;
      labelParts.push("FLASH DENIED");
      rifle.refundAmmo(1);
    }
    if (tags.deckSaved) {
      bonus += 100;
      labelParts.push("DECK SAVED");
    }
    if (tags.ringBroken && tags.ringSize >= 2) {
      bonus += (tags.ringSize - 1) * 100;
      labelParts.push(`RING ×${tags.ringSize}`);
      vibe = Math.min(100, vibe + Math.min(6, (tags.ringSize - 1) * 2.0));
      audio.playRingBreak(tags.ringSize);
    }

    const pts = Math.round(def.points * comboMult * beatMult * critMult * dropMult) + bonus;
    trackScore += pts;
    hitStats[type] = (hitStats[type] || 0) + 1;
    vibe = Math.min(100, vibe + 5.0);
    hitmarkerTimer = tags.crit || tags.onBeat ? 0.2 : 0.16;
    hitmarkerIsFriendly = false;
    hitmarkerIsCrit = Boolean(tags.crit || tags.onBeat || tags.flashDenied || tags.ringBroken);
    hitstopTimer = tags.ringBroken || tags.flashDenied || tags.deckSaved ? 0.042 : 0.028;

    audio.playHitConfirm(combo, tags);
    const popCls = tags.ringBroken ? "orange" : tags.onBeat || tags.crit || tags.flashDenied || tags.deckSaved ? "gold" : "";
    spawnWorldPop(tags.worldPos, `+${pts}`, labelParts.join(" · "), popCls);
    const suffix = labelParts.length ? ` [${labelParts[0]}]` : "";
    pushCallout(`${def.label} // ${resolution}${suffix} +${pts}`, tags.ringBroken ? "amber" : "good");
  },
  onFriendlyFire(beam, ctx = {}) {
    combo = 0;
    friendlyHits += 1;
    const pen = 120;
    trackScore = Math.max(0, trackScore - pen);
    vibe = Math.max(0, vibe - beam.friendlyDamage);
    postRedPulse = 0.85;
    recoilRoll += (Math.random() < 0.5 ? -1 : 1) * 0.022;
    hitmarkerTimer = 0.22;
    hitmarkerIsFriendly = true;
    hitmarkerIsCrit = false;
    audio.playFriendlyFire();
    spawnWorldPop(ctx.worldPos, `-${pen}`, "FRIENDLY", "bad");
    pushCallout(`FRIENDLY BLINDED -${pen}`, "bad");
  },
  onCameraFlash() {
    audio.playShutter();
  },
  onPhoneCharge() {
    audio.playPhoneCharge();
  },
  onBouncerDispatch() {
    audio.playBouncerWhistle();
  },
  onDropStart() {
    dropBannerTimer = 2.6;
    recoilFov += 2.8;
    audio.playDropSting();
    pushCallout("DROP LIVE // 2× SCORE", "amber");
  },
  onYapRecruit(size, pos) {
    spawnWorldPop(pos, `YAP ×${size}`, "SPREADING!", "orange");
    pushCallout(`YAP CIRCLE GREW (×${size})`, "warn");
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
  dropBannerTimer = 0;
  hitstopTimer = 0;
  recoilPitch = 0;
  recoilRoll = 0;
  recoilFov = 0;
  input.yaw = BASE_YAW;
  input.pitch = BASE_PITCH;
  input.railX = 0;
  input.adsHeld = false;
  input.adsToggle = false;
  feedEl.replaceChildren();
  worldPopsEl.replaceChildren();

  rifle.reset();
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
  const onBeat = isOnBeat(audio.state);
  const res = rifle.tryFire(camera, entities.getDancers(), level.fogDensity, onBeat);
  if (!res.fired) {
    if (res.reason === "empty") {
      audio.playDryClick();
      if (rifle.startReload()) audio.playReload();
    }
    return;
  }

  shotsFired += 1;
  audio.playStrobeShot(res.beam, onBeat);
  recoilPitch += onBeat ? 0.017 : 0.012;
  recoilRoll += (Math.random() - 0.5) * 0.012;
  recoilFov += onBeat ? 1.8 : 1.1;
  postFlash = Math.min(0.72, (onBeat ? 0.34 : 0.22) + res.beam.intensity * 0.14);
  postChroma = Math.min(1.0, (onBeat ? 0.48 : 0.30) + res.beam.intensity * 0.22);

  if (res.hits.length === 0) {
    if (res.autoReload && rifle.startReload()) audio.playReload();
    return;
  }

  const primary = res.hits[0];
  const out = entities.handleStrobeHit(primary.dancer, res.beam, audio.state.elapsedSec, {
    onBeat,
    isCrit: primary.isCrit,
    isDrop: audio.state.isDrop,
    hitPos: primary.hitPos,
  });
  if (out.kind !== "enemy") {
    postRedPulse = Math.max(postRedPulse, 0.72);
  }
  if (res.autoReload && rifle.startReload()) audio.playReload();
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

  ui.reloadLabel.hidden = !rState.reloading;
  ammoPipEls.forEach((el, i) => {
    el.classList.toggle("filled", !rState.reloading && i < rState.ammo);
    el.classList.toggle("reloading", rState.reloading);
  });

  ui.breachBanner.hidden = breachFlashTimer <= 0 && entState.rusherAlert < 0.35;
  ui.dropBanner.hidden = !audioState.isDrop && dropBannerTimer <= 0;

  // Beat-locked pulsing ring around crosshair & ADS scope
  const locked = isOnBeat(audioState);
  const pulseScale = 0.88 + audioState.kickEnv * 0.34;
  ui.beatRing.style.transform = `translate(-50%, -50%) scale(${pulseScale.toFixed(3)})`;
  ui.beatRing.classList.toggle("locked", locked);
  ui.scopeBeatRing.style.transform = `translate(-50%, -50%) scale(${(0.9 + audioState.kickEnv * 0.28).toFixed(3)})`;
  ui.scopeBeatRing.classList.toggle("locked", locked);

  // Hitmarker flash
  hitmarkerEl.hidden = hitmarkerTimer <= 0;
  hitmarkerEl.classList.toggle("friendly", hitmarkerIsFriendly);
  hitmarkerEl.classList.toggle("crit", !hitmarkerIsFriendly && hitmarkerIsCrit);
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

  // Decay damped camera recoil impulse
  const recDecay = Math.exp(-15 * dt);
  recoilPitch *= recDecay;
  recoilRoll *= recDecay;
  recoilFov *= Math.exp(-12 * dt);

  // Scope ADS zoom interpolation
  const wantZoom = isPlaying && (input.adsHeld || input.adsToggle);
  input.zoomAlpha += ((wantZoom ? 1 : 0) - input.zoomAlpha) * Math.min(1, dt * 13);
  camera.fov = THREE.MathUtils.lerp(64, 30, input.zoomAlpha) - recoilFov;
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
    camera.rotation.z = 0;
  } else {
    camera.position.set(input.railX, CLUB_BOUNDS.eyeY, CLUB_BOUNDS.eyeZ);
    camera.rotation.y = input.yaw + swayYaw;
    camera.rotation.x = input.pitch + swayPitch + recoilPitch;
    camera.rotation.z = recoilRoll;
  }

  // Micro hitstop slows simulation briefly while audio clock stays 100% locked!
  let simDt = dt;
  if (hitstopTimer > 0) {
    hitstopTimer = Math.max(0, hitstopTimer - dt);
    simDt = dt * 0.14;
  }

  const entState = entities.update(isPlaying ? simDt : mode === "title" ? dt : 0, audio.state, activeLevel, isPlaying, camera);
  dj.update(audio.state, clockSec, entState.rusherAlert);
  club.update(audio.state, activeLevel, clockSec, entState.rusherAlert, camera);
  rifle.update(dt, input.zoomAlpha, input.holdBreath, clockSec);

  if (isPlaying) {
    if (entState.vibeDrain > 0) {
      vibe = Math.max(0, vibe - entState.vibeDrain);
    }
    if (breachFlashTimer > 0) breachFlashTimer = Math.max(0, breachFlashTimer - dt);
    if (dropBannerTimer > 0) dropBannerTimer = Math.max(0, dropBannerTimer - dt);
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
