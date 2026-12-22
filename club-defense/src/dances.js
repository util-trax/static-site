/**
 * 20 fluid, tempo-locked authentic underground EBM & Techno dance styles +
 * unmistakably stiff/off-beat yapper & offender states on the 17-bone MGS2 rig.
 *
 * Tempo-driven probabilistic selection:
 *   - Lower tempos (80-115 BPM) heavily favor grounded, heavy EBM / Industrial /
 *     Darkwave choreography (heavy boot stomps, sharp snare shoulder-snaps,
 *     DAF/Front 242 torso pumps, Boy Harsher slow hypnotic sways, bunker nods).
 *   - Mid tempos (115-130 BPM) blend EBM groove, Berlin jacking, minimal iso,
 *     and dark electro pocket bounce.
 *   - Higher tempos (130-160 BPM) heavily favor relentless compact Techno /
 *     Hardgroove / Berghain footwork (concrete stomps, tight heel-toe strides,
 *     hakken knee-drive, 16th-note hi-hat flicks, acid rolls, tunnel surge).
 *
 * Visual gameplay rule (MUST KEEP):
 *   - ALL crowd dance arms stay below shoulder/head height (ShRx >= -0.90 rad)
 *     so raised overhead hands stay reserved exclusively as the tell for
 *     `pic_taker` (phone camera) and `attention_seeker`.
 *   - YAPPERS lock knees straight with zero beat bounce, standing face-to-face
 *     in dead conversation circles so their stillness pops against the fluid floor.
 *
 * Right-handed rig rotation convention (character faces +Z):
 *   - Spine/Chest/Neck/Head: +rx = lean/nod forward (+Z), +ry = turn left/right
 *   - Arms (hanging -Y):     -rx = raise forward (+Z), -rz on L / +rz on R = lift out
 *   - Elbows (hanging -Y):   -rx = bend forearm forward/up
 *   - Hips (hanging -Y):     -rx = swing thigh forward (+Z), +rx = leg back
 *   - Knees (hanging -Y):    +rx = bend shin backward (-Z)
 *   - Ankles:                -rx = toe up, +rx = toe down
 */

const TAU = Math.PI * 2;

export const DANCE_META = {
  // --- EBM / Industrial / Darkwave (80-116 BPM) ---
  ebm_stomp:         { style: "ebm",    idealBpm: 98,  spread: 19, dropBoost: 1.75, djFriendly: true },
  ebm_shoulder_snap: { style: "ebm",    idealBpm: 103, spread: 20, dropBoost: 1.50, djFriendly: true },
  ebm_torso_pump:    { style: "ebm",    idealBpm: 96,  spread: 18, dropBoost: 1.70, djFriendly: true },
  darkwave_sway:     { style: "ebm",    idealBpm: 94,  spread: 22, dropBoost: 0.70, djFriendly: true },
  industrial_piston: { style: "ebm",    idealBpm: 106, spread: 22, dropBoost: 1.55, djFriendly: true },
  bunker_nod:        { style: "ebm",    idealBpm: 100, spread: 24, dropBoost: 0.85, djFriendly: true },
  cold_two_step:     { style: "ebm",    idealBpm: 108, spread: 20, dropBoost: 1.00, djFriendly: false },
  heavy_sub_grind:   { style: "ebm",    idealBpm: 88,  spread: 18, dropBoost: 1.45, djFriendly: true },

  // --- Bridge / Dark Electro / Warehouse Groove (114-130 BPM) ---
  berlin_jack:       { style: "hybrid", idealBpm: 122, spread: 22, dropBoost: 1.25, djFriendly: true },
  boiler_room_bob:   { style: "hybrid", idealBpm: 120, spread: 22, dropBoost: 1.15, djFriendly: true },
  minimal_iso:       { style: "hybrid", idealBpm: 124, spread: 22, dropBoost: 0.80, djFriendly: true },
  detroit_glide:     { style: "hybrid", idealBpm: 118, spread: 20, dropBoost: 0.90, djFriendly: false },
  arm_cross_sway:    { style: "hybrid", idealBpm: 112, spread: 24, dropBoost: 0.75, djFriendly: false },

  // --- Techno / Hardgroove / Driving Warehouse Rave (128-160 BPM) ---
  berghain_stomp:    { style: "techno", idealBpm: 138, spread: 20, dropBoost: 1.75, djFriendly: true },
  techno_stride:     { style: "techno", idealBpm: 136, spread: 20, dropBoost: 1.35, djFriendly: false },
  hakken_step:       { style: "techno", idealBpm: 148, spread: 22, dropBoost: 1.80, djFriendly: false },
  hat_tick_pump:     { style: "techno", idealBpm: 134, spread: 22, dropBoost: 1.20, djFriendly: true },
  acid_roll:         { style: "techno", idealBpm: 136, spread: 20, dropBoost: 1.30, djFriendly: true },
  techno_pivot:      { style: "techno", idealBpm: 138, spread: 20, dropBoost: 1.25, djFriendly: false },
  double_drop_surge: { style: "techno", idealBpm: 144, spread: 22, dropBoost: 1.90, djFriendly: true },
};

export const DANCE_IDS = Object.keys(DANCE_META);

export const MOVE_GROUPS = {
  rail: [
    "ebm_stomp",
    "ebm_torso_pump",
    "ebm_shoulder_snap",
    "industrial_piston",
    "heavy_sub_grind",
    "berlin_jack",
    "boiler_room_bob",
    "berghain_stomp",
    "techno_stride",
    "hakken_step",
    "hat_tick_pump",
    "acid_roll",
    "double_drop_surge",
  ],
  mid: [
    "ebm_stomp",
    "ebm_shoulder_snap",
    "ebm_torso_pump",
    "darkwave_sway",
    "industrial_piston",
    "cold_two_step",
    "heavy_sub_grind",
    "berlin_jack",
    "boiler_room_bob",
    "minimal_iso",
    "detroit_glide",
    "berghain_stomp",
    "techno_stride",
    "hakken_step",
    "hat_tick_pump",
    "acid_roll",
    "techno_pivot",
    "double_drop_surge",
  ],
  edge: [
    "darkwave_sway",
    "bunker_nod",
    "cold_two_step",
    "ebm_shoulder_snap",
    "heavy_sub_grind",
    "minimal_iso",
    "detroit_glide",
    "arm_cross_sway",
    "boiler_room_bob",
    "berlin_jack",
    "hat_tick_pump",
    "acid_roll",
    "techno_pivot",
  ],
  dj: [
    "ebm_stomp",
    "ebm_shoulder_snap",
    "ebm_torso_pump",
    "darkwave_sway",
    "industrial_piston",
    "bunker_nod",
    "heavy_sub_grind",
    "berlin_jack",
    "boiler_room_bob",
    "minimal_iso",
    "berghain_stomp",
    "hat_tick_pump",
    "acid_roll",
    "double_drop_surge",
  ],
};

function smoothstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / Math.max(0.0001, b - a)));
  return t * t * (3 - 2 * t);
}

function ZERO() {
  return {
    rootX: 0,
    rootZ: 0,
    jumpY: 0,
    rootYaw: 0,
    hipsRx: 0,
    hipsRy: 0,
    hipsRz: 0,
    spineRx: 0,
    spineRy: 0,
    spineRz: 0,
    chestRx: 0,
    chestRy: 0,
    chestRz: 0,
    neckRx: 0,
    neckRy: 0,
    neckRz: 0,
    headRx: 0,
    headRy: 0,
    headRz: 0,
    lShRx: 0.04,
    lShRy: 0.08,
    lShRz: -0.06,
    lElRx: -0.42,
    lElRy: 0.14,
    lElRz: 0.06,
    lWrRx: 0,
    lWrRy: 0,
    lWrRz: 0,
    rShRx: 0.04,
    rShRy: -0.08,
    rShRz: 0.06,
    rElRx: -0.42,
    rElRy: -0.14,
    rElRz: -0.06,
    rWrRx: 0,
    rWrRy: 0,
    rWrRz: 0,
    lHipRx: 0,
    lHipRy: 0,
    lHipRz: 0,
    lKneeRx: 0,
    lAnkRx: null,
    lAnkRy: 0,
    rHipRx: 0,
    rHipRy: 0,
    rHipRz: 0,
    rKneeRx: 0,
    rAnkRx: null,
    rAnkRy: 0,
    isGrounded: true,
  };
}

/**
 * Sharp grounded weight drop hitting RIGHT ON the kick transient, with organic
 * asymmetric rebound (fast drop into floor, elastic coil upward before next kick).
 */
function kickDrop(beatFloat) {
  const ph = ((beatFloat % 1) + 1) % 1;
  if (ph < 0.09) return Math.sin((ph / 0.09) * (Math.PI * 0.5));
  const t = (ph - 0.09) / 0.62;
  if (t >= 1) return 0;
  return Math.pow(Math.cos(t * Math.PI * 0.5), 1.65);
}

/** Rounded bass pulse for fluid liquid / Detroit / minimal styles. */
function kickWave(beatFloat) {
  const ph = ((beatFloat % 1) + 1) % 1;
  return 0.5 + 0.5 * Math.cos(Math.max(0, ph - 0.06) * TAU);
}

/** Crisp impulse on offbeat "&" hi-hat (ph ~ 0.50). */
function hatPop(beatFloat) {
  const ph = ((beatFloat % 1) + 1) % 1;
  const d = Math.abs(ph - 0.5);
  return d < 0.21 ? Math.pow(Math.cos((d / 0.21) * (Math.PI * 0.5)), 2.0) : 0;
}

