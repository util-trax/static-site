/**
 * 16 tempo-locked authentic underground/Berlin techno dance moves +
 * unmistakably non-dancing yapper / offender states using the full 17-bone
 * MGS2 skinned rig.
 *
 * Key visual principle:
 *   - DANCERS drop DOWN into every kick (grounded knee flexion + hip drop +
 *     sharp head/shoulder snap, supporting boot planted flat on y = 0!).
 *   - YAPPERS lock their knees straight, stop bouncing with the tempo, turn
 *     sideways face-to-face, and hold rigid or erratically stop-start poses
 *     completely ignoring the beat.
 *
 * Right-handed rig rotation convention (character faces +Z):
 *   - Spine/Chest/Neck/Head: +rx = lean/nod forward (+Z), -rx = lean back
 *   - Arms (hanging -Y):     -rx = raise forward/up (+Z), -rz on L / +rz on R = lift out
 *   - Elbows (hanging -Y):   -rx = bend forearm forward/up
 *   - Hips (hanging -Y):     -rx = swing thigh forward (+Z), +rx = swing leg back
 *   - Knees (hanging -Y):    +rx = bend shin backward (-Z) (anatomical flexion!)
 *   - Ankles:                -rx = toe up, +rx = toe down
 */

const TAU = Math.PI * 2;

export const DANCE_IDS = [
  "berlin_jack",
  "berghain_stomp",
  "two_step_groove",
  "shoulder_iso",
  "head_lock",
  "shuffle_cut",
  "hakken_step",
  "wave_groove",
  "wrist_flick",
  "arm_cross_nod",
  "side_profile_roll",
  "double_drop_step",
  "acid_roll",
  "wallflower_pocket",
  "beat_clap",
  "hat_tick",
];

export const MOVE_GROUPS = {
  rail: [
    "berghain_stomp",
    "berlin_jack",
    "hakken_step",
    "double_drop_step",
    "wrist_flick",
    "hat_tick",
    "beat_clap",
    "head_lock",
  ],
  mid: [
    "berlin_jack",
    "two_step_groove",
    "berghain_stomp",
    "shoulder_iso",
    "shuffle_cut",
    "hakken_step",
    "wave_groove",
    "double_drop_step",
    "wrist_flick",
    "acid_roll",
    "side_profile_roll",
    "hat_tick",
    "beat_clap",
  ],
  edge: [
    "head_lock",
    "arm_cross_nod",
    "wallflower_pocket",
    "two_step_groove",
    "shoulder_iso",
    "wave_groove",
    "side_profile_roll",
    "hat_tick",
  ],
};

function ZERO() {
  return {
    rootX: 0,
    rootZ: 0,
    jumpY: 0, // Explicit airborne jump offset (only used for attention_seeker)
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
    headRx: 0,
    headRy: 0,
    headRz: 0,
    lShRx: 0.04,
    lShRy: 0,
    lShRz: -0.11,
    lElRx: -0.26,
    lWrRx: 0,
    rShRx: 0.04,
    rShRy: 0,
    rShRz: 0.11,
    rElRx: -0.26,
    rWrRx: 0,
    lHipRx: 0,
    lHipRz: 0,
    lKneeRx: 0,
    lAnkRx: null, // null = auto keep planted foot flat
    rHipRx: 0,
    rHipRz: 0,
    rKneeRx: 0,
    rAnkRx: null,
    // Compat flag
    isGrounded: true,
  };
}

/**
 * Punchy grounded weight drop hitting RIGHT ON the kick transient:
 *   ph=0.00 -> already dropping fast
 *   ph=0.09 -> 1.0 (bottom of squat/nod right inside the kick drum!)
 *   ph=0.50 -> ~0.08 (rebounded cleanly onto the offbeat hi-hat!)
 *   ph=0.70..1.00 -> coiled tall ready for the next kick.
 */
function kickDrop(beatFloat) {
  const ph = ((beatFloat % 1) + 1) % 1;
  if (ph < 0.09) return Math.sin((ph / 0.09) * (Math.PI * 0.5));
  const t = (ph - 0.09) / 0.54;
  if (t >= 1) return 0;
  return Math.pow(Math.cos(t * Math.PI * 0.5), 1.55);
}

