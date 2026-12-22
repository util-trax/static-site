import * as THREE from "../vendor/three.module.min.js";
import { ABILITIES, ENEMY_TYPES, LEVELS, NIGHT_SET, STROBE_BEAM, computeGrade, isTrackPastRelease } from "./levels.js";
import { loadLocalUnlocks, requestVaultUnlock, startVaultRun } from "./vault.js";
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
const vaultOverlay = document.getElementById("vault-overlay");
const gameoverOverlay = document.getElementById("gameover-overlay");

const ui = {
  clock: document.getElementById("hud-clock"),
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
  nightBanner: document.getElementById("night-banner"),
  beatRing: document.getElementById("beat-ring"),
  scopeBeatRing: document.getElementById("scope-beat-ring"),
  abEq: document.getElementById("ab-eq"),
  abEqFill: document.getElementById("ab-eq-fill"),
  abEqState: document.getElementById("ab-eq-state"),
  abDispatch: document.getElementById("ab-dispatch"),
  abDispatchFill: document.getElementById("ab-dispatch-fill"),
  abDispatchState: document.getElementById("ab-dispatch-state"),
  abFlood: document.getElementById("ab-flood"),
  abFloodFill: document.getElementById("ab-flood-fill"),
  abFloodState: document.getElementById("ab-flood-state"),
  muteBtn: document.getElementById("btn-mute"),
  pauseMuteBtn: document.getElementById("btn-pause-mute"),
  hudMuteBtn: document.getElementById("btn-hud-mute"),
  hudPauseBtn: document.getElementById("btn-hud-pause"),
  sensLabel: document.getElementById("sens-label"),
  sensSlider: document.getElementById("input-sens"),
  sensValue: document.getElementById("sens-value"),
  invertY: document.getElementById("input-invert-y"),
  lowStrobe: document.getElementById("input-low-strobe"),
  scopeMetaR: document.getElementById("scope-meta-r"),
  btnShiftLeft: document.getElementById("btn-shift-left"),
  btnShiftRight: document.getElementById("btn-shift-right"),
  btnTouchReload: document.getElementById("btn-touch-reload"),
  btnTouchScope: document.getElementById("btn-touch-scope"),
  btnTouchFire: document.getElementById("btn-touch-fire"),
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
  // Vault fields
  vaultEyebrow: document.getElementById("vault-eyebrow"),
  vaultTitle: document.getElementById("vault-title"),
  vaultMessage: document.getElementById("vault-message"),
  vaultScore: document.getElementById("vault-score"),
  vaultVibe: document.getElementById("vault-vibe"),
  vaultAction: document.getElementById("btn-vault-action"),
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
  touchMoveLeft: false,
  touchMoveRight: false,
  lastTouchTime: -1000,
  zoomAlpha: 0,
};

let isTouchMode = Boolean(
  (window.matchMedia && (window.matchMedia("(pointer: coarse)").matches || window.matchMedia("(hover: none)").matches)) ||
  (navigator.maxTouchPoints > 0 && /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || ""))
);
let baseFov = 64;
let scopeFov = 30;
let currentAspect = window.innerWidth / Math.max(1, window.innerHeight);

function applyTouchModeUI() {
  document.documentElement.classList.add("has-touch");
  if (ui.sensLabel) ui.sensLabel.textContent = "AIM SENSITIVITY";
  if (ui.scopeMetaR) ui.scopeMetaR.textContent = "AUTO STEADY";
}

function enableTouchMode() {
  if (!isTouchMode || !document.documentElement.classList.contains("has-touch")) {
    isTouchMode = true;
    applyTouchModeUI();
  }
}

if (isTouchMode) {
  applyTouchModeUI();
}

function resetTouchMovement() {
  input.touchMoveLeft = false;
  input.touchMoveRight = false;
  ui.btnShiftLeft?.classList.remove("pressed");
  ui.btnShiftRight?.classList.remove("pressed");
}

function syncMuteUI(muted) {
  const label = muted ? "AUDIO: OFF" : "AUDIO: ON";
  if (ui.muteBtn) ui.muteBtn.textContent = label;
  if (ui.pauseMuteBtn) ui.pauseMuteBtn.textContent = label;
  if (ui.hudMuteBtn) {
    ui.hudMuteBtn.textContent = muted ? "OFF" : "SND";
    ui.hudMuteBtn.classList.toggle("muted", muted);
  }
}

// Game state
let mode = "title"; // title | playing | paused | track_clear | game_over | victory
let playMode = "night"; // night (continuous ~60s mix) | single (full track Free Play)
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
let nightBannerTimer = 0;
let hitstopTimer = 0;
let recoilPitch = 0;
let recoilRoll = 0;
let recoilFov = 0;
let lowStrobe = false;
try {
  lowStrobe = localStorage.getItem("util_cd_low_strobe") === "1";
} catch (_) {}
if (ui.lowStrobe) ui.lowStrobe.checked = lowStrobe;

const abilityState = {
  eqCd: 0,
  eqActive: 0,
  dispatchCd: 0,
  dispatchActive: 0,
  floodCd: 0,
  floodActive: 0,
};
let nightCrossfadeTriggered = false;
let vaultRequestPending = false;
let vaultResolvedUrl = null;
let vaultResolvedForId = null;
let vaultPendingOverlay = null;
let vaultActionMode = "night"; // night | retry_vault
let activeNightIdx = 0;
const _popProj = new THREE.Vector3();

function isAbilityUnlocked(abKey) {
  if (playMode !== "night") return true;
  return activeNightIdx >= ABILITIES[abKey].unlockLevel;
}

function resetAbilities() {
  abilityState.eqCd = 0;
  abilityState.eqActive = 0;
  abilityState.dispatchCd = 0;
  abilityState.dispatchActive = 0;
  abilityState.floodCd = 0;
  abilityState.floodActive = 0;
}

