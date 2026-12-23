import * as THREE from "../vendor/three.module.min.js";
import {
  ABILITIES,
  CORRODED_ID,
  ENEMY_TYPES,
  FLOOR_SCORE_RESTOCK_COST,
  LEVELS,
  PERKS,
  POWERUP_TYPES,
  STROBE_BEAM,
  buildSetEntryLevel,
  buildTrackSections,
  computeGrade,
  formatMmSs,
  getLevelById,
  isTrackPastRelease,
} from "./levels.js";
import { VENUE_LIST, VENUES, getNextVenueId, getVenue, sampleCatwalk } from "./venues.js";
import {
  fetchLeaderboard,
  loadSavedCallsign,
  saveCallsign,
  submitLeaderboardScore,
} from "./leaderboard.js";
import {
  isAllVenuesCleared,
  isCustomUnlocked,
  isVenueUnlocked,
  loadProgress,
  markVenueCleared,
  setLastVenue,
} from "./progress.js";
import { CUSTOM_SLICE_SEC, analyzeCustomAudioFile } from "./custom-audio.js";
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
const customOverlay = document.getElementById("custom-overlay");
const leaderboardOverlay = document.getElementById("leaderboard-overlay");
const gameoverOverlay = document.getElementById("gameover-overlay");

const ui = {
  venue: document.getElementById("hud-venue"),
  clock: document.getElementById("hud-clock"),
  trackCode: document.getElementById("hud-track-code"),
  trackTitle: document.getElementById("hud-track-title"),
  bpm: document.getElementById("hud-bpm"),
  timeLeft: document.getElementById("hud-time"),
  audioTag: document.getElementById("hud-audio-tag"),
  progressBar: document.getElementById("hud-progress-fill"),
  score: document.getElementById("hud-score"),
  cash: document.getElementById("hud-cash"),
  combo: document.getElementById("hud-combo"),
  vibeVal: document.getElementById("hud-vibe-val"),
  vibeFill: document.getElementById("hud-vibe-fill"),
  fogVal: document.getElementById("hud-fog-val"),
  activeThreats: document.getElementById("hud-threats"),
  ammoPips: document.getElementById("hud-ammo-pips"),
  reloadLabel: document.getElementById("hud-reload"),
  breachBanner: document.getElementById("breach-banner"),
  dropBanner: document.getElementById("drop-banner"),
  breatherBanner: document.getElementById("breather-banner"),
  powerupStrip: document.getElementById("powerup-strip"),
  nightBanner: document.getElementById("night-banner"),
  perkFastVent: document.getElementById("perk-fast_vent"),
  perkGatekeepers: document.getElementById("perk-gatekeepers"),
  perkOverclock: document.getElementById("perk-overclock"),
  perkPackAStrobe: document.getElementById("perk-pack_a_strobe"),
  btnOpenLb: document.getElementById("btn-open-lb"),
  btnCloseLb: document.getElementById("btn-close-lb"),
  btnGoLb: document.getElementById("btn-go-lb"),
  lbModeBadge: document.getElementById("lb-mode-badge"),
  lbVenueTabs: document.getElementById("lb-venue-tabs"),
  lbRows: document.getElementById("lb-rows"),
  lbNameSum: document.getElementById("lb-name-sum"),
  btnLbPostSum: document.getElementById("btn-lb-post-sum"),
  lbStatusSum: document.getElementById("lb-status-sum"),
  lbNameGo: document.getElementById("lb-name-go"),
  btnLbPostGo: document.getElementById("btn-lb-post-go"),
  lbStatusGo: document.getElementById("lb-status-go"),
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
  abLure: document.getElementById("ab-lure"),
  abLureFill: document.getElementById("ab-lure-fill"),
  abLureState: document.getElementById("ab-lure-state"),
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
  hudBottom: document.querySelector(".hud-bottom"),
  hudAbilities: document.getElementById("hud-abilities"),
  hudVibe: document.getElementById("hud-vibe"),
  hudWeapon: document.getElementById("hud-weapon"),
  mobileBar: document.getElementById("hud-mobile-bar"),
  btnShiftLeft: document.getElementById("btn-shift-left"),
  btnShiftRight: document.getElementById("btn-shift-right"),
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
  // Tour & Custom Mixtape Builder fields
  btnStart: document.getElementById("btn-start"),
  btnOpenCustom: document.getElementById("btn-open-custom"),
  btnEditStageSet: document.getElementById("btn-edit-stage-set"),
  btnCorrodedEncore: document.getElementById("btn-corroded-encore"),
  venueStrip: document.getElementById("venue-strip"),
  setStripLabel: document.getElementById("set-strip-label"),
  customTitle: document.getElementById("custom-title"),
  customVenueTabs: document.getElementById("custom-venue-tabs"),
  customSlots: document.getElementById("custom-slots"),
  customError: document.getElementById("custom-error"),
  btnLen4: document.getElementById("btn-len-4"),
  btnLen5: document.getElementById("btn-len-5"),
  btnLoadDefaultSet: document.getElementById("btn-load-default-set"),
  btnPlayCustom: document.getElementById("btn-play-custom"),
  btnCloseCustom: document.getElementById("btn-close-custom"),
};

// Dynamic ammo pip DOM elements (scales per club: 6 -> 8 -> 10 -> 12)
let ammoPipEls = [];
function rebuildAmmoHud(count = 6) {
  if (!ui.ammoPips) return;
  ui.ammoPips.replaceChildren();
  ui.ammoPips.classList.toggle("compact", count >= 10);
  for (let i = 0; i < count; i++) {
    const pip = document.createElement("span");
    pip.className = "ammo-pip";
    ui.ammoPips.appendChild(pip);
  }
  ammoPipEls = Array.from(ui.ammoPips.children);
}
rebuildAmmoHud(6);

// Renderer + Scene + Camera
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const ps2 = createPS2Pipeline(renderer, 854);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0c1114);
scene.fog = new THREE.FogExp2(0x11181c, 0.036);

const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.1, 110);
camera.rotation.order = "YXZ";
scene.add(camera);

const textures = createClubTextures();
const initialProg = loadProgress();
let selectedVenueId = isVenueUnlocked(initialProg.lastVenueId, initialProg) ? initialProg.lastVenueId : "warehouse";
let activeVenue = getVenue(selectedVenueId);
const club = buildClub(scene, textures, activeVenue);
const dj = createDJAvatar(textures);
dj.rig.root.position.copy(CLUB_BOUNDS.djPos);
scene.add(dj.rig.root);

const rifle = createStrobeRifle(scene, camera, textures);
rifle.setMaxAmmo(activeVenue.maxAmmo || 6);
rebuildAmmoHud(activeVenue.maxAmmo || 6);
const audio = new ClubAudioEngine();

// Camera & Input state (dynamic bounds read from CLUB_BOUNDS per active venue)
const BASE_YAW = Math.PI; // Facing +Z toward dancefloor & far skull banner

