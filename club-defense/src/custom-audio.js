/**
 * Client-side uploaded audio analyzer for Custom Mixtape sets.
 * Decodes local user files (MP3/WAV/M4A/OGG/FLAC/WebM <= 28 MB) in the browser
 * with zero uploads to any server, extracts an energy-peak ~60s window (biased
 * ~8s ahead of a rising drop so the player gets a build -> drop), builds a
 * 48-bar waveform energy preview, and estimates BPM via onset autocorrelation.
 */

export const MAX_CUSTOM_FILE_BYTES = 28 * 1024 * 1024;
export const CUSTOM_SLICE_SEC = 60;

/**
 * Downmix to a lightweight mono envelope at `binsPerSec` resolution.
 */
function computeRmsEnvelope(buffer, binsPerSec = 2) {
  const sr = buffer.sampleRate;
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
  const hop = Math.max(1, Math.floor(sr / binsPerSec));
  const bins = Math.max(1, Math.floor(buffer.length / hop));
  const env = new Float32Array(bins);
  let maxVal = 0.0001;
  // Stride slightly inside large hops so analysis finishes in < 30ms even on mobile
  const stride = hop > 8000 ? 4 : hop > 3000 ? 2 : 1;

  for (let i = 0; i < bins; i++) {
    const start = i * hop;
    const end = Math.min(buffer.length, start + hop);
    let sumSq = 0;
    let count = 0;
    for (let j = start; j < end; j += stride) {
      const s = ch1 ? 0.5 * (ch0[j] + ch1[j]) : ch0[j];
      sumSq += s * s;
      count++;
    }
    const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
    env[i] = rms;
    if (rms > maxVal) maxVal = rms;
  }
  for (let i = 0; i < bins; i++) env[i] /= maxVal;
  return env;
}

/**
 * Pick best ~60s slice biased slightly before a rising energy jump (build -> drop).
 */
export function findBestSliceStart(env, durationSec, sliceSec = CUSTOM_SLICE_SEC, binsPerSec = 2) {
  if (!Number.isFinite(durationSec) || durationSec <= sliceSec + 1) return 0;
  const winBins = Math.max(1, Math.floor(sliceSec * binsPerSec));
  const maxStartBin = Math.max(0, env.length - winBins);
  if (maxStartBin === 0) return 0;

  let bestScore = -1;
  let bestBin = 0;
  for (let s = 0; s <= maxStartBin; s++) {
    let sum = 0;
    let leadContrast = 0;
    const introBins = Math.min(winBins, Math.floor(14 * binsPerSec));
    let introSum = 0;
    let peakSum = 0;
    for (let k = 0; k < winBins; k++) {
      const v = env[s + k];
      sum += v;
      if (k < introBins) introSum += v;
      else peakSum += v;
    }
    const avg = sum / winBins;
    const introAvg = introBins > 0 ? introSum / introBins : avg;
    const peakAvg = winBins - introBins > 0 ? peakSum / (winBins - introBins) : avg;
    if (peakAvg > introAvg) {
      leadContrast = (peakAvg - introAvg) * 0.45;
    }
    // Slight preference against starting strictly at 0.0 if the song has a silent intro
    const nonStartBonus = s >= Math.floor(8 * binsPerSec) ? 0.04 : 0;
    const score = avg + leadContrast + nonStartBonus;
    if (score > bestScore) {
      bestScore = score;
      bestBin = s;
    }
  }
  const rawStart = bestBin / binsPerSec;
  return Math.max(0, Math.min(durationSec - Math.min(sliceSec, durationSec), rawStart));
}

/**
 * Downsample energy envelope to `bars` bars (0.12..1.0) for inline UI preview.
 */
export function buildWaveformBars(env, bars = 48) {
  const out = [];
  if (!env || env.length === 0) {
    for (let i = 0; i < bars; i++) out.push(0.4);
    return out;
  }
  for (let i = 0; i < bars; i++) {
    const a = Math.floor((i / bars) * env.length);
    const b = Math.max(a + 1, Math.floor(((i + 1) / bars) * env.length));
    let peak = 0;
    for (let j = a; j < b && j < env.length; j++) {
      if (env[j] > peak) peak = env[j];
    }
    out.push(Math.max(0.08, Math.min(1, peak)));
  }
  return out;
}

/**
 * Estimate BPM (75–175) using positive flux autocorrelation on a 45s active snippet.
 */