function showNightBanner(text, dur = 4.2) {
  if (!ui.nightBanner) return;
  ui.nightBanner.textContent = text;
  nightBannerTimer = dur;
  ui.nightBanner.hidden = false;
}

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
    creep: 0,
    wannabe_dj: 0,
    the_plow: 0,
    wired: 0,
    mosh_bro: 0,
    plur_raver: 0,
    fan_clacker: 0,
    doomscroller: 0,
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
      pushCallout("RUSHER AT BARRIER — SHOOT OR [E]", "warn");
      breachFlashTimer = 2.0;
    } else if (type === "drink_spiller") {
      pushCallout("SPILLER SPOTTED", "amber");
    } else if (type === "creep") {
      pushCallout("WATCH THE FLOOR // CREEP", "warn");
    } else if (type === "wannabe_dj") {
      pushCallout("FLANK // USB STICK SPOTTED", "bone");
    } else if (type === "the_plow") {
      pushCallout("THE PLOW // 3-HIT TANK AT BACK", "warn");
    } else if (type === "wired") {
      pushCallout("WIRED // 2-HIT SHADES ARMOR", "amber");
    } else if (type === "mosh_bro") {
      pushCallout("MOSH BRO // CLEARING THE PIT", "warn");
    } else if (type === "plur_raver") {
      pushCallout("PLUR RAVER // 2-HIT GOGGLES", "amber");
    } else if (type === "fan_clacker") {
      pushCallout("FAN CLACKER // OFF-BEAT SNAP", "warn");
    } else if (type === "doomscroller") {
      pushCallout("DOOMSCROLLER ON FLOOR", "bone");
    }
  },
  onEnemyArmorHit(type, _beam, info = {}) {
    const def = ENEMY_TYPES[type];
    if (info.onBeat) {
      rifle.refundAmmo(1);
      rifle.cutCooldown(0.08);
    }
    const chipPts = info.onBeat ? 80 : 60;
    trackScore += chipPts;
    hitmarkerTimer = 0.16;
    hitmarkerIsFriendly = false;
    hitmarkerIsCrit = true;
    hitstopTimer = 0.024;
    audio.playArmorCrack();
    spawnWorldPop(info.worldPos, info.label || "ARMOR HIT", `${info.hpLeft}/${info.maxHp} LEFT · +${chipPts}`, "gold");
    pushCallout(`${def?.label || "TARGET"} // ${info.label || "CRACKED"} (${info.hpLeft}/${info.maxHp})`, "amber");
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
    if (tags.eqKill && type === "yapper") {
      bonus += 100;
      labelParts.push("CAUGHT IN 4K");
    }
    if (tags.flashDenied) {
      bonus += 120;
      labelParts.push("FLASH DENIED");
      rifle.refundAmmo(1);
    }
    if (tags.deckSaved) {
      bonus += 100;
      labelParts.push("DECK SAVED");
    }
    if (tags.protectedVictim) {
      bonus += 120;
      labelParts.push("PROTECTED");
    }
    if (tags.usbBlocked) {
      bonus += 140;
      labelParts.push("NOT ON LINEUP");
    }
    if (tags.plowStopped) {
      bonus += 150;
      labelParts.push("PLOW STOPPED");
    }
    if (tags.deShaded) {
      bonus += 100;
      labelParts.push("DE-SHADED");
    }
    if (tags.backToEdc) {
      bonus += 140;
      labelParts.push("WRONG STAGE");
    }
    if (tags.fanBanned) {
      bonus += 120;
      labelParts.push("FAN BANNED");
    }
    if (tags.touchGrass) {
      bonus += 100;
      labelParts.push("LOGGED OFF");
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
    vibe = Math.min(100, vibe + 6.5);
    hitmarkerTimer = tags.crit || tags.onBeat ? 0.2 : 0.16;
    hitmarkerIsFriendly = false;
    hitmarkerIsCrit = Boolean(tags.crit || tags.onBeat || tags.flashDenied || tags.ringBroken || tags.protectedVictim || tags.usbBlocked || tags.plowStopped || tags.backToEdc);
    hitstopTimer = tags.ringBroken || tags.flashDenied || tags.deckSaved || tags.usbBlocked || tags.plowStopped ? 0.042 : 0.028;

    audio.playHitConfirm(combo, tags);
    const popCls = tags.ringBroken ? "orange" : tags.onBeat || tags.crit || tags.flashDenied || tags.deckSaved || tags.usbBlocked || tags.protectedVictim || tags.plowStopped || tags.deShaded || tags.backToEdc || tags.fanBanned ? "gold" : "";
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
  onVictimFled(pos) {
    postRedPulse = Math.max(postRedPulse, 0.65);
    audio.playFriendlyFire();
    spawnWorldPop(pos, "LOST DANCER", "-5% VIBE", "bad");
    pushCallout("DANCER LEFT — CREEP UNCHECKED", "bad");
  },
  onUsbHijack() {
    audio.triggerDeckScratch(1.6);
    postRedPulse = 1.0;
    breachFlashTimer = 2.5;
    pushCallout("!! USB HIJACK ON DECKS !!", "bad");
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
    postRedPulse = 0.85;
    breachFlashTimer = 2.5;
    pushCallout("!! BARRIER BREACH — HIT RED CHEVRON !!", "bad");
  },
  onSpill() {
    // subtle atmospheric spill
  },
  onYap() {
    audio.playYapBurst();
  },
  onFanClack() {
    audio.playFanClack();
  },
});