/** Accent envelope peaking slightly off-beat (16th-note groove feel). */
function grooveAccent(beatFloat, targetPh = 0.75, width = 0.16) {
  const ph = ((beatFloat % 1) + 1) % 1;
  const d = Math.min(Math.abs(ph - targetPh), 1 - Math.abs(ph - targetPh));
  return d < width ? Math.pow(Math.cos((d / width) * (Math.PI * 0.5)), 1.8) : 0;
}

/**
 * Organic weight-transfer step with hip turnout, lateral sway, and curved
 * push-off instead of robotic symmetric piston knees.
 */
function applyStep(p, bf, baseBend, kd, liftAmt = 0.30, swayX = 0.12, periodBeats = 2, turnout = 0.12) {
  const s = Math.sin((bf / periodBeats) * TAU);
  const c = Math.cos((bf / periodBeats) * TAU);
  const lLift = Math.pow(Math.max(0, -s), 1.25);
  const rLift = Math.pow(Math.max(0, s), 1.25);
  const bend = Math.max(0, baseBend + kd * 0.44);

  p.lHipRx = -bend * 0.52 - lLift * liftAmt * 0.88;
  p.lKneeRx = bend * 0.96 + lLift * liftAmt * 1.18;
  p.lHipRz = -0.04 - lLift * 0.08 + Math.max(0, s) * 0.03;
  p.lHipRy = -turnout * (0.4 + lLift * 0.9);

  p.rHipRx = -bend * 0.52 - rLift * liftAmt * 0.88;
  p.rKneeRx = bend * 0.96 + rLift * liftAmt * 1.18;
  p.rHipRz = 0.04 + rLift * 0.08 - Math.max(0, -s) * 0.03;
  p.rHipRy = turnout * (0.4 + rLift * 0.9);

  p.lAnkRx = lLift > 0.2 ? lLift * 0.42 : null;
  p.rAnkRx = rLift > 0.2 ? rLift * 0.42 : null;
  p.rootX = -s * swayX;
  p.hipsRz = s * 0.09;
  p.hipsRy = -c * 0.12;
  return { s, c, lLift, rLift };
}

function applyKneeDip(p, bend, lExtra = 0, rExtra = 0) {
  const lb = Math.max(0, bend + lExtra);
  const rb = Math.max(0, bend + rExtra);
  p.lHipRx = -lb * 0.54;
  p.lKneeRx = lb;
  p.rHipRx = -rb * 0.54;
  p.rKneeRx = rb;
}

/**
 * Clamp arms safely under shoulder/head height so overhead hands remain
 * strictly reserved for `pic_taker` and `attention_seeker`, AND keep shoulder
 * abduction relaxed/close to the ribcage so dancers look cool and natural
 * instead of splayed out like stiff A-pose action figures!
 */
function clampDanceArms(p) {
  p.lShRx = Math.max(-0.90, p.lShRx);
  p.rShRx = Math.max(-0.90, p.rShRx);
  // Relax excessive outward A-pose arm splay while preserving inward arm-cross poses
  if (p.lShRz < 0) p.lShRz = Math.max(-0.19, p.lShRz * 0.56);
  if (p.rShRz > 0) p.rShRz = Math.min(0.19, p.rShRz * 0.56);
  // Subtle natural inward forearm carry (eliminates stiff parallel robot elbows)
  p.lElRz = (p.lElRz || 0) + 0.08;
  p.rElRz = (p.rElRz || 0) - 0.08;
}