const input = {
  yaw: BASE_YAW,
  pitch: CLUB_BOUNDS.basePitch,
  railX: 0,
  sensitivity: 0.0022,
  invertY: false,
  adsHeld: false,
  adsToggle: false,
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
  if (ui.scopeMetaR) ui.scopeMetaR.textContent = "2-FINGER TAP";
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

const mobileHudMQ = window.matchMedia
  ? window.matchMedia("(max-width: 760px), (max-height: 520px) and (orientation: landscape)")
  : null;

function syncMobileHudLayout() {
  if (!ui.mobileBar || !ui.hudVibe || !ui.abLure || !ui.hudBottom || !ui.hudAbilities) return;
  const useMobileTop = Boolean(mobileHudMQ ? mobileHudMQ.matches : window.innerWidth <= 760);
  if (useMobileTop) {
    ui.mobileBar.hidden = false;
    if (ui.hudVibe.parentElement !== ui.mobileBar) ui.mobileBar.appendChild(ui.hudVibe);
    if (ui.abLure.parentElement !== ui.mobileBar) ui.mobileBar.appendChild(ui.abLure);
  } else {
    ui.mobileBar.hidden = true;
    if (ui.hudVibe.parentElement !== ui.hudBottom) {
      const ref = ui.hudBottom.querySelector(".hud-center-controls");
      ui.hudBottom.insertBefore(ui.hudVibe, ref || null);
    }
    if (ui.abLure.parentElement !== ui.hudAbilities) ui.hudAbilities.appendChild(ui.abLure);
  }
}
syncMobileHudLayout();
if (mobileHudMQ) {
  if (typeof mobileHudMQ.addEventListener === "function") mobileHudMQ.addEventListener("change", syncMobileHudLayout);
  else if (typeof mobileHudMQ.addListener === "function") mobileHudMQ.addListener(syncMobileHudLayout);
}

const activeCanvasTouches = new Map();
let lookPointerId = null;
let gestureStartTime = 0;
let gestureMaxTouches = 0;
let gestureMaxMoved = 0;
let gestureCancelled = false;

function resetCanvasTouchGesture() {
  activeCanvasTouches.clear();
  lookPointerId = null;
  gestureStartTime = 0;
  gestureMaxTouches = 0;
  gestureMaxMoved = 0;
  gestureCancelled = false;
}

function resetTouchMovement() {
  input.touchMoveLeft = false;
  input.touchMoveRight = false;
  ui.btnShiftLeft?.classList.remove("pressed");
  ui.btnShiftRight?.classList.remove("pressed");
  resetCanvasTouchGesture();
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
let mode = "title"; // title | playing | paused | track_clear | game_over | victory | vault | custom
let playMode = "night"; // night (venue 4/5-trk set or custom mixtape) | single (Free Play) | encore (Corroded)
let isCustomRun = false;
let activeQueue = [];
let activeLevelObj = LEVELS[0];
let levelIndex = 0;
let totalSetScore = 0;
let trackScore = 0;
let spendableCash = 0;
let combo = 0;
let vibe = 100;
let friendlyHits = 0;
let shotsFired = 0;
let hitStats = {};
let ownedPerks = {
  fast_vent: false,
  gatekeepers: false,
  overclock: false,
  pack_a_strobe: false,
};
let powerupTimers = {
  blackout: 0,
  double_cash: 0,
};
let lastRunGrade = "C";
let lastRunPosted = false;
let lbFilterVenue = "all";
let postFlash = 0;
let postChroma = 0;
let postRedPulse = 0;
let postAirGust = 0;
let floorScoreLeft = 2;
let wasHostileVibe = false;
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
let vaultActionMode = "night"; // night | retry_vault | custom_locked | next_venue | corroded
let vaultNextVenueId = null;
let activeNightIdx = 0;
const _popProj = new THREE.Vector3();

function getActiveLevel() {
  return activeLevelObj || LEVELS[levelIndex] || LEVELS[0];
}

function buildQueueFromVenue(venue) {
  return venue.defaultSet.map((slot, idx) => {
    const base = getLevelById(slot.trackId);
    return buildSetEntryLevel(base, idx, venue.defaultSet.length, venue, {
      startSec: slot.startSec,
      durSec: slot.durSec,
      label: slot.label,
      clockLabel: slot.clockLabel,
    });
  });
}

function getCatwalkPose() {
  return sampleCatwalk(CLUB_BOUNDS, input.railX);
}

function applyVenue(venueId, repopulate = true) {
  activeVenue = getVenue(venueId);
  club.setVenue(activeVenue);
  dj.rig.root.position.copy(CLUB_BOUNDS.djPos);
  dj.reset();
  const maxCells = activeVenue.maxAmmo || 6;
  rifle.setMaxAmmo(maxCells);
  rebuildAmmoHud(maxCells);
  input.railX = 0;
  input.yaw = BASE_YAW;
  input.pitch = CLUB_BOUNDS.basePitch;
  if (ui.venue) ui.venue.textContent = activeVenue.label;
  if (repopulate) {
    const firstLvl = activeQueue[0] || LEVELS[0];
    const count = Math.max(58, firstLvl.crowdCount || LEVELS[0].crowdCount);
    entities.populateCrowd(count, firstLvl.bpm || 120);
  }
}

function isAbilityUnlocked(abKey) {
  if (playMode !== "night" || isCustomRun || activeVenue.id !== "warehouse") return true;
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

function resetPerksAndPowerups() {
  spendableCash = 0;
  ownedPerks = {
    fast_vent: false,
    gatekeepers: false,
    overclock: false,
    pack_a_strobe: false,
  };
  powerupTimers = {
    blackout: 0,
    double_cash: 0,
  };
  rifle.setFastVent(false);
  rifle.setPackAStrobe(false);
}

function earnPointsAndCash(rawPts) {
  const mult = (ownedPerks.pack_a_strobe ? 1.25 : 1.0) * (powerupTimers.double_cash > 0 ? 2.0 : 1.0);
  const gained = Math.round(rawPts * mult);
  trackScore += gained;
  spendableCash += gained;
  return gained;
}

function buyPerk(perkId) {
  if (mode !== "playing") return false;
  const def = PERKS[perkId];
  if (!def) return false;
  if (ownedPerks[perkId]) {
    audio.playDryClick();
    return false;
  }
  if (spendableCash < def.cost) {
    audio.playDryClick();
    pushCallout(`NEED $${def.cost} FOR ${def.label}`, "bone");
    return false;
  }
  spendableCash -= def.cost;
  ownedPerks[perkId] = true;
  audio.playPerkBuy();

  if (perkId === "fast_vent") {
    rifle.setFastVent(true);
    rifle.refillFull();
    pushCallout("FAST VENT BOUGHT // 2× RELOAD + FULL CLIP", "good");
  } else if (perkId === "gatekeepers") {
    pushCallout("GATEKEEPERS ACTIVE // UN-HIT REGULARS BACK YOU UP!", "good");
  } else if (perkId === "overclock") {
    pushCallout("OVERCLOCK BOUGHT // +1 ARMOR CRACK PER SHOT", "amber");
  } else if (perkId === "pack_a_strobe") {
    const newMax = (CLUB_BOUNDS.maxAmmo || 6) + 2;
    rifle.setMaxAmmo(newMax);
    rebuildAmmoHud(newMax);
    rifle.setPackAStrobe(true);
    pushCallout("PACK-A-STROBE // PIERCES BYSTANDERS · +2 CELLS · +25%", "amber");
  }
  return true;
}

function showNightBanner(text, dur = 4.2) {
  if (!ui.nightBanner) return;
  ui.nightBanner.textContent = text;
  nightBannerTimer = dur;
  ui.nightBanner.hidden = false;
}

function isOnBeat(audioState) {
  if (!audioState || audioState.loading || dj.isBlinded()) return false;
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
    laser_pen: 0,
    smoke_blower: 0,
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
      pushCallout("PLUR RAVER // 2-HIT GLASSES", "amber");
    } else if (type === "fan_clacker") {
      pushCallout("FAN CLACKER // OFF-BEAT SNAP", "warn");
    } else if (type === "doomscroller") {
      pushCallout("DOOMSCROLLER ON FLOOR", "bone");
    } else if (type === "laser_pen") {
      pushCallout("LASER GUY // DODGE OR SNIPE GREEN BEAM", "warn");
    } else if (type === "smoke_blower") {
      pushCallout("VAPE CLOUD // SNIPE OR [C] AIR CANNON", "amber");
    }
  },
  onEnemyArmorHit(type, _beam, info = {}) {
    const def = ENEMY_TYPES[type];
    if (info.onBeat) {
      rifle.refundAmmo(1);
      rifle.cutCooldown(0.08);
    }
    const chipPts = earnPointsAndCash(info.onBeat ? 80 : 60);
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
    if (tags.noPhotos) {
      bonus += 100;
      labelParts.push("NO PHOTOS");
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
    if (tags.beamCut) {
      bonus += 140;
      labelParts.push("BEAM CUT");
      rifle.refundAmmo(1);
    }
    if (tags.vapeCleared) {
      bonus += 120;
      labelParts.push("NO VAPING");
    }
    if (tags.floorScore) {
      bonus += 120;
      labelParts.push("FLOOR SCORE");
    }
    if (tags.ringBroken && tags.ringSize >= 2) {
      bonus += (tags.ringSize - 1) * 100;
      labelParts.push(`RING ×${tags.ringSize}`);
      vibe = Math.min(100, vibe + Math.min(6, (tags.ringSize - 1) * 2.0));
      audio.playRingBreak(tags.ringSize);
    }

    const basePts = Math.round(def.points * comboMult * beatMult * critMult * dropMult) + bonus;
    const pts = earnPointsAndCash(basePts);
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
    spawnWorldPop(ctx.worldPos, `-${pen}`, ctx.shookWitnesses > 0 ? "FRIENDLY · LOST TRUST" : "FRIENDLY", "bad");
    pushCallout(
      ownedPerks.gatekeepers && ctx.shookWitnesses > 0
        ? `FRIENDLY BLINDED -${pen} // NEARBY GATEKEEPERS LOST TRUST!`
        : `FRIENDLY BLINDED -${pen}`,
      "bad"
    );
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
  onLaserWarn() {
    audio.playLaserWarn();
    pushCallout("!! GREEN LASER LOCKING — STRAFE A/D !!", "warn");
  },
  onLaserDodged() {
    pushCallout("LASER DODGED!", "good");
  },
  onProjectileThrown() {
    audio.playBottleThrow();
  },
  onProjectileImpact(info = {}) {
    audio.playBottleSmash();
    vibe = Math.max(0, vibe - 5);
    postRedPulse = Math.max(postRedPulse, 0.9);
    recoilRoll += (Math.random() < 0.5 ? -1 : 1) * 0.028;
    if (!info.aimAtPlayer) {
      dj.triggerBlind(0.85);
    }
    spawnWorldPop(info.pos, "-5% VIBE", info.kind === "bottle" ? "BOTTLE HIT!" : "CAN HIT!", "bad");
    pushCallout(`!! ${info.kind === "bottle" ? "BOTTLE" : "CAN"} HIT STAGE (-5% VIBE) — SHOOT MID-AIR !!`, "bad");
  },
  onPowerupDropped(kind, pos) {
    const def = POWERUP_TYPES[kind];
    spawnWorldPop(pos, def?.label || "POWER-UP", "SHOOT TO COLLECT!", "gold");
    pushCallout(`WIRED DROPPED [${def?.label || "POWER-UP"}] — SHOOT IT!`, "amber");
  },
  onGatekept(type, pos) {
    const pts = earnPointsAndCash(100);
    vibe = Math.min(100, vibe + 4.0);
    hitStats[type] = (hitStats[type] || 0) + 1;
    audio.playHitConfirm(combo + 1, { onBeat: false });
    spawnWorldPop(pos, `GATEKEPT! +${pts}`, "CROWD BACKUP", "gold");
    pushCallout(`GATEKEEPERS SHAMED ${ENEMY_TYPES[type]?.label || "OFFENDER"} +${pts}`, "good");
  },
  onBreatherStart(label = "BREATHER") {
    pushCallout(`${label} // SPEND CASH [1-4]`, "bone");
  },
});

function setOverlayVisible(active) {
  titleOverlay.hidden = active !== "title";
  pauseOverlay.hidden = active !== "pause";
  summaryOverlay.hidden = active !== "summary";
  if (vaultOverlay) vaultOverlay.hidden = active !== "vault";
  if (customOverlay) customOverlay.hidden = active !== "custom";
  if (leaderboardOverlay) leaderboardOverlay.hidden = active !== "leaderboard";
  gameoverOverlay.hidden = active !== "gameover";
  hudEl.hidden = active !== "none";
  crosshairEl.hidden = active !== "none";
}

function showVaultOverlay({ eyebrow, title, message, buttonLabel = "PLAY NIGHT", actionMode = "night", nextVenueId = null }) {
  audio.stopTrack();
  unlockPointerSafe();
  resetTouchMovement();
  mode = "vault";
  vaultActionMode = actionMode;
  vaultNextVenueId = nextVenueId;
  if (ui.vaultEyebrow) ui.vaultEyebrow.textContent = eyebrow;
  if (ui.vaultTitle) ui.vaultTitle.textContent = title;
  if (ui.vaultMessage) ui.vaultMessage.textContent = message;
  if (ui.vaultScore) ui.vaultScore.textContent = String(trackScore);
  if (ui.vaultVibe) ui.vaultVibe.textContent = `${Math.round(vibe)}%`;
  if (ui.vaultAction) ui.vaultAction.textContent = buttonLabel;
  setOverlayVisible("vault");
}

function renderVenueTourUI() {
  const prog = loadProgress();
  if (!isVenueUnlocked(selectedVenueId, prog)) {
    selectedVenueId = "warehouse";
  }
  const venue = getVenue(selectedVenueId);

  if (ui.venueStrip) {
    ui.venueStrip.replaceChildren();
    VENUE_LIST.forEach((v, idx) => {
      const unlocked = isVenueUnlocked(v.id, prog);
      const cleared = Boolean(prog.clearedVenues[v.id]);
      const card = document.createElement("button");
      card.type = "button";
      card.className = "venue-card"
        + (v.id === selectedVenueId ? " active" : "")
        + (cleared ? " cleared" : "")
        + (!unlocked ? " locked" : "");
      card.disabled = !unlocked;
      const status = !unlocked ? "LOCKED" : cleared ? "CLEAR" : idx === VENUE_LIST.length - 1 ? "FINAL" : "OPEN";
      const cellMeta = `${v.maxAmmo || 6} CELL`;
      const trait = v.noPhotosBonus ? " · NO CAM" : v.catwalk ? " · LEDGES" : "";
      card.innerHTML = `<span class="venue-name">${v.label}</span>`
        + `<span class="venue-meta">${v.defaultSet.length} TRK · ${cellMeta}${trait}</span>`
        + `<span class="venue-status">${status}</span>`;
      card.addEventListener("click", () => {
        if (!unlocked) return;
        selectedVenueId = v.id;
        setLastVenue(v.id);
        activeQueue = buildQueueFromVenue(v);
        activeLevelObj = activeQueue[0];
        levelIndex = activeLevelObj.index;
        applyVenue(v.id, true);
        renderVenueTourUI();
      });
      ui.venueStrip.appendChild(card);
    });
  }

  if (ui.btnStart) {
    ui.btnStart.textContent = `PLAY ${venue.label} (${venue.defaultSet.length}-TRK)`;
  }
  if (ui.setStripLabel) {
    ui.setStripLabel.textContent = `${venue.label} DEFAULT SET — ${venue.defaultSet.length} TRACKS`;
  }
  const customOpen = isCustomUnlocked(prog);
  if (ui.btnOpenCustom) {
    ui.btnOpenCustom.textContent = customOpen ? "CUSTOM SET" : "CUSTOM [CLR N1]";
  }
  if (ui.btnEditStageSet) {
    ui.btnEditStageSet.textContent = customOpen ? `EDIT ${venue.label} SET / SECTIONS` : "EDIT SET [CLEAR N1]";
    ui.btnEditStageSet.disabled = !customOpen;
  }
  const allCleared = isAllVenuesCleared(prog);
  if (ui.btnCorrodedEncore) {
    const corroded = getLevelById(CORRODED_ID);
    const released = isTrackPastRelease(corroded);
    ui.btnCorrodedEncore.textContent = allCleared
      ? (released ? "CORRODED [PLAY ENCORE]" : "CORRODED [DECRYPT]")
      : "CORRODED [CLEAR ALL 4]";
    ui.btnCorrodedEncore.classList.toggle("unlocked", allCleared);
  }
  renderNightStrip();
}

function renderNightStrip() {
  const strip = document.getElementById("night-strip");
  if (!strip) return;
  const venue = getVenue(selectedVenueId);
  const localUnlocks = loadLocalUnlocks();
  strip.replaceChildren();
  venue.defaultSet.forEach((slot, i) => {
    const lvl = getLevelById(slot.trackId);
    const chip = document.createElement("span");
    const isReleased = isTrackPastRelease(lvl);
    const earned = Boolean(localUnlocks[lvl.id]);
    chip.className = "night-chip" + (lvl.vault && !isReleased ? (earned ? " unlocked" : " vault") : "");
    let tag = slot.label ? ` · ${slot.label.split(" · ")[0]}` : "";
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

function startSetRun(venueId, queue, customFlag = false, startSlotIdx = 0, urlOverride = null) {
  playMode = "night";
  isCustomRun = Boolean(customFlag);
  selectedVenueId = getVenue(venueId).id;
  if (!isCustomRun) setLastVenue(selectedVenueId);
  activeQueue = queue && queue.length ? queue : buildQueueFromVenue(getVenue(selectedVenueId));
  activeNightIdx = Math.max(0, Math.min(activeQueue.length - 1, startSlotIdx));
  activeLevelObj = activeQueue[activeNightIdx];
  levelIndex = activeLevelObj.index ?? 0;

  applyVenue(selectedVenueId, false);
  _beginRunState(activeLevelObj, activeLevelObj.nightStartSec || 0, urlOverride);
  if (!isCustomRun) {
    startVaultRun();
  }
  showNightBanner(`${activeVenue.label} · ${activeLevelObj.clockLabel} · ${activeLevelObj.title}`, 4.5);
  pushCallout(`${activeVenue.label} // ${activeLevelObj.code} ${activeLevelObj.title} (${activeLevelObj.bpmLabel || activeLevelObj.bpm} BPM)`, "bone");
}

function _beginRunState(level, startOffset, urlOverride = null) {
  trackScore = 0;
  combo = 0;
  vibe = 100;
  friendlyHits = 0;
  shotsFired = 0;
  resetHitStats();
  resetAbilities();
  resetPerksAndPowerups();
  lastRunPosted = false;
  postFlash = 0;
  postChroma = 0;
  postRedPulse = 0;
  postAirGust = 0;
  floorScoreLeft = 2;
  wasHostileVibe = false;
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
  input.pitch = CLUB_BOUNDS.basePitch;
  input.railX = 0;
  input.adsHeld = false;
  input.adsToggle = false;
  resetTouchMovement();
  feedEl.replaceChildren();
  worldPopsEl.replaceChildren();

  dj.reset();
  rifle.setMaxAmmo(CLUB_BOUNDS.maxAmmo || 6);
  rebuildAmmoHud(CLUB_BOUNDS.maxAmmo || 6);
  rifle.reset();
  entities.populateCrowd(level.crowdCount || 74, level.bpm || 120);
  const preloadNext = () => {
    if (playMode === "night" && activeNightIdx < activeQueue.length - 1) {
      const nxt = activeQueue[activeNightIdx + 1];
      if (!nxt.vault && !nxt.isCustom) audio.preloadTrack(nxt);
    }
  };
  audio.startTrack(level, startOffset, urlOverride, preloadNext);

  mode = "playing";
  setOverlayVisible("none");
  lockPointerSafe();
}

function startLevel(idx, nextPlayMode = playMode, urlOverride = null) {
  if (nextPlayMode === "night") {
    const venue = getVenue(selectedVenueId);
    const q = activeQueue.length ? activeQueue : buildQueueFromVenue(venue);
    startSetRun(venue.id, q, isCustomRun, idx, urlOverride);
    return;
  }
  playMode = nextPlayMode;
  isCustomRun = false;
  levelIndex = Math.max(0, Math.min(LEVELS.length - 1, idx));
  const raw = LEVELS[levelIndex];
  const venue = nextPlayMode === "encore" ? VENUES.friedkreuz : getVenue(selectedVenueId);
  activeLevelObj = {
    ...raw,
    accentHex: nextPlayMode === "encore" ? 0xff1e00 : venue.accentHex,
    venueAccent: nextPlayMode === "encore" ? false : venue.id !== "warehouse",
    crowdCount: Math.max(58, Math.min(96, (raw.crowdCount || 74) + (venue.crowdBonus || 0))),
    encoreRed: nextPlayMode === "encore",
  };
  applyVenue(venue.id, false);
  _beginRunState(activeLevelObj, 0, urlOverride);
  pushCallout(`${venue.label} // ${activeLevelObj.title} (${activeLevelObj.bpmLabel || activeLevelObj.bpm} BPM)`, "bone");
}

function advanceNightTrack(viaCrossfadeComplete = false, vaultUrl = null) {
  if (activeNightIdx >= activeQueue.length - 1) {
    finishTrack();
    return;
  }
  const nextNightIdx = activeNightIdx + 1;
  const nextLvl = activeQueue[nextNightIdx];
  activeNightIdx = nextNightIdx;
  activeLevelObj = nextLvl;
  levelIndex = nextLvl.index ?? 0;
  nightCrossfadeTriggered = false;
  vaultRequestPending = false;
  vaultResolvedUrl = null;
  vaultResolvedForId = null;
  vaultPendingOverlay = null;

  earnPointsAndCash(500);
  vibe = Math.min(100, vibe + 12);
  floorScoreLeft = 2;
  entities.triggerBreather(3.6);
  audio.playNextTrackCue();
  const preloadNext = () => {
    if (activeNightIdx < activeQueue.length - 1) {
      const upcoming = activeQueue[activeNightIdx + 1];
      if (!upcoming.vault && !upcoming.isCustom) audio.preloadTrack(upcoming);
    }
  };
  if (!viaCrossfadeComplete) {
    audio.startTrack(nextLvl, nextLvl.nightStartSec || 0, vaultUrl, preloadNext);
  } else {
    preloadNext();
  }
  showNightBanner(`${activeVenue.label} · ${nextLvl.clockLabel} · ${nextLvl.title}`, 4.8);
  pushCallout(`MIXED IN // ${nextLvl.title} (+500)`, "amber");
}

async function resolveVaultTransition(nextLvl, showNow = false) {
  if (vaultRequestPending) return;
  if (vaultPendingOverlay && vaultPendingOverlay.trackId === nextLvl.id) {
    if (showNow) {
      if (vaultPendingOverlay.unlockWarehouse) {
        markVenueCleared("warehouse", totalSetScore + trackScore);
        renderVenueTourUI();
      }
      showVaultOverlay(vaultPendingOverlay);
    }
    return;
  }
  vaultRequestPending = true;
  const allCleared = isAllVenuesCleared();
  const res = await requestVaultUnlock({ trackId: nextLvl.id, vibe, score: trackScore, allVenuesCleared: allCleared });
  vaultRequestPending = false;
  renderVenueTourUI();

  if (res.ok && res.previewAvailable && res.url) {
    vaultResolvedUrl = res.url;
    vaultResolvedForId = nextLvl.id;
    vaultPendingOverlay = null;
    audio.preloadTrack(nextLvl, res.url);
    return;
  }

  let card;
  const nextVenue = nextLvl.id === "tank" ? getNextVenueId("warehouse") : null;
  if (res.reason === "vibe_below_threshold") {
    card = {
      trackId: nextLvl.id,
      eyebrow: `${nextLvl.code} // ACCESS DENIED`,
      title: nextLvl.title,
      message: `${nextLvl.unlockRule} (ENDED AT ${Math.round(vibe)}% FLOOR.)`,
      buttonLabel: "REPLAY SET",
      actionMode: "night",
    };
  } else if (res.ok && !res.previewAvailable) {
    card = {
      trackId: nextLvl.id,
      eyebrow: nextLvl.id === "tank" ? "NIGHT 01 CLEARED" : `${nextLvl.code} // ACCESS GRANTED`,
      title: nextLvl.title,
      message: nextLvl.id === "tank"
        ? "WAREHOUSE CLEARED. BÜNKER & CUSTOM SET UNLOCKED. TANK RELEASES DEC 25."
        : "CLEAR CONFIRMED. CORRODED PREVIEW NOT YET AVAILABLE.",
      buttonLabel: nextVenue ? "ENTER BÜNKER" : "BACK TO TITLE",
      actionMode: nextVenue ? "next_venue" : "title",
      nextVenueId: nextVenue,
      unlockWarehouse: nextLvl.id === "tank",
    };
  } else if (res.reason === "offline_local" || res.reason === "vault_unconfigured") {
    card = {
      trackId: nextLvl.id,
      eyebrow: nextLvl.id === "tank" ? "NIGHT 01 CLEARED" : `${nextLvl.code} // VAULT`,
      title: nextLvl.title,
      message: nextLvl.id === "tank"
        ? "TRK 01–03 CLEARED. BÜNKER & CUSTOM SET UNLOCKED. TANK PREVIEW UNAVAILABLE IN THIS BUILD."
        : "CORRODED PREVIEW UNAVAILABLE IN THIS BUILD.",
      buttonLabel: nextVenue ? "ENTER BÜNKER" : "BACK TO TITLE",
      actionMode: nextVenue ? "next_venue" : "title",
      nextVenueId: nextVenue,
      unlockWarehouse: nextLvl.id === "tank",
    };
  } else {
    card = {
      trackId: nextLvl.id,
      eyebrow: `${nextLvl.code} // ENCRYPTED`,
      title: nextLvl.title,
      message: nextLvl.unlockRule || "VAULT LOCKED.",
      buttonLabel: "REPLAY SET",
      actionMode: "night",
    };
  }
  vaultPendingOverlay = card;
  if (showNow) {
    if (card.unlockWarehouse) {
      markVenueCleared("warehouse", totalSetScore + trackScore);
      renderVenueTourUI();
    }
    showVaultOverlay(card);
  }
}

async function launchCorrodedEncore() {
  const prog = loadProgress();
  const corroded = getLevelById(CORRODED_ID);
  if (!isAllVenuesCleared(prog)) {
    trackScore = 0;
    vibe = 100;
    showVaultOverlay({
      eyebrow: "VAULT ENCORE // LOCKED",
      title: "CORRODED",
      message: corroded.unlockRule,
      buttonLabel: `PLAY ${activeVenue.label}`,
      actionMode: "night",
    });
    return;
  }
  const res = await requestVaultUnlock({
    trackId: CORRODED_ID,
    vibe: 100,
    score: Math.max(4000, Number(prog.bestVenueScores.friedkreuz || 4000)),
    allVenuesCleared: true,
  });
  if (res.ok && res.previewAvailable && res.url) {
    totalSetScore = 0;
    startLevel(corroded.index, "encore", res.url);
    return;
  }
  showVaultOverlay({
    eyebrow: "ALL 4 CLUBS CLEARED // ENCORE",
    title: "CORRODED",
    message: res.reason === "offline_local" || res.reason === "vault_unconfigured"
      ? "ALL 4 CLUBS CLEARED. CORRODED RELEASES JAN 29."
      : res.ok && !res.previewAvailable
        ? "ACCESS GRANTED. CORRODED PREVIEW NOT YET AVAILABLE."
        : corroded.unlockRule,
    buttonLabel: "BACK TO TITLE",
    actionMode: "title",
  });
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
  postAirGust = 1.0;
  recoilFov -= 2.2;
  const smokeCleared = entities.clearSmokeClouds();
  const bottlesDeflected = entities.deflectAllProjectiles();
  if (bottlesDeflected > 0) {
    vibe = Math.min(100, vibe + bottlesDeflected * 4);
  }
  audio.playAirCannon();
  const extra = bottlesDeflected > 0
    ? ` · ${bottlesDeflected} BOTTLE${bottlesDeflected > 1 ? "S" : ""} BLOWN BACK!`
    : smokeCleared > 0
      ? " · SMOKE DISPERSED"
      : "";
  pushCallout(`AIR CANNON // FOG CLEARED${extra}`, "bone");
}

function triggerFloorScore() {
  if (mode !== "playing") return;
  if (floorScoreLeft <= 0) {
    if (spendableCash >= FLOOR_SCORE_RESTOCK_COST) {
      spendableCash -= FLOOR_SCORE_RESTOCK_COST;
      floorScoreLeft = 1;
      audio.playPerkBuy();
      pushCallout(`BOUGHT +1 FLOOR SCORE (-$${FLOOR_SCORE_RESTOCK_COST}) · PRESS [G] TO TOSS`, "amber");
      return;
    }
    audio.playDryClick();
    pushCallout(`NO FLOOR SCORE ($${FLOOR_SCORE_RESTOCK_COST} TO RESTOCK)`, "bone");
    return;
  }
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(0, 0), camera);
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const target = new THREE.Vector3();
  if (!ray.ray.intersectPlane(floorPlane, target)) {
    target.set(0, 0, (CLUB_BOUNDS.floorMinZ + CLUB_BOUNDS.floorMaxZ) * 0.45);
  }
  floorScoreLeft -= 1;
  entities.throwFloorScore(camera.position, target);
  audio.playFloorScoreToss();
  pushCallout(`FLOOR SCORE TOSSED (${floorScoreLeft} LEFT)`, "amber");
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
      "laser_pen",
      "the_plow",
      "creep",
      "mosh_bro",
      "wired",
      "plur_raver",
      "smoke_blower",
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
      const pts = earnPointsAndCash(140);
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
  const level = getActiveLevel();
  audio.playTrackClear();
  audio.stopTrack();
  unlockPointerSafe();
  resetTouchMovement();

  const clearBonus = Math.round(vibe * 12);
  trackScore += clearBonus;
  totalSetScore += trackScore;
  const grade = computeGrade(trackScore, friendlyHits, vibe);
  lastRunGrade = grade;
  lastRunPosted = false;
  if (ui.lbNameSum) ui.lbNameSum.value = loadSavedCallsign();
  if (ui.btnLbPostSum) {
    ui.btnLbPostSum.disabled = false;
    ui.btnLbPostSum.textContent = "POST SCORE";
  }
  if (ui.lbStatusSum) {
    ui.lbStatusSum.hidden = true;
    ui.lbStatusSum.textContent = "";
  }

  let headline = `${activeVenue.label} // ${level.code} COMPLETE`;
  let subTitle = level.title;
  let nextActionLabel = "REPLAY SET";
  if (playMode === "night" && !isCustomRun) {
    markVenueCleared(activeVenue.id, totalSetScore);
    const nextV = getNextVenueId(activeVenue.id);
    if (activeVenue.id === "warehouse") {
      headline = "WAREHOUSE CLEARED // BÜNKER + CUSTOM UNLOCKED";
      subTitle = "NIGHT 01 COMPLETE";
      nextActionLabel = "NEXT CLUB // BÜNKER";
    } else if (nextV) {
      const nv = getVenue(nextV);
      headline = `${activeVenue.label} CLEARED // ${nv.label} UNLOCKED`;
      subTitle = `${activeVenue.label} COMPLETE`;
      nextActionLabel = `NEXT CLUB // ${nv.label}`;
    } else {
      headline = "ALL 4 CLUBS CLEARED // CORRODED UNLOCKED";
      subTitle = "FRIEDKREUZ COMPLETE";
      nextActionLabel = "CORRODED [VAULT ENCORE]";
    }
    mode = "victory";
  } else if (playMode === "night" && isCustomRun) {
    headline = `${activeVenue.label} // CUSTOM SET COMPLETE`;
    subTitle = `${activeQueue.length}-TRK MIXTAPE`;
    nextActionLabel = "BACK TO BUILDER";
    mode = "victory";
  } else if (playMode === "encore") {
    headline = "VAULT ENCORE COMPLETE";
    subTitle = "CORRODED";
    nextActionLabel = "BACK TO TITLE";
    mode = "victory";
  } else if (levelIndex >= LEVELS.length - 1) {
    mode = "victory";
    nextActionLabel = "BACK TO TITLE";
  } else {
    mode = "track_clear";
    const nextLvl = LEVELS.find((l) => l.index > levelIndex && !l.vault);
    if (nextLvl) {
      audio.preloadTrack(nextLvl);
      nextActionLabel = `NEXT // ${nextLvl.title}`;
    } else {
      nextActionLabel = "BACK TO TITLE";
    }
  }

  renderVenueTourUI();

  ui.sumCode.textContent = headline;
  ui.sumTitle.textContent = subTitle;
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
    ["LASER GUYS", hitStats.laser_pen],
    ["VAPE CLOUDS", hitStats.smoke_blower],
    ["CLEAR BONUS", `+${clearBonus}`],
  ].forEach(([label, val]) => {
    const row = document.createElement("div");
    row.className = "stat-row";
    row.innerHTML = `<span>${label}</span><span>${val}</span>`;
    ui.sumStats.appendChild(row);
  });

  ui.nextBtn.textContent = nextActionLabel;
  setOverlayVisible("summary");
}

function failTrack() {
  const level = getActiveLevel();
  audio.playDeckAlert();
  audio.stopTrack();
  unlockPointerSafe();
  resetTouchMovement();
  mode = "game_over";
  lastRunGrade = computeGrade(trackScore, friendlyHits, 0);
  lastRunPosted = false;
  if (ui.lbNameGo) ui.lbNameGo.value = loadSavedCallsign();
  if (ui.btnLbPostGo) {
    ui.btnLbPostGo.disabled = trackScore <= 0;
    ui.btnLbPostGo.textContent = "POST SCORE";
  }
  if (ui.lbStatusGo) {
    ui.lbStatusGo.hidden = true;
    ui.lbStatusGo.textContent = "";
  }
  ui.goTrack.textContent = `${activeVenue.label} // ${level.title}`;
  ui.goScore.textContent = String(trackScore);
  ui.goReason.textContent =
    breachFlashTimer > 0 ? "DECKS COMPROMISED. SET ABORTED." : "FLOOR LOST. CROWD WALKED.";
  setOverlayVisible("gameover");
}

function fireWeapon() {
  if (mode !== "playing") return;
  const level = getActiveLevel();
  const onBeat = isOnBeat(audio.state);
  const res = rifle.tryFire(camera, entities.getDancers(), level.fogDensity, onBeat, {
    dj,
    pillars: CLUB_BOUNDS.pillars,
    projectiles: entities.getActiveProjectiles(),
    powerups: entities.getActivePowerups(),
  });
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

  if (res.hitPowerup) {
    const pu = entities.collectPowerup(res.hitPowerup);
    if (pu) {
      audio.playPowerupPickup();
      hitmarkerTimer = 0.24;
      hitmarkerIsFriendly = false;
      hitmarkerIsCrit = true;
      hitstopTimer = 0.036;
      if (pu.kind === "max_cells") {
        rifle.refillFull();
        floorScoreLeft = Math.min(2, floorScoreLeft + 1);
        abilityState.floodCd = 0;
      } else if (pu.kind === "blackout") {
        powerupTimers.blackout = POWERUP_TYPES.blackout.duration;
      } else if (pu.kind === "double_cash") {
        powerupTimers.double_cash = POWERUP_TYPES.double_cash.duration;
      } else if (pu.kind === "sweep") {
        const swept = entities.sweepAllOffenders();
        earnPointsAndCash(300 + swept * 40);
        vibe = Math.min(100, vibe + 10);
        audio.playBouncerWhistle();
      }
      spawnWorldPop(pu.pos, pu.def.label, pu.def.sub, "gold");
      pushCallout(`POWER-UP // ${pu.def.label} — ${pu.def.sub}`, "amber");
    }
    return;
  }

  if (res.hitProjectile) {
    const ic = entities.interceptProjectile(res.hitProjectile, onBeat);
    if (ic) {
      combo += 1;
      const pts = earnPointsAndCash(220 + (onBeat ? 100 : 0));
      vibe = Math.min(100, vibe + 8);
      rifle.refundAmmo(2);
      rifle.cutCooldown(0.08);
      hitmarkerTimer = 0.22;
      hitmarkerIsFriendly = false;
      hitmarkerIsCrit = true;
      hitstopTimer = 0.038;
      audio.playBottleIntercept();
      spawnWorldPop(ic.pos, `INTERCEPTED +${pts}`, "+8% VIBE · +2 CELL", "gold");
      pushCallout(`${ic.kind === "bottle" ? "BOTTLE" : "CAN"} INTERCEPTED! +8% VIBE`, "good");
      if (ic.rallyTriggered) {
        earnPointsAndCash(400);
        vibe = Math.min(100, vibe + 15);
        audio.playCrowdRally();
        spawnWorldPop(ic.pos, "CROWD RALLY!", "+15% VIBE · SET SAVED", "orange");
        pushCallout("!! CROWD RALLY — +15% FLOOR INTEGRITY !!", "amber");
      }
    }
    if (res.autoReload && rifle.startReload()) audio.playReload();
    return;
  }

  if (res.hitDj) {
    combo = 0;
    friendlyHits += 1;
    const djPen = 250;
    trackScore = Math.max(0, trackScore - djPen);
    vibe = Math.max(0, vibe - 14);
    dj.triggerBlind(2.5);
    audio.triggerDjBlind(2.5);
    postRedPulse = 1.0;
    recoilRoll += (Math.random() < 0.5 ? -1 : 1) * 0.036;
    hitmarkerTimer = 0.28;
    hitmarkerIsFriendly = true;
    hitmarkerIsCrit = false;
    spawnWorldPop(res.djHitPos, `BLINDED DJ -${djPen}`, "-14% VIBE · NO BEAT SYNC", "bad");
    pushCallout("!! DJ BLINDED (-14% VIBE) !!", "bad");
    if (res.autoReload && rifle.startReload()) audio.playReload();
    return;
  }

  if (res.blockedByPillar) {
    audio.playDryClick();
    spawnWorldPop(res.hitPoint, "BLOCKED", "SHIFT A/D", "bone");
    if (res.autoReload && rifle.startReload()) audio.playReload();
    return;
  }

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
    noPhotosBonus: Boolean(activeVenue.noPhotosBonus),
    instaKill: powerupTimers.blackout > 0,
    overclock: Boolean(ownedPerks.overclock),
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
  syncMobileHudLayout();
}
window.addEventListener("resize", handleResize);
handleResize();

// Seed live background crowd for title screen attract mode
activeQueue = buildQueueFromVenue(activeVenue);
activeLevelObj = activeQueue[0];
entities.populateCrowd(activeLevelObj.crowdCount || LEVELS[0].crowdCount, activeLevelObj.bpm || 120);
audio.level = activeLevelObj;
audio.active = false;
if (ui.venue) ui.venue.textContent = activeVenue.label;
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

function clampAim() {
  const cw = getCatwalkPose();
  input.yaw = Math.max(cw.baseYaw - CLUB_BOUNDS.yawLimit, Math.min(cw.baseYaw + CLUB_BOUNDS.yawLimit, input.yaw));
  input.pitch = Math.max(CLUB_BOUNDS.pitchMin, Math.min(CLUB_BOUNDS.pitchMax, input.pitch));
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
  const now = performance.now();
  input.lastTouchTime = now;
  audio.unlock();
  if (mode !== "playing") return;
  e.preventDefault();
  activeCanvasTouches.set(e.pointerId, {
    lastX: e.clientX,
    lastY: e.clientY,
    moved: 0,
  });
  if (activeCanvasTouches.size === 1) {
    lookPointerId = e.pointerId;
    gestureStartTime = now;
    gestureMaxTouches = 1;
    gestureMaxMoved = 0;
    gestureCancelled = false;
  } else {
    gestureMaxTouches = Math.max(gestureMaxTouches, activeCanvasTouches.size);
    // Pause single-finger camera look while 2+ fingers are down so a two-finger tap never jerks aim.
    lookPointerId = null;
  }
});

window.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "touch") return;
  const t = activeCanvasTouches.get(e.pointerId);
  if (!t) return;
  input.lastTouchTime = performance.now();
  if (mode !== "playing") return;
  const dx = e.clientX - t.lastX;
  const dy = e.clientY - t.lastY;
  t.lastX = e.clientX;
  t.lastY = e.clientY;
  t.moved += Math.hypot(dx, dy);
  if (t.moved > gestureMaxMoved) gestureMaxMoved = t.moved;
  if (e.pointerId !== lookPointerId || activeCanvasTouches.size !== 1) return;

  const zoomScale = THREE.MathUtils.lerp(1.0, 0.36, input.zoomAlpha);
  const signY = input.invertY ? -1 : 1;
  const touchSens = input.sensitivity * 2.1 * zoomScale;
  input.yaw -= dx * touchSens;
  input.pitch -= dy * touchSens * signY;
  clampAim();
});