function setOverlayVisible(active) {
  titleOverlay.hidden = active !== "title";
  pauseOverlay.hidden = active !== "pause";
  summaryOverlay.hidden = active !== "summary";
  if (vaultOverlay) vaultOverlay.hidden = active !== "vault";
  gameoverOverlay.hidden = active !== "gameover";
  hudEl.hidden = active !== "none";
  crosshairEl.hidden = active !== "none";
}

function showVaultOverlay({ eyebrow, title, message, buttonLabel = "PLAY NIGHT", actionMode = "night" }) {
  audio.stopTrack();
  unlockPointerSafe();
  resetTouchMovement();
  mode = "vault";
  vaultActionMode = actionMode;
  if (ui.vaultEyebrow) ui.vaultEyebrow.textContent = eyebrow;
  if (ui.vaultTitle) ui.vaultTitle.textContent = title;
  if (ui.vaultMessage) ui.vaultMessage.textContent = message;
  if (ui.vaultScore) ui.vaultScore.textContent = String(trackScore);
  if (ui.vaultVibe) ui.vaultVibe.textContent = `${Math.round(vibe)}%`;
  if (ui.vaultAction) ui.vaultAction.textContent = buttonLabel;
  setOverlayVisible("vault");
}

function renderNightStrip() {
  const strip = document.getElementById("night-strip");
  if (!strip) return;
  const localUnlocks = loadLocalUnlocks();
  strip.replaceChildren();
  NIGHT_SET.forEach((lvl, i) => {
    const chip = document.createElement("span");
    const isReleased = isTrackPastRelease(lvl);
    const earned = Boolean(localUnlocks[lvl.id]);
    chip.className = "night-chip" + (lvl.vault && !isReleased ? (earned ? " unlocked" : " vault") : "");
    let tag = "";
    if (lvl.vault && !isReleased) {
      tag = earned ? " · UNLOCKED" : ` · ${lvl.releaseLabel || "VAULT"}`;
    } else if (lvl.vault && isReleased) {
      tag = " · LIVE";
    }
    chip.textContent = `0${i + 1} ${lvl.title}${tag}`;
    strip.appendChild(chip);
  });
}