/** Sharp crisp impulse on the offbeat "&" hi-hat (ph ~ 0.50). */
function hatPop(beatFloat) {
  const ph = ((beatFloat % 1) + 1) % 1;
  const d = Math.abs(ph - 0.5);
  return d < 0.22 ? Math.pow(Math.cos((d / 0.22) * (Math.PI * 0.5)), 2.0) : 0;
}

/** Smooth alternating step polarity locked strictly to integer beats (-1 / +1). */
function stepWave(beatFloat, periodBeats = 2) {
  return Math.sin((beatFloat / periodBeats) * TAU);
}

/**
 * Authentic in-place left-foot / right-foot techno stepping pattern:
 *   - Beat 1 & 3: weight shifts LEFT, left foot plants absorbing the kick dip,
 *     RIGHT knee/foot visibly lifts & taps in place!
 *   - Beat 2 & 4: weight shifts RIGHT, right foot plants absorbing the kick dip,
 *     LEFT knee/foot visibly lifts & taps in place!
 */
function applyStep(p, beatFloat, baseBend, kd, liftAmt = 0.28, swayX = 0.10, periodBeats = 2) {
  const s = Math.sin((beatFloat / periodBeats) * TAU); // +1 on L, -1 on R
  const lLift = Math.max(0, -s); // lifts L foot while R supports
  const rLift = Math.max(0, s);  // lifts R foot while L supports
  const lPlant = Math.max(0, baseBend + kd * 0.42);
  const rPlant = Math.max(0, baseBend + kd * 0.42);

  // Supporting leg absorbs kick; stepping leg bends forward/up clearly off the floor!
  p.lHipRx = -lPlant * 0.48 - lLift * liftAmt * 0.85;
  p.lKneeRx = lPlant * 0.88 + lLift * liftAmt * 1.15;
  p.rHipRx = -rPlant * 0.48 - rLift * liftAmt * 0.85;
  p.rKneeRx = rPlant * 0.88 + rLift * liftAmt * 1.15;
  p.lAnkRx = lLift > 0.25 ? lLift * 0.34 : null;
  p.rAnkRx = rLift > 0.25 ? rLift * 0.34 : null;
  p.rootX = -s * swayX;
  p.hipsRz = s * 0.06;
  return s;
}

/**
 * Convenience helper to apply matched grounded double-leg knee flexion (used by
 * reactions like blinded/shaming).
 */
function applyKneeDip(p, bend, lExtra = 0, rExtra = 0) {
  const lb = Math.max(0, bend + lExtra);
  const rb = Math.max(0, bend + rExtra);
  p.lHipRx = -lb * 0.54;
  p.lKneeRx = lb;
  p.rHipRx = -rb * 0.54;
  p.rKneeRx = rb;
}