export function sampleDancePose(danceId, beatFloat, energy = 0.72, isDrop = false, style = null) {
  const p = ZERO();
  const dir = style?.dirSign || 1;
  const vibe = (style?.grooveEnergy || 1.0) * (isDrop ? 1.16 : 1.0);
  const seed = style?.seed || 0;
  const bpm = style?.bpm || 120;
  const bf = beatFloat;

  // Tempo-adaptive physical restraint: heavy weight-drop at EBM tempos (85-112 BPM),
  // tight compact grounded footwork at fast Techno tempos (134-160 BPM) so nothing looks cartoonish!
  const fastTight = 1.0 - smoothstep(126, 158, bpm) * 0.28;
  const ebmWeight = 1.0 + (1.0 - smoothstep(90, 124, bpm)) * 0.22;

  // Overlapping action envelopes (hips lead, spine/chest lag, head whips last!)
  const kd = kickDrop(bf);
  const kdS = kickDrop(bf - 0.06); // spine lag
  const kdC = kickDrop(bf - 0.12); // chest lag
  const kdH = kickDrop(bf - 0.18); // head lag
  const kdA = kickDrop(bf - 0.09); // arms lag
  const kw = kickWave(bf);
  const hp = hatPop(bf);
  const hpA = hatPop(bf - 0.07);
  const g16 = grooveAccent(bf, 0.75, 0.18);

  const b = bf * TAU;
  const h = bf * Math.PI;
  const bar = bf * (Math.PI * 0.5);
  const bar2 = bf * (Math.PI * 0.25);
  const ph2 = ((bf % 2) + 2) % 2;
  // Crisp industrial snare/clap hit on beats 2 & 4
  const backbeat = ph2 >= 0.90 && ph2 <= 1.68 ? kickDrop(ph2 - 1.0) : 0;
  const snareLag = ph2 >= 0.96 && ph2 <= 1.76 ? kickDrop(ph2 - 1.08) : 0;
  const amp = (0.85 + energy * 0.28) * vibe;

  // Natural subtle phrasing glance once every 8 bars (keeps crowd feeling human)
  const slowTurn = Math.sin(bar2 + seed) * 0.11;

  switch (danceId) {
    // =========================================================================
    // EBM / INDUSTRIAL / DARKWAVE STYLES (dominant at lower tempos 80-116 BPM)
    // =========================================================================

    case "ebm_stomp": {
      // Heavy industrial boot-stomp (Nitzer Ebb / Front 242 / Tresor):
      // Deliberate heavy alternating boot plant straight into concrete, aggressive
      // forward lean, low driving fists pumping down on the snare, delayed head-whip.
      const { s, c } = applyStep(p, bf, 0.26 * ebmWeight, kd * 0.95 * amp, 0.34 * fastTight, 0.14, 2, 0.14);
      p.hipsRx = 0.06 + kd * 0.18 * ebmWeight;
      p.spineRx = 0.15 + kdS * 0.16 + backbeat * 0.08;
      p.spineRy = -s * 0.16;
      p.chestRx = 0.08 + kdC * 0.14 - backbeat * 0.06;
      p.chestRy = s * 0.30;
      p.chestRz = c * 0.11;
      p.neckRx = 0.04 + kdC * 0.10;
      p.headRx = kdH * 0.28 + snareLag * 0.12;
      p.headRy = -s * 0.14 + slowTurn;
      // Heavy low-slung driving forearms — clenched fists pumping down by waist/hips!
      p.lShRx = -0.22 - Math.max(0, s) * 0.36 + backbeat * 0.14;
      p.rShRx = -0.22 - Math.max(0, -s) * 0.36 + backbeat * 0.14;
      p.lShRz = -0.22 - backbeat * 0.10;
      p.rShRz = 0.22 + backbeat * 0.10;
      p.lElRx = -1.08 - kdA * 0.24 + backbeat * 0.28;
      p.rElRx = -1.08 - kdA * 0.24 + backbeat * 0.28;
      p.lElRy = 0.20 * s;
      p.rElRy = 0.20 * s;
      p.lWrRx = backbeat * 0.30 - kdA * 0.18;
      p.rWrRx = backbeat * 0.30 - kdA * 0.18;
      break;
    }

    case "ebm_shoulder_snap": {
      // Classic EBM Body Music shoulder-drop & snare snap:
      // Wide rooted boots, cold upright poise, heavy hip weight shift across 2 beats,
      // sharp angular shoulder drop & torso twist snapping right on beats 2 & 4!
      const { s } = applyStep(p, bf, 0.20 * ebmWeight, kd * 0.72 * amp, 0.18, 0.16, 4, 0.12);
      const snapSide = Math.sin(h) >= 0 ? 1 : -1;
      const snap = Math.tanh(Math.sin(h) * 2.8);
      p.rootYaw = 0.22 + snap * 0.16;
      p.hipsRz = -s * 0.14;
      p.hipsRy = -snap * 0.18;
      p.spineRx = 0.04 + kdS * 0.10;
      p.spineRz = s * 0.10;
      p.chestRy = snap * 0.34 + snapSide * backbeat * 0.16;
      p.chestRz = -snap * 0.15 - snapSide * backbeat * 0.08;
      p.chestRx = -0.02 + backbeat * 0.14;
      p.neckRz = snap * 0.12;
      p.headRx = -0.06 + kdH * 0.16 + snareLag * 0.16;
      p.headRy = -snap * 0.22 + slowTurn;
      // Cool asymmetric low EBM arms: one hangs heavy near pocket, other snaps low by ribs
      p.lShRx = -0.14 - Math.max(0, snap) * 0.32 - backbeat * 0.12;
      p.lShRz = -0.18 - backbeat * 0.14;
      p.lElRx = -0.58 - Math.max(0, snap) * 0.52;
      p.rShRx = -0.26 - Math.max(0, -snap) * 0.30;
      p.rShRz = 0.22 + backbeat * 0.10;
      p.rElRx = -0.96 - backbeat * 0.28;
      p.rWrRx = backbeat * 0.34;
      break;
    }

    case "ebm_torso_pump": {
      // DAF / Gesaffelstein / Kontravoid aggressive chest heave:
      // Feet planted wide and rock-solid, knees sinking into sub-bass while chest
      // drives forward/back on the mechanical sequence, elbows pulling sharply back on snare!
      const { s } = applyStep(p, bf, 0.28 * ebmWeight, kd * 0.90 * amp, 0.16, 0.10, 4, 0.16);
      const pump = Math.sin(b - 0.25);
      const pumpLag = Math.sin(b - 0.85);
      p.rootZ = pump * 0.065;
      p.hipsRx = 0.10 + kd * 0.18;
      p.spineRx = 0.12 + pump * 0.18 + backbeat * 0.12;
      p.chestRx = 0.06 + pumpLag * 0.16 - backbeat * 0.10;
      p.chestRy = s * 0.22;
      p.chestRz = s * 0.08;
      p.neckRx = -0.04 + pumpLag * 0.10;
      p.headRx = kdH * 0.26 + snareLag * 0.14;
      p.headRy = -s * 0.12 + slowTurn;
      // Tight heavy elbows driving back on the snare, loose downward punch on kicks
      p.lShRx = -0.24 - kdA * 0.24 + backbeat * 0.34;
      p.rShRx = -0.24 - kdA * 0.24 + backbeat * 0.34;
      p.lShRz = -0.24 - backbeat * 0.10;
      p.rShRz = 0.24 + backbeat * 0.10;
      p.lElRx = -1.12 - backbeat * 0.32;
      p.rElRx = -1.12 - backbeat * 0.32;
      p.lWrRx = -kdA * 0.22 + backbeat * 0.30;
      p.rWrRx = -kdA * 0.22 + backbeat * 0.30;
      break;
    }

    case "darkwave_sway": {
      // Boy Harsher / darkwave / coldwave hypnotic trance sway:
      // Sultry slow 4-beat figure-8 hip & rib roll, heavy grounded weight drag,
      // loose low draped arms trailing behind hips, head tilting back with eyes closed!
      const { s, c } = applyStep(p, bf, 0.18 * ebmWeight, kw * 0.62 * amp, 0.14, 0.20, 4, 0.12);
      const w1 = Math.sin(bar - 0.55);
      const w2 = Math.sin(bar - 1.15);
      const w3 = Math.sin(bar - 1.75);
      p.rootZ = c * 0.06;
      p.hipsRz = -s * 0.16;
      p.hipsRy = c * 0.20;
      p.spineRz = w1 * 0.14;
      p.spineRx = -0.04 + kw * 0.10;
      p.chestRz = w2 * 0.14;
      p.chestRy = -c * 0.22;
      p.chestRx = -0.05 + Math.sin(b - 0.8) * 0.07;
      p.neckRx = -0.10;
      p.neckRz = -w2 * 0.12;
      p.headRx = -0.14 + Math.sin(b - 1.0) * 0.12;
      p.headRz = -w3 * 0.20;
      p.headRy = Math.cos(bar2 + seed) * 0.26;
      // Loose draped darkwave arms swaying close past waist/hips (super natural!)
      p.lShRx = -0.14 + w2 * 0.20;
      p.rShRx = -0.14 - w2 * 0.20;
      p.lShRz = -0.12 - Math.max(0, w1) * 0.12;
      p.rShRz = 0.12 + Math.max(0, -w1) * 0.12;
      p.lElRx = -0.62 - kw * 0.20 + w3 * 0.16;
      p.rElRx = -0.62 - kw * 0.20 - w3 * 0.16;
      p.lWrRx = w3 * 0.34;
      p.rWrRx = -w3 * 0.34;
      p.lWrRz = w3 * 0.22;
      p.rWrRz = w3 * 0.22;
      break;
    }

    case "industrial_piston": {
      // Sharp stop-start EBM industrial sequencer isolation:
      // Crisp tanh-snapped shoulder counter-rotations & low rib-height forearm punches
      // alternating with icy stillness holds!
      const { s } = applyStep(p, bf, 0.24 * ebmWeight, kd * 0.85 * amp, 0.26 * fastTight, 0.10, 2, 0.12);
      const snap = Math.tanh(Math.sin(h) * 3.8);
      const snapLag = Math.tanh(Math.sin(h - 0.36) * 3.8);
      p.spineRx = 0.10 + kd * 0.14;
      p.chestRy = snap * 0.28;
      p.chestRz = -snapLag * 0.13;
      p.neckRy = -snapLag * 0.16;
      p.headRx = kdH * 0.22;
      p.headRy = snapLag * 0.20;
      p.lShRx = -0.36 - snap * 0.36;
      p.rShRx = -0.36 + snap * 0.36;
      p.lShRz = -0.19;
      p.rShRz = 0.19;
      p.lElRx = -1.26 + snap * 0.30;
      p.rElRx = -1.26 - snap * 0.30;
      p.lWrRy = snap * 0.42;
      p.rWrRy = -snap * 0.42;
      p.rootYaw = s * 0.10;
      break;
    }

    case "bunker_nod": {
      // Classic too-cool Berlin / EBM concrete veteran stance:
      // Planted slightly angled, loose relaxed arms hanging low near pockets/hips,
      // weighted subtle knee drop + authoritative sharp head-nod & shoulder roll on snare!
      const { s } = applyStep(p, bf, 0.18 * ebmWeight, kd * 0.72 * amp, 0.10, 0.08, 4, 0.14);
      p.rootYaw = 0.42 + Math.sin(bar2 + seed) * 0.16;
      p.hipsRz = s * 0.10;
      p.hipsRy = -s * 0.12;
      p.spineRx = 0.04 + kdS * 0.08;
      p.chestRy = -0.18 + s * 0.16;
      p.chestRz = -s * 0.08 + backbeat * 0.06;
      p.chestRx = 0.02 + kdC * 0.10;
      p.neckRx = 0.04 + kdC * 0.08;
      p.headRx = kdH * 0.26 + snareLag * 0.12 - hp * 0.06;
      p.headRy = -0.22 + slowTurn * 1.3;
      p.headRz = -s * 0.08;
      // One arm hanging super loose & cool near hip, other lightly bent keeping low time
      p.lShRx = -0.10 - kdA * 0.10;
      p.lShRz = -0.10;
      p.lElRx = -0.56 - kdA * 0.14;
      p.rShRx = -0.26 - backbeat * 0.16;
      p.rShRz = 0.14;
      p.rElRx = -0.88 - hpA * 0.18;
      p.rWrRx = backbeat * 0.32 - kdA * 0.16;
      break;
    }

    case "cold_two_step": {
      // Swaggering EBM / dark-club wide step-touch:
      // Heavy grounded 4-beat step with deep hip drop on 2 & 4, cool diagonal
      // 3/4 stance, loose swinging low arms!
      const { s, c } = applyStep(p, bf, 0.22 * ebmWeight, kd * 0.85 * amp, 0.28, 0.22, 4, 0.16);
      p.rootYaw = 0.32 + c * 0.16;
      p.hipsRz = s * 0.15;
      p.hipsRy = -s * 0.22;
      p.spineRz = -s * 0.11;
      p.chestRy = -0.14 + s * 0.28;
      p.chestRx = 0.06 + kdC * 0.11;
      p.neckRz = -s * 0.09;
      p.headRx = kdH * 0.18 + snareLag * 0.10;
      p.headRz = -s * 0.11;
      p.headRy = -0.16 - s * 0.12 + slowTurn;
      p.lShRx = -0.20 - Math.max(0, s) * 0.28 - backbeat * 0.10;
      p.rShRx = -0.18 - Math.max(0, -s) * 0.26;
      p.lShRz = -0.20 - Math.max(0, c) * 0.12;
      p.rShRz = 0.20 + Math.max(0, -c) * 0.12;
      p.lElRx = -0.78 - backbeat * 0.26;
      p.rElRx = -0.64 - hpA * 0.20;
      p.lWrRx = backbeat * 0.34;
      p.rWrRx = hpA * 0.26;
      break;
    }

    case "heavy_sub_grind": {
      // Ultra-heavy half-time 80-105 BPM concrete bassline grind (Trench / Razor Wire / ICBM):
      // Deep 2-beat weighted drop on beat 1, thick elastic coil upward, fierce snare recoil on 3!
      const halfDrop = kickDrop(bf * 0.5);
      const halfLag = kickDrop(bf * 0.5 - 0.10);
      const halfHead = kickDrop(bf * 0.5 - 0.18);
      const { s } = applyStep(p, bf, 0.30 * ebmWeight, halfDrop * 1.15 * amp, 0.22, 0.16, 4, 0.18);
      p.hipsRx = 0.14 + halfDrop * 0.22;
      p.hipsRz = s * 0.14;
      p.spineRx = 0.14 + halfLag * 0.18;
      p.chestRx = 0.08 + halfLag * 0.14;
      p.chestRy = s * 0.26;
      p.chestRz = -s * 0.10;
      p.headRx = halfHead * 0.30 - hp * 0.08;
      p.headRy = -s * 0.16 + slowTurn;
      p.lShRx = -0.28 - halfDrop * 0.28;
      p.rShRx = -0.28 - halfDrop * 0.28;
      p.lShRz = -0.26 - halfDrop * 0.14;
      p.rShRz = 0.26 + halfDrop * 0.14;
      p.lElRx = -0.92 - halfLag * 0.34;
      p.rElRx = -0.92 - halfLag * 0.34;
      p.lWrRx = halfLag * 0.30;
      p.rWrRx = halfLag * 0.30;
      break;
    }

    // =========================================================================
    // BRIDGE / DARK ELECTRO / WAREHOUSE GROOVE STYLES (112-130 BPM)
    // =========================================================================

    case "berlin_jack": {
      // Authentic Chicago/Berlin jacking: liquid S-wave undulating from pelvis
      // up through spine -> chest -> head, loose elbows floating near ribs!
      const { s } = applyStep(p, bf, 0.21, kd * amp, 0.24 * fastTight, 0.12, 2, 0.14);
      const j0 = Math.sin(b);
      const j1 = Math.sin(b - 0.55);
      const j2 = Math.sin(b - 1.15);
      const j3 = Math.sin(b - 1.65);
      p.rootZ = j0 * 0.06;
      p.hipsRx = 0.15 * j0 + kd * 0.13;
      p.hipsRz = s * 0.10;
      p.spineRx = 0.08 + 0.17 * j1;
      p.spineRz = -s * 0.07;
      p.chestRx = 0.04 + 0.15 * j2;
      p.chestRy = s * 0.22;
      p.neckRx = 0.08 * j2;
      p.headRx = 0.16 * j3 + kdH * 0.14;
      p.headRy = -s * 0.10 + slowTurn;
      p.lShRx = -0.26 - kdA * 0.20 + j1 * 0.15;
      p.rShRx = -0.26 - kdA * 0.20 - j1 * 0.12;
      p.lShRz = -0.22 + j0 * 0.06;
      p.rShRz = 0.22 - j0 * 0.06;
      p.lElRx = -0.98 - hpA * 0.24;
      p.rElRx = -0.98 - hpA * 0.24;
      p.lElRz = -0.16;
      p.rElRz = 0.16;
      p.lWrRx = hpA * 0.34 - kdA * 0.22;
      p.rWrRx = hpA * 0.34 - kdA * 0.22;
      break;
    }

    case "boiler_room_bob": {
      // Classic Boiler Room / Berghain front-row pocket bounce:
      // Loose knee bounce, 3/4 angle, casual low groove hands keeping time on 2 & 4.
      const { s } = applyStep(p, bf, 0.23, kd * amp, 0.26 * fastTight, 0.12, 2, 0.15);
      p.rootYaw = 0.28 + Math.sin(bar2 + seed) * 0.22;
      p.hipsRx = kd * 0.13;
      p.spineRx = 0.08 + kdS * 0.13;
      p.chestRy = -0.18 + s * 0.20;
      p.chestRz = s * 0.08;
      p.headRx = kdH * 0.22 - hp * 0.08;
      p.headRy = -0.22 + Math.sin(bar + seed) * 0.30;
      const spread = 0.16 + (1 - backbeat) * 0.20;
      p.lShRx = -0.44 - backbeat * 0.18;
      p.rShRx = -0.48 - backbeat * 0.20;
      p.lShRz = -spread;
      p.rShRz = spread;
      p.lElRx = -1.04 + backbeat * 0.22;
      p.rElRx = -1.00 + backbeat * 0.20;
      p.lWrRx = kdA * 0.22 - hpA * 0.24;
      p.rWrRx = kdA * 0.22 - hpA * 0.24;
      break;
    }

    case "minimal_iso": {
      // Ultra-cool Berlin minimal isolation: feet rooted, crisp micro-pops
      // hopping cleanly across left shoulder -> chest -> right shoulder -> head!
      applyStep(p, bf, 0.17, kd * 0.62 * amp, 0.12, 0.08, 4, 0.10);
      const pL = grooveAccent(bf, 0.0, 0.20);
      const pC = grooveAccent(bf, 0.25, 0.20);
      const pR = grooveAccent(bf, 0.50, 0.20);
      const pH = grooveAccent(bf, 0.75, 0.20);
      p.chestRy = (pL - pR) * 0.26;
      p.chestRz = (pR - pL) * 0.14;
      p.chestRx = 0.04 + pC * 0.14;
      p.neckRy = (pR - pL) * 0.16;
      p.headRx = pH * 0.18 + kdH * 0.10;
      p.headRz = (pL - pR) * 0.16;
      p.lShRx = -0.20 - pL * 0.30;
      p.lShRz = -0.20 - pL * 0.18;
      p.lElRx = -0.76 - pL * 0.30;
      p.rShRx = -0.20 - pR * 0.30;
      p.rShRz = 0.20 + pR * 0.18;
      p.rElRx = -0.76 - pR * 0.30;
      break;
    }

    case "detroit_glide": {
      // Cool Detroit electro / dark electro step-glide: sweeping 4-beat skate,
      // lazy hip drag, smooth diagonal low forearm sweep, delayed chill head nod.
      const { s, c } = applyStep(p, bf, 0.16, kw * 0.55 * amp, 0.18, 0.20, 4, 0.16);
      p.rootZ = c * 0.075;
      p.rootYaw = c * 0.20;
      p.hipsRy = -c * 0.18;
      p.hipsRz = -s * 0.12;
      p.spineRz = s * 0.10;
      p.spineRx = Math.sin(h) * 0.06 + kdS * 0.06;
      p.chestRy = s * 0.24;
      p.chestRz = s * 0.08;
      p.neckRz = -s * 0.10;
      p.headRx = kdH * 0.14;
      p.headRy = -s * 0.14 + slowTurn;
      p.headRz = -s * 0.12;
      p.lShRx = -0.24 - Math.sin(bar) * 0.22;
      p.rShRx = -0.24 + Math.sin(bar) * 0.22;
      p.lShRz = -0.20 - Math.max(0, c) * 0.14;
      p.rShRz = 0.20 + Math.max(0, -c) * 0.14;
      p.lElRx = -0.84 - Math.cos(bar - 0.5) * 0.26;
      p.rElRx = -0.84 + Math.cos(bar - 0.5) * 0.26;
      p.lWrRx = Math.sin(bar - 0.9) * 0.32;
      p.rWrRx = -Math.sin(bar - 0.9) * 0.32;
      break;
    }

    case "arm_cross_sway": {
      // Too-cool arms crossed loosely at lower chest, deep rolling hips/shoulders + fierce head-nod
      const { s } = applyStep(p, bf, 0.22, kd * 0.85 * amp, 0.20, 0.14, 4, 0.14);
      p.hipsRz = s * 0.12;
      p.hipsRy = -s * 0.14;
      p.spineRz = -s * 0.08;
      p.chestRz = s * 0.14;
      p.chestRy = s * 0.18;
      p.chestRx = 0.04 + kdC * 0.14;
      p.headRx = kdH * 0.24 - hp * 0.08;
      p.headRz = -s * 0.10;
      p.headRy = slowTurn * 1.4;
      p.lShRx = -0.68 - kdA * 0.08;
      p.lShRz = 0.50;
      p.lElRx = -1.28;
      p.rShRx = -0.68 - kdA * 0.08;
      p.rShRz = -0.50;
      p.rElRx = -1.28;
      break;
    }

    // =========================================================================
    // TECHNO / HARDGROOVE / WAREHOUSE RAVE STYLES (dominant at 128-160 BPM)
    // =========================================================================

    case "berghain_stomp": {
      // Relentless driving Berlin techno stomp:
      // Compact grounded weight-drive straight down through heels (feet stay low!),
      // athletic forward lean, rapid alternating shoulder-roll & compact driving elbows.
      const { s, c } = applyStep(p, bf, 0.26, kd * 0.95 * amp, 0.32 * fastTight, 0.12, 2, 0.16);
      p.hipsRx = -0.04 + kd * 0.18;
      p.spineRx = 0.14 + kdS * 0.15 - hp * 0.06;
      p.spineRy = -s * 0.14;
      p.chestRx = 0.08 + kdC * 0.14 - hp * 0.06;
      p.chestRy = s * 0.28;
      p.chestRz = c * 0.09;
      p.neckRx = 0.04 + kdC * 0.09;
      p.headRx = kdH * 0.24 - hp * 0.08;
      p.headRy = -s * 0.12 + slowTurn;
      p.lShRx = -0.34 - s * 0.28 - kdA * 0.14;
      p.rShRx = -0.34 + s * 0.28 - kdA * 0.14;
      p.lShRz = -0.24 - Math.max(0, -s) * 0.10;
      p.rShRz = 0.24 + Math.max(0, s) * 0.10;
      p.lElRx = -1.24 - kdA * 0.18;
      p.rElRx = -1.24 - kdA * 0.18;
      p.lElRy = 0.22 * s;
      p.rElRy = 0.22 * s;
      p.lWrRx = hpA * 0.28 - kdA * 0.20;
      p.rWrRx = hpA * 0.28 - kdA * 0.20;
      break;
    }

    case "techno_stride": {
      // Authentic compact underground techno heel-toe stride / groove jog:
      // Low center of gravity, quick crisp foot alternation close to floor (no goofy cartoon leaps!),
      // fluid torso counter-twist & compact rhythmic elbows close to ribs!
      const cyc = bf * Math.PI;
      const run = Math.sin(cyc);
      const half = Math.cos(cyc);
      const lHigh = Math.max(0, run) * fastTight;
      const rHigh = Math.max(0, -run) * fastTight;
      p.rootX = Math.sin(bar) * 0.15;
      p.rootZ = half * 0.05;
      p.rootYaw = half * 0.20;
      p.hipsRy = -half * 0.22;
      p.hipsRz = run * 0.09;
      p.lHipRx = -0.20 - lHigh * 0.42 + rHigh * 0.24;
      p.lKneeRx = 0.34 + lHigh * 0.62 + kd * 0.16;
      p.lHipRy = -0.22 * (1 - lHigh) + 0.12 * lHigh;
      p.lAnkRx = lHigh * 0.28 - rHigh * 0.12;
      p.lAnkRy = half * 0.24;
      p.rHipRx = -0.20 - rHigh * 0.42 + lHigh * 0.24;
      p.rKneeRx = 0.34 + rHigh * 0.62 + kd * 0.16;
      p.rHipRy = 0.22 * (1 - rHigh) - 0.12 * rHigh;
      p.rAnkRx = rHigh * 0.28 - lHigh * 0.12;
      p.rAnkRy = -half * 0.24;
      p.spineRx = 0.13 + kdS * 0.09;
      p.chestRy = half * 0.30;
      p.chestRz = -run * 0.08;
      p.headRx = kdH * 0.18;
      p.headRy = -half * 0.14;
      p.lShRx = -0.32 - rHigh * 0.30;
      p.rShRx = -0.32 - lHigh * 0.30;
      p.lShRz = -0.24 - Math.abs(half) * 0.10;
      p.rShRz = 0.24 + Math.abs(half) * 0.10;
      p.lElRx = -1.18 + lHigh * 0.26;
      p.rElRx = -1.18 + rHigh * 0.26;
      p.lWrRy = run * 0.28;
      p.rWrRy = -run * 0.28;
      break;
    }

    case "hakken_step": {
      // Rotterdam / hard-techno hakken (136-160 BPM):
      // Rapid crisp knee pops, forward lean into bass stack, tight boxer-tuck forearms!
      const { s } = applyStep(p, bf, 0.26, kd * amp, 0.44 * fastTight, 0.11, 2, 0.20);
      const kick2 = Math.sin(b * 2);
      p.spineRx = 0.18 + kdS * 0.12;
      p.chestRx = 0.10 + kdC * 0.12;
      p.chestRy = s * 0.28;
      p.chestRz = Math.cos(h) * 0.10;
      p.headRx = 0.08 + kdH * 0.22;
      p.headRy = -s * 0.14;
      p.lShRx = -0.54 - s * 0.26 - kdA * 0.10;
      p.rShRx = -0.54 + s * 0.26 - kdA * 0.10;
      p.lShRz = -0.26;
      p.rShRz = 0.26;
      p.lElRx = -1.48 + kick2 * 0.12;
      p.rElRx = -1.48 - kick2 * 0.12;
      p.lElRy = 0.26;
      p.rElRy = -0.26;
      p.lWrRx = hp * 0.26;
      p.rWrRx = hp * 0.26;
      break;
    }

    case "hat_tick_pump": {
      // Polyrhythmic hardgroove techno: steady half-time hip sway layered with
      // crisp 8th/16th-note hi-hat shoulder & wrist pops!
      const { s } = applyStep(p, bf, 0.20, kw * 0.68 * amp, 0.20 * fastTight, 0.12, 4, 0.12);
      p.hipsRz = s * 0.11;
      p.chestRx = 0.04 + kdC * 0.10;
      p.chestRz = (hp - 0.5) * 0.14 * s;
      p.chestRy = s * 0.18 + g16 * 0.12;
      p.headRx = kdH * 0.16 + hp * 0.12;
      p.lShRx = -0.28 - hp * 0.26;
      p.rShRx = -0.28 - hp * 0.26;
      p.lShRz = -0.20 - g16 * 0.14;
      p.rShRz = 0.20 + g16 * 0.14;
      p.lElRx = -1.12 - hpA * 0.24;
      p.rElRx = -1.12 - hpA * 0.24;
      p.lWrRx = -kdA * 0.26 + hpA * 0.44;
      p.rWrRx = -kdA * 0.26 + hpA * 0.44;
      p.lWrRz = g16 * 0.28;
      p.rWrRz = -g16 * 0.28;
      break;
    }

    case "acid_roll": {
      // Hypnotic rolling 16th-note techno bassline trance: figure-8 forearm & shoulder
      // roll + tight athletic knee pulse + 4-beat forward/back breath.
      applyStep(p, bf, 0.23, kd * amp, 0.24 * fastTight, 0.10, 2, 0.15);
      p.rootZ = Math.sin(bar) * 0.09;
      p.spineRx = 0.10 + kdS * 0.11;
      p.chestRy = Math.sin(h) * 0.26;
      p.chestRz = Math.cos(h) * 0.09;
      p.headRx = kdH * 0.18;
      p.headRy = -Math.sin(h - 0.5) * 0.15;
      p.lShRx = -0.54 + Math.sin(b) * 0.16;
      p.rShRx = -0.54 - Math.sin(b) * 0.16;
      p.lShRz = -0.18 + Math.cos(b) * 0.10;
      p.rShRz = 0.18 - Math.cos(b) * 0.10;
      p.lElRx = -1.20 + Math.cos(b) * 0.30;
      p.rElRx = -1.20 - Math.cos(b) * 0.30;
      p.lElRy = Math.sin(b) * 0.32;
      p.rElRy = -Math.sin(b) * 0.32;
      p.lWrRx = Math.sin(b - 0.6) * 0.32;
      p.rWrRx = -Math.sin(b - 0.6) * 0.32;
      break;
    }

    case "techno_pivot": {
      // Crisp fast techno ankle/heel pivots & compact micro-box step with
      // sharp torso counter-rotation & low balancing forearms!
      const tw = Math.sin(b);
      const step2 = Math.sin(h);
      const bend = 0.22 + kd * 0.26 * amp;
      p.rootX = Math.sin(h) * 0.16;
      p.rootZ = Math.sin(bar) * 0.11;
      p.rootYaw = tw * 0.24;
      p.hipsRy = tw * 0.26;
      p.hipsRz = step2 * 0.10;
      p.lHipRx = -bend * 0.54 - Math.max(0, -step2) * 0.28 * fastTight;
      p.lKneeRx = bend * 0.94 + Math.max(0, -step2) * 0.38 * fastTight;
      p.lHipRy = tw * 0.32;
      p.lHipRz = -0.05 - Math.max(0, -tw) * 0.10;
      p.lAnkRy = -tw * 0.30;
      p.rHipRx = -bend * 0.54 - Math.max(0, step2) * 0.28 * fastTight;
      p.rKneeRx = bend * 0.94 + Math.max(0, step2) * 0.38 * fastTight;
      p.rHipRy = -tw * 0.32;
      p.rHipRz = 0.05 + Math.max(0, tw) * 0.10;
      p.rAnkRy = tw * 0.30;
      p.spineRy = -tw * 0.22;
      p.chestRy = -tw * 0.28;
      p.chestRx = 0.10 + kdC * 0.09;
      p.chestRz = -step2 * 0.09;
      p.headRx = kdH * 0.18;
      p.headRy = tw * 0.16;
      p.lShRx = -0.38 + tw * 0.24;
      p.rShRx = -0.38 - tw * 0.24;
      p.lShRz = -0.24 - hp * 0.10;
      p.rShRz = 0.24 + hp * 0.10;
      p.lElRx = -1.24 + hpA * 0.22;
      p.rElRx = -1.24 - hpA * 0.12;
      p.lWrRz = tw * 0.24;
      p.rWrRz = -tw * 0.24;
      break;
    }

    case "double_drop_surge": {
      // Explosive peak-hour techno tunnel-vision drive (NO overhead hands!)
      const surge = isDrop ? 1.20 : 1.04;
      const { s } = applyStep(p, bf, 0.30, kd * surge * amp, 0.42 * fastTight, 0.14, 2, 0.18);
      p.spineRx = 0.16 + kdS * 0.16;
      p.chestRx = 0.10 + kdC * 0.14;
      p.chestRy = s * 0.30;
      p.chestRz = -s * 0.11;
      p.headRx = kdH * 0.26 - hp * 0.08;
      p.headRy = -s * 0.15;
      p.lShRx = -0.48 - kdA * 0.24 - s * 0.18;
      p.rShRx = -0.48 - kdA * 0.24 + s * 0.18;
      p.lShRz = -0.30 - kdA * 0.10;
      p.rShRz = 0.30 + kdA * 0.10;
      p.lElRx = -1.42 - hpA * 0.16;
      p.rElRx = -1.42 - hpA * 0.16;
      p.lWrRx = kdA * 0.32;
      p.rWrRx = kdA * 0.32;
      break;
    }

    default:
      break;
  }

  // Mirror left/right randomly per dancer so identical moves never read like clones
  if (dir < 0) {
    p.rootX = -p.rootX;
    p.rootYaw = -p.rootYaw;
    p.hipsRy = -p.hipsRy;
    p.hipsRz = -p.hipsRz;
    p.spineRy = -p.spineRy;
    p.spineRz = -p.spineRz;
    p.chestRy = -p.chestRy;
    p.chestRz = -p.chestRz;
    p.neckRy = -p.neckRy;
    p.neckRz = -p.neckRz;
    p.headRy = -p.headRy;
    p.headRz = -p.headRz;

    const swap = (a, bKey) => {
      const tmp = p[a];
      p[a] = p[bKey];
      p[bKey] = tmp;
    };
    swap("lShRx", "rShRx");
    swap("lElRx", "rElRx");
    swap("lWrRx", "rWrRx");
    swap("lHipRx", "rHipRx");
    swap("lKneeRx", "rKneeRx");
    swap("lAnkRx", "rAnkRx");
    const tmpShRz = -p.lShRz; p.lShRz = -p.rShRz; p.rShRz = tmpShRz;
    const tmpShRy = -p.lShRy; p.lShRy = -p.rShRy; p.rShRy = tmpShRy;
    const tmpElRy = -p.lElRy; p.lElRy = -p.rElRy; p.rElRy = tmpElRy;
    const tmpElRz = -p.lElRz; p.lElRz = -p.rElRz; p.rElRz = tmpElRz;
    const tmpWrRy = -p.lWrRy; p.lWrRy = -p.rWrRy; p.rWrRy = tmpWrRy;
    const tmpWrRz = -p.lWrRz; p.lWrRz = -p.rWrRz; p.rWrRz = tmpWrRz;
    const tmpHipRz = -p.lHipRz; p.lHipRz = -p.rHipRz; p.rHipRz = tmpHipRz;
    const tmpHipRy = -p.lHipRy; p.lHipRy = -p.rHipRy; p.rHipRy = tmpHipRy;
    const tmpAnkRy = -p.lAnkRy; p.lAnkRy = -p.rAnkRy; p.rAnkRy = tmpAnkRy;
  }

  clampDanceArms(p);
  return p;
}