function lockPointerSafe() {
  if (isTouchMode) return;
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

function startLevel(idx, nextPlayMode = playMode, urlOverride = null) {
  playMode = nextPlayMode;
  if (playMode === "night") {
    activeNightIdx = Math.max(0, Math.min(NIGHT_SET.length - 1, idx));
    levelIndex = NIGHT_SET[activeNightIdx].index;
  } else {
    levelIndex = Math.max(0, Math.min(LEVELS.length - 1, idx));
  }
  const level = LEVELS[levelIndex];
  trackScore = 0;
  combo = 0;
  vibe = 100;
  friendlyHits = 0;
  shotsFired = 0;
  resetHitStats();
  resetAbilities();
  postFlash = 0;
  postChroma = 0;
  postRedPulse = 0;
  breachFlashTimer = 0;
  dropBannerTimer = 0;
  nightBannerTimer = 0;
  nightCrossfadeTriggered = false;
  vaultRequestPending = false;
  vaultResolvedUrl = null;
  vaultResolvedForId = null;
  vaultPendingOverlay = null;
  hitstopTimer = 0;
  recoilPitch = 0;
  recoilRoll = 0;
  recoilFov = 0;
  input.yaw = BASE_YAW;
  input.pitch = BASE_PITCH;
  input.railX = 0;
  input.adsHeld = false;
  input.adsToggle = false;
  resetTouchMovement();
  feedEl.replaceChildren();
  worldPopsEl.replaceChildren();

  rifle.reset();
  entities.populateCrowd(level.crowdCount);
  const startOffset = playMode === "night" ? (level.nightStartSec || 0) : 0;
  const preloadNext = () => {
    if (playMode === "night" && activeNightIdx < NIGHT_SET.length - 1) {
      const nxt = NIGHT_SET[activeNightIdx + 1];
      if (!nxt.vault) audio.preloadTrack(nxt);
    }
  };
  audio.startTrack(level, startOffset, urlOverride, preloadNext);

  if (playMode === "night") {
    startVaultRun();
  }

  mode = "playing";
  setOverlayVisible("none");
  lockPointerSafe();
  if (playMode === "night") {
    showNightBanner(`${level.clockLabel} · ${level.title} — ${level.unlockNote}`, 4.5);
  }
  pushCallout(`${level.code} // ${level.title} (${level.bpmLabel || level.bpm} BPM)`, "bone");
}

function advanceNightTrack(viaCrossfadeComplete = false, vaultUrl = null) {
  if (activeNightIdx >= NIGHT_SET.length - 1) {
    renderNightStrip();
    finishTrack();
    return;
  }
  const nextNightIdx = activeNightIdx + 1;
  const nextLvl = NIGHT_SET[nextNightIdx];
  activeNightIdx = nextNightIdx;
  levelIndex = nextLvl.index;
  nightCrossfadeTriggered = false;
  vaultRequestPending = false;
  vaultResolvedUrl = null;
  vaultResolvedForId = null;
  vaultPendingOverlay = null;

  trackScore += 500;
  vibe = Math.min(100, vibe + 12);
  audio.playNextTrackCue();
  const preloadNext = () => {
    if (activeNightIdx < NIGHT_SET.length - 1) {
      const upcoming = NIGHT_SET[activeNightIdx + 1];
      if (!upcoming.vault) audio.preloadTrack(upcoming);
    }
  };
  if (!viaCrossfadeComplete) {
    audio.startTrack(nextLvl, nextLvl.nightStartSec || 0, vaultUrl, preloadNext);
  } else {
    preloadNext();
  }
  showNightBanner(`${nextLvl.clockLabel} · ${nextLvl.title} — ${nextLvl.unlockNote}`, 4.8);
  pushCallout(`MIXED IN // ${nextLvl.title} (+500)`, "amber");
}

async function resolveVaultTransition(nextLvl, showNow = false) {
  if (vaultRequestPending) return;
  if (vaultPendingOverlay && vaultPendingOverlay.trackId === nextLvl.id) {
    if (showNow) showVaultOverlay(vaultPendingOverlay);
    return;
  }
  vaultRequestPending = true;
  const res = await requestVaultUnlock({ trackId: nextLvl.id, vibe, score: trackScore });
  vaultRequestPending = false;
  renderNightStrip();

  if (res.ok && res.previewAvailable && res.url) {
    vaultResolvedUrl = res.url;
    vaultResolvedForId = nextLvl.id;
    vaultPendingOverlay = null;
    audio.preloadTrack(nextLvl, res.url);
    return;
  }

  let card;
  if (res.reason === "vibe_below_threshold") {
    card = {
      trackId: nextLvl.id,
      eyebrow: `${nextLvl.code} // ACCESS DENIED`,
      title: nextLvl.title,
      message: `${nextLvl.unlockRule} (ENDED AT ${Math.round(vibe)}% FLOOR.)`,
      buttonLabel: "REPLAY NIGHT",
      actionMode: "night",
    };
  } else if (res.ok && !res.previewAvailable) {
    card = {
      trackId: nextLvl.id,
      eyebrow: `${nextLvl.code} // ACCESS GRANTED`,
      title: nextLvl.title,
      message: nextLvl.id === "tank"
        ? "CLEAR CONFIRMED. TANK PREVIEW NOT YET UPLOADED TO R2 VAULT — RELEASES DEC 25."
        : "CLEAR CONFIRMED. CORRODED PREVIEW PENDING R2 VAULT UPLOAD.",
      buttonLabel: "REPLAY NIGHT",
      actionMode: "night",
    };
  } else if (res.reason === "offline_local" || res.reason === "vault_unconfigured") {
    card = {
      trackId: nextLvl.id,
      eyebrow: `${nextLvl.code} // NIGHT CLEARED`,
      title: nextLvl.title,
      message: nextLvl.id === "tank"
        ? "TRK 01–04 CLEARED. SIGNED R2 VAULT STREAM ACTIVATES ON CLOUDFLARE PAGES (RELEASES DEC 25)."
        : "NIGHT CLEARED. SIGNED R2 VAULT STREAM REQUIRED TO DECRYPT CORRODED.",
      buttonLabel: "REPLAY NIGHT",
      actionMode: "night",
    };
  } else {
    card = {
      trackId: nextLvl.id,
      eyebrow: `${nextLvl.code} // ENCRYPTED`,
      title: nextLvl.title,
      message: nextLvl.unlockRule || "VAULT LOCKED.",
      buttonLabel: "REPLAY NIGHT",
      actionMode: "night",
    };
  }
  vaultPendingOverlay = card;
  if (showNow) showVaultOverlay(card);
}

function triggerEqKill() {
  if (mode !== "playing" || !isAbilityUnlocked("eq_kill") || abilityState.eqCd > 0) return;
  const def = ABILITIES.eq_kill;
  abilityState.eqActive = def.duration;
  abilityState.eqCd = def.cooldown;
  audio.triggerEqKill(def.duration);
  pushCallout("EQ BASS KILL // LISTEN FOR YAPPERS", "amber");
}

function triggerFlood() {
  if (mode !== "playing" || !isAbilityUnlocked("flood") || abilityState.floodCd > 0) return;
  const def = ABILITIES.flood;
  abilityState.floodActive = def.duration;
  abilityState.floodCd = def.cooldown;
  audio.playFloodBurst();
  pushCallout("SHUTTER FLOOD // FOG PIERCED", "bone");
}

function triggerDispatch() {
  if (mode !== "playing" || !isAbilityUnlocked("dispatch") || abilityState.dispatchCd > 0) return;
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(0, 0), camera);
  const offenders = entities.getDancers().filter((d) => d.state === "offending" && d.isOffender);
  if (offenders.length === 0) {
    audio.playDryClick();
    pushCallout("NO TARGET TO DISPATCH", "bone");
    return;
  }

  // Pick offender closest to crosshair ray (fallback: highest urgency offender)
  const pt = new THREE.Vector3();
  const closest = new THREE.Vector3();
  let best = null;
  let bestDist = Infinity;
  for (const d of offenders) {
    pt.copy(d.avatar.rig.root.position);
    pt.y += 1.25;
    ray.ray.closestPointToPoint(pt, closest);
    const dd = closest.distanceTo(pt);
    if (dd < bestDist) {
      bestDist = dd;
      best = d;
    }
  }
  if (!best || bestDist > 4.2) {
    const prio = [
      "wannabe_dj",
      "deck_rusher",
      "the_plow",
      "creep",
      "mosh_bro",
      "wired",
      "plur_raver",
      "fan_clacker",
      "pic_taker",
      "attention_seeker",
      "drink_spiller",
      "doomscroller",
      "yapper",
    ];
    best = offenders.sort((a, b) => prio.indexOf(a.enemyType) - prio.indexOf(b.enemyType))[0];
  }

  const out = entities.dispatchBouncerTo(best);
  if (out && out.dispatched) {
    abilityState.dispatchCd = ABILITIES.dispatch.cooldown;
    abilityState.dispatchActive = ABILITIES.dispatch.duration;
    if (out.wasOffending) {
      const pts = 140;
      trackScore += pts;
      vibe = Math.min(100, vibe + 4.0);
      const pos = best.avatar.rig.root.position.clone();
      pos.y += 1.4;
      spawnWorldPop(pos, `+${pts}`, "DISPATCHED", "gold");
      pushCallout(`SECURITY -> ${ENEMY_TYPES[out.type]?.label || "TARGET"} +${pts}`, "good");
    }
  }
}