function handleTouchLookEnd(e) {
  if (e.pointerType !== "touch" || !activeCanvasTouches.has(e.pointerId)) return;
  const now = performance.now();
  input.lastTouchTime = now;
  if (e.type === "pointercancel") gestureCancelled = true;
  activeCanvasTouches.delete(e.pointerId);
  if (e.pointerId === lookPointerId) lookPointerId = null;

  if (activeCanvasTouches.size === 0) {
    const elapsed = now - gestureStartTime;
    const maxTouches = gestureMaxTouches;
    const maxMoved = gestureMaxMoved;
    const cancelled = gestureCancelled;
    resetCanvasTouchGesture();

    if (!cancelled && mode === "playing") {
      if (maxTouches === 2 && elapsed < 360 && maxMoved < 18) {
        input.adsToggle = !input.adsToggle;
      } else if (maxTouches === 1 && elapsed < 220 && maxMoved < 12 && !audio.needsUnlock()) {
        fireWeapon();
      }
    }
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
    const cw = getCatwalkPose();
    const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    input.yaw = cw.baseYaw - nx * 0.82;
    input.pitch = CLUB_BOUNDS.basePitch - ny * 0.34 * signY;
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
bindInstantControl(ui.hudWeapon, () => {
  if (mode === "playing" && rifle.startReload()) audio.playReload();
});
bindInstantControl(ui.abEq, () => triggerEqKill());
bindInstantControl(ui.abDispatch, () => triggerDispatch());
bindInstantControl(ui.abFlood, () => triggerFlood());
bindInstantControl(ui.abLure, () => triggerFloorScore());
bindInstantControl(ui.perkFastVent, () => buyPerk("fast_vent"));
bindInstantControl(ui.perkGatekeepers, () => buyPerk("gatekeepers"));
bindInstantControl(ui.perkOverclock, () => buyPerk("overclock"));
bindInstantControl(ui.perkPackAStrobe, () => buyPerk("pack_a_strobe"));
bindInstantControl(ui.hudPauseBtn, () => {
  if (mode === "playing") pauseGame();
  else if (mode === "paused") resumeGame();
});
bindInstantControl(ui.hudMuteBtn, () => syncMuteUI(audio.toggleMute()));
bindInstantControl(ui.audioTag, () => audio.retryCurrentTrack());

window.addEventListener("keydown", (e) => {
  if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
  const code = e.code;
  input.keys.add(code);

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
    } else if (code === "KeyG") {
      triggerFloorScore();
    } else if (code === "Digit1") {
      buyPerk("fast_vent");
    } else if (code === "Digit2") {
      buyPerk("gatekeepers");
    } else if (code === "Digit3") {
      buyPerk("overclock");
    } else if (code === "Digit4") {
      buyPerk("pack_a_strobe");
    }
  } else if (mode === "paused" && (code === "KeyP" || code === "Escape")) {
    resumeGame();
  }
});