/**
 * Arrhythmic burst envelope for yappers: holds dead still for stretches,
 * then flicks erratically on non-tempo prime frequencies!
 */
function yapBurst(t, seed = 0) {
  const s = Math.sin(t * 1.17 + seed) + Math.sin(t * 2.63 + seed * 1.7) * 0.6;
  return s > 0.45 ? 1 : 0;
}

export function sampleSpecialPose(state, timeSec, phaseOffset = 0) {
  const t = timeSec + phaseOffset;
  const p = ZERO();

  switch (state) {
    case "yapper_talk": {
      // Loudly yapping: COMPLETELY STILL straight legs (ZERO beat bounce!)
      // Leaning aggressively into conversation circle, hand cupped near mouth,
      // wild off-beat gesturing arm!
      p.isGrounded = true;
      p.lHipRx = 0; p.lKneeRx = 0; p.rHipRx = 0; p.rKneeRx = 0;
      const burst = yapBurst(t, phaseOffset * 3.1);
      const jib = Math.sin(t * 10.4) * Math.sin(t * 4.37);
      p.hipsRx = 0.08;
      p.spineRx = 0.22;
      p.chestRx = 0.16;
      p.chestRy = 0.16 * jib;
      p.headRx = -0.14 + 0.13 * Math.sin(t * 13.7);
      p.headRy = 0.24 * Math.sin(t * 3.81);
      p.rShRx = -1.88 + jib * 0.16;
      p.rShRz = -0.32;
      p.rElRx = -1.68;
      p.lShRx = burst ? -1.25 + Math.sin(t * 8.9) * 0.56 : -0.45 + Math.sin(t * 3.7) * 0.25;
      p.lShRz = burst ? -0.58 - Math.cos(t * 6.3) * 0.30 : -0.22;
      p.lElRx = burst ? -0.92 + Math.cos(t * 11.2) * 0.52 : -0.68;
      break;
    }

    case "yapper_listen": {
      p.isGrounded = true;
      p.lHipRx = 0; p.lKneeRx = 0; p.rHipRx = 0; p.rKneeRx = 0;
      const oddNod = Math.sin(t * 0.89 + phaseOffset) > 0.72 ? Math.sin(t * 5.3) * 0.14 : 0;
      p.spineRx = 0.10;
      p.chestRx = 0.05;
      p.chestRz = 0.08;
      p.headRz = 0.22;
      p.headRy = -0.18;
      p.headRx = oddNod;
      p.lShRx = -0.62;
      p.lShRz = 0.44;
      p.lElRx = -1.35;
      p.rShRx = -0.62;
      p.rShRz = -0.44;
      p.rElRx = -1.35;
      break;
    }

    case "yapper_lost": {
      // Ring broken: snaps upright confused looking left/right before resuming beat
      p.lHipRx = 0; p.lKneeRx = 0; p.rHipRx = 0; p.rKneeRx = 0;
      p.headRy = Math.sin(t * 5.2) * 0.72;
      p.chestRy = Math.sin(t * 2.4) * 0.28;
      p.lShRx = -0.35;
      p.lShRz = -0.38;
      p.lElRx = -0.82;
      p.rShRx = -0.28;
      p.rShRz = 0.34;
      p.rElRx = -0.78;
      break;
    }

    case "slipping": {
      // Puddle slip stumble! Legs shoot sideways, arms windmill wide for balance
      const wob = Math.sin(t * 14.5);
      p.rootX = wob * 0.14;
      p.hipsRz = wob * 0.18;
      p.spineRx = -0.18;
      p.chestRz = -wob * 0.22;
      p.headRx = -0.12;
      p.lShRx = -0.62 + wob * 0.26;
      p.lShRz = -0.82;
      p.lElRx = -0.42;
      p.rShRx = -0.62 - wob * 0.26;
      p.rShRz = 0.82;
      p.rElRx = -0.42;
      p.lHipRx = -0.28 + wob * 0.22;
      p.lKneeRx = 0.44;
      p.rHipRx = 0.16 - wob * 0.22;
      p.rKneeRx = 0.28;
      break;
    }

    case "pic_taking": {
      // Frozen rigid statue holding bright phone high above crowd (zero bounce!)
      p.lHipRx = 0; p.lKneeRx = 0; p.rHipRx = 0; p.rKneeRx = 0;
      p.spineRx = -0.04;
      p.headRx = -0.16;
      p.rShRx = -2.02;
      p.rShRz = 0.06;
      p.rElRx = -0.20;
      p.lShRx = -1.32;
      p.lShRz = 0.34;
      p.lElRx = -0.68;
      break;
    }

    case "attention_seeking": {
      // Chaotic off-tempo prime-frequency flailing jumps & spinning
      p.isGrounded = false;
      p.jumpY = Math.abs(Math.sin(t * 7.31)) * 0.38;
      p.rootYaw = Math.sin(t * 3.47) * 1.35;
      p.spineRx = -0.10;
      p.chestRx = -0.06;
      p.lShRx = -2.65 + Math.sin(t * 11.7) * 0.42;
      p.rShRx = -2.65 - Math.sin(t * 13.1) * 0.42;
      p.lShRz = -0.72 + Math.sin(t * 8.9) * 0.32;
      p.rShRz = 0.72 - Math.sin(t * 9.7) * 0.32;
      p.lElRx = -0.18;
      p.rElRx = -0.18;
      p.lHipRx = Math.sin(t * 7.31) * 0.42;
      p.lKneeRx = Math.max(0, Math.sin(t * 7.31)) * 0.55;
      p.rHipRx = -Math.sin(t * 7.31) * 0.42;
      p.rKneeRx = Math.max(0, -Math.sin(t * 7.31)) * 0.55;
      break;
    }

    case "drink_spilling": {
      p.rootX = Math.sin(t * 2.13) * 0.16;
      p.spineRz = Math.sin(t * 2.13) * 0.22;
      p.chestRz = Math.sin(t * 2.13 + 0.5) * 0.16;
      p.spineRx = 0.08;
      // Hold glowing amber cup higher/wider while stumbling so it reads over crowd shoulders!
      p.rShRx = -1.68 + Math.sin(t * 5.77) * 0.42;
      p.rShRz = 0.56 + Math.cos(t * 4.13) * 0.28;
      p.rElRx = -0.44;
      p.lShRx = -0.52 + Math.sin(t * 3.19) * 0.30;
      p.lElRx = -0.82;
      const st = Math.sin(t * 4.37);
      p.lHipRx = st * 0.32;
      p.lKneeRx = 0.22 + Math.max(0, st) * 0.30;
      p.rHipRx = -st * 0.32;
      p.rKneeRx = 0.22 + Math.max(0, -st) * 0.30;
      break;
    }

    case "deck_rushing": {
      p.isGrounded = false;
      p.jumpY = Math.abs(Math.sin(t * 10.7)) * 0.08;
      p.spineRx = 0.26;
      p.chestRx = 0.18;
      p.headRx = -0.22;
      const st = Math.sin(t * 10.7);
      p.lShRx = -1.45 + st * 0.35;
      p.rShRx = -1.55 - st * 0.35;
      p.lElRx = -0.48;
      p.rElRx = -0.48;
      p.lHipRx = st * 0.58;
      p.lKneeRx = Math.max(0, -st) * 0.65 + 0.18;
      p.rHipRx = -st * 0.58;
      p.rKneeRx = Math.max(0, st) * 0.65 + 0.18;
      break;
    }

    case "creep_lurk": {
      // Uncomfortable slinking crouch invading personal space, zero beat bounce,
      // head angled sideways leering at target, arms reaching awkwardly forward!
      const creepWalk = Math.sin(t * 3.1);
      p.hipsRx = 0.12;
      p.spineRx = 0.26;
      p.chestRx = 0.16;
      p.chestRy = Math.sin(t * 2.2) * 0.18;
      p.headRx = -0.18;
      p.headRy = Math.sin(t * 1.9) * 0.32;
      p.lShRx = -1.25 + Math.sin(t * 4.3) * 0.18;
      p.lShRz = 0.18;
      p.lElRx = -0.78;
      p.rShRx = -1.32 - Math.sin(t * 3.7) * 0.22;
      p.rShRz = -0.22;
      p.rElRx = -0.68;
      p.lHipRx = -0.24 + creepWalk * 0.14;
      p.lKneeRx = 0.42;
      p.rHipRx = -0.24 - creepWalk * 0.14;
      p.rKneeRx = 0.42;
      break;
    }

    case "harassed_victim": {
      // Victim stiffens completely off-beat, hugs arms tight across chest, leans
      // away anxiously and keeps glancing back over shoulder!
      p.lHipRx = 0; p.lKneeRx = 0; p.rHipRx = 0; p.rKneeRx = 0;
      p.spineRx = -0.12;
      p.chestRz = -0.14;
      p.headRy = -0.62 + Math.sin(t * 3.4) * 0.22;
      p.headRx = 0.08;
      p.lShRx = -0.92;
      p.lShRz = 0.56;
      p.lElRx = -1.48;
      p.rShRx = -0.92;
      p.rShRz = -0.56;
      p.rElRx = -1.48;
      break;
    }

    case "usb_sneak": {
      // Hunched stealthy flanker holding blinking cyan USB stick forward at chest/chin level
      const st = Math.sin(t * 5.6);
      p.spineRx = 0.22;
      p.chestRx = 0.14;
      p.chestRy = Math.sin(t * 2.8) * 0.16;
      p.headRx = -0.18;
      p.headRy = Math.sin(t * 2.1) * 0.42; // nervously scanning sniper/booth
      p.rShRx = -1.42;
      p.rShRz = 0.14;
      p.rElRx = -0.78;
      p.lShRx = -0.58 + st * 0.24;
      p.lElRx = -0.95;
      p.lHipRx = -0.18 + st * 0.28;
      p.lKneeRx = 0.34 + Math.max(0, -st) * 0.32;
      p.rHipRx = -0.18 - st * 0.28;
      p.rKneeRx = 0.34 + Math.max(0, st) * 0.32;
      break;
    }

    case "plow_march": {
      // Heavy oblivious line-cutter bulling straight through the crowd, elbows out!
      const st = Math.sin(t * 6.2);
      p.spineRx = 0.16;
      p.chestRx = 0.08;
      p.chestRy = st * 0.16;
      p.headRx = -0.10;
      p.lShRx = -0.78 + st * 0.28;
      p.lShRz = -0.54;
      p.lElRx = -0.92;
      p.rShRx = -0.78 - st * 0.28;
      p.rShRz = 0.54;
      p.rElRx = -0.92;
      p.lHipRx = st * 0.44;
      p.lKneeRx = Math.max(0, -st) * 0.52 + 0.10;
      p.rHipRx = -st * 0.44;
      p.rKneeRx = Math.max(0, st) * 0.52 + 0.10;
      break;
    }

    case "wired_twitch": {
      // Hyper-energized 4 AM survivor vibrating at 2x tempo, grinding jaw/head, frantic shoulders!
      const z = Math.sin(t * 17.3);
      const z2 = Math.cos(t * 21.7);
      p.hipsRz = z * 0.11;
      p.spineRx = 0.14 + Math.abs(z) * 0.08;
      p.chestRy = z2 * 0.34;
      p.chestRz = -z * 0.14;
      p.headRx = Math.abs(z) * 0.28 - 0.08;
      p.headRy = z * 0.36; // scanning & grinding jaw
      p.lShRx = -0.75 + z * 0.55;
      p.lShRz = -0.45 - Math.abs(z2) * 0.30;
      p.lElRx = -1.35 + z2 * 0.45;
      p.rShRx = -0.75 - z * 0.55;
      p.rShRz = 0.45 + Math.abs(z) * 0.30;
      p.rElRx = -1.35 - z * 0.45;
      p.lHipRx = -0.18 + z * 0.26;
      p.lKneeRx = 0.34 + Math.max(0, -z) * 0.38;
      p.rHipRx = -0.18 - z * 0.26;
      p.rKneeRx = 0.34 + Math.max(0, z) * 0.38;
      break;
    }

    case "mosh_flail": {
      // Brutal spinning windmill drunk bro slamming elbows outward!
      const w = t * 8.6;
      p.isGrounded = false;
      p.jumpY = Math.abs(Math.sin(w)) * 0.14;
      p.rootYaw = Math.sin(t * 4.9) * 1.45;
      p.spineRx = 0.18 + Math.sin(w) * 0.14;
      p.chestRy = Math.cos(w) * 0.42;
      p.lShRx = -1.38 + Math.sin(w) * 1.15;
      p.lShRz = -0.92;
      p.lElRx = -0.32;
      p.rShRx = -1.38 - Math.sin(w) * 1.15;
      p.rShRz = 0.92;
      p.rElRx = -0.32;
      p.lHipRx = Math.sin(w) * 0.44;
      p.lKneeRx = 0.32 + Math.max(0, -Math.sin(w)) * 0.35;
      p.rHipRx = -Math.sin(w) * 0.44;
      p.rKneeRx = 0.32 + Math.max(0, Math.sin(w)) * 0.35;
      break;
    }

    case "plur_bounce": {
      // Bouncy lost festival raver hopping off-beat waving bright hands around head
      const b = t * 9.4;
      p.isGrounded = false;
      p.jumpY = Math.abs(Math.sin(b)) * 0.20;
      p.hipsRz = Math.sin(b * 0.5) * 0.14;
      p.chestRz = -Math.sin(b * 0.5) * 0.14;
      p.headRy = Math.sin(t * 2.7) * 0.48;
      p.headRx = -0.10 + Math.sin(b) * 0.12;
      p.lShRx = -2.1 + Math.sin(b) * 0.36;
      p.lShRz = -0.58;
      p.lElRx = -0.42;
      p.rShRx = -2.1 - Math.sin(b) * 0.36;
      p.rShRz = 0.58;
      p.rElRx = -0.42;
      p.lHipRx = -0.22 + Math.sin(b) * 0.24;
      p.lKneeRx = 0.36;
      p.rHipRx = -0.22 - Math.sin(b) * 0.24;
      p.rKneeRx = 0.36;
      break;
    }

    case "fan_clack": {
      // Right hand raised whipping a giant folding rave fan open/shut sharply off-beat!
      p.lHipRx = 0; p.lKneeRx = 0; p.rHipRx = 0; p.rKneeRx = 0;
      const snap = Math.pow(Math.max(0, Math.sin(t * 7.85)), 4);
      p.spineRx = -0.06;
      p.chestRy = -0.18 + snap * 0.22;
      p.headRy = 0.14;
      p.rShRx = -1.92 - snap * 0.32;
      p.rShRz = 0.42 + snap * 0.28;
      p.rElRx = -0.68 + snap * 0.52;
      p.rWrRx = -0.4 + snap * 0.95;
      p.lShRx = -0.62;
      p.lShRz = 0.28;
      p.lElRx = -1.1;
      break;
    }

    case "doomscroll": {
      // Frozen dead still staring downward at blazing bright phone at chest height
      p.lHipRx = 0; p.lKneeRx = 0; p.rHipRx = 0; p.rKneeRx = 0;
      p.spineRx = 0.14;
      p.chestRx = 0.12;
      p.headRx = 0.42;
      p.lShRx = -0.92;
      p.lShRz = 0.36;
      p.lElRx = -1.28;
      p.rShRx = -0.98;
      p.rShRz = -0.32;
      p.rElRx = -1.26;
      break;
    }

    case "laser_aim": {
      // Leaning slightly back aiming green laser pointer straight up at the sniper perch!
      p.lHipRx = -0.06; p.lKneeRx = 0.12; p.rHipRx = -0.06; p.rKneeRx = 0.12;
      p.spineRx = -0.14;
      p.chestRx = -0.12;
      p.headRx = -0.42;
      p.rShRx = -2.28 + Math.sin(t * 3.8) * 0.08;
      p.rShRz = 0.14 + Math.cos(t * 2.9) * 0.08;
      p.rElRx = -0.16;
      p.lShRx = -0.25;
      p.lShRz = -0.22;
      p.lElRx = -0.65;
      break;
    }

    case "vape_puff": {
      // Alternates raising glowing vape pen to mouth and tilting head back exhaling thick cloud!
      const cyc = (t * 0.55) % 1;
      const inhaling = cyc < 0.42;
      p.lHipRx = -0.08; p.lKneeRx = 0.16; p.rHipRx = -0.08; p.rKneeRx = 0.16;
      if (inhaling) {
        p.spineRx = 0.08;
        p.headRx = 0.14;
        p.rShRx = -1.35;
        p.rShRz = -0.24;
        p.rElRx = -1.55;
      } else {
        p.spineRx = -0.16;
        p.chestRx = -0.12;
        p.headRx = -0.48;
        p.rShRx = -0.92;
        p.rShRz = 0.34;
        p.rElRx = -0.68;
      }
      p.lShRx = -0.22;
      p.lElRx = -0.58;
      break;
    }

    case "floor_score_huddle": {
      // Hunched low staring greedily down at the white-powder ziplock baggie on the floor!
      const bob = Math.sin(t * 5.2);
      p.hipsRx = 0.22;
      p.spineRx = 0.46;
      p.chestRx = 0.32;
      p.headRx = 0.48 + bob * 0.08;
      p.headRy = Math.sin(t * 3.1) * 0.24;
      p.lShRx = -0.85 + bob * 0.14;
      p.lShRz = 0.18;
      p.lElRx = -0.72;
      p.rShRx = -0.92 - bob * 0.14;
      p.rShRz = -0.18;
      p.rElRx = -0.78;
      p.lHipRx = -0.44;
      p.lKneeRx = 0.84;
      p.rHipRx = -0.44;
      p.rKneeRx = 0.84;
      break;
    }

    case "blinded": {
      p.rootX = Math.sin(t * 18) * 0.06;
      p.spineRx = -0.20;
      p.chestRx = -0.14;
      p.headRx = -0.38;
      p.headRy = Math.sin(t * 9) * 0.50;
      p.lShRx = -2.05;
      p.lShRz = 0.48;
      p.lElRx = -1.25;
      p.rShRx = -2.05;
      p.rShRz = -0.48;
      p.rElRx = -1.25;
      applyKneeDip(p, 0.30);
      break;
    }

    case "shaming": {
      p.spineRx = 0.10;
      p.chestRx = 0.08;
      p.chestRy = Math.sin(t * 6.5) * 0.12;
      p.headRx = 0.04;
      p.rShRx = -1.58 + Math.sin(t * 12) * 0.18;
      p.rShRz = 0.05;
      p.rElRx = -0.12;
      p.lShRx = -0.5;
      p.lElRx = -0.9;
      applyKneeDip(p, 0.18);
      break;
    }

    case "escorted": {
      const st = Math.sin(t * 7.5);
      p.spineRx = 0.22;
      p.chestRx = 0.16;
      p.headRx = 0.45;
      p.lShRx = -1.6;
      p.lElRx = -1.2;
      p.rShRx = -1.6;
      p.rElRx = -1.2;
      p.lHipRx = st * 0.36;
      p.lKneeRx = 0.16 + Math.max(0, st) * 0.24;
      p.rHipRx = -st * 0.36;
      p.rKneeRx = 0.16 + Math.max(0, -st) * 0.24;
      break;
    }

    default:
      break;
  }

  return p;
}