function pauseGame() {
  if (mode !== "playing") return;
  mode = "paused";
  audio.setPaused(true);
  input.adsHeld = false;
  input.holdBreath = false;
  resetTouchMovement();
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
  resetTouchMovement();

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
    ["CREEPS", hitStats.creep],
    ["USB WANNABES", hitStats.wannabe_dj],
    ["DECK RUSHERS", hitStats.deck_rusher],
    ["THE PLOW", hitStats.the_plow],
    ["WIRED", hitStats.wired],
    ["MOSH BROS", hitStats.mosh_bro],
    ["PLUR RAVERS", hitStats.plur_raver],
    ["FAN CLACKERS", hitStats.fan_clacker],
    ["DOOMSCROLLERS", hitStats.doomscroller],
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
  resetTouchMovement();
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
  const flashScale = lowStrobe ? 0.36 : 1.0;
  postFlash = Math.min(0.72, ((onBeat ? 0.34 : 0.22) + res.beam.intensity * 0.14) * flashScale);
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
    eqKill: abilityState.eqActive > 0,
    hitPos: primary.hitPos,
  });
  if (out.kind !== "enemy" && out.kind !== "enemy_armor") {
    postRedPulse = Math.max(postRedPulse, 0.72);
  }
  if (res.autoReload && rifle.startReload()) audio.playReload();
}

// Resize handling
function updateCameraFovTargets(aspect) {
  // Preserve usable horizontal sightline across the dancefloor on portrait phones.
  if (aspect < 1.15) {
    const t = Math.min(1, (1.15 - aspect) / 0.7);
    baseFov = THREE.MathUtils.lerp(64, 92, t);
    scopeFov = THREE.MathUtils.lerp(30, 48, t);
  } else {
    baseFov = 64;
    scopeFov = 30;
  }
}

function handleResize() {
  ps2.resize(window.innerWidth, window.innerHeight);
  currentAspect = window.innerWidth / Math.max(1, window.innerHeight);
  updateCameraFovTargets(currentAspect);
  camera.aspect = currentAspect;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", handleResize);
handleResize();

// Seed live background crowd for title screen attract mode
entities.populateCrowd(LEVELS[0].crowdCount);
audio.level = LEVELS[0];
audio.active = false;
setOverlayVisible("title");

// --- Global Audio Unlock & Foreground Resume ---
function unlockAudioFromGesture() {
  if (!audio.isRunningOrIdle()) {
    audio.unlock();
  }
}
window.addEventListener("pointerdown", unlockAudioFromGesture, { capture: true, passive: true });
window.addEventListener("touchend", unlockAudioFromGesture, { capture: true, passive: true });
window.addEventListener("click", unlockAudioFromGesture, { capture: true, passive: true });

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    resetTouchMovement();
    if (mode === "playing" && isTouchMode) {
      pauseGame();
    }
  } else {
    audio.tryResume();
  }
});
window.addEventListener("pageshow", () => audio.tryResume());
window.addEventListener("blur", () => resetTouchMovement());

// --- Pointer / Touch / Keyboard Controls ---
document.addEventListener("pointerlockchange", () => {
  const locked = document.pointerLockElement === canvas;
  const wasLocked = input.pointerLocked;
  input.pointerLocked = locked;
  if (wasLocked && !locked && mode === "playing") {
    pauseGame();
  }
});

let lookPointerId = null;
let lookStartTime = 0;
let lookLastX = 0;
let lookLastY = 0;
let lookMoved = 0;

function clampAim() {
  input.yaw = Math.max(BASE_YAW - YAW_LIMIT, Math.min(BASE_YAW + YAW_LIMIT, input.yaw));
  input.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, input.pitch));
}

canvas.addEventListener("touchstart", (e) => {
  enableTouchMode();
  input.lastTouchTime = performance.now();
  if (mode === "playing") e.preventDefault();
}, { passive: false });

canvas.addEventListener("touchmove", (e) => {
  if (mode === "playing") e.preventDefault();
}, { passive: false });

canvas.addEventListener("pointerdown", (e) => {
  if (e.pointerType !== "touch") return;
  enableTouchMode();
  input.lastTouchTime = performance.now();
  audio.unlock();
  if (mode !== "playing") return;
  e.preventDefault();
  if (lookPointerId === null) {
    lookPointerId = e.pointerId;
    lookStartTime = performance.now();
    lookLastX = e.clientX;
    lookLastY = e.clientY;
    lookMoved = 0;
  }
});

window.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "touch" || e.pointerId !== lookPointerId) return;
  input.lastTouchTime = performance.now();
  if (mode !== "playing") return;
  const dx = e.clientX - lookLastX;
  const dy = e.clientY - lookLastY;
  lookLastX = e.clientX;
  lookLastY = e.clientY;
  lookMoved += Math.hypot(dx, dy);

  const zoomScale = THREE.MathUtils.lerp(1.0, 0.36, input.zoomAlpha);
  const signY = input.invertY ? -1 : 1;
  const touchSens = input.sensitivity * 2.1 * zoomScale;
  input.yaw -= dx * touchSens;
  input.pitch -= dy * touchSens * signY;
  clampAim();
});

function handleTouchLookEnd(e) {
  if (e.pointerType !== "touch" || e.pointerId !== lookPointerId) return;
  input.lastTouchTime = performance.now();
  const elapsed = performance.now() - lookStartTime;
  const wasQuickTap = e.type === "pointerup" && elapsed < 200 && lookMoved < 10;
  lookPointerId = null;
  if (wasQuickTap && mode === "playing" && !audio.needsUnlock()) {
    fireWeapon();
  }
}
window.addEventListener("pointerup", handleTouchLookEnd);
window.addEventListener("pointercancel", handleTouchLookEnd);