window.addEventListener("keyup", (e) => {
  input.keys.delete(e.code);
});

// --- Custom / Stage Set Builder State ---
const customDraft = {
  venueId: selectedVenueId,
  length: 4,
  slots: [],
};
const uploadedTracks = new Map(); // id -> custom meta from analyzeCustomAudioFile
const tapHistory = new Map(); // slotIdx -> timestamp[]

function isTrackSelectable(lvl) {
  if (!lvl.vault) return true;
  if (isTrackPastRelease(lvl)) return true;
  const local = loadLocalUnlocks();
  return Boolean(local[lvl.id]);
}

function defaultSlotFromPreset(preset) {
  return {
    sourceType: "util",
    trackId: preset.trackId,
    startSec: preset.startSec,
    durSec: preset.durSec || 60,
    label: preset.label || "MAIN",
  };
}

function loadDraftFromVenue(venueId) {
  const v = getVenue(venueId);
  customDraft.venueId = v.id;
  customDraft.length = v.defaultSet.length;
  customDraft.slots = v.defaultSet.map(defaultSlotFromPreset);
}

function setDraftLength(len) {
  customDraft.length = len;
  while (customDraft.slots.length < len) {
    const fallbackIds = ["cult", "icbm", "wirehead", "ambush", "razorwire"];
    const pickId = fallbackIds[customDraft.slots.length % fallbackIds.length];
    const lvl = getLevelById(pickId);
    const secs = buildTrackSections(lvl, audio.getBeatmap(lvl.id));
    customDraft.slots.push({
      sourceType: "util",
      trackId: lvl.id,
      startSec: secs[0]?.startSec ?? lvl.nightStartSec ?? 0,
      durSec: secs[0]?.durSec ?? 60,
      label: secs[0]?.label ?? "MAIN",
    });
  }
  if (customDraft.slots.length > len) {
    customDraft.slots = customDraft.slots.slice(0, len);
  }
  renderCustomBuilder();
}

