/**
 * 20 fluid, tempo-locked real underground techno & rave dance styles +
 * unmistakably stiff/off-beat yapper & offender states on the 17-bone MGS2 rig.
 *
 * What eliminates stiffness:
 *   1. Overlapping action / phase lag: motion cascades from pelvis -> spine ->
 *      chest -> neck -> head -> shoulders -> elbows -> wrists (never all in lockstep!).
 *   2. Full 3-axis articulation: torso counter-twist (Ry), hip turnout/swivel
 *      (lHipRy/rHipRy), forearm twists (ElRy/ElRz), wrist waves (WrRy/WrRz),
 *      and neck tilt/turn.
 *   3. Authentic style variety: Berghain stomp, Chicago jack, Melbourne shuffle,
 *      UK cutting shapes, Rotterdam hakken, Detroit glide, EBM industrial piston,
 *      liquid wave, Boiler Room bob, skank step, minimal isolation, acid roll,
 *      footwork box step, polyrhythmic hat tick, dub sub-melt, double-drop surge.
 *   4. Per-dancer variation (energy, mirror sign, subtle stance/improv seed).
 *
 * Visual gameplay rule (MUST KEEP):
 *   - ALL crowd dance arms stay below shoulder/head height (ShRx >= -0.92 rad)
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

export const DANCE_IDS = [
  "berghain_stomp",
  "berlin_jack",
  "melbourne_shuffle",
  "cutting_shapes",
  "hakken_step",
  "detroit_glide",
  "industrial_piston",
  "liquid_wave",
  "boiler_room_bob",
  "skank_step",
  "minimal_iso",
  "acid_roll",
  "knee_drop_bounce",
  "back_groove",
  "two_step_pocket",
  "arm_cross_sway",
  "footwork_box",
  "hat_tick_pump",
  "sub_melt",
  "double_drop_surge",
];

export const MOVE_GROUPS = {
  rail: [
    "berghain_stomp",
    "hakken_step",
    "berlin_jack",
    "industrial_piston",
    "boiler_room_bob",
    "double_drop_surge",
    "cutting_shapes",
    "melbourne_shuffle",
    "knee_drop_bounce",
    "footwork_box",
    "hat_tick_pump",
    "skank_step",
  ],
  mid: [
    "berlin_jack",
    "berghain_stomp",
    "melbourne_shuffle",
    "cutting_shapes",
    "hakken_step",
    "detroit_glide",
    "industrial_piston",
    "liquid_wave",
    "boiler_room_bob",
    "skank_step",
    "minimal_iso",
    "acid_roll",
    "knee_drop_bounce",
    "two_step_pocket",
    "footwork_box",
    "hat_tick_pump",
    "double_drop_surge",
  ],
  edge: [
    "detroit_glide",
    "minimal_iso",
    "sub_melt",
    "arm_cross_sway",
    "back_groove",
    "two_step_pocket",
    "liquid_wave",
    "boiler_room_bob",
    "acid_roll",
    "hat_tick_pump",
  ],
};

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
    lShRy: 0,
    lShRz: -0.13,
    lElRx: -0.32,
    lElRy: 0,
    lElRz: 0,
    lWrRx: 0,
    lWrRy: 0,
    lWrRz: 0,
    rShRx: 0.04,
    rShRy: 0,
    rShRz: 0.13,
    rElRx: -0.32,
    rElRy: 0,
    rElRz: 0,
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
 * strictly reserved for `pic_taker` and `attention_seeker`.
 */
function clampDanceArms(p) {
  p.lShRx = Math.max(-0.90, p.lShRx);
  p.rShRx = Math.max(-0.90, p.rShRx);
}