canvas.addEventListener("mousedown", (e) => {
  if (performance.now() - input.lastTouchTime < 650) return;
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
  if (performance.now() - input.lastTouchTime < 650) return;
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

  clampAim();
});

function bindInstantControl(el, handler) {
  if (!el) return;
  el.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (e.pointerType === "touch") {
      enableTouchMode();
      input.lastTouchTime = performance.now();
    }
    e.preventDefault();
    e.stopPropagation();
    audio.unlock();
    handler();
  });
  el.addEventListener("click", (e) => {
    // Handle keyboard activation (Enter/Space) without double-firing pointerdown.
    if (e.detail === 0) {
      e.stopPropagation();
      audio.unlock();
      handler();
    }
  });
}

function bindHoldControl(el, setHeld) {
  if (!el) return;
  let heldPointerId = null;
  el.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (e.pointerType === "touch") {
      enableTouchMode();
      input.lastTouchTime = performance.now();
    }
    e.preventDefault();
    e.stopPropagation();
    audio.unlock();
    heldPointerId = e.pointerId;
    el.classList.add("pressed");
    setHeld(true);
  });
  const release = (e) => {
    if (e.pointerId !== heldPointerId) return;
    heldPointerId = null;
    el.classList.remove("pressed");
    setHeld(false);
  };
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
}

bindHoldControl(ui.btnShiftLeft, (down) => { input.touchMoveLeft = down; });
bindHoldControl(ui.btnShiftRight, (down) => { input.touchMoveRight = down; });
bindInstantControl(ui.btnTouchFire, () => {
  if (mode === "playing") fireWeapon();
});
bindInstantControl(ui.btnTouchScope, () => {
  if (mode === "playing") input.adsToggle = !input.adsToggle;
});
bindInstantControl(ui.btnTouchReload, () => {
  if (mode === "playing" && rifle.startReload()) audio.playReload();
});
bindInstantControl(ui.abEq, () => triggerEqKill());
bindInstantControl(ui.abDispatch, () => triggerDispatch());
bindInstantControl(ui.abFlood, () => triggerFlood());
bindInstantControl(ui.hudPauseBtn, () => {
  if (mode === "playing") pauseGame();
  else if (mode === "paused") resumeGame();
});
bindInstantControl(ui.hudMuteBtn, () => syncMuteUI(audio.toggleMute()));
bindInstantControl(ui.audioTag, () => audio.retryCurrentTrack());