function setCustomError(msg) {
  if (!ui.customError) return;
  if (!msg) {
    ui.customError.hidden = true;
    ui.customError.textContent = "";
  } else {
    ui.customError.hidden = false;
    ui.customError.textContent = msg;
  }
}

function renderCustomBuilder() {
  const prog = loadProgress();
  if (ui.customVenueTabs) {
    ui.customVenueTabs.replaceChildren();
    VENUE_LIST.forEach((v) => {
      const unlocked = isVenueUnlocked(v.id, prog);
      const b = document.createElement("button");
      b.type = "button";
      b.className = "tab-btn" + (customDraft.venueId === v.id ? " active" : "");
      b.disabled = !unlocked;
      b.textContent = unlocked ? v.label : `${v.label} [LOCK]`;
      b.addEventListener("click", () => {
        if (!unlocked) return;
        customDraft.venueId = v.id;
        renderCustomBuilder();
      });
      ui.customVenueTabs.appendChild(b);
    });
  }
  if (ui.btnLen4) ui.btnLen4.classList.toggle("active", customDraft.length === 4);
  if (ui.btnLen5) ui.btnLen5.classList.toggle("active", customDraft.length === 5);

  if (!ui.customSlots) return;
  ui.customSlots.replaceChildren();

  const utilOptions = LEVELS.filter(isTrackSelectable);
  const customList = Array.from(uploadedTracks.values());

  customDraft.slots.forEach((slot, idx) => {
    const row = document.createElement("div");
    row.className = "slot-row";

    const top = document.createElement("div");
    top.className = "slot-top";

    const idxEl = document.createElement("span");
    idxEl.className = "slot-idx";
    idxEl.textContent = `0${idx + 1}`;
    top.appendChild(idxEl);

    const trackSel = document.createElement("select");
    trackSel.className = "slot-select";
    utilOptions.forEach((lvl) => {
      const opt = document.createElement("option");
      opt.value = `util:${lvl.id}`;
      opt.textContent = `${lvl.title} (${lvl.bpmLabel || lvl.bpm} BPM)`;
      if (slot.sourceType === "util" && slot.trackId === lvl.id) opt.selected = true;
      trackSel.appendChild(opt);
    });
    customList.forEach((ct) => {
      const opt = document.createElement("option");
      opt.value = `custom:${ct.id}`;
      opt.textContent = `[FILE] ${ct.title} (${ct.bpm} BPM)`;
      if (slot.sourceType === "custom" && slot.trackId === ct.id) opt.selected = true;
      trackSel.appendChild(opt);
    });
    trackSel.addEventListener("change", () => {
      const [kind, id] = trackSel.value.split(":");
      if (kind === "custom") {
        const ct = uploadedTracks.get(id);
        if (ct) {
          customDraft.slots[idx] = {
            sourceType: "custom",
            trackId: ct.id,
            startSec: ct.startSec,
            durSec: ct.durSec,
            bpm: ct.bpm,
            label: `CUT · ${formatMmSs(ct.startSec)}`,
          };
        }
      } else {
        const lvl = getLevelById(id);
        const secs = buildTrackSections(lvl, audio.getBeatmap(lvl.id));
        customDraft.slots[idx] = {
          sourceType: "util",
          trackId: lvl.id,
          startSec: secs[0]?.startSec ?? lvl.nightStartSec ?? 0,
          durSec: secs[0]?.durSec ?? 60,
          label: secs[0]?.label ?? "MAIN",
        };
      }
      renderCustomBuilder();
    });
    top.appendChild(trackSel);

    // Section dropdown for ÜTIL tracks
    if (slot.sourceType === "util") {
      const lvl = getLevelById(slot.trackId);
      const secs = buildTrackSections(lvl, audio.getBeatmap(lvl.id));
      const secSel = document.createElement("select");
      secSel.className = "slot-select";
      secSel.style.flex = "0 1 148px";
      let matched = false;
      secs.forEach((s) => {
        const opt = document.createElement("option");
        opt.value = String(s.startSec);
        opt.textContent = s.label;
        if (Math.abs(s.startSec - slot.startSec) < 2) {
          opt.selected = true;
          matched = true;
        }
        secSel.appendChild(opt);
      });
      if (!matched) {
        const opt = document.createElement("option");
        opt.value = String(slot.startSec);
        opt.textContent = slot.label || `CUT · ${formatMmSs(slot.startSec)}`;
        opt.selected = true;
        secSel.prepend(opt);
      }
      secSel.addEventListener("change", () => {
        const val = Number(secSel.value);
        const found = secs.find((s) => Math.abs(s.startSec - val) < 0.5);
        slot.startSec = val;
        slot.durSec = found?.durSec || 60;
        slot.label = found?.label || `CUT · ${formatMmSs(val)}`;
      });
      top.appendChild(secSel);
    }

    // Upload audio file button
    const upLabel = document.createElement("label");
    upLabel.className = "slot-upload-label";
    upLabel.textContent = "UPLOAD";
    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = "audio/*,.mp3,.wav,.m4a,.ogg,.flac,.webm";
    fileInput.addEventListener("change", async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      setCustomError("");
      upLabel.firstChild.textContent = "ANALYZING...";
      try {
        const meta = await analyzeCustomAudioFile(file, audio, idx);
        uploadedTracks.set(meta.id, meta);
        customDraft.slots[idx] = {
          sourceType: "custom",
          trackId: meta.id,
          startSec: meta.startSec,
          durSec: meta.durSec,
          bpm: meta.bpm,
          label: `PEAK · ${formatMmSs(meta.startSec)}`,
        };
        renderCustomBuilder();
      } catch (err) {
        setCustomError(err?.message || "Could not decode audio file.");
        renderCustomBuilder();
      }
    });
    upLabel.appendChild(fileInput);
    top.appendChild(upLabel);

    row.appendChild(top);

    // Inline waveform energy preview + slice scrubber + BPM controls for custom uploads
    if (slot.sourceType === "custom") {
      const ct = uploadedTracks.get(slot.trackId);
      if (ct) {
        const ctrl = document.createElement("div");
        ctrl.className = "slot-custom-controls";

        const wave = document.createElement("div");
        wave.className = "slot-wave";
        const barCount = ct.waveform.length || 48;
        const sliceStartRatio = slot.startSec / Math.max(1, ct.durationSec);
        const sliceEndRatio = Math.min(1, (slot.startSec + slot.durSec) / Math.max(1, ct.durationSec));
        ct.waveform.forEach((amp, bi) => {
          const bar = document.createElement("span");
          const r = bi / barCount;
          bar.className = "wave-bar" + (r >= sliceStartRatio && r <= sliceEndRatio ? " in-slice" : "");
          bar.style.height = `${Math.round(amp * 100)}%`;
          wave.appendChild(bar);
        });
        ctrl.appendChild(wave);

        const metaRow = document.createElement("div");
        metaRow.className = "slot-meta-row";
        const maxStart = Math.max(0, Math.floor(ct.durationSec - Math.min(CUSTOM_SLICE_SEC, ct.durationSec)));
        const rangeLabel = document.createElement("span");
        rangeLabel.textContent = `${formatMmSs(slot.startSec)} → ${formatMmSs(slot.startSec + slot.durSec)}`;

        const slider = document.createElement("input");
        slider.type = "range";
        slider.min = "0";
        slider.max = String(maxStart);
        slider.step = "1";
        slider.value = String(Math.min(maxStart, Math.round(slot.startSec)));
        slider.addEventListener("input", () => {
          slot.startSec = Number(slider.value);
          slot.label = `CUT · ${formatMmSs(slot.startSec)}`;
          rangeLabel.textContent = `${formatMmSs(slot.startSec)} → ${formatMmSs(slot.startSec + slot.durSec)}`;
          const bars = wave.children;
          const sr = slot.startSec / Math.max(1, ct.durationSec);
          const er = Math.min(1, (slot.startSec + slot.durSec) / Math.max(1, ct.durationSec));
          for (let bi = 0; bi < bars.length; bi++) {
            const rr = bi / bars.length;
            bars[bi].classList.toggle("in-slice", rr >= sr && rr <= er);
          }
        });

        const bpmSpan = document.createElement("span");
        bpmSpan.textContent = `${slot.bpm || ct.bpm} BPM`;

        const updateBpm = (newBpm) => {
          const clamped = Math.max(60, Math.min(200, Math.round(newBpm)));
          slot.bpm = clamped;
          ct.bpm = clamped;
          const bm = audio.getBeatmap(ct.id);
          if (bm && bm.segments?.[0]) {
            bm.segments[0].bpm = clamped;
            bm.bpmLabel = String(clamped);
          }
          bpmSpan.textContent = `${clamped} BPM`;
        };

        const btnHalf = document.createElement("button");
        btnHalf.type = "button";
        btnHalf.className = "mini-btn";
        btnHalf.textContent = "½×";
        btnHalf.addEventListener("click", () => updateBpm((slot.bpm || ct.bpm) / 2));

        const btnDbl = document.createElement("button");
        btnDbl.type = "button";
        btnDbl.className = "mini-btn";
        btnDbl.textContent = "2×";
        btnDbl.addEventListener("click", () => updateBpm((slot.bpm || ct.bpm) * 2));

        const btnTap = document.createElement("button");
        btnTap.type = "button";
        btnTap.className = "mini-btn";
        btnTap.textContent = "TAP";
        btnTap.addEventListener("click", () => {
          const now = performance.now();
          const list = tapHistory.get(idx) || [];
          const fresh = list.filter((t) => now - t < 2400);
          fresh.push(now);
          tapHistory.set(idx, fresh);
          if (fresh.length >= 2) {
            const diffs = [];
            for (let i = 1; i < fresh.length; i++) diffs.push(fresh[i] - fresh[i - 1]);
            const avgMs = diffs.reduce((a, b) => a + b, 0) / diffs.length;
            updateBpm(60000 / avgMs);
          }
        });

        metaRow.appendChild(rangeLabel);
        metaRow.appendChild(slider);
        metaRow.appendChild(bpmSpan);
        metaRow.appendChild(btnHalf);
        metaRow.appendChild(btnDbl);
        metaRow.appendChild(btnTap);
        ctrl.appendChild(metaRow);
        row.appendChild(ctrl);
      }
    }

    ui.customSlots.appendChild(row);
  });
}