/**
 * Apply pose to the 17-bone MGS2 skeleton with exact supporting-foot ground
 * clamping (including hip splay `cos(hipRz)`) and full 3-axis joint articulation.
 */
export function applyPose(rig, pose, blend = 0.5) {
  const lerp = (a, b) => a + (b - a) * blend;
  const bn = rig.bones;

  const th = rig.thighLen || 0.39;
  const sh = rig.shinLen || 0.395;
  const lReach = (th * Math.cos(pose.lHipRx) + sh * Math.cos(pose.lHipRx + pose.lKneeRx)) * Math.cos(pose.lHipRz || 0);
  const rReach = (th * Math.cos(pose.rHipRx) + sh * Math.cos(pose.rHipRx + pose.rKneeRx)) * Math.cos(pose.rHipRz || 0);
  const footGroundOffset = rig.baseBodyY - (th + sh);
  const targetHipsY = Math.max(lReach, rReach) + footGroundOffset + (pose.jumpY || 0);

  bn.hips.position.y = lerp(bn.hips.position.y, targetHipsY);
  bn.hips.position.x = lerp(bn.hips.position.x, pose.rootX);
  bn.hips.position.z = lerp(bn.hips.position.z, pose.rootZ);
  bn.hips.rotation.x = lerp(bn.hips.rotation.x, pose.hipsRx);
  bn.hips.rotation.y = lerp(bn.hips.rotation.y, pose.hipsRy);
  bn.hips.rotation.z = lerp(bn.hips.rotation.z, pose.hipsRz);

  bn.spine.rotation.x = lerp(bn.spine.rotation.x, pose.spineRx);
  bn.spine.rotation.y = lerp(bn.spine.rotation.y, pose.spineRy);
  bn.spine.rotation.z = lerp(bn.spine.rotation.z, pose.spineRz);

  bn.chest.rotation.x = lerp(bn.chest.rotation.x, pose.chestRx);
  bn.chest.rotation.y = lerp(bn.chest.rotation.y, pose.chestRy);
  bn.chest.rotation.z = lerp(bn.chest.rotation.z, pose.chestRz);

  bn.neck.rotation.x = lerp(bn.neck.rotation.x, pose.neckRx);
  bn.neck.rotation.y = lerp(bn.neck.rotation.y, pose.neckRy || 0);
  bn.neck.rotation.z = lerp(bn.neck.rotation.z, pose.neckRz || 0);

  bn.head.rotation.x = lerp(bn.head.rotation.x, pose.headRx);
  bn.head.rotation.y = lerp(bn.head.rotation.y, pose.headRy);
  bn.head.rotation.z = lerp(bn.head.rotation.z, pose.headRz);

  bn.lShoulder.rotation.x = lerp(bn.lShoulder.rotation.x, pose.lShRx);
  bn.lShoulder.rotation.y = lerp(bn.lShoulder.rotation.y, pose.lShRy);
  bn.lShoulder.rotation.z = lerp(bn.lShoulder.rotation.z, pose.lShRz);
  bn.lElbow.rotation.x = lerp(bn.lElbow.rotation.x, pose.lElRx);
  bn.lElbow.rotation.y = lerp(bn.lElbow.rotation.y, pose.lElRy || 0);
  bn.lElbow.rotation.z = lerp(bn.lElbow.rotation.z, pose.lElRz || 0);
  bn.lWrist.rotation.x = lerp(bn.lWrist.rotation.x, pose.lWrRx);
  bn.lWrist.rotation.y = lerp(bn.lWrist.rotation.y, pose.lWrRy || 0);
  bn.lWrist.rotation.z = lerp(bn.lWrist.rotation.z, pose.lWrRz || 0);

  bn.rShoulder.rotation.x = lerp(bn.rShoulder.rotation.x, pose.rShRx);
  bn.rShoulder.rotation.y = lerp(bn.rShoulder.rotation.y, pose.rShRy);
  bn.rShoulder.rotation.z = lerp(bn.rShoulder.rotation.z, pose.rShRz);
  bn.rElbow.rotation.x = lerp(bn.rElbow.rotation.x, pose.rElRx);
  bn.rElbow.rotation.y = lerp(bn.rElbow.rotation.y, pose.rElRy || 0);
  bn.rElbow.rotation.z = lerp(bn.rElbow.rotation.z, pose.rElRz || 0);
  bn.rWrist.rotation.x = lerp(bn.rWrist.rotation.x, pose.rWrRx);
  bn.rWrist.rotation.y = lerp(bn.rWrist.rotation.y, pose.rWrRy || 0);
  bn.rWrist.rotation.z = lerp(bn.rWrist.rotation.z, pose.rWrRz || 0);

  bn.lHip.rotation.x = lerp(bn.lHip.rotation.x, pose.lHipRx);
  bn.lHip.rotation.y = lerp(bn.lHip.rotation.y, pose.lHipRy || 0);
  bn.lHip.rotation.z = lerp(bn.lHip.rotation.z, pose.lHipRz);
  bn.lKnee.rotation.x = lerp(bn.lKnee.rotation.x, pose.lKneeRx);
  const targetLAnk = pose.lAnkRx != null ? pose.lAnkRx : -(pose.lHipRx + pose.lKneeRx) * 0.92;
  bn.lAnkle.rotation.x = lerp(bn.lAnkle.rotation.x, targetLAnk);
  bn.lAnkle.rotation.y = lerp(bn.lAnkle.rotation.y, pose.lAnkRy || 0);

  bn.rHip.rotation.x = lerp(bn.rHip.rotation.x, pose.rHipRx);
  bn.rHip.rotation.y = lerp(bn.rHip.rotation.y, pose.rHipRy || 0);
  bn.rHip.rotation.z = lerp(bn.rHip.rotation.z, pose.rHipRz);
  bn.rKnee.rotation.x = lerp(bn.rKnee.rotation.x, pose.rKneeRx);
  const targetRAnk = pose.rAnkRx != null ? pose.rAnkRx : -(pose.rHipRx + pose.rKneeRx) * 0.92;
  bn.rAnkle.rotation.x = lerp(bn.rAnkle.rotation.x, targetRAnk);
  bn.rAnkle.rotation.y = lerp(bn.rAnkle.rotation.y, pose.rAnkRy || 0);

  if (rig.yawOffset != null) {
    rig.yawOffset = lerp(rig.yawOffset, pose.rootYaw);
  }
}