window.addEventListener("keydown", (e) => {
  const code = e.code;
  input.keys.add(code);

  if (code === "ShiftLeft" || code === "ShiftRight") {
    input.holdBreath = true;
  }
  if (code === "KeyM") {
    syncMuteUI(audio.toggleMute());
  }

  if (mode === "playing") {
    if (code === "KeyP" || code === "Escape") {
      pauseGame();
    } else if (code === "KeyR") {
      if (rifle.startReload()) audio.playReload();
    } else if (code === "KeyF" || code === "Space") {
      e.preventDefault();
      input.adsToggle = !input.adsToggle;
    } else if (code === "KeyQ") {
      triggerEqKill();
    } else if (code === "KeyE") {
      triggerDispatch();
    } else if (code === "KeyC") {
      triggerFlood();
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
  startLevel(0, "night");
});
document.getElementById("btn-resume").addEventListener("click", resumeGame);
document.getElementById("btn-restart-pause").addEventListener("click", () => startLevel(playMode === "night" ? activeNightIdx : levelIndex, playMode));
document.getElementById("btn-retry-go").addEventListener("click", () => startLevel(playMode === "night" ? activeNightIdx : levelIndex, playMode));
document.getElementById("btn-retry-sum").addEventListener("click", () => {
  totalSetScore = Math.max(0, totalSetScore - trackScore);
  startLevel(playMode === "night" ? activeNightIdx : levelIndex, playMode);
});
document.getElementById("btn-next-track").addEventListener("click", () => {
  if (mode === "victory" || playMode === "night") {
    totalSetScore = 0;
    startLevel(0, "night");
  } else {
    const nextFree = LEVELS.find((l) => l.index > levelIndex && !l.vault);
    startLevel(nextFree ? nextFree.index : 0, "single");
  }
});
document.getElementById("btn-vault-action").addEventListener("click", () => {
  totalSetScore = 0;
  startLevel(0, "night");
});
document.getElementById("btn-vault-title").addEventListener("click", () => {
  audio.stopTrack();
  unlockPointerSafe();
  mode = "title";
  renderNightStrip();
  entities.populateCrowd(LEVELS[0].crowdCount);
  setOverlayVisible("title");
});
document.getElementById("btn-quit-title").addEventListener("click", () => {
  audio.stopTrack();
  unlockPointerSafe();
  mode = "title";
  renderNightStrip();
  entities.populateCrowd(LEVELS[0].crowdCount);
  setOverlayVisible("title");
});
ui.muteBtn.addEventListener("click", () => {
  syncMuteUI(audio.toggleMute());
});
if (ui.pauseMuteBtn) {
  ui.pauseMuteBtn.addEventListener("click", () => {
    syncMuteUI(audio.toggleMute());
  });
}
ui.sensSlider.addEventListener("input", () => {
  const v = Number(ui.sensSlider.value);
  input.sensitivity = 0.0008 + v * 0.00032;
  ui.sensValue.textContent = v.toFixed(1);
});
ui.invertY.addEventListener("change", () => {
  input.invertY = ui.invertY.checked;
});
if (ui.lowStrobe) {
  ui.lowStrobe.addEventListener("change", () => {
    lowStrobe = ui.lowStrobe.checked;
    try {
      localStorage.setItem("util_cd_low_strobe", lowStrobe ? "1" : "0");
    } catch (_) {}
  });
}

// Populate Night Set vault strip + Free Play catalog pills on title screen
renderNightStrip();
const levelPicker = document.getElementById("level-picker");
LEVELS.forEach((lvl) => {
  const btn = document.createElement("button");
  btn.type = "button";
  const isVaultLocked = Boolean(lvl.vault && !isTrackPastRelease(lvl));
  btn.className = "lvl-btn" + (lvl.vault ? " vault" : "");
  btn.textContent = lvl.vault
    ? `${lvl.title} [${isVaultLocked ? (lvl.releaseLabel || "VAULT") : "LIVE"}]`
    : lvl.title;
  btn.addEventListener("click", () => {
    if (lvl.vault) {
      // Check rolling release / vault endpoint directly instead of leaking static URL
      trackScore = 0;
      vibe = 100;
      showVaultOverlay({
        eyebrow: `${lvl.code} // ${isVaultLocked ? "VAULTED" : "RELEASED"}`,
        title: lvl.title,
        message: isVaultLocked
          ? `${lvl.unlockRule}`
          : "RELEASE DATE PASSED — PLAY NIGHT OR CHECK R2 VAULT ENDPOINT.",
        buttonLabel: "PLAY NIGHT (6-TRK MIX)",
        actionMode: "night",
      });
      return;
    }
    totalSetScore = 0;
    startLevel(lvl.index, "single");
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

function updateAbilityPill(pill, fill, stateEl, unlocked, activeLeft, cdLeft, maxCd) {
  if (!pill) return;
  pill.classList.toggle("locked", !unlocked);
  pill.classList.toggle("active", unlocked && activeLeft > 0);
  pill.classList.toggle("ready", unlocked && activeLeft <= 0 && cdLeft <= 0);
  if (!unlocked) {
    stateEl.textContent = "LOCKED";
    fill.style.width = "0%";
  } else if (activeLeft > 0) {
    stateEl.textContent = "ACTIVE";
    fill.style.width = "100%";
  } else if (cdLeft > 0) {
    stateEl.textContent = `${Math.ceil(cdLeft)}S`;
    fill.style.width = `${Math.round(((maxCd - cdLeft) / maxCd) * 100)}%`;
  } else {
    stateEl.textContent = "READY";
    fill.style.width = "100%";
  }
}

function updateHUD(level, audioState, entState) {
  const rState = rifle.getState();
  const isNight = playMode === "night";
  const sliceElapsed = isNight ? Math.max(0, audioState.elapsedSec - (level.nightStartSec || 0)) : audioState.elapsedSec;
  const targetDur = isNight ? (level.nightDurSec || 60) : (audioState.durationSec || level.durationSec);
  const pct = Math.max(0, Math.min(1, sliceElapsed / Math.max(1, targetDur)));

  if (ui.clock) ui.clock.textContent = isNight ? (level.clockLabel || "02:00") : "FREE";
  ui.trackCode.textContent = level.code;
  ui.trackTitle.textContent = level.title;
  ui.bpm.textContent = `${audioState.bpm || level.bpm} BPM`;
  if (ui.audioTag) {
    const tagText = audioState.crossfadeActive ? "MIXING..." : (audioState.audioMode || "READY");
    ui.audioTag.textContent = tagText;
    ui.audioTag.classList.toggle("needs-unlock", Boolean(audioState.needsUnlock) && !audioState.crossfadeActive);
    ui.audioTag.classList.toggle("is-error", audioState.audioMode === "AUDIO ERR");
  }
  ui.timeLeft.textContent = formatTime(targetDur - sliceElapsed);
  ui.progressBar.style.width = `${Math.round(pct * 100)}%`;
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

  updateAbilityPill(ui.abEq, ui.abEqFill, ui.abEqState, isAbilityUnlocked("eq_kill"), abilityState.eqActive, abilityState.eqCd, ABILITIES.eq_kill.cooldown);
  updateAbilityPill(ui.abDispatch, ui.abDispatchFill, ui.abDispatchState, isAbilityUnlocked("dispatch"), abilityState.dispatchActive, abilityState.dispatchCd, ABILITIES.dispatch.cooldown);
  updateAbilityPill(ui.abFlood, ui.abFloodFill, ui.abFloodState, isAbilityUnlocked("flood"), abilityState.floodActive, abilityState.floodCd, ABILITIES.flood.cooldown);

  ui.breachBanner.hidden = breachFlashTimer <= 0 && entState.rusherAlert < 0.35 && entState.usbHijack < 0.5;
  ui.dropBanner.hidden = !audioState.isDrop && dropBannerTimer <= 0;
  if (ui.nightBanner) ui.nightBanner.hidden = nightBannerTimer <= 0;

  // Beat-locked pulsing ring around crosshair & ADS scope (+ mobile fire button)
  const locked = isOnBeat(audioState);
  const pulseScale = 0.88 + audioState.kickEnv * 0.34;
  ui.beatRing.style.transform = `translate(-50%, -50%) scale(${pulseScale.toFixed(3)})`;
  ui.beatRing.classList.toggle("locked", locked);
  ui.scopeBeatRing.style.transform = `translate(-50%, -50%) scale(${(0.9 + audioState.kickEnv * 0.28).toFixed(3)})`;
  ui.scopeBeatRing.classList.toggle("locked", locked);
  if (ui.btnTouchFire) ui.btnTouchFire.classList.toggle("on-beat", locked);
  if (ui.btnTouchScope) ui.btnTouchScope.classList.toggle("active", Boolean(input.adsToggle || input.adsHeld));
  if (ui.btnTouchReload) ui.btnTouchReload.classList.toggle("reloading", rState.reloading);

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

  // Prone lateral scaffold slide with A/D (or arrows / mobile shift buttons)
  if (isPlaying) {
    let moveX = 0;
    if (input.keys.has("KeyA") || input.keys.has("ArrowLeft") || input.touchMoveLeft) moveX += 1; // Facing +Z, +X is left
    if (input.keys.has("KeyD") || input.keys.has("ArrowRight") || input.touchMoveRight) moveX -= 1;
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
  camera.fov = THREE.MathUtils.lerp(baseFov, scopeFov, input.zoomAlpha) - recoilFov;
  camera.updateProjectionMatrix();

  // Gentle breathing sway when zoomed (stabilized with Shift or auto-steadied on touch)
  const steadyAim = input.holdBreath || isTouchMode;
  const swayAmp = input.zoomAlpha * (steadyAim ? 0.0014 : 0.0075);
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

  const entState = entities.update(
    isPlaying ? simDt : mode === "title" ? dt : 0,
    audio.state,
    activeLevel,
    isPlaying,
    camera,
    { eqKill: abilityState.eqActive > 0, flood: abilityState.floodActive > 0, lowStrobe }
  );
  dj.update(audio.state, clockSec, Math.max(entState.rusherAlert, entState.usbHijack));
  club.update(audio.state, activeLevel, clockSec, entState.rusherAlert, camera, {
    eqKill: abilityState.eqActive > 0,
    flood: abilityState.floodActive > 0,
    lowStrobe,
    usbHijack: entState.usbHijack,
  });
  rifle.update(dt, input.zoomAlpha, steadyAim, clockSec, currentAspect);

  if (isPlaying) {
    abilityState.eqCd = Math.max(0, abilityState.eqCd - dt);
    abilityState.eqActive = Math.max(0, abilityState.eqActive - dt);
    abilityState.dispatchCd = Math.max(0, abilityState.dispatchCd - dt);
    abilityState.dispatchActive = Math.max(0, abilityState.dispatchActive - dt);
    abilityState.floodCd = Math.max(0, abilityState.floodCd - dt);
    abilityState.floodActive = Math.max(0, abilityState.floodActive - dt);

    if (entState.vibeDrain > 0) {
      vibe = Math.max(0, vibe - entState.vibeDrain);
    }
    if (breachFlashTimer > 0) breachFlashTimer = Math.max(0, breachFlashTimer - dt);
    if (dropBannerTimer > 0) dropBannerTimer = Math.max(0, dropBannerTimer - dt);
    if (nightBannerTimer > 0) nightBannerTimer = Math.max(0, nightBannerTimer - dt);
    if (hitmarkerTimer > 0) hitmarkerTimer = Math.max(0, hitmarkerTimer - dt);

    updateHUD(activeLevel, audio.state, entState);

    if (vibe <= 0) {
      failTrack();
    } else if (!audio.state.loading) {
      if (playMode === "night") {
        if (audio.crossfadeSwapped) {
          audio.crossfadeSwapped = false;
          advanceNightTrack(true);
        } else {
          const sliceElapsed = audio.state.elapsedSec - (activeLevel.nightStartSec || 0);
          const sliceDur = activeLevel.nightDurSec || 60;
          const nextLvl = activeNightIdx < NIGHT_SET.length - 1 ? NIGHT_SET[activeNightIdx + 1] : null;

          if (nextLvl?.vault && sliceElapsed >= sliceDur - 5.5 && sliceElapsed < sliceDur && vaultResolvedForId !== nextLvl.id && !vaultPendingOverlay && !vaultRequestPending) {
            resolveVaultTransition(nextLvl, false);
          } else if (nextLvl && !nightCrossfadeTriggered && sliceElapsed >= sliceDur - 4.0 && sliceElapsed < sliceDur) {
            const urlForNext = nextLvl.vault ? (vaultResolvedForId === nextLvl.id ? vaultResolvedUrl : null) : null;
            if (!nextLvl.vault || urlForNext) {
              if (audio.startCrossfade(nextLvl, nextLvl.nightStartSec || 0, 4.0, urlForNext)) {
                nightCrossfadeTriggered = true;
              }
            }
          } else if (sliceElapsed >= sliceDur && !audio.crossfadeActive && !vaultRequestPending) {
            if (!nextLvl) {
              advanceNightTrack(false);
            } else if (nextLvl.vault) {
              if (vaultResolvedForId === nextLvl.id && vaultResolvedUrl) {
                advanceNightTrack(false, vaultResolvedUrl);
              } else {
                resolveVaultTransition(nextLvl, true);
              }
            } else {
              advanceNightTrack(false);
            }
          }
        }
      } else if (audio.state.elapsedSec >= audio.state.durationSec) {
        finishTrack();
      }
    }
  }

  // Scope overlay visibility
  scopeOverlay.style.opacity = isPlaying ? String(Math.max(0, (input.zoomAlpha - 0.35) / 0.65)) : "0";
  crosshairEl.style.opacity = isPlaying ? String(Math.max(0, 1 - input.zoomAlpha * 1.4)) : "0";

  // Decay transient screen effects
  postFlash = Math.max(0, postFlash - dt * 2.9);
  postChroma = Math.max(0, postChroma - dt * 3.1);
  postRedPulse = Math.max(0, postRedPulse - dt * 1.6);

  const dropKick = audio.state.isDrop ? audio.state.kickEnv * (lowStrobe ? 0.1 : 0.22) : 0;
  const flashOut = Math.max(postFlash, entState.camFlashAlpha * (lowStrobe ? 0.45 : 1.0));
  ps2.render(scene, camera, {
    time: clockSec,
    flash: flashOut,
    chroma: postChroma + dropKick,
    redPulse: Math.max(postRedPulse, Math.max(entState.rusherAlert, entState.usbHijack) * 0.38 * (Math.sin(clockSec * 14) * 0.5 + 0.5)),
    zoom: input.zoomAlpha,
  });
}

requestAnimationFrame(tick);