async function openCustomBuilder(venueId = selectedVenueId) {
  const prog = loadProgress();
  if (!isCustomUnlocked(prog)) {
    trackScore = 0;
    vibe = 100;
    showVaultOverlay({
      eyebrow: "CUSTOM MIXTAPE // LOCKED",
      title: "MIXTAPE DECK",
      message: "CLEAR WAREHOUSE (TRK 01–05) TO UNLOCK CUSTOM MIXTAPE & SECTION SELECTION.",
      buttonLabel: "PLAY WAREHOUSE",
      actionMode: "night",
    });
    return;
  }
  await audio._loadBeatmaps();
  setCustomError("");
  loadDraftFromVenue(isVenueUnlocked(venueId, prog) ? venueId : "warehouse");
  mode = "custom";
  setOverlayVisible("custom");
  renderCustomBuilder();
}

function launchCustomDraft() {
  const venue = getVenue(customDraft.venueId);
  const queue = customDraft.slots.map((slot, idx) => {
    if (slot.sourceType === "custom") {
      const ct = uploadedTracks.get(slot.trackId);
      if (ct) {
        return buildSetEntryLevel(LEVELS[0], idx, customDraft.slots.length, venue, {
          id: ct.id,
          title: ct.title,
          bpm: slot.bpm || ct.bpm,
          durationSec: ct.durationSec,
          startSec: slot.startSec,
          durSec: slot.durSec,
          label: `CUSTOM · ${formatMmSs(slot.startSec)}`,
          isCustom: true,
        });
      }
    }
    const base = getLevelById(slot.trackId);
    return buildSetEntryLevel(base, idx, customDraft.slots.length, venue, {
      startSec: slot.startSec,
      durSec: slot.durSec || 60,
      label: slot.label,
    });
  });
  totalSetScore = 0;
  startSetRun(venue.id, queue, true, 0);
}