/**
 * Probabilistic tempo-weighted dance picker:
 *   - Lower tempos (80-115 BPM) strongly weight EBM / Industrial / Darkwave styles
 *   - Mid tempos (115-130 BPM) blend EBM, Berlin jack, minimal iso & dark electro
 *   - Higher tempos (130-160 BPM) strongly weight driving Techno / Hardgroove / Hakken
 */
export function pickNextDance(zone, currentDance = "", bpm = 120, isDrop = false) {
  const pool = MOVE_GROUPS[zone] || MOVE_GROUPS.mid;
  if (pool.length <= 1) return pool[0];

  const effBpm = Math.max(75, Math.min(170, Number(bpm) || 120));
  // 0.0 = pure EBM tempo (<=95 BPM), 1.0 = pure fast techno tempo (>=142 BPM)
  const technoT = smoothstep(95, 142, effBpm);

  let totalW = 0;
  const weights = new Array(pool.length);
  for (let i = 0; i < pool.length; i++) {
    const id = pool[i];
    if (id === currentDance && pool.length > 1) {
      weights[i] = 0;
      continue;
    }
    const meta = DANCE_META[id];
    if (!meta) {
      weights[i] = 0.5;
      totalW += 0.5;
      continue;
    }
    const z = (effBpm - meta.idealBpm) / (meta.spread || 20);
    let w = 0.08 + Math.exp(-0.5 * z * z) * 1.45;
    if (meta.style === "ebm") {
      w *= 0.14 + (1 - technoT) * 2.0;
    } else if (meta.style === "techno") {
      w *= 0.14 + technoT * 2.0;
    } else {
      // hybrid bridges smoothly across 110-130 BPM
      w *= 0.52 + Math.sin(technoT * Math.PI) * 0.96;
    }
    if (isDrop && zone !== "edge") {
      w *= meta.dropBoost || 1.0;
    }
    weights[i] = w;
    totalW += w;
  }

  let r = Math.random() * (totalW || 1);
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i];
  }
  return pool[0];
}