export function estimateBpm(buffer, hintStartSec = 0) {
  const sr = buffer.sampleRate;
  const ch0 = buffer.getChannelData(0);
  const sampleDur = Math.min(40, Math.max(8, buffer.duration - hintStartSec));
  const startIdx = Math.max(0, Math.min(buffer.length - 1, Math.floor(hintStartSec * sr)));
  const endIdx = Math.min(buffer.length, startIdx + Math.floor(sampleDur * sr));
  if (endIdx - startIdx < sr * 4) return 124;

  // Compute low-frequency smoothed onset strength at ~100 Hz frame rate
  const fps = 100;
  const hop = Math.max(1, Math.floor(sr / fps));
  const frames = Math.floor((endIdx - startIdx) / hop);
  const flux = new Float32Array(frames);
  let prevE = 0;
  let lp = 0;
  const alpha = Math.min(1, (2 * Math.PI * 190) / sr); // ~190 Hz one-pole low-pass to isolate kick drum

  for (let f = 0; f < frames; f++) {
    const a = startIdx + f * hop;
    const b = Math.min(endIdx, a + hop);
    let e = 0;
    for (let j = a; j < b; j += 2) {
      lp += alpha * (ch0[j] - lp);
      e += lp * lp;
    }
    const diff = e - prevE;
    flux[f] = diff > 0 ? Math.sqrt(diff) : 0;
    prevE = e;
  }

  // Autocorrelation over lag range corresponding to 78..176 BPM
  const minLag = Math.floor((60 / 176) * fps);
  const maxLag = Math.ceil((60 / 78) * fps);
  let bestLag = Math.round((60 / 124) * fps);
  let bestVal = -1;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    const limit = frames - lag;
    for (let i = 0; i < limit; i++) {
      sum += flux[i] * flux[i + lag];
    }
    // Gentle prior favoring classic electronic dance range (110–145 BPM)
    const candBpm = (60 * fps) / lag;
    const prior = candBpm >= 108 && candBpm <= 148 ? 1.08 : candBpm >= 95 && candBpm <= 162 ? 1.0 : 0.92;
    const score = (sum / Math.max(1, limit)) * prior;
    if (score > bestVal) {
      bestVal = score;
      bestLag = lag;
    }
  }
  const bpm = Math.round((60 * fps) / bestLag);
  return Math.max(70, Math.min(190, bpm));
}

/**
 * Derive pseudo drop windows inside the track based on high-energy segments.
 */
function detectDropWindows(env, binsPerSec = 2) {
  const drops = [];
  let inDrop = false;
  let start = 0;
  for (let i = 0; i < env.length; i++) {
    if (!inDrop && env[i] >= 0.72) {
      inDrop = true;
      start = i / binsPerSec;
    } else if (inDrop && env[i] < 0.56) {
      const end = i / binsPerSec;
      if (end - start >= 6.0) {
        drops.push([Number(start.toFixed(1)), Number(end.toFixed(1))]);
      }
      inDrop = false;
    }
  }
  if (inDrop) {
    const end = env.length / binsPerSec;
    if (end - start >= 6.0) drops.push([Number(start.toFixed(1)), Number(end.toFixed(1))]);
  }
  return drops;
}

/**
 * Decode & analyze a user-selected File into a playable custom track descriptor.
 */
export async function analyzeCustomAudioFile(file, audioEngine, slotId) {
  if (!file) throw new Error("No file selected");
  if (file.size > MAX_CUSTOM_FILE_BYTES) {
    throw new Error(`File too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Max 28 MB per track.`);
  }
  audioEngine.ensureContext();
  if (!audioEngine.ctx) throw new Error("Audio engine unavailable");

  const arrayBuf = await file.arrayBuffer();
  const decoded = await audioEngine._decodeAudioBuffer(arrayBuf);
  const binsPerSec = 2;
  const env = computeRmsEnvelope(decoded, binsPerSec);
  const durationSec = decoded.duration;
  const sliceDur = Math.min(CUSTOM_SLICE_SEC, Math.max(15, durationSec));
  const startSec = findBestSliceStart(env, durationSec, sliceDur, binsPerSec);
  const bpm = estimateBpm(decoded, startSec);
  const drops = detectDropWindows(env, binsPerSec);
  const waveform = buildWaveformBars(env, 48);

  const cleanTitle = (file.name || "CUSTOM TRACK")
    .replace(/\.[^/.]+$/, "")
    .replace(/[_-]+/g, " ")
    .trim()
    .toUpperCase()
    .slice(0, 22) || "CUSTOM TRACK";

  const id = `custom_${slotId}_${Date.now().toString(36)}`;
  const beatmap = {
    id,
    title: cleanTitle,
    durationSec,
    bpmLabel: String(bpm),
    segments: [{ startSec: 0, startBeat: 0, bpm, danceScale: 1.0 }],
    drops,
  };

  audioEngine.registerCustomTrack(id, decoded, beatmap);

  return {
    id,
    title: cleanTitle,
    durationSec,
    startSec: Number(startSec.toFixed(1)),
    durSec: Number(sliceDur.toFixed(1)),
    bpm,
    waveform,
    drops,
    isCustom: true,
    fileName: file.name,
  };
}