export function sampleDancePose(danceId, beatFloat, energy = 0.72, isDrop = false) {
  const p = ZERO();
  const kd = kickDrop(beatFloat);
  const hp = hatPop(beatFloat);
  const b = beatFloat * TAU;
  const h = beatFloat * Math.PI; // 2-beat cycle (L on 1, R on 2)
  const bar = beatFloat * (Math.PI * 0.5); // 4-beat cycle
  const ph2 = ((beatFloat % 2) + 2) % 2;
  const amp = 0.85 + energy * 0.28 + (isDrop ? 0.24 : 0);

  // Beat 2 and 4 clap / snare emphasis
  const onBackbeat = ph2 >= 0.92 && ph2 <= 1.62 ? kickDrop(ph2 - 1.0) : 0;

  switch (danceId) {
    case "berlin_jack": {
      // Iconic grounded warehouse techno jack + crisp in-place L/R stepping (elbows LOW!)
      const s = applyStep(p, beatFloat, 0.22, kd * amp, 0.28, 0.09);
      p.hipsRx = -0.04 + kd * 0.20;
      p.spineRx = 0.06 + kd * 0.16 - hp * 0.10;
      p.chestRx = 0.04 + kd * 0.12 - hp * 0.08;
      p.chestRy = s * 0.14;
      p.headRx = kd * 0.14 - hp * 0.08;
      p.lShRx = -0.28 - kd * 0.16;
      p.rShRx = -0.28 - kd * 0.16;
      p.lShRz = -0.20;
      p.rShRz = 0.20;
      p.lElRx = -1.18 - kd * 0.16;
      p.rElRx = -1.18 - kd * 0.16;
      p.lWrRx = hp * 0.24 - kd * 0.18;
      p.rWrRx = hp * 0.24 - kd * 0.18;
      break;
    }

    case "berghain_stomp": {
      // Heavy alternating planted L/R stomp in place on 1-2-3-4 (arms tucked low!)
      const s = applyStep(p, beatFloat, 0.26, kd * amp, 0.44, 0.11);
      p.hipsRz = s * 0.08;
      p.spineRx = 0.12 + kd * 0.12;
      p.chestRx = 0.08 + kd * 0.10;
      p.chestRy = s * 0.18;
      p.headRx = 0.04 + kd * 0.16;
      p.lShRx = -0.34 - s * 0.26 - kd * 0.10;
      p.rShRx = -0.34 + s * 0.26 - kd * 0.10;
      p.lShRz = -0.18;
      p.rShRz = 0.18;
      p.lElRx = -1.28;
      p.rElRx = -1.28;
      break;
    }

    case "two_step_groove": {
      // Smooth 4-beat two-step: L-L, R-R weight transfer + foot taps in place
      const s = applyStep(p, beatFloat, 0.20, kd * amp, 0.30, 0.18, 4);
      p.hipsRz = s * 0.10;
      p.hipsRy = -s * 0.14;
      p.spineRz = -s * 0.08;
      p.chestRy = s * 0.16;
      p.chestRx = 0.04 + kd * 0.08;
      p.headRx = kd * 0.14;
      p.headRz = -s * 0.08;
      p.lShRx = -0.24 - Math.max(0, s) * 0.22 - kd * 0.10;
      p.rShRx = -0.24 - Math.max(0, -s) * 0.22 - kd * 0.10;
      p.lShRz = -0.18;
      p.rShRz = 0.18;
      p.lElRx = -1.02 - kd * 0.14;
      p.rElRx = -1.02 - kd * 0.14;
      break;
    }

    case "shoulder_iso": {
      // Razor-sharp alternating shoulder roll + steady L/R in-place step
      const s = applyStep(p, beatFloat, 0.20, kd * amp, 0.24, 0.08);
      p.hipsRy = -s * 0.10;
      p.spineRx = 0.04 + kd * 0.06;
      p.chestRy = s * 0.28;
      p.chestRz = Math.cos(h) * 0.10;
      p.headRy = -s * 0.12;
      p.headRz = -Math.cos(h) * 0.10;
      p.headRx = kd * 0.12;
      p.lShRx = -0.22 + s * 0.32 - kd * 0.08;
      p.rShRx = -0.22 - s * 0.32 - kd * 0.08;
      p.lShRz = -0.24 + Math.cos(h) * 0.06;
      p.rShRz = 0.24 + Math.cos(h) * 0.06;
      p.lElRx = -0.92;
      p.rElRx = -0.92;
      break;
    }

    case "head_lock": {
      // Classic minimal clubber: arms relaxed down, crisp L/R step + nod
      applyStep(p, beatFloat, 0.18, kd * amp, 0.22, 0.07);
      p.spineRx = 0.04 + kd * 0.08;
      p.chestRx = 0.03 + kd * 0.08;
      p.headRx = kd * 0.18 - hp * 0.06;
      p.lShRx = 0.04 + kd * 0.05;
      p.rShRx = 0.04 + kd * 0.05;
      p.lElRx = -0.44 - kd * 0.14;
      p.rElRx = -0.44 - kd * 0.14;
      break;
    }

    case "shuffle_cut": {
      // Fast crisp techno cutting-shapes footwork in place on 1-&-2-&-3-&-4-&
      const s = applyStep(p, beatFloat, 0.24, kd * amp, 0.48, 0.16);
      p.rootZ = Math.cos(b) * 0.05;
      p.rootYaw = -s * 0.18;
      p.lHipRz = Math.max(0, -s) * -0.10;
      p.rHipRz = Math.max(0, s) * 0.10;
      p.spineRx = 0.08 + kd * 0.08;
      p.chestRy = s * 0.22;
      p.headRx = kd * 0.12;
      p.lShRx = -0.32 - s * 0.38;
      p.rShRx = -0.32 + s * 0.38;
      p.lShRz = -0.20;
      p.rShRz = 0.20;
      p.lElRx = -1.22;
      p.rElRx = -1.22;
      break;
    }

    case "hakken_step": {
      // Hard-techno high-energy alternating knee drive in place + tucked low elbows
      const s = applyStep(p, beatFloat, 0.22, kd * amp, 0.56, 0.10);
      p.spineRx = 0.14 + kd * 0.08;
      p.chestRy = s * 0.22;
      p.headRx = 0.06 + kd * 0.14;
      p.lShRx = -0.52 - s * 0.34;
      p.rShRx = -0.52 + s * 0.34;
      p.lShRz = -0.22;
      p.rShRz = 0.22;
      p.lElRx = -1.48;
      p.rElRx = -1.48;
      break;
    }

    case "wave_groove": {
      // Hypnotic 4-beat figure-eight hip sway + L/R step + rolling torso
      const s = applyStep(p, beatFloat, 0.18, kd * amp, 0.24, 0.14, 4);
      const c4 = Math.cos(bar);
      p.hipsRz = -s * 0.12;
      p.hipsRy = c4 * 0.12;
      p.spineRz = s * 0.08;
      p.spineRx = Math.sin(h) * 0.10 + kd * 0.08;
      p.chestRz = s * 0.10;
      p.chestRx = Math.sin(h - 0.6) * 0.08 + kd * 0.08;
      p.headRz = -s * 0.12;
      p.headRx = kd * 0.12;
      p.lShRx = -0.32 - s * 0.22;
      p.rShRx = -0.32 + s * 0.22;
      p.lShRz = -0.24 - c4 * 0.10;
      p.rShRz = 0.24 + c4 * 0.10;
      p.lElRx = -0.92 - kd * 0.14;
      p.rElRx = -0.92 - kd * 0.14;
      break;
    }

    case "wrist_flick": {
      // Strict LOW waist/chest-level rhythmic techno pump (NEVER above shoulder/head!)
      applyStep(p, beatFloat, 0.22, kd * amp, 0.28, 0.09);
      p.hipsRy = 0.14;
      p.chestRy = 0.12 + Math.sin(h) * 0.12;
      p.chestRx = 0.05 + kd * 0.10;
      p.headRx = kd * 0.16;
      // Right forearm pulses firmly at solar-plexus / rib level
      p.rShRx = -0.58 - kd * 0.26;
      p.rShRz = 0.16;
      p.rElRx = -1.25 + kd * 0.24;
      p.rWrRx = -0.22 + kd * 0.42;
      p.lShRx = -0.22;
      p.lElRx = -0.96 - kd * 0.14;
      break;
    }

    case "arm_cross_nod": {
      // Crossed arms at chest, obvious L/R stepping + deep bounce & rock
      const s = applyStep(p, beatFloat, 0.24, kd * amp, 0.30, 0.11);
      p.hipsRz = s * 0.08;
      p.chestRz = s * 0.12;
      p.chestRx = 0.04 + kd * 0.12;
      p.headRx = kd * 0.18 - hp * 0.06;
      p.lShRx = -0.72 - kd * 0.08;
      p.lShRz = 0.50;
      p.lElRx = -1.28;
      p.rShRx = -0.72 - kd * 0.08;
      p.rShRz = -0.50;
      p.rElRx = -1.28;
      break;
    }

    case "side_profile_roll": {
      // Angled 3/4 groove with L/R step + hip pop
      const s = applyStep(p, beatFloat, 0.20, kd * amp, 0.30, 0.10);
      p.rootYaw = 0.48;
      p.hipsRz = s * 0.10;
      p.chestRy = -0.24 + s * 0.14;
      p.chestRx = 0.06 + kd * 0.10;
      p.headRy = -0.26;
      p.headRx = kd * 0.14;
      p.lShRx = -0.28 - kd * 0.18;
      p.rShRx = -0.28 + s * 0.22;
      p.lShRz = -0.20;
      p.rShRz = 0.20;
      p.lElRx = -1.08;
      p.rElRx = -1.08;
      break;
    }

    case "double_drop_step": {
      // Peak-hour/drop authentic techno: heavy low-elbow double-stomp L-R (NO hands up!)
      const surge = isDrop ? 1.18 : 1.0;
      const s = applyStep(p, beatFloat, 0.28, kd * surge, 0.50, 0.14);
      p.spineRx = 0.10 + kd * 0.14;
      p.chestRx = 0.08 + kd * 0.12;
      p.chestRy = s * 0.22;
      p.headRx = kd * 0.18;
      p.lShRx = -0.46 - kd * 0.24 - s * 0.18;
      p.rShRx = -0.46 - kd * 0.24 + s * 0.18;
      p.lShRz = -0.28;
      p.rShRz = 0.28;
      p.lElRx = -1.42;
      p.rElRx = -1.42;
      p.lWrRx = kd * 0.28;
      p.rWrRx = kd * 0.28;
      break;
    }

    case "acid_roll": {
      // Low chest-height forearm roll + forward/back L/R step
      applyStep(p, beatFloat, 0.22, kd * amp, 0.28, 0.08);
      p.rootZ = Math.sin(bar) * 0.08;
      p.spineRx = 0.08 + kd * 0.10;
      p.chestRy = Math.sin(h) * 0.18;
      p.headRx = kd * 0.14;
      const roll = b;
      p.lShRx = -0.64 + Math.sin(roll) * 0.14;
      p.rShRx = -0.64 - Math.sin(roll) * 0.14;
      p.lShRz = -0.14;
      p.rShRz = 0.14;
      p.lElRx = -1.25 + Math.cos(roll) * 0.30;
      p.rElRx = -1.25 - Math.cos(roll) * 0.30;
      break;
    }

    case "wallflower_pocket": {
      // Edge-floor pocket bounce: understated arms, clear L/R in-place weight-shift step
      const s = applyStep(p, beatFloat, 0.20, kd * amp, 0.22, 0.08);
      p.spineRx = 0.04 + kd * 0.08;
      p.chestRz = s * 0.06;
      p.headRx = kd * 0.16;
      p.lShRx = -0.12;
      p.rShRx = -0.12;
      p.lElRx = -0.58 - kd * 0.14;
      p.rElRx = -0.44 - kd * 0.14;
      break;
    }

    case "beat_clap": {
      // Low/chest-height clap on beats 2 & 4 (STRICTLY below chin/shoulder!) + L/R step
      applyStep(p, beatFloat, 0.20, kd * amp, 0.26, 0.09);
      p.spineRx = 0.06 + kd * 0.08;
      p.headRx = kd * 0.14;
      const spread = 0.12 + (1 - onBackbeat) * 0.24;
      p.lShRx = -0.78 - onBackbeat * 0.12;
      p.rShRx = -0.78 - onBackbeat * 0.12;
      p.lShRz = spread;
      p.rShRz = -spread;
      p.lElRx = -1.16 + onBackbeat * 0.12;
      p.rElRx = -1.16 + onBackbeat * 0.12;
      break;
    }

    case "hat_tick": {
      // Kick step on 1-2-3-4 + crisp hi-hat shoulder/wrist flick at rib height
      const s = applyStep(p, beatFloat, 0.20, kd * amp, 0.26, 0.09);
      p.chestRx = 0.04 + kd * 0.10;
      p.chestRz = (hp - 0.5) * 0.08 * s;
      p.headRx = kd * 0.14 + hp * 0.08;
      p.lShRx = -0.28 - hp * 0.18;
      p.rShRx = -0.28 - hp * 0.18;
      p.lShRz = -0.20;
      p.rShRz = 0.20;
      p.lElRx = -1.14 - hp * 0.20;
      p.rElRx = -1.14 - hp * 0.20;
      p.lWrRx = -kd * 0.22 + hp * 0.36;
      p.rWrRx = -kd * 0.22 + hp * 0.36;
      break;
    }

    default:
      break;
  }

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
      // Loudly yapping: COMPLETELY STILL straight legs (ZERO beat bounce -> stands stiffly tall!)
      // Leaning aggressively into partner's ear, hand cupped near mouth, big erratic talking arm wave!
      p.isGrounded = true;
      p.lHipRx = 0; p.lKneeRx = 0; p.rHipRx = 0; p.rKneeRx = 0;
      const burst = yapBurst(t, phaseOffset * 3.1);
      const jib = Math.sin(t * 10.4) * Math.sin(t * 4.37); // fast erratic chatter
      p.hipsRx = 0.08;
      p.spineRx = 0.20;
      p.chestRx = 0.16;
      p.chestRy = 0.14 * jib;
      p.headRx = -0.14 + 0.12 * Math.sin(t * 13.7);
      p.headRy = 0.22 * Math.sin(t * 3.81);
      // Right hand cupped near mouth shouting loudly over the music
      p.rShRx = -1.86 + jib * 0.16;
      p.rShRz = -0.32;
      p.rElRx = -1.68;
      // Left arm animated gesturing wildly/erratically (completely off-beat!)
      p.lShRx = burst ? -1.25 + Math.sin(t * 8.9) * 0.56 : -0.45 + Math.sin(t * 3.7) * 0.25;
      p.lShRz = burst ? -0.58 - Math.cos(t * 6.3) * 0.30 : -0.22;
      p.lElRx = burst ? -0.92 + Math.cos(t * 11.2) * 0.52 : -0.68;
      break;
    }

    case "yapper_listen": {
      // Frozen statue leaning ear awkwardly toward talker, arms folded/stiff, ZERO beat bounce!
      p.isGrounded = true;
      p.lHipRx = 0; p.lKneeRx = 0; p.rHipRx = 0; p.rKneeRx = 0;
      const oddNod = Math.sin(t * 0.89 + phaseOffset) > 0.72 ? Math.sin(t * 5.3) * 0.14 : 0;
      p.spineRx = 0.08;
      p.chestRx = 0.04;
      p.chestRz = 0.07; // Leaning ear slightly sideways
      p.headRz = 0.20;
      p.headRy = -0.18;
      p.headRx = oddNod;
      // Stiff crossed arms / hands on hips
      p.lShRx = -0.62;
      p.lShRz = 0.44;
      p.lElRx = -1.35;
      p.rShRx = -0.62;
      p.rShRz = -0.44;
      p.rElRx = -1.35;
      break;
    }

    case "yapper_lost": {
      // Partner got hit: freezes stiff upright looking erratically left/right
      p.lHipRx = 0; p.lKneeRx = 0; p.rHipRx = 0; p.rKneeRx = 0;
      p.headRy = Math.sin(t * 3.71) * 0.65;
      p.chestRy = Math.sin(t * 1.93) * 0.25;
      p.lShRx = -0.35;
      p.lShRz = -0.32;
      p.lElRx = -0.85;
      p.rShRx = -0.25;
      p.rShRz = 0.28;
      p.rElRx = -0.75;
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
      p.jumpY = Math.abs(Math.sin(t * 7.31)) * 0.36;
      p.rootYaw = Math.sin(t * 3.47) * 1.3;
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
      // Unsteady drunk off-tempo stagger sloshing yellow cup
      p.rootX = Math.sin(t * 2.13) * 0.16;
      p.spineRz = Math.sin(t * 2.13) * 0.20;
      p.chestRz = Math.sin(t * 2.13 + 0.5) * 0.14;
      p.spineRx = 0.10;
      p.rShRx = -1.12 + Math.sin(t * 5.77) * 0.46;
      p.rShRz = 0.46 + Math.cos(t * 4.13) * 0.30;
      p.rElRx = -0.68;
      p.lShRx = -0.45 + Math.sin(t * 3.19) * 0.30;
      p.lElRx = -0.82;
      const st = Math.sin(t * 4.37);
      p.lHipRx = st * 0.32;
      p.lKneeRx = 0.22 + Math.max(0, st) * 0.30;
      p.rHipRx = -st * 0.32;
      p.rKneeRx = 0.22 + Math.max(0, -st) * 0.30;
      break;
    }

    case "deck_rushing": {
      // Urgent forward sprint ignoring the tempo
      p.isGrounded = false;
      p.jumpY = Math.abs(Math.sin(t * 10.7)) * 0.08;
      p.spineRx = 0.24;
      p.chestRx = 0.16;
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

    case "blinded": {
      p.rootX = Math.sin(t * 18) * 0.05;
      p.spineRx = -0.16;
      p.chestRx = -0.12;
      p.headRx = -0.35;
      p.headRy = Math.sin(t * 9) * 0.45;
      p.lShRx = -2.05;
      p.lShRz = 0.48;
      p.lElRx = -1.25;
      p.rShRx = -2.05;
      p.rShRz = -0.48;
      p.rElRx = -1.25;
      applyKneeDip(p, 0.28);
      break;
    }

    case "shaming": {
      p.spineRx = 0.08;
      p.chestRx = 0.08;
      p.headRx = 0.04;
      p.rShRx = -1.58 + Math.sin(t * 12) * 0.16;
      p.rShRz = 0.05;
      p.rElRx = -0.12;
      p.lShRx = -0.5;
      p.lElRx = -0.9;
      applyKneeDip(p, 0.16);
      break;
    }

    case "escorted": {
      const st = Math.sin(t * 7.5);
      p.spineRx = 0.20;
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
 * clamping (zero floating boots, zero sinking calves!).
 */
export function applyPose(rig, pose, blend = 0.5) {
  const lerp = (a, b) => a + (b - a) * blend;
  const bn = rig.bones;

  // Compute FK vertical reach of each leg to keep the supporting foot flat on y = 0
  const th = rig.thighLen || 0.39;
  const sh = rig.shinLen || 0.395;
  const lReach = th * Math.cos(pose.lHipRx) + sh * Math.cos(pose.lHipRx + pose.lKneeRx);
  const rReach = th * Math.cos(pose.rHipRx) + sh * Math.cos(pose.rHipRx + pose.rKneeRx);
  const footGroundOffset = rig.baseBodyY - (th + sh); // 0.90 - 0.785 = 0.115
  const targetHipsY = (pose.isGrounded ? Math.max(lReach, rReach) : Math.max(lReach, rReach)) + footGroundOffset + (pose.jumpY || 0);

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
  bn.head.rotation.x = lerp(bn.head.rotation.x, pose.headRx);
  bn.head.rotation.y = lerp(bn.head.rotation.y, pose.headRy);
  bn.head.rotation.z = lerp(bn.head.rotation.z, pose.headRz);

  bn.lShoulder.rotation.x = lerp(bn.lShoulder.rotation.x, pose.lShRx);
  bn.lShoulder.rotation.y = lerp(bn.lShoulder.rotation.y, pose.lShRy);
  bn.lShoulder.rotation.z = lerp(bn.lShoulder.rotation.z, pose.lShRz);
  bn.lElbow.rotation.x = lerp(bn.lElbow.rotation.x, pose.lElRx);
  bn.lWrist.rotation.x = lerp(bn.lWrist.rotation.x, pose.lWrRx);

  bn.rShoulder.rotation.x = lerp(bn.rShoulder.rotation.x, pose.rShRx);
  bn.rShoulder.rotation.y = lerp(bn.rShoulder.rotation.y, pose.rShRy);
  bn.rShoulder.rotation.z = lerp(bn.rShoulder.rotation.z, pose.rShRz);
  bn.rElbow.rotation.x = lerp(bn.rElbow.rotation.x, pose.rElRx);
  bn.rWrist.rotation.x = lerp(bn.rWrist.rotation.x, pose.rWrRx);

  bn.lHip.rotation.x = lerp(bn.lHip.rotation.x, pose.lHipRx);
  bn.lHip.rotation.z = lerp(bn.lHip.rotation.z, pose.lHipRz);
  bn.lKnee.rotation.x = lerp(bn.lKnee.rotation.x, pose.lKneeRx);
  const targetLAnk = pose.lAnkRx != null ? pose.lAnkRx : -(pose.lHipRx + pose.lKneeRx) * 0.92;
  bn.lAnkle.rotation.x = lerp(bn.lAnkle.rotation.x, targetLAnk);

  bn.rHip.rotation.x = lerp(bn.rHip.rotation.x, pose.rHipRx);
  bn.rHip.rotation.z = lerp(bn.rHip.rotation.z, pose.rHipRz);
  bn.rKnee.rotation.x = lerp(bn.rKnee.rotation.x, pose.rKneeRx);
  const targetRAnk = pose.rAnkRx != null ? pose.rAnkRx : -(pose.rHipRx + pose.rKneeRx) * 0.92;
  bn.rAnkle.rotation.x = lerp(bn.rAnkle.rotation.x, targetRAnk);

  if (rig.yawOffset != null) {
    rig.yawOffset = lerp(rig.yawOffset, pose.rootYaw);
  }
}

export function pickNextDance(zone, currentDance) {
  const pool = MOVE_GROUPS[zone] || MOVE_GROUPS.mid;
  if (pool.length <= 1) return pool[0];
  let next = currentDance;
  for (let i = 0; i < 4 && next === currentDance; i++) {
    next = pool[Math.floor(Math.random() * pool.length)];
  }
  return next;
}