// --- Leaderboard Overlay & Score Submission ---
async function renderLeaderboard(filter = lbFilterVenue) {
  lbFilterVenue = filter;
  if (ui.lbVenueTabs) {
    ui.lbVenueTabs.replaceChildren();
    const tabs = [{ id: "all", label: "ALL CLUBS" }, ...VENUE_LIST.map((v) => ({ id: v.id, label: v.label }))];
    tabs.forEach((t) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "tab-btn" + (lbFilterVenue === t.id ? " active" : "");
      b.textContent = t.label;
      b.addEventListener("click", () => renderLeaderboard(t.id));
      ui.lbVenueTabs.appendChild(b);
    });
  }
  if (ui.lbRows) {
    ui.lbRows.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--steel)">LOADING...</td></tr>`;
  }
  const { mode: lbMode, entries } = await fetchLeaderboard(lbFilterVenue);
  if (ui.lbModeBadge) {
    ui.lbModeBadge.textContent = lbMode === "global" ? "GLOBAL BOARD" : "LOCAL BOARD";
  }
  if (!ui.lbRows) return;
  ui.lbRows.replaceChildren();
  if (!entries || entries.length === 0) {
    ui.lbRows.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--steel)">NO RUNS LOGGED YET — CLEAR A SET &amp; POST YOUR SCORE.</td></tr>`;
    return;
  }
  entries.forEach((e, idx) => {
    const tr = document.createElement("tr");
    if (idx === 0) tr.className = "top1";
    const vLabel = VENUES[e.venueId]?.label || String(e.venueId || "CLUB").toUpperCase();
    tr.innerHTML = `<td>${idx + 1}</td><td>${e.name}</td><td>${vLabel}</td><td>${e.grade || "-"}</td><td>${e.vibe ?? 0}%</td><td>${Number(e.score || 0).toLocaleString()}</td>`;
    ui.lbRows.appendChild(tr);
  });
}

function openLeaderboard(filter = "all") {
  unlockPointerSafe();
  mode = "leaderboard";
  setOverlayVisible("leaderboard");
  renderLeaderboard(filter);
}

async function handleScoreSubmit(inputEl, btnEl, statusEl, scoreVal, vibeVal) {
  if (lastRunPosted || scoreVal <= 0) return;
  const tag = saveCallsign(inputEl?.value || "OPERATOR");
  if (inputEl) inputEl.value = tag;
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.textContent = "POSTING...";
  }
  const res = await submitLeaderboardScore({
    name: tag,
    venueId: activeVenue.id,
    score: scoreVal,
    grade: lastRunGrade,
    vibe: vibeVal,
    mode: playMode,
  });
  if (res.ok) {
    lastRunPosted = true;
    if (btnEl) btnEl.textContent = "POSTED ✓";
    if (statusEl) {
      statusEl.hidden = false;
      const where = res.mode === "global" ? "GLOBAL" : "LOCAL";
      statusEl.textContent = res.rank ? `LOGGED #${res.rank} ON ${where} ${activeVenue.label} BOARD` : `LOGGED ON ${where} BOARD`;
    }
  } else {
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.textContent = "POST SCORE";
    }
  }
}

// UI Button Bindings
ui.btnStart?.addEventListener("click", () => {
  const venue = getVenue(selectedVenueId);
  totalSetScore = 0;
  startSetRun(venue.id, buildQueueFromVenue(venue), false, 0);
});
ui.btnOpenCustom?.addEventListener("click", () => openCustomBuilder(selectedVenueId));
ui.btnOpenLb?.addEventListener("click", () => openLeaderboard("all"));
ui.btnGoLb?.addEventListener("click", () => openLeaderboard(activeVenue.id));
ui.btnCloseLb?.addEventListener("click", () => {
  mode = "title";
  renderVenueTourUI();
  setOverlayVisible("title");
});
ui.btnLbPostSum?.addEventListener("click", () =>
  handleScoreSubmit(ui.lbNameSum, ui.btnLbPostSum, ui.lbStatusSum, totalSetScore || trackScore, vibe)
);
ui.btnLbPostGo?.addEventListener("click", () =>
  handleScoreSubmit(ui.lbNameGo, ui.btnLbPostGo, ui.lbStatusGo, trackScore, 0)
);
ui.btnEditStageSet?.addEventListener("click", () => openCustomBuilder(selectedVenueId));
ui.btnCorrodedEncore?.addEventListener("click", () => launchCorrodedEncore());
ui.btnLen4?.addEventListener("click", () => setDraftLength(4));
ui.btnLen5?.addEventListener("click", () => setDraftLength(5));
ui.btnLoadDefaultSet?.addEventListener("click", () => {
  loadDraftFromVenue(customDraft.venueId);
  renderCustomBuilder();
});
ui.btnPlayCustom?.addEventListener("click", () => launchCustomDraft());
ui.btnCloseCustom?.addEventListener("click", () => {
  mode = "title";
  renderVenueTourUI();
  setOverlayVisible("title");
});