export function sampleDancePose(danceId, beatFloat, energy = 0.72, isDrop = false, style = null) {
  const p = ZERO();
  const dir = style?.dirSign || 1;
  const vibe = (style?.grooveEnergy || 1.0) * (isDrop ? 1.18 : 1.0);
  const seed = style?.seed || 0;
  const bf = beatFloat;

  // Overlapping action envelopes (hips lead, chest lags, head whips last!)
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
  const backbeat = ph2 >= 0.88 && ph2 <= 1.66 ? kickDrop(ph2 - 1.0) : 0;
  const amp = (0.86 + energy * 0.30) * vibe;

  // Natural subtle phrasing glance once every 8 bars (keeps crowd feeling human)
  const slowTurn = Math.sin(bar2 + seed) * 0.11;

  switch (danceId) {
    case "berghain_stomp": {
      // Heavy grounded Berlin bunker stomp: crushing alternating knee drop, wide
      // shoulder roll, whip-lagged head bang, low driving arms.
      const { s, c } = applyStep(p, bf, 0.28, kd * amp, 0.48, 0.14, 2, 0.18);
      p.hipsRx = -0.06 + kd * 0.22;
      p.spineRx = 0.12 + kdS * 0.18 - hp * 0.08;
      p.spineRy = -s * 0.12;
      p.chestRx = 0.06 + kdC * 0.16 - hp * 0.08;
      p.chestRy = s * 0.28;
      p.chestRz = c * 0.10;
      p.neckRx = 0.04 + kdC * 0.10;
      p.headRx = kdH * 0.26 - hp * 0.10;
      p.headRy = -s * 0.12 + slowTurn;
      p.lShRx = -0.34 - s * 0.34 - kdA * 0.16;
      p.rShRx = -0.34 + s * 0.34 - kdA * 0.16;
      p.lShRz = -0.24 - Math.max(0, -s) * 0.12;
      p.rShRz = 0.24 + Math.max(0, s) * 0.12;
      p.lElRx = -1.28 - kdA * 0.22;
      p.rElRx = -1.28 - kdA * 0.22;
      p.lElRy = 0.24 * s;
      p.rElRy = 0.24 * s;
      p.lWrRx = hpA * 0.32 - kdA * 0.22;
      p.rWrRx = hpA * 0.32 - kdA * 0.22;
      break;
    }

    case "berlin_jack": {
      // Authentic Chicago/Berlin jacking: liquid S-wave undulating from pelvis
      // up through spine -> chest -> head!
      const { s } = applyStep(p, bf, 0.22, kd * amp, 0.28, 0.11, 2, 0.14);
      const j0 = Math.sin(b);
      const j1 = Math.sin(b - 0.55);
      const j2 = Math.sin(b - 1.15);
      const j3 = Math.sin(b - 1.65);
      p.rootZ = j0 * 0.065;
      p.hipsRx = 0.16 * j0 + kd * 0.14;
      p.hipsRz = s * 0.10;
      p.spineRx = 0.08 + 0.18 * j1;
      p.spineRz = -s * 0.07;
      p.chestRx = 0.04 + 0.16 * j2;
      p.chestRy = s * 0.22;
      p.neckRx = 0.08 * j2;
      p.headRx = 0.16 * j3 + kdH * 0.14;
      p.headRy = -s * 0.10 + slowTurn;
      p.lShRx = -0.32 - kdA * 0.22 + j1 * 0.16;
      p.rShRx = -0.32 - kdA * 0.22 - j1 * 0.12;
      p.lShRz = -0.24 + j0 * 0.06;
      p.rShRz = 0.24 - j0 * 0.06;
      p.lElRx = -1.16 - hpA * 0.26;
      p.rElRx = -1.16 - hpA * 0.26;
      p.lElRz = -0.18;
      p.rElRz = 0.18;
      p.lWrRx = hpA * 0.36 - kdA * 0.24;
      p.rWrRx = hpA * 0.36 - kdA * 0.24;
      break;
    }

    case "melbourne_shuffle": {
      // Running-man / heel-toe Melbourne shuffle: snappy stride cycle + outward
      // heel pivots + sweeping low counter-arms.
      const cyc = bf * Math.PI;
      const run = Math.sin(cyc);
      const half = Math.cos(cyc);
      const lHigh = Math.max(0, run);
      const rHigh = Math.max(0, -run);
      const hop = Math.abs(Math.sin(b));
      p.rootX = Math.sin(bar) * 0.22;
      p.rootZ = Math.cos(cyc) * 0.07;
      p.rootYaw = half * 0.24;
      p.hipsRy = -half * 0.22;
      p.hipsRz = run * 0.10;
      p.lHipRx = -0.18 - lHigh * 0.62 + rHigh * 0.36;
      p.lKneeRx = 0.30 + lHigh * 0.88 + hop * 0.16;
      p.lHipRy = -0.26 * (1 - lHigh) + 0.16 * lHigh;
      p.lAnkRx = lHigh * 0.36 - rHigh * 0.16;
      p.lAnkRy = half * 0.30;
      p.rHipRx = -0.18 - rHigh * 0.62 + lHigh * 0.36;
      p.rKneeRx = 0.30 + rHigh * 0.88 + hop * 0.16;
      p.rHipRy = 0.26 * (1 - rHigh) - 0.16 * rHigh;
      p.rAnkRx = rHigh * 0.36 - lHigh * 0.16;
      p.rAnkRy = -half * 0.30;
      p.spineRx = 0.10 + kdS * 0.10;
      p.chestRy = half * 0.32;
      p.chestRz = -run * 0.09;
      p.headRx = kdH * 0.18;
      p.headRy = -half * 0.14;
      // Wide low shuffle arm glide
      p.lShRx = -0.34 - rHigh * 0.38;
      p.rShRx = -0.34 - lHigh * 0.38;
      p.lShRz = -0.32 - Math.abs(half) * 0.14;
      p.rShRz = 0.32 + Math.abs(half) * 0.14;
      p.lElRx = -1.24 + lHigh * 0.36;
      p.rElRx = -1.24 + rHigh * 0.36;
      p.lWrRy = run * 0.32;
      p.rWrRy = -run * 0.32;
      break;
    }

    case "cutting_shapes": {
      // Crisp UK tech-house cutting shapes: rapid double-time scissor heel-toe
      // twists + snappy torso counter-rotation.
      const tw = Math.sin(b);
      const step2 = Math.sin(h);
      const bend = 0.22 + kd * 0.30 * amp;
      p.rootX = Math.sin(h) * 0.20;
      p.rootZ = Math.cos(b) * 0.06;
      p.rootYaw = tw * 0.28;
      p.hipsRy = tw * 0.28;
      p.hipsRz = step2 * 0.12;
      p.lHipRx = -bend * 0.56 - Math.max(0, -step2) * 0.38;
      p.lKneeRx = bend * 0.96 + Math.max(0, -step2) * 0.52;
      p.lHipRy = tw * 0.36;
      p.lHipRz = -0.06 - Math.max(0, -tw) * 0.14;
      p.lAnkRy = -tw * 0.34;
      p.rHipRx = -bend * 0.56 - Math.max(0, step2) * 0.38;
      p.rKneeRx = bend * 0.96 + Math.max(0, step2) * 0.52;
      p.rHipRy = -tw * 0.36;
      p.rHipRz = 0.06 + Math.max(0, tw) * 0.14;
      p.rAnkRy = tw * 0.34;
      p.spineRy = -tw * 0.24;
      p.chestRy = -tw * 0.30;
      p.chestRx = 0.08 + kdC * 0.10;
      p.chestRz = -step2 * 0.10;
      p.headRx = kdH * 0.18;
      p.headRy = tw * 0.16;
      p.lShRx = -0.44 + tw * 0.28;
      p.rShRx = -0.44 - tw * 0.28;
      p.lShRz = -0.26 - hp * 0.14;
      p.rShRz = 0.26 + hp * 0.14;
      p.lElRx = -1.32 + hpA * 0.28;
      p.rElRx = -1.32 - hpA * 0.12;
      p.lWrRz = tw * 0.26;
      p.rWrRz = -tw * 0.26;
      break;
    }

    case "hakken_step": {
      // Rotterdam/hard-techno hakken: frantic sharp knee drive, forward lean,
      // ankle pops, tight rhythmic boxer-tuck elbows!
      const { s } = applyStep(p, bf, 0.28, kd * amp, 0.62, 0.13, 2, 0.22);
      const kick2 = Math.sin(b * 2);
      p.spineRx = 0.18 + kdS * 0.14;
      p.chestRx = 0.10 + kdC * 0.14;
      p.chestRy = s * 0.30;
      p.chestRz = Math.cos(h) * 0.12;
      p.headRx = 0.08 + kdH * 0.24;
      p.headRy = -s * 0.14;
      p.lShRx = -0.58 - s * 0.30 - kdA * 0.10;
      p.rShRx = -0.58 + s * 0.30 - kdA * 0.10;
      p.lShRz = -0.28;
      p.rShRz = 0.28;
      p.lElRx = -1.52 + kick2 * 0.14;
      p.rElRx = -1.52 - kick2 * 0.14;
      p.lElRy = 0.28;
      p.rElRy = -0.28;
      p.lWrRx = hp * 0.28;
      p.rWrRx = hp * 0.28;
      break;
    }

    case "detroit_glide": {
      // Cool Detroit electro/minimal step-glide: sweeping 4-beat skate, lazy hip
      // drag, smooth diagonal forearm sweep, delayed chill head nod.
      const { s, c } = applyStep(p, bf, 0.16, kw * 0.55 * amp, 0.20, 0.22, 4, 0.16);
      p.rootZ = c * 0.08;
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
      // Smooth low counter-glide forearms
      p.lShRx = -0.28 - Math.sin(bar) * 0.24;
      p.rShRx = -0.28 + Math.sin(bar) * 0.24;
      p.lShRz = -0.22 - Math.max(0, c) * 0.16;
      p.rShRz = 0.22 + Math.max(0, -c) * 0.16;
      p.lElRx = -0.96 - Math.cos(bar - 0.5) * 0.28;
      p.rElRx = -0.96 + Math.cos(bar - 0.5) * 0.28;
      p.lWrRx = Math.sin(bar - 0.9) * 0.34;
      p.rWrRx = -Math.sin(bar - 0.9) * 0.34;
      break;
    }

    case "industrial_piston": {
      // EBM / industrial techno: razor-sharp mechanical rib-level arm pistons +
      // locked fierce side-drop shoulder pops & crisp neck snaps!
      const { s } = applyStep(p, bf, 0.24, kd * amp, 0.34, 0.09, 2, 0.10);
      const snap = Math.tanh(Math.sin(h) * 3.4); // crisp robotic stop-pop!
      const snapLag = Math.tanh(Math.sin(h - 0.38) * 3.4);
      p.spineRx = 0.10 + kd * 0.14;
      p.chestRy = snap * 0.24;
      p.chestRz = -snapLag * 0.12;
      p.neckRy = -snapLag * 0.14;
      p.headRx = kdH * 0.22;
      p.headRy = snapLag * 0.18;
      p.lShRx = -0.46 - snap * 0.38;
      p.rShRx = -0.46 + snap * 0.38;
      p.lShRz = -0.18;
      p.rShRz = 0.18;
      p.lElRx = -1.42 + snap * 0.26;
      p.rElRx = -1.42 - snap * 0.26;
      p.lWrRy = snap * 0.42;
      p.rWrRy = -snap * 0.42;
      p.rootYaw = s * 0.09;
      break;
    }

    case "liquid_wave": {
      // Hypnotic continuous sine wave propagating sideways & front-to-back across
      // pelvis -> spine -> chest -> shoulders -> forearms -> wrists (hands stay LOW!).
      const { s } = applyStep(p, bf, 0.18, kw * 0.6 * amp, 0.20, 0.16, 4, 0.12);
      const w0 = Math.sin(h);
      const w1 = Math.sin(h - 0.65);
      const w2 = Math.sin(h - 1.30);
      const w3 = Math.sin(h - 1.95);
      const w4 = Math.sin(h - 2.60);
      p.hipsRz = -w0 * 0.14;
      p.hipsRy = Math.cos(bar) * 0.18;
      p.spineRz = w1 * 0.12;
      p.spineRx = Math.sin(b - 0.4) * 0.08 + kw * 0.06;
      p.chestRz = w2 * 0.14;
      p.chestRx = Math.sin(b - 1.0) * 0.08;
      p.neckRz = -w2 * 0.12;
      p.headRz = -w3 * 0.16;
      p.headRx = kdH * 0.12;
      p.headRy = Math.cos(bar) * 0.20;
      p.lShRx = -0.46 + w2 * 0.18;
      p.rShRx = -0.46 - w2 * 0.18;
      p.lShRz = -0.34 - Math.abs(w2) * 0.20;
      p.rShRz = 0.34 + Math.abs(w2) * 0.20;
      p.lElRx = -1.04 + w3 * 0.36;
      p.rElRx = -1.04 - w3 * 0.36;
      p.lElRz = w3 * 0.22;
      p.rElRz = w3 * 0.22;
      p.lWrRx = w4 * 0.45;
      p.rWrRx = -w4 * 0.45;
      p.lWrRz = w4 * 0.32;
      p.rWrRz = w4 * 0.32;
      p.hipsRx = s * 0.04;
      break;
    }

    case "boiler_room_bob": {
      // Classic Boiler Room front-row dancer: deep loose knee bounce, 3/4 glance
      // toward camera/friends, low rhythmic clap/finger pump on 2 & 4.
      const { s } = applyStep(p, bf, 0.24, kd * amp, 0.30, 0.13, 2, 0.15);
      p.rootYaw = 0.28 + Math.sin(bar2 + seed) * 0.22;
      p.hipsRx = kd * 0.14;
      p.spineRx = 0.08 + kdS * 0.14;
      p.chestRy = -0.18 + s * 0.20;
      p.chestRz = s * 0.08;
      p.headRx = kdH * 0.22 - hp * 0.08;
      p.headRy = -0.22 + Math.sin(bar + seed) * 0.32;
      // Casual loose low groove with subtle chest-level bounce on 2 & 4
      const spread = 0.14 + (1 - backbeat) * 0.26;
      p.lShRx = -0.58 - backbeat * 0.18;
      p.rShRx = -0.62 - backbeat * 0.20;
      p.lShRz = spread;
      p.rShRz = -spread;
      p.lElRx = -1.24 + backbeat * 0.24;
      p.rElRx = -1.20 + backbeat * 0.22;
      p.lWrRx = kdA * 0.22 - hpA * 0.24;
      p.rWrRx = kdA * 0.22 - hpA * 0.24;
      break;
    }

    case "skank_step": {
      // UK rave / dub-techno skank: snappy leaning hip-tilt, criss-crossing
      // low forearm slices, alternating lifted kick-outs!
      const { s } = applyStep(p, bf, 0.26, kd * amp, 0.44, 0.16, 2, 0.24);
      const cross = Math.sin(h - 0.15);
      p.hipsRz = -s * 0.14;
      p.spineRz = s * 0.12;
      p.spineRx = 0.12 + kdS * 0.10;
      p.chestRy = s * 0.32;
      p.headRx = kdH * 0.20;
      p.headRz = -s * 0.12;
      p.lShRx = -0.56 - Math.max(0, cross) * 0.22;
      p.rShRx = -0.56 - Math.max(0, -cross) * 0.22;
      p.lShRz = -0.24 + cross * 0.56;
      p.rShRz = 0.24 - cross * 0.56;
      p.lElRx = -1.28 + hpA * 0.28;
      p.rElRx = -1.28 - hpA * 0.28;
      p.lWrRz = cross * 0.30;
      p.rWrRz = -cross * 0.30;
      break;
    }

    case "minimal_iso": {
      // Ultra-cool Berlin minimal isolation: feet stay solidly planted, crisp
      // micro-pops hop sequentially from left shoulder -> chest -> right shoulder -> head!
      applyStep(p, bf, 0.18, kd * 0.65 * amp, 0.14, 0.08, 4, 0.10);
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
      p.lShRx = -0.26 - pL * 0.34;
      p.lShRz = -0.22 - pL * 0.20;
      p.lElRx = -0.92 - pL * 0.32;
      p.rShRx = -0.26 - pR * 0.34;
      p.rShRz = 0.22 + pR * 0.20;
      p.rElRx = -0.92 - pR * 0.32;
      break;
    }

    case "acid_roll": {
      // Hypnotic acid-techno forearm figure-8 roll + rolling torso twist + 4-beat surge
      applyStep(p, bf, 0.24, kd * amp, 0.30, 0.11, 2, 0.16);
      p.rootZ = Math.sin(bar) * 0.11;
      p.spineRx = 0.08 + kdS * 0.12;
      p.chestRy = Math.sin(h) * 0.28;
      p.chestRz = Math.cos(h) * 0.10;
      p.headRx = kdH * 0.18;
      p.headRy = -Math.sin(h - 0.5) * 0.16;
      p.lShRx = -0.62 + Math.sin(b) * 0.18;
      p.rShRx = -0.62 - Math.sin(b) * 0.18;
      p.lShRz = -0.18 + Math.cos(b) * 0.12;
      p.rShRz = 0.18 - Math.cos(b) * 0.12;
      p.lElRx = -1.26 + Math.cos(b) * 0.36;
      p.rElRx = -1.26 - Math.cos(b) * 0.36;
      p.lElRy = Math.sin(b) * 0.35;
      p.rElRy = -Math.sin(b) * 0.35;
      p.lWrRx = Math.sin(b - 0.6) * 0.35;
      p.rWrRx = -Math.sin(b - 0.6) * 0.35;
      break;
    }

    case "knee_drop_bounce": {
      // Deep warehouse squat-pulse dipping hard on kicks 1 & 3, springing out sideways on 2 & 4
      const accent = Math.cos(bar) > 0 ? 1.25 : 0.85;
      const { s } = applyStep(p, bf, 0.34, kd * accent * amp, 0.36, 0.16, 4, 0.22);
      p.hipsRx = 0.12 + kd * 0.18 * accent;
      p.spineRx = 0.14 + kdS * 0.16;
      p.chestRx = 0.08 + kdC * 0.12;
      p.chestRy = s * 0.24;
      p.headRx = kdH * 0.22;
      p.headRy = -s * 0.14;
      p.lShRx = -0.42 - kdA * 0.26;
      p.rShRx = -0.42 - kdA * 0.26;
      p.lShRz = -0.32 - kdA * 0.14;
      p.rShRz = 0.32 + kdA * 0.14;
      p.lElRx = -1.12 - kdA * 0.28;
      p.rElRx = -1.12 - kdA * 0.28;
      break;
    }

    case "back_groove": {
      // Angled 3/4 side-profile pocket groove glancing diagonally over shoulder
      const { s } = applyStep(p, bf, 0.20, kd * amp, 0.26, 0.12, 2, 0.14);
      p.rootYaw = 0.72 + Math.sin(bar2 + seed) * 0.20;
      p.hipsRz = s * 0.12;
      p.hipsRy = -s * 0.16;
      p.chestRy = -0.34 + s * 0.18;
      p.chestRx = 0.06 + kdC * 0.12;
      p.neckRy = -0.18;
      p.headRy = -0.26 + Math.sin(bar) * 0.14;
      p.headRx = kdH * 0.18;
      p.lShRx = -0.28 - kdA * 0.22;
      p.rShRx = -0.32 + s * 0.28;
      p.lShRz = -0.22;
      p.rShRz = 0.24;
      p.lElRx = -1.12 - hpA * 0.20;
      p.rElRx = -1.04 + s * 0.20;
      break;
    }

    case "two_step_pocket": {
      // Silky 4-beat club two-step: big hip pendulum + rib counter-slide + low palm scoops
      const { s, c } = applyStep(p, bf, 0.22, kd * amp, 0.34, 0.22, 4, 0.18);
      p.hipsRz = s * 0.14;
      p.hipsRy = -s * 0.20;
      p.spineRz = -s * 0.12;
      p.chestRy = s * 0.28;
      p.chestRx = 0.04 + kdC * 0.10;
      p.neckRz = -s * 0.10;
      p.headRx = kdH * 0.16;
      p.headRz = -s * 0.12;
      p.headRy = -s * 0.12 + slowTurn;
      p.lShRx = -0.30 - Math.max(0, s) * 0.28 - kdA * 0.10;
      p.rShRx = -0.30 - Math.max(0, -s) * 0.28 - kdA * 0.10;
      p.lShRz = -0.24 - Math.max(0, c) * 0.10;
      p.rShRz = 0.24 + Math.max(0, -c) * 0.10;
      p.lElRx = -1.08 - hpA * 0.24;
      p.rElRx = -1.08 - hpA * 0.24;
      p.lWrRx = hpA * 0.34;
      p.rWrRx = hpA * 0.34;
      break;
    }

    case "arm_cross_sway": {
      // Too-cool arms crossed at chest, deep rolling hips/shoulders + fierce head-nod
      const { s } = applyStep(p, bf, 0.24, kd * amp, 0.28, 0.14, 4, 0.14);
      p.hipsRz = s * 0.12;
      p.hipsRy = -s * 0.14;
      p.spineRz = -s * 0.08;
      p.chestRz = s * 0.14;
      p.chestRy = s * 0.18;
      p.chestRx = 0.04 + kdC * 0.14;
      p.headRx = kdH * 0.24 - hp * 0.08;
      p.headRz = -s * 0.10;
      p.headRy = slowTurn * 1.4;
      p.lShRx = -0.74 - kdA * 0.08;
      p.lShRz = 0.52;
      p.lElRx = -1.32;
      p.rShRx = -0.74 - kdA * 0.08;
      p.rShRz = -0.52;
      p.rElRx = -1.32;
      break;
    }

    case "footwork_box": {
      // Chicago footwork-inspired quick 4-corner box step with crisp ankle swivels
      const boxX = Math.sin(h) * 0.22;
      const boxZ = Math.sin(bar) * 0.18;
      const { s } = applyStep(p, bf, 0.24, kd * amp, 0.42, 0.08, 1, 0.22);
      p.rootX = boxX;
      p.rootZ = boxZ;
      p.rootYaw = Math.cos(bar) * 0.22;
      p.hipsRy = -s * 0.26;
      p.lAnkRy = s * 0.24;
      p.rAnkRy = -s * 0.24;
      p.spineRx = 0.12 + kdS * 0.10;
      p.chestRy = s * 0.30;
      p.headRx = kdH * 0.16;
      p.headRy = -s * 0.16;
      p.lShRx = -0.36 + s * 0.26;
      p.rShRx = -0.36 - s * 0.26;
      p.lShRz = -0.26;
      p.rShRz = 0.26;
      p.lElRx = -1.16 - hpA * 0.20;
      p.rElRx = -1.16 + hpA * 0.20;
      break;
    }

    case "hat_tick_pump": {
      // Polyrhythmic: lazy half-time pelvis sway layered with jittering hi-hat wrist/shoulder pops!
      const { s } = applyStep(p, bf, 0.20, kw * 0.7 * amp, 0.24, 0.13, 4, 0.12);
      p.hipsRz = s * 0.11;
      p.chestRx = 0.04 + kdC * 0.10;
      p.chestRz = (hp - 0.5) * 0.14 * s;
      p.chestRy = s * 0.18 + g16 * 0.12;
      p.headRx = kdH * 0.16 + hp * 0.12;
      p.lShRx = -0.30 - hp * 0.28;
      p.rShRx = -0.30 - hp * 0.28;
      p.lShRz = -0.22 - g16 * 0.14;
      p.rShRz = 0.22 + g16 * 0.14;
      p.lElRx = -1.16 - hpA * 0.26;
      p.rElRx = -1.16 - hpA * 0.26;
      p.lWrRx = -kdA * 0.28 + hpA * 0.48;
      p.rWrRx = -kdA * 0.28 + hpA * 0.48;
      p.lWrRz = g16 * 0.30;
      p.rWrRz = -g16 * 0.30;
      break;
    }

    case "sub_melt": {
      // Deep dub-techno / hypnotic trance sway: melting knees, head tilted back
      // rolling slowly side-to-side, draped fluid low arms.
      const { s } = applyStep(p, bf, 0.22, kw * 0.65 * amp, 0.14, 0.16, 4, 0.10);
      const roll = Math.sin(bar - 0.6);
      p.hipsRz = -s * 0.14;
      p.spineRz = roll * 0.14;
      p.spineRx = -0.06 + kw * 0.10;
      p.chestRz = Math.sin(bar - 1.1) * 0.12;
      p.chestRx = -0.05 + kw * 0.08;
      p.neckRx = -0.10;
      p.headRx = -0.14 + Math.sin(b - 0.9) * 0.12;
      p.headRz = -Math.sin(bar - 1.4) * 0.22;
      p.headRy = Math.cos(bar2 + seed) * 0.28;
      p.lShRx = -0.18 + Math.sin(bar) * 0.14;
      p.rShRx = -0.18 - Math.sin(bar) * 0.14;
      p.lShRz = -0.20 - Math.abs(roll) * 0.12;
      p.rShRz = 0.20 + Math.abs(roll) * 0.12;
      p.lElRx = -0.68 - kw * 0.18;
      p.rElRx = -0.68 - kw * 0.18;
      p.lWrRx = Math.sin(bar - 1.2) * 0.28;
      p.rWrRx = -Math.sin(bar - 1.2) * 0.28;
      break;
    }

    case "double_drop_surge": {
      // Explosive peak-hour low-elbow double stomp (NO overhead hands!)
      const surge = isDrop ? 1.24 : 1.05;
      const { s } = applyStep(p, bf, 0.32, kd * surge * amp, 0.56, 0.18, 2, 0.22);
      p.spineRx = 0.14 + kdS * 0.18;
      p.chestRx = 0.10 + kdC * 0.16;
      p.chestRy = s * 0.32;
      p.chestRz = -s * 0.12;
      p.headRx = kdH * 0.28 - hp * 0.10;
      p.headRy = -s * 0.16;
      p.lShRx = -0.52 - kdA * 0.26 - s * 0.20;
      p.rShRx = -0.52 - kdA * 0.26 + s * 0.20;
      p.lShRz = -0.34 - kdA * 0.10;
      p.rShRz = 0.34 + kdA * 0.10;
      p.lElRx = -1.46 - hpA * 0.16;
      p.rElRx = -1.46 - hpA * 0.16;
      p.lWrRx = kdA * 0.34;
      p.rWrRx = kdA * 0.34;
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

export function pickNextDance(zone, currentDance) {
  const pool = MOVE_GROUPS[zone] || MOVE_GROUPS.mid;
  if (pool.length <= 1) return pool[0];
  let next = currentDance;
  for (let i = 0; i < 6 && next === currentDance; i++) {
    next = pool[Math.floor(Math.random() * pool.length)];
  }
  return next;
}