document.getElementById("btn-resume").addEventListener("click", resumeGame);
document.getElementById("btn-restart-pause").addEventListener("click", () => {
  if (playMode === "night") startSetRun(activeVenue.id, activeQueue, isCustomRun, activeNightIdx);
  else startLevel(levelIndex, playMode);
});
document.getElementById("btn-retry-go").addEventListener("click", () => {
  if (playMode === "night") startSetRun(activeVenue.id, activeQueue, isCustomRun, activeNightIdx);
  else startLevel(levelIndex, playMode);
});
document.getElementById("btn-retry-sum").addEventListener("click", () => {
  totalSetScore = Math.max(0, totalSetScore - trackScore);
  if (playMode === "night") startSetRun(activeVenue.id, activeQueue, isCustomRun, activeNightIdx);
  else startLevel(levelIndex, playMode);
});
document.getElementById("btn-next-track").addEventListener("click", () => {
  if (playMode === "night" && !isCustomRun) {
    const nextV = getNextVenueId(activeVenue.id);
    if (nextV && isVenueUnlocked(nextV)) {
      selectedVenueId = nextV;
      totalSetScore = 0;
      const nv = getVenue(nextV);
      startSetRun(nextV, buildQueueFromVenue(nv), false, 0);
      return;
    }
    if (isAllVenuesCleared()) {
      launchCorrodedEncore();
      return;
    }
    mode = "title";
    renderVenueTourUI();
    setOverlayVisible("title");
  } else if (playMode === "night" && isCustomRun) {
    openCustomBuilder(activeVenue.id);
  } else if (playMode === "encore" || mode === "victory") {
    mode = "title";
    renderVenueTourUI();
    setOverlayVisible("title");
  } else {
    const nextFree = LEVELS.find((l) => l.index > levelIndex && !l.vault);
    if (nextFree) {
      startLevel(nextFree.index, "single");
    } else {
      mode = "title";
      renderVenueTourUI();
      setOverlayVisible("title");
    }
  }
});
document.getElementById("btn-vault-action").addEventListener("click", () => {
  if (vaultActionMode === "next_venue" && vaultNextVenueId) {
    selectedVenueId = vaultNextVenueId;
    totalSetScore = 0;
    const nv = getVenue(vaultNextVenueId);
    startSetRun(vaultNextVenueId, buildQueueFromVenue(nv), false, 0);
  } else if (vaultActionMode === "title") {
    mode = "title";
    renderVenueTourUI();
    setOverlayVisible("title");
  } else {
    totalSetScore = 0;
    const venue = getVenue(selectedVenueId);
    startSetRun(venue.id, buildQueueFromVenue(venue), false, 0);
  }
});
document.getElementById("btn-vault-title").addEventListener("click", () => {
  audio.stopTrack();
  unlockPointerSafe();
  mode = "title";
  renderVenueTourUI();
  const curLvl = getActiveLevel();
  entities.populateCrowd(curLvl.crowdCount || LEVELS[0].crowdCount, curLvl.bpm || 120);
  setOverlayVisible("title");
});
document.getElementById("btn-quit-title").addEventListener("click", () => {
  audio.stopTrack();
  unlockPointerSafe();
  mode = "title";
  renderVenueTourUI();
  const curLvl = getActiveLevel();
  entities.populateCrowd(curLvl.crowdCount || LEVELS[0].crowdCount, curLvl.bpm || 120);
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

// Populate Venue Tour cards, Night Set strip, & Free Play catalog pills on title screen
renderVenueTourUI();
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
      if (lvl.id === CORRODED_ID) {
        launchCorrodedEncore();
        return;
      }
      trackScore = 0;
      vibe = 100;
      showVaultOverlay({
        eyebrow: `${lvl.code} // ${isVaultLocked ? "VAULTED" : "RELEASED"}`,
        title: lvl.title,
        message: isVaultLocked
          ? `${lvl.unlockRule}`
          : "RELEASED. PLAY WAREHOUSE TO ACCESS.",
        buttonLabel: "PLAY WAREHOUSE",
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

  const cwPose = getCatwalkPose();
  if (ui.venue) {
    ui.venue.textContent = CLUB_BOUNDS.catwalk && cwPose.zone !== "CENTER"
      ? `${activeVenue.label} · ${cwPose.zone}`
      : activeVenue.label;
  }
  if (ui.clock) ui.clock.textContent = isNight ? (level.clockLabel || "02:00") : (playMode === "encore" ? "ENCORE" : "FREE");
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
  if (ui.cash) ui.cash.textContent = `$${spendableCash}`;
  ui.combo.textContent = combo > 1 ? `x${(1 + Math.min(2.0, (combo - 1) * 0.15)).toFixed(2)}` : "x1.00";
  ui.vibeVal.textContent = `${Math.round(vibe)}%`;
  ui.vibeFill.style.width = `${Math.round(vibe)}%`;
  ui.vibeFill.classList.toggle("danger", vibe < 33);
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
  if (ui.abLure) {
    const canRestock = floorScoreLeft <= 0 && spendableCash >= FLOOR_SCORE_RESTOCK_COST;
    ui.abLure.classList.toggle("ready", floorScoreLeft > 0 || canRestock);
    ui.abLure.classList.toggle("empty", floorScoreLeft <= 0 && !canRestock);
    if (ui.abLureState) {
      ui.abLureState.textContent = floorScoreLeft > 0
        ? `×${floorScoreLeft}`
        : canRestock
          ? `$${FLOOR_SCORE_RESTOCK_COST}`
          : "EMPTY";
    }
    if (ui.abLureFill) ui.abLureFill.style.width = `${Math.round((floorScoreLeft / 2) * 100)}%`;
  }

  // Update Live Economy Perk Pills ([1]-[4])
  const inBreather = (entState.breatherLeft || 0) > 0;
  const perkMap = [
    ["fast_vent", ui.perkFastVent],
    ["gatekeepers", ui.perkGatekeepers],
    ["overclock", ui.perkOverclock],
    ["pack_a_strobe", ui.perkPackAStrobe],
  ];
  perkMap.forEach(([id, el]) => {
    if (!el) return;
    const owned = Boolean(ownedPerks[id]);
    const affordable = !owned && spendableCash >= PERKS[id].cost;
    el.classList.toggle("owned", owned);
    el.classList.toggle("affordable", affordable);
    el.classList.toggle("breather-pulse", affordable && inBreather);
    const costEl = el.querySelector(".perk-cost");
    if (costEl) costEl.textContent = owned ? "OWNED" : `$${PERKS[id].cost}`;
  });

  if (ui.breatherBanner) {
    ui.breatherBanner.hidden = !inBreather;
    if (inBreather) {
      ui.breatherBanner.textContent = `BREATHER (${Math.ceil(entState.breatherLeft)}S) // SPEND CASH [1-4]`;
    }
  }

  if (ui.powerupStrip) {
    const chips = [];
    if (powerupTimers.blackout > 0) chips.push(`<span class="powerup-chip blackout">BLACKOUT ${Math.ceil(powerupTimers.blackout)}S</span>`);
    if (powerupTimers.double_cash > 0) chips.push(`<span class="powerup-chip double_cash">2× CASH ${Math.ceil(powerupTimers.double_cash)}S</span>`);
    const nextHtml = chips.join("");
    if (ui.powerupStrip.innerHTML !== nextHtml) ui.powerupStrip.innerHTML = nextHtml;
  }

  const djBlinded = dj.isBlinded();
  const isHostile = vibe < 33;
  if (isHostile && !wasHostileVibe) {
    wasHostileVibe = true;
    pushCallout("!! FLOOR < 33% — SHOOT THROWN BOTTLES TO RALLY !!", "bad");
  } else if (!isHostile && vibe >= 38) {
    wasHostileVibe = false;
  }

  if (djBlinded) {
    ui.breachBanner.textContent = "!! DJ BLINDED — NO BEAT SYNC !!";
    ui.breachBanner.hidden = false;
  } else if (breachFlashTimer > 0 || entState.rusherAlert >= 0.35 || entState.usbHijack >= 0.5) {
    ui.breachBanner.textContent = "!! DECK BREACH !!";
    ui.breachBanner.hidden = false;
  } else if (isHostile) {
    ui.breachBanner.textContent = "!! CROWD HOSTILE — SHOOT BOTTLES TO RALLY !!";
    ui.breachBanner.hidden = false;
  } else {
    ui.breachBanner.hidden = true;
  }
  ui.dropBanner.hidden = !audioState.isDrop && dropBannerTimer <= 0;
  if (ui.nightBanner) ui.nightBanner.hidden = nightBannerTimer <= 0;

  // Beat-locked pulsing ring around crosshair & ADS scope (+ mobile fire button)
  const locked = isOnBeat(audioState);
  const pulseScale = djBlinded ? 0.82 : 0.88 + audioState.kickEnv * 0.34;
  ui.beatRing.style.transform = `translate(-50%, -50%) scale(${pulseScale.toFixed(3)})`;
  ui.beatRing.classList.toggle("locked", locked);
  ui.beatRing.classList.toggle("blinded", djBlinded);
  ui.scopeBeatRing.style.transform = `translate(-50%, -50%) scale(${(djBlinded ? 0.84 : 0.9 + audioState.kickEnv * 0.28).toFixed(3)})`;
  ui.scopeBeatRing.classList.toggle("locked", locked);
  ui.scopeBeatRing.classList.toggle("blinded", djBlinded);
  if (ui.hudWeapon) ui.hudWeapon.classList.toggle("reloading", rState.reloading);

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

  const activeLevel = getActiveLevel();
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

  // Fast lateral slide + seamless U-catwalk wrapping onto left/right ledges (MUTATOR & FRIEDKREUZ)
  if (isPlaying) {
    let moveDir = 0;
    if (input.keys.has("KeyA") || input.keys.has("ArrowLeft") || input.touchMoveLeft) moveDir += 1; // Facing +Z, +X is left
    if (input.keys.has("KeyD") || input.keys.has("ArrowRight") || input.touchMoveRight) moveDir -= 1;
    if (moveDir !== 0) {
      const prevPose = getCatwalkPose();
      const moveSpeed = CLUB_BOUNDS.moveSpeed || 5.4;
      input.railX = Math.max(prevPose.minS, Math.min(prevPose.maxS, input.railX + moveDir * moveSpeed * dt));
      const nextPose = getCatwalkPose();
      input.yaw += (nextPose.baseYaw - prevPose.baseYaw);
      clampAim();
    }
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

  // Subtle steady sway when zoomed
  const swayAmp = input.zoomAlpha * 0.0016;
  const swayYaw = isPlaying ? Math.sin(clockSec * 1.1) * swayAmp : 0;
  const swayPitch = isPlaying ? Math.cos(clockSec * 1.6) * swayAmp * 1.25 : 0;

  // Also verify booth camera framing on attract screen (live behind title & custom modal)
  if (mode === "title" || mode === "custom") {
    // Cinematic slow pan across Forest DJing & live packed club floor
    camera.position.set(
      Math.sin(clockSec * 0.16) * 2.1,
      CLUB_BOUNDS.eyeY + 0.18,
      CLUB_BOUNDS.eyeZ
    );
    camera.rotation.y = BASE_YAW + Math.sin(clockSec * 0.16) * 0.22;
    camera.rotation.x = CLUB_BOUNDS.basePitch + 0.04;
    camera.rotation.z = 0;
  } else {
    const cwPose = getCatwalkPose();
    camera.position.set(cwPose.x, cwPose.y, cwPose.z);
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
    isPlaying ? simDt : (mode === "title" || mode === "custom") ? dt : 0,
    audio.state,
    activeLevel,
    isPlaying,
    camera,
    {
      eqKill: abilityState.eqActive > 0,
      flood: abilityState.floodActive > 0,
      lowStrobe,
      picTakerDrainMult: activeVenue.picTakerDrainMult || 1.0,
      zoomAlpha: input.zoomAlpha,
      vibe,
      gatekeepersActive: Boolean(ownedPerks.gatekeepers),
    }
  );
  const djTransitioning = Boolean(audio.state.crossfadeActive);
  dj.update(
    audio.state,
    clockSec,
    Math.max(entState.rusherAlert, entState.usbHijack),
    isPlaying ? simDt : dt,
    lowStrobe,
    {
      isTransitioning: djTransitioning,
      eqKill: abilityState.eqActive > 0,
      usbHijack: entState.usbHijack,
    }
  );
  club.update(audio.state, activeLevel, clockSec, entState.rusherAlert, camera, {
    eqKill: abilityState.eqActive > 0,
    flood: abilityState.floodActive > 0,
    lowStrobe,
    usbHijack: entState.usbHijack,
    encoreRed: Boolean(activeLevel.encoreRed),
    djConsole: dj.getConsoleState(),
  });
  rifle.update(dt, input.zoomAlpha, clockSec, currentAspect);

  if (isPlaying) {
    abilityState.eqCd = Math.max(0, abilityState.eqCd - dt);
    abilityState.eqActive = Math.max(0, abilityState.eqActive - dt);
    abilityState.dispatchCd = Math.max(0, abilityState.dispatchCd - dt);
    abilityState.dispatchActive = Math.max(0, abilityState.dispatchActive - dt);
    abilityState.floodCd = Math.max(0, abilityState.floodCd - dt);
    abilityState.floodActive = Math.max(0, abilityState.floodActive - dt);
    if (powerupTimers.blackout > 0) powerupTimers.blackout = Math.max(0, powerupTimers.blackout - dt);
    if (powerupTimers.double_cash > 0) powerupTimers.double_cash = Math.max(0, powerupTimers.double_cash - dt);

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
          const nextLvl = activeNightIdx < activeQueue.length - 1 ? activeQueue[activeNightIdx + 1] : null;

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
  postAirGust = Math.max(0, postAirGust - dt * 1.85);

  const dropKick = audio.state.isDrop ? audio.state.kickEnv * (lowStrobe ? 0.1 : 0.22) : 0;
  const flashOut = Math.max(postFlash, entState.camFlashAlpha * (lowStrobe ? 0.45 : 1.0));
  ps2.render(scene, camera, {
    time: clockSec,
    flash: flashOut,
    chroma: postChroma + dropKick,
    redPulse: Math.max(postRedPulse, Math.max(entState.rusherAlert, entState.usbHijack) * 0.38 * (Math.sin(clockSec * 14) * 0.5 + 0.5)),
    zoom: input.zoomAlpha,
    laserGlare: entState.laserGlareAlpha || 0,
    airGust: postAirGust,
  });
}

requestAnimationFrame(tick);
