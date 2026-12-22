/**
 * Real MP3 audio engine + piecewise beatmap clock + live Web Audio FFT analyzer.
 *
 * Loads 160 kbps CBR master encodes from ./audio/<id>.mp3 via AudioBufferSourceNode
 * (decoded & cached in memory) so visual choreography, lights, and tempo shifts
 * (e.g. Trench 85 -> 110 BPM, Carcinophrenic 160/80 half-time) lock sample-accurately
 * to the actual music waveform with zero drift.
 *
 * Preserves the exact state contract consumed by club.js, avatars.js, dances.js,
 * entities.js, and main.js:
 *   { beat, beatPhase, bar, barPhase, isDrop, energy, kickEnv, hatEnv,
 *     elapsedSec, durationSec, bpm, progress, audioMode }
 */

function isIOSWithoutAudioSession() {
  if (typeof navigator === "undefined") return false;
  if ("audioSession" in navigator) return false;
  const ua = navigator.userAgent || "";
  return /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function createSilentWavUrl() {
  const sampleRate = 8000;
  const numSamples = 800; // 0.1s of 8-bit unsigned mono silence
  const buf = new ArrayBuffer(44 + numSamples);
  const view = new DataView(buf);
  const writeStr = (off, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + numSamples, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  writeStr(36, "data");
  view.setUint32(40, numSamples, true);
  new Uint8Array(buf, 44).fill(128);
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}

function isMobileLikeDevice() {
  if (typeof window === "undefined") return false;
  const coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  const ua = typeof navigator !== "undefined" ? (navigator.userAgent || "") : "";
  return Boolean(coarse || /Mobi|Android|iPhone|iPad|iPod/i.test(ua));
}

export class ClubAudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.musicFilter = null;
    this.musicHighpass = null;
    this.analyser = null;
    this.fftData = null;
    this.noiseBuffer = null;

    this.beatmaps = null;
    this.beatmapsPromise = null;
    this.customBeatmaps = new Map();
    this.customIds = new Set();
    this.bufferCache = new Map();
    this.decodePromises = new Map();
    this.maxCachedBuffers = isMobileLikeDevice() ? 2 : 3;
    this.currentSource = null;
    this.incomingSource = null;
    this.activeBuffer = null;
    this.activeUrlOverride = null;
    this.activeStartOffset = 0;
    this.deckAGain = null;
    this.deckBGain = null;
    this.deckAFilter = null;
    this.deckBFilter = null;
    this.activeDeck = "A";
    this.crossfadeActive = false;
    this.crossfadeStartCtx = 0;
    this.crossfadeDur = 4.0;
    this.crossfadeNextLevel = null;
    this.crossfadeNextOffset = 0;
    this.crossfadeSwapped = false;
    this.activeTrackToken = 0;
    this.onTrackReady = null;
    this.lastError = null;
    this._primed = false;
    this._waitingForUnlock = false;
    this._legacyAudioEl = null;
    this._legacyAudioUrl = null;

    this.muted = false;
    this.volume = 0.80;
    this.active = false;
    this.paused = false;
    this.loading = false;
    this.audioMode = "READY"; // READY | LOADING | MASTER 160K | VAULT STREAM | CLOCK ONLY | AUDIO ERR
    this.level = null;
    this.beatmap = null;

    this.elapsedSec = 0;
    this.trackStartCtxTime = 0;
    this.clockAnchored = false;
    this.muffledUntil = 0;
    this.duckUntil = 0;
    this.eqKillUntil = 0;
    this.scratchUntil = 0;
    this.eqKillActive = false;

    this.kickEnv = 0;
    this.hatEnv = 0;
    this.smoothSub = 0;
    this.smoothHigh = 0;
    this.prevSub = 0;
    this.energy = 0.45;
    this.isDrop = false;

    this.state = {
      beat: 0,
      beatPhase: 0,
      bar: 0,
      barPhase: 0,
      isDrop: false,
      energy: 0.45,
      kickEnv: 0,
      hatEnv: 0,
      elapsedSec: 0,
      durationSec: 240,
      bpm: 120,
      progress: 0,
      loading: false,
      audioMode: "READY",
      needsUnlock: false,
    };

    this._loadBeatmaps();
  }

  _loadBeatmaps() {
    if (!this.beatmapsPromise) {
      this.beatmapsPromise = fetch("./data/beatmaps.json")
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          this.beatmaps = data;
          return data;
        })
        .catch(() => null);
    }
    return this.beatmapsPromise;
  }

  _configureAudioSession() {
    try {
      // iOS Safari 16.4+: bypass the hardware Ring/Silent switch for Web Audio.
      if (navigator.audioSession && navigator.audioSession.type !== "playback") {
        navigator.audioSession.type = "playback";
      }
    } catch (_) {}
  }

  _syncLegacyIOSKeepalive(shouldPlay) {
    if (!isIOSWithoutAudioSession()) return;
    try {
      if (shouldPlay) {
        if (!this._legacyAudioEl) {
          this._legacyAudioUrl = createSilentWavUrl();
          const el = document.createElement("audio");
          el.src = this._legacyAudioUrl;
          el.loop = true;
          el.playsInline = true;
          el.preload = "auto";
          el.setAttribute("playsinline", "");
          el.setAttribute("webkit-playsinline", "");
          el.volume = 0.01;
          this._legacyAudioEl = el;
        }
        if (this._legacyAudioEl.paused) {
          const p = this._legacyAudioEl.play();
          if (p && typeof p.catch === "function") p.catch(() => {});
        }
      } else if (this._legacyAudioEl && !this._legacyAudioEl.paused) {
        this._legacyAudioEl.pause();
      }
    } catch (_) {}
  }

  _primeContext() {
    if (!this.ctx || this._primed) return;
    try {
      const buf = this.ctx.createBuffer(1, 1, this.ctx.sampleRate || 22050);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.ctx.destination);
      src.start(0);
      src.onended = () => {
        try { src.disconnect(); } catch (_) {}
      };
      this._primed = true;
    } catch (_) {}
  }

  _handleStateChange() {
    if (!this.ctx) return;
    if (this.ctx.state === "running") {
      if (this.active && !this.paused && !this.loading && this._waitingForUnlock && this.activeBuffer) {
        this._waitingForUnlock = false;
        this._playBufferAt(this.activeBuffer, this.elapsedSec);
      }
    } else {
      this._primed = false;
      if (this.active && !this.paused && !this.loading && this.activeBuffer) {
        this._waitingForUnlock = true;
        this.clockAnchored = false;
      }
    }
  }

  needsUnlock() {
    return Boolean(this.active && !this.paused && !this.muted && this.ctx && this.ctx.state !== "running");
  }

  isRunningOrIdle() {
    if (!this.active || this.paused || this.muted) return true;
    return Boolean(this.ctx && this.ctx.state === "running");
  }

  unlock() {
    this._configureAudioSession();
    if (!this.ctx) {
      this.ensureContext();
      return;
    }
    if (this.ctx.state !== "running") {
      this._primed = false;
      this.ctx.resume().then(() => this._handleStateChange()).catch(() => {});
      this._primeContext();
    } else if (this.active && !this.paused && !this.loading && this._waitingForUnlock && this.activeBuffer) {
      this._waitingForUnlock = false;
      this._playBufferAt(this.activeBuffer, this.elapsedSec);
    }
    if (this.active && !this.paused && !this.muted) {
      this._syncLegacyIOSKeepalive(true);
    }
  }

  tryResume() {
    if (!this.ctx || !this.active || this.paused || this.muted) return;
    if (this.ctx.state !== "running") {
      this._configureAudioSession();
      this.ctx.resume().then(() => this._handleStateChange()).catch(() => {});
    }
  }

  retryCurrentTrack() {
    this.unlock();
    if (!this.active || !this.level) return;
    if (this.audioMode === "AUDIO ERR" || this.audioMode === "CLOCK ONLY") {
      this.startTrack(this.level, this.elapsedSec, this.activeUrlOverride, this.onTrackReady);
    }
  }

  ensureContext() {
    this._configureAudioSession();
    if (this.ctx) {
      if (this.ctx.state !== "running") {
        this._primed = false;
        this.ctx.resume().then(() => this._handleStateChange()).catch(() => {});
        this._primeContext();
      }
      if (!this.muted) {
        this._syncLegacyIOSKeepalive(true);
      }
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    this.ctx = new AC();
    this.ctx.onstatechange = () => this._handleStateChange();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;

    // Gentle club limiter to protect peaks when SFX stack over mastered tracks
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -6;
    comp.knee.value = 10;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.14;
    this.master.connect(comp);
    comp.connect(this.ctx.destination);

    // Music bus with dual DJ filters: lowpass (breach muffle) + highpass (EQ bass kill!)
    this.musicFilter = this.ctx.createBiquadFilter();
    this.musicFilter.type = "lowpass";
    this.musicFilter.frequency.value = 20000;
    this.musicFilter.Q.value = 1.0;

    this.musicHighpass = this.ctx.createBiquadFilter();
    this.musicHighpass.type = "highpass";
    this.musicHighpass.frequency.value = 20;
    this.musicHighpass.Q.value = 1.8;

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0.52;
    this.fftData = new Uint8Array(this.analyser.frequencyBinCount);

    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = 0.90;

    this.deckAGain = this.ctx.createGain();
    this.deckAGain.gain.value = 1.0;
    this.deckBGain = this.ctx.createGain();
    this.deckBGain.gain.value = 0.0;

    // Per-deck filters allow clean DJ HPF-wash-out / LPF-sweep-in across different BPMs
    this.deckAFilter = this.ctx.createBiquadFilter();
    this.deckAFilter.type = "highpass";
    this.deckAFilter.frequency.value = 20;
    this.deckAFilter.Q.value = 1.2;

    this.deckBFilter = this.ctx.createBiquadFilter();
    this.deckBFilter.type = "highpass";
    this.deckBFilter.frequency.value = 20;
    this.deckBFilter.Q.value = 1.2;

    this.deckAFilter.connect(this.deckAGain);
    this.deckBFilter.connect(this.deckBGain);
    this.deckAGain.connect(this.musicBus);
    this.deckBGain.connect(this.musicBus);

    this.musicBus.connect(this.musicHighpass);
    this.musicHighpass.connect(this.musicFilter);
    this.musicFilter.connect(this.analyser);
    this.analyser.connect(this.master);

    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = 0.85;
    this.sfxBus.connect(this.master);

    // Shared noise buffer for strobe crack, shutter, etc.
    const sr = this.ctx.sampleRate;
    const len = sr * 1.5;
    this.noiseBuffer = this.ctx.createBuffer(1, len, sr);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    // Immediately resume & prime inside the creating user gesture (required by iOS Safari & strict mobile browsers).
    if (this.ctx.state !== "running") {
      this.ctx.resume().then(() => this._handleStateChange()).catch(() => {});
    }
    this._primeContext();
    if (!this.muted) {
      this._syncLegacyIOSKeepalive(true);
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
    }
    this._syncLegacyIOSKeepalive(!this.muted && this.active && !this.paused);
    if (!this.muted && this.active && !this.paused) {
      this.unlock();
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _stopSource() {
    if (this.currentSource) {
      try {
        this.currentSource.onended = null;
        this.currentSource.stop();
        this.currentSource.disconnect();
      } catch (_) {}
      this.currentSource = null;
    }
    if (this.incomingSource) {
      try {
        this.incomingSource.onended = null;
        this.incomingSource.stop();
        this.incomingSource.disconnect();
      } catch (_) {}
      this.incomingSource = null;
    }
    this.crossfadeActive = false;
    this.crossfadeNextLevel = null;
    this.crossfadeSwapped = false;
    if (this.deckAGain && this.deckBGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.deckAGain.gain.cancelScheduledValues(now);
      this.deckBGain.gain.cancelScheduledValues(now);
      this.deckAGain.gain.setValueAtTime(1.0, now);
      this.deckBGain.gain.setValueAtTime(0.0, now);
      if (this.deckAFilter) {
        this.deckAFilter.type = "highpass";
        this.deckAFilter.frequency.cancelScheduledValues(now);
        this.deckAFilter.frequency.setValueAtTime(20, now);
      }
      if (this.deckBFilter) {
        this.deckBFilter.type = "highpass";
        this.deckBFilter.frequency.cancelScheduledValues(now);
        this.deckBFilter.frequency.setValueAtTime(20, now);
      }
      this.activeDeck = "A";
    }
  }

  _evictCache(keepIds = []) {
    if (this.bufferCache.size <= this.maxCachedBuffers) return;
    const keep = new Set(keepIds.filter(Boolean));
    if (this.level) keep.add(this.level.id);
    if (this.crossfadeNextLevel) keep.add(this.crossfadeNextLevel.id);
    // Never evict user-uploaded custom buffers during LRU passes
    for (const cid of this.customIds) keep.add(cid);
    for (const key of this.bufferCache.keys()) {
      if (this.bufferCache.size <= this.maxCachedBuffers + this.customIds.size) break;
      if (!keep.has(key)) {
        this.bufferCache.delete(key);
      }
    }
  }

  registerCustomTrack(id, buffer, beatmap) {
    this.customIds.add(id);
    this.customBeatmaps.set(id, beatmap);
    this.bufferCache.set(id, buffer);
  }

  getBeatmap(id) {
    return this.customBeatmaps.get(id) || (this.beatmaps ? this.beatmaps[id] || null : null);
  }

  clearCustomTracks() {
    for (const cid of this.customIds) {
      this.bufferCache.delete(cid);
      this.customBeatmaps.delete(cid);
    }
    this.customIds.clear();
  }

  removeCustomTrack(id) {
    this.customIds.delete(id);
    this.customBeatmaps.delete(id);
    this.bufferCache.delete(id);
  }

  _decodeAudioBuffer(arr) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const ok = (decoded) => {
        if (!settled) {
          settled = true;
          resolve(decoded);
        }
      };
      const fail = (err) => {
        if (!settled) {
          settled = true;
          reject(err);
        }
      };
      try {
        const p = this.ctx.decodeAudioData(arr, ok, fail);
        if (p && typeof p.then === "function") p.then(ok, fail);
      } catch (err) {
        fail(err);
      }
    });
  }

  async _decodeTrack(level, urlOverride = null) {
    if (!urlOverride && this.bufferCache.has(level.id)) {
      const existing = this.bufferCache.get(level.id);
      // Touch entry to keep LRU order fresh
      this.bufferCache.delete(level.id);
      this.bufferCache.set(level.id, existing);
      return existing;
    }
    const cacheKey = urlOverride ? `${level.id}:${urlOverride}` : level.id;
    if (this.decodePromises.has(cacheKey)) {
      return this.decodePromises.get(cacheKey);
    }
    const url = urlOverride || level.audioUrl || `./audio/${level.id}.mp3`;
    if (!url) throw new Error("No audio URL configured");
    const task = (async () => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const arr = await res.arrayBuffer();
      if (!this.ctx) throw new Error("AudioContext unavailable");
      const decoded = await this._decodeAudioBuffer(arr);
      this.bufferCache.set(level.id, decoded);
      this._evictCache([level.id]);
      return decoded;
    })();
    this.decodePromises.set(cacheKey, task);
    try {
      return await task;
    } finally {
      this.decodePromises.delete(cacheKey);
    }
  }

  _playBufferAt(buffer, offsetSec) {
    this._stopSource();
    if (!this.ctx || !buffer) return;
    this.activeBuffer = buffer;
    if (this.ctx.state !== "running") {
      this._waitingForUnlock = true;
      this.clockAnchored = false;
      this.ctx.resume().then(() => this._handleStateChange()).catch(() => {});
      return;
    }
    this._waitingForUnlock = false;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    this.activeDeck = "A";
    this.deckAGain.gain.setValueAtTime(1.0, this.ctx.currentTime);
    this.deckBGain.gain.setValueAtTime(0.0, this.ctx.currentTime);
    src.connect(this.deckAFilter || this.deckAGain);
    const safeOffset = Math.max(0, Math.min(buffer.duration - 0.05, offsetSec));
    const startAt = this.ctx.currentTime + 0.04;
    src.start(startAt, safeOffset);
    this.currentSource = src;
    this.trackStartCtxTime = startAt - safeOffset;
    this.clockAnchored = true;
  }

  /**
   * Club DJ filter-wash transition across mismatched BPMs (zero clashing kicks!):
   * - Outgoing deck sweeps UP through a high-pass filter (20 -> 2400 Hz) and ducks
   *   out cleanly before the halfway point so the old kick leaves immediately.
   * - Incoming deck starts right on a bar boundary after a brief HPF/LPF air gap,
   *   sweeping OPEN through a low-pass filter (420 -> 20000 Hz) as it takes over.
   */
  startCrossfade(nextLevel, nextOffsetSec = 0, durSec = 4.0, urlOverride = null) {
    if (!nextLevel || this.crossfadeActive || !this.ctx || !this.active || this.ctx.state !== "running") return false;
    const buf = this.bufferCache.get(nextLevel.id);
    if (!buf) {
      this.preloadTrack(nextLevel, urlOverride);
      return false;
    }
    const now = this.ctx.currentTime;
    const outDeck = this.activeDeck === "A" ? this.deckAGain : this.deckBGain;
    const inDeck = this.activeDeck === "A" ? this.deckBGain : this.deckAGain;
    const outFilter = this.activeDeck === "A" ? this.deckAFilter : this.deckBFilter;
    const inFilter = this.activeDeck === "A" ? this.deckBFilter : this.deckAFilter;

    // Wait slightly so incoming track lands cleanly ~halfway through wash (no dual-kick mush!)
    const startDelay = Math.min(durSec * 0.42, 1.65);
    const inStartAt = now + startDelay;
    const inSweepDur = Math.max(0.8, durSec - startDelay);

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(inFilter || inDeck);
    const safeOff = Math.max(0, Math.min(buf.duration - 0.5, nextOffsetSec));
    src.start(inStartAt, safeOff);

    // Outgoing: fast HPF bass-kill wash-out + smooth fade to zero before incoming peaks
    outDeck.gain.cancelScheduledValues(now);
    outDeck.gain.setValueAtTime(1.0, now);
    outDeck.gain.linearRampToValueAtTime(0.55, now + startDelay * 0.65);
    outDeck.gain.exponentialRampToValueAtTime(0.001, now + durSec * 0.88);
    outDeck.gain.setValueAtTime(0.0, now + durSec);

    if (outFilter) {
      outFilter.type = "highpass";
      outFilter.Q.value = 1.6;
      outFilter.frequency.cancelScheduledValues(now);
      outFilter.frequency.setValueAtTime(20, now);
      outFilter.frequency.exponentialRampToValueAtTime(480, now + 0.55);
      outFilter.frequency.exponentialRampToValueAtTime(2600, now + durSec * 0.9);
    }

    // Incoming: tucked warm under LPF during gap, opens cleanly into full-range kick!
    inDeck.gain.cancelScheduledValues(now);
    inDeck.gain.setValueAtTime(0.0, now);
    inDeck.gain.setValueAtTime(0.001, inStartAt);
    inDeck.gain.linearRampToValueAtTime(1.0, inStartAt + Math.min(0.65, inSweepDur * 0.4));

    if (inFilter) {
      inFilter.type = "lowpass";
      inFilter.Q.value = 1.1;
      inFilter.frequency.cancelScheduledValues(now);
      inFilter.frequency.setValueAtTime(420, now);
      inFilter.frequency.setValueAtTime(420, inStartAt);
      inFilter.frequency.exponentialRampToValueAtTime(20000, inStartAt + Math.min(1.6, inSweepDur * 0.85));
    }

    this.incomingSource = src;
    this.crossfadeActive = true;
    this.crossfadeStartCtx = inStartAt;
    this.crossfadeFinishCtx = now + durSec;
    this.crossfadeDur = durSec;
    this.crossfadeNextLevel = nextLevel;
    this.crossfadeNextOffset = safeOff;
    this.crossfadeSwapped = false;
    return true;
  }

  startTrack(level, startOffsetSec = 0, urlOverride = null, onReady = null) {
    this.ensureContext();
    this._stopSource();
    const token = ++this.activeTrackToken;

    this.level = level;
    this.beatmap = this.getBeatmap(level.id);
    this.active = true;
    this.paused = false;
    this.loading = true;
    this.audioMode = "LOADING";
    this.lastError = null;
    this.activeBuffer = null;
    this.activeUrlOverride = urlOverride;
    this.activeStartOffset = startOffsetSec;
    this.onTrackReady = onReady;
    this._waitingForUnlock = false;
    this.elapsedSec = startOffsetSec;
    this.clockAnchored = false;
    this.eqKillUntil = 0;
    this.eqKillActive = false;
    this.scratchUntil = 0;
    this.kickEnv = 0;
    this.hatEnv = 0;
    this.smoothSub = 0;
    this.smoothHigh = 0;
    this.prevSub = 0;
    this.energy = 0.5;
    this.isDrop = false;

    const finishLoad = async () => {
      try {
        await this._loadBeatmaps();
        if (token !== this.activeTrackToken) return;
        this.beatmap = this.getBeatmap(level.id);
        if (!this.ctx) {
          this.loading = false;
          this.audioMode = "CLOCK ONLY";
          return;
        }
        const buf = await this._decodeTrack(level, urlOverride);
        if (token !== this.activeTrackToken || !this.active) return;
        this.loading = false;
        this.activeBuffer = buf;
        this.audioMode = level.isCustom ? "CUSTOM MIX" : urlOverride ? "VAULT STREAM" : "MASTER 160K";
        if (!this.paused) {
          this._playBufferAt(buf, startOffsetSec);
        }
        if (typeof onReady === "function" && token === this.activeTrackToken && this.active) {
          onReady();
        }
      } catch (err) {
        if (token !== this.activeTrackToken) return;
        this.lastError = err;
        this.loading = false;
        this.audioMode = "AUDIO ERR";
        this.clockAnchored = false;
        this._waitingForUnlock = false;
        console.warn("[club-defense audio] track load failed:", level?.id, err);
      }
    };
    finishLoad();
  }

  stopTrack() {
    this.activeTrackToken += 1;
    this._stopSource();
    this.active = false;
    this.paused = false;
    this.loading = false;
    this.clockAnchored = false;
    this._waitingForUnlock = false;
    this.activeBuffer = null;
    this.activeUrlOverride = null;
    this.onTrackReady = null;
    this._syncLegacyIOSKeepalive(false);
  }

  setPaused(paused) {
    if (this.paused === paused) return;
    this.paused = paused;
    if (!this.active) return;
    if (paused) {
      if (this.clockAnchored && this.ctx && this.ctx.state === "running") {
        this.elapsedSec = Math.max(0, this.ctx.currentTime - this.trackStartCtxTime);
      }
      this._stopSource();
      this.clockAnchored = false;
      this._waitingForUnlock = false;
      this._syncLegacyIOSKeepalive(false);
    } else {
      this.unlock();
      const buf = this.activeBuffer || (this.level && this.bufferCache.get(this.level.id));
      if (!this.loading && buf) {
        this._playBufferAt(buf, this.elapsedSec);
      }
    }
  }

  /**
   * Preload next track quietly during track summary so transitions feel instant.
   */
  preloadTrack(level, urlOverride = null) {
    if (!level || !this.ctx) return;
    if (!urlOverride && this.bufferCache.has(level.id)) return;
    if (!urlOverride && !level.audioUrl) return;
    this._decodeTrack(level, urlOverride).catch(() => {});
  }

  /**
   * Evaluate piecewise tempo map: handles single-BPM tracks, instant jumps
   * (e.g. Trench 85 -> 110 BPM), and optional linear ramps (endBpm).
   */
  _evalBeatmap(tSec, level) {
    const bm = this.beatmap;
    if (!bm || !bm.segments || bm.segments.length === 0) {
      const bpm = level ? level.bpm : 120;
      const beatFloat = Math.max(0, tSec * (bpm / 60));
      return { beatFloat, bpm, danceScale: 1.0, durationSec: level ? level.durationSec : 240, drops: [] };
    }
    const segs = bm.segments;
    let seg = segs[0];
    let nextSeg = segs[1] || null;
    for (let i = 0; i < segs.length; i++) {
      if (tSec >= segs[i].startSec) {
        seg = segs[i];
        nextSeg = segs[i + 1] || null;
      }
    }
    const dt = tSec - seg.startSec;
    const dScale = seg.danceScale || 1.0;
    let bpm = seg.bpm;
    let beatFloat;
    if (dt < 0) {
      beatFloat = Math.max(0, seg.startBeat + dt * (seg.bpm / 60));
    } else if (seg.endBpm && nextSeg && nextSeg.startSec > seg.startSec) {
      const span = nextSeg.startSec - seg.startSec;
      const u = Math.min(1, dt / span);
      bpm = seg.bpm + (seg.endBpm - seg.bpm) * u;
      beatFloat = seg.startBeat + ((seg.bpm + bpm) * 0.5 * dt) / 60;
    } else {
      beatFloat = seg.startBeat + (dt * seg.bpm) / 60;
    }
    return {
      beatFloat: beatFloat * dScale,
      bpm: Math.round(bpm),
      durationSec: bm.durationSec || (level ? level.durationSec : 240),
      drops: bm.drops || [],
    };
  }

  _sampleFFT() {
    if (!this.analyser || !this.fftData || !this.ctx || this.ctx.state !== "running" || !this.currentSource) {
      return null;
    }
    this.analyser.getByteFrequencyData(this.fftData);
    const binHz = this.ctx.sampleRate / this.analyser.fftSize; // ~86 Hz/bin at 44.1kHz
    let subSum = 0, subCnt = 0;
    let highSum = 0, highCnt = 0;
    for (let i = 0; i < this.fftData.length; i++) {
      const hz = i * binHz;
      if (hz <= 175) { subSum += this.fftData[i]; subCnt++; }
      else if (hz >= 4500 && hz <= 12500) { highSum += this.fftData[i]; highCnt++; }
    }
    const sub = subCnt ? subSum / (subCnt * 255) : 0;
    const high = highCnt ? highSum / (highCnt * 255) : 0;
    return { sub, high };
  }

  update(dt) {
    const level = this.level;
    if (this.active && !this.paused && !this.loading) {
      if (this.clockAnchored && this.ctx && this.ctx.state === "running") {
        this.elapsedSec = Math.max(0, this.ctx.currentTime - this.trackStartCtxTime);
      } else {
        this.elapsedSec += dt;
      }

      if (this.musicFilter && this.ctx) {
        const now = this.ctx.currentTime;
        this.eqKillActive = now < this.eqKillUntil;
        this.musicFilter.frequency.setTargetAtTime(now < this.muffledUntil ? 420 : 20000, now, 0.08);
        if (this.musicHighpass) {
          this.musicHighpass.frequency.setTargetAtTime(this.eqKillActive ? 1420 : 20, now, this.eqKillActive ? 0.04 : 0.03);
        }
        this.musicBus.gain.setTargetAtTime(now < this.duckUntil ? 0.35 : 0.90, now, 0.06);

        // Subtle turntable wobble when Wannabe DJ hijacks the CDJs
        if (this.currentSource && this.currentSource.playbackRate) {
          const wob = now < this.scratchUntil ? 1 + Math.sin(now * 26) * 0.075 : 1.0;
          this.currentSource.playbackRate.setTargetAtTime(wob, now, 0.03);
        }

        // Complete crossfade deck swap cleanly once filter-wash concludes
        if (this.crossfadeActive && now >= (this.crossfadeFinishCtx || this.crossfadeStartCtx + this.crossfadeDur)) {
          try {
            this.currentSource?.stop();
            this.currentSource?.disconnect();
          } catch (_) {}
          this.currentSource = this.incomingSource;
          this.incomingSource = null;
          this.activeDeck = this.activeDeck === "A" ? "B" : "A";
          const newFilter = this.activeDeck === "A" ? this.deckAFilter : this.deckBFilter;
          const oldFilter = this.activeDeck === "A" ? this.deckBFilter : this.deckAFilter;
          if (newFilter) {
            newFilter.type = "highpass";
            newFilter.frequency.cancelScheduledValues(now);
            newFilter.frequency.setValueAtTime(20, now);
          }
          if (oldFilter) {
            oldFilter.type = "highpass";
            oldFilter.frequency.cancelScheduledValues(now);
            oldFilter.frequency.setValueAtTime(20, now);
          }
          this.level = this.crossfadeNextLevel;
          this.activeBuffer = this.currentSource ? this.currentSource.buffer : this.bufferCache.get(this.level.id) || null;
          this.beatmap = this.getBeatmap(this.level.id);
          this.trackStartCtxTime = this.crossfadeStartCtx - this.crossfadeNextOffset;
          this.elapsedSec = Math.max(0, now - this.trackStartCtxTime);
          this.crossfadeActive = false;
          this.crossfadeNextLevel = null;
          this.crossfadeSwapped = true;
          this._evictCache([this.level.id]);
        }
      }
    }

    const { beatFloat, bpm, durationSec, drops } = this._evalBeatmap(this.elapsedSec, level);
    const progress = Math.min(1, this.elapsedSec / Math.max(1, durationSec));
    const beat = Math.floor(beatFloat);
    const beatPhase = beatFloat - beat;
    const barFloat = beatFloat / 4;
    const bar = Math.floor(barFloat);
    const barPhase = barFloat - bar;

    let isDrop = false;
    for (const [s, e] of drops) {
      if (this.elapsedSec >= s && this.elapsedSec <= e) {
        isDrop = true;
        break;
      }
    }
    this.isDrop = isDrop;

    // Grid envelope blended with live FFT sub-bass / hi-hat energy so lights follow real kicks & silence!
    const gridKick = Math.pow(Math.max(0, 1 - beatPhase * 2.8), 2.1);
    const gridHat = Math.pow(Math.max(0, 1 - Math.abs(beatPhase - 0.5) * 4.5), 2.0);
    const fft = this.active && !this.paused && !this.loading ? this._sampleFFT() : null;
    if (fft) {
      const subTransient = Math.max(0, fft.sub - this.prevSub) * 4.5;
      this.prevSub = fft.sub;
      this.smoothSub += (fft.sub - this.smoothSub) * 0.25;
      this.smoothHigh += (fft.high - this.smoothHigh) * 0.32;
      const realKick = Math.min(1, Math.pow(Math.max(0, (fft.sub - 0.35) * 1.8), 1.4) + subTransient * 0.65);
      const realHat = Math.min(1, Math.pow(Math.max(0, (fft.high - 0.14) * 2.4), 1.25));
      this.kickEnv = Math.min(1, realKick * 0.72 + gridKick * 0.28 * Math.min(1, this.smoothSub * 2.2));
      this.hatEnv = Math.min(1, realHat * 0.72 + gridHat * 0.28);
      this.energy = Math.min(1, Math.max(0.18, this.smoothSub * 0.75 + this.smoothHigh * 0.45 + (isDrop ? 0.2 : 0)));
    } else {
      this.kickEnv = this.active && !this.paused && !this.loading ? gridKick : gridKick * 0.35;
      this.hatEnv = this.active && !this.paused && !this.loading ? gridHat : 0.1;
      const baseEnergy = isDrop ? 0.92 : progress < 0.12 ? 0.42 : 0.66;
      this.energy = Math.min(1, baseEnergy + this.kickEnv * 0.25);
    }

    this.state.beat = beat;
    this.state.beatPhase = beatPhase;
    this.state.bar = bar;
    this.state.barPhase = barPhase;
    this.state.isDrop = isDrop;
    this.state.energy = this.energy;
    this.state.kickEnv = this.kickEnv;
    this.state.hatEnv = this.hatEnv;
    this.state.elapsedSec = this.elapsedSec;
    this.state.durationSec = durationSec;
    this.state.bpm = bpm;
    this.state.progress = progress;
    this.state.loading = this.loading;
    this.state.needsUnlock = this.needsUnlock();
    this.state.audioMode = this.state.needsUnlock ? "TAP AUDIO" : this.audioMode;
    this.state.eqKillActive = this.eqKillActive;
    this.state.crossfadeActive = this.crossfadeActive;
    return this.state;
  }

  triggerEqKill(durSec = 2.8) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.eqKillUntil = t + durSec;
    this.eqKillActive = true;
    if (!this.muted) {
      // Crisp HPF swoosh + sub-kick slam cue on drop back in
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(160, t);
      osc.frequency.exponentialRampToValueAtTime(58, t + 0.22);
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(t);
      osc.stop(t + 0.26);
    }
  }

  triggerDeckScratch(durSec = 1.4) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.scratchUntil = t + durSec;
    if (this.muted || !this.noiseBuffer) return;
    // Audible vinyl backspin / USB trainwreck chirp
    [0, 0.14, 0.28].forEach((off, i) => {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.Q.value = 6.5;
      bp.frequency.setValueAtTime(i % 2 === 0 ? 1800 : 900, t + off);
      bp.frequency.exponentialRampToValueAtTime(i % 2 === 0 ? 520 : 2400, t + off + 0.11);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, t + off);
      g.gain.exponentialRampToValueAtTime(0.001, t + off + 0.12);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxBus);
      src.start(t + off);
      src.stop(t + off + 0.13);
    });
  }

  triggerDjBlind(durSec = 2.5) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.muffledUntil = Math.max(this.muffledUntil || 0, t + durSec * 0.85);
    this.duckUntil = Math.max(this.duckUntil || 0, t + 0.65);
    this.scratchUntil = Math.max(this.scratchUntil || 0, t + 1.15);
    if (this.muted) return;
    // Harsh vinyl brake groan + DJ headset feedback squeal when Forest gets blinded!
    const brake = this.ctx.createOscillator();
    const bg = this.ctx.createGain();
    brake.type = "sawtooth";
    brake.frequency.setValueAtTime(240, t);
    brake.frequency.exponentialRampToValueAtTime(42, t + 0.52);
    bg.gain.setValueAtTime(0.28, t);
    bg.gain.exponentialRampToValueAtTime(0.001, t + 0.56);
    brake.connect(bg);
    bg.connect(this.sfxBus);
    brake.start(t);
    brake.stop(t + 0.58);

    const buzz = this.ctx.createOscillator();
    const bzg = this.ctx.createGain();
    buzz.type = "square";
    buzz.frequency.setValueAtTime(112, t + 0.04);
    buzz.frequency.linearRampToValueAtTime(78, t + 0.38);
    bzg.gain.setValueAtTime(0.16, t + 0.04);
    bzg.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    buzz.connect(bzg);
    bzg.connect(this.sfxBus);
    buzz.start(t + 0.04);
    buzz.stop(t + 0.44);
  }

  playFloodBurst() {
    this.playAirCannon();
  }

  playAirCannon() {
    if (!this.ctx || this.muted || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    // Heavy pressurized CO2 club air-cannon jet (KSHHHHHH-THOOM!)
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(2900, t);
    bp.frequency.exponentialRampToValueAtTime(720, t + 0.72);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.34, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.78);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    src.start(t);
    src.stop(t + 0.82);

    const sub = this.ctx.createOscillator();
    const gs = this.ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(140, t);
    sub.frequency.exponentialRampToValueAtTime(38, t + 0.28);
    gs.gain.setValueAtTime(0.28, t);
    gs.gain.exponentialRampToValueAtTime(0.001, t + 0.30);
    sub.connect(gs);
    gs.connect(this.sfxBus);
    sub.start(t);
    sub.stop(t + 0.32);
  }

  playLaserWarn() {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(2200, t);
    osc.frequency.exponentialRampToValueAtTime(3600, t + 0.22);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.055, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  playFloorScoreToss() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    // Crisp toss zip + glossy little floor-sparkle chime
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(1180, t + 0.14);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  playBottleThrow() {
    if (!this.ctx || this.muted || this.ctx.state !== "running" || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 2.4;
    bp.frequency.setValueAtTime(420, t);
    bp.frequency.exponentialRampToValueAtTime(1250, t + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    src.start(t);
    src.stop(t + 0.19);
  }

  playBottleIntercept() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    // Crisp mid-air glass shatter + uplifting rally ping!
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 3800;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.28, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      src.connect(hp);
      hp.connect(g);
      g.connect(this.sfxBus);
      src.start(t);
      src.stop(t + 0.16);
    }
    [880, 1318.5].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      const s = t + i * 0.04;
      osc.frequency.setValueAtTime(freq, s);
      g.gain.setValueAtTime(0.13, s);
      g.gain.exponentialRampToValueAtTime(0.001, s + 0.22);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(s);
      osc.stop(s + 0.24);
    });
  }

  playBottleSmash() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.Q.value = 1.4;
      bp.frequency.setValueAtTime(2400, t);
      bp.frequency.exponentialRampToValueAtTime(620, t + 0.22);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.32, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxBus);
      src.start(t);
      src.stop(t + 0.26);
    }
    const thud = this.ctx.createOscillator();
    const gt = this.ctx.createGain();
    thud.type = "sawtooth";
    thud.frequency.setValueAtTime(160, t);
    thud.frequency.exponentialRampToValueAtTime(52, t + 0.18);
    gt.gain.setValueAtTime(0.24, t);
    gt.gain.exponentialRampToValueAtTime(0.001, t + 0.20);
    thud.connect(gt);
    gt.connect(this.sfxBus);
    thud.start(t);
    thud.stop(t + 0.22);
  }

  playCrowdRally() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [330, 440, 554.37, 659.25, 880].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      const s = t + i * 0.055;
      osc.frequency.setValueAtTime(freq, s);
      g.gain.setValueAtTime(0.14, s);
      g.gain.exponentialRampToValueAtTime(0.001, s + 0.42);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(s);
      osc.stop(s + 0.45);
    });
    this._playCrowdSwell(0.22, 0.85);
  }

  playPerkBuy() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    // Crisp arcade cash-register / industrial synth power-up chime
    [440, 659.25, 880].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      const s = t + i * 0.045;
      osc.frequency.setValueAtTime(freq, s);
      g.gain.setValueAtTime(0.15, s);
      g.gain.exponentialRampToValueAtTime(0.001, s + 0.24);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(s);
      osc.stop(s + 0.26);
    });
  }

  playPowerupPickup() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      const s = t + i * 0.04;
      osc.frequency.setValueAtTime(freq, s);
      g.gain.setValueAtTime(0.16, s);
      g.gain.exponentialRampToValueAtTime(0.001, s + 0.34);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(s);
      osc.stop(s + 0.36);
    });
    this._playCrowdSwell(0.14, 0.42);
  }

  playNextTrackCue() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [220, 329.63, 440].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      const s = t + i * 0.06;
      osc.frequency.setValueAtTime(f, s);
      g.gain.setValueAtTime(0.09, s);
      g.gain.exponentialRampToValueAtTime(0.001, s + 0.36);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(s);
      osc.stop(s + 0.38);
    });
  }

  // --- Gameplay SFX ---

  playStrobeShot(beamMode, onBeat = false) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const pitch = (beamMode?.chargePitch || 1.0) * (onBeat ? 1.18 : 1.0);

    // Xenon snap crack
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(3600 * pitch, t);
    bp.frequency.exponentialRampToValueAtTime(520, t + 0.16);
    bp.Q.value = onBeat ? 1.8 : 1.2;
    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(onBeat ? 0.44 : 0.36, t);
    g1.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    src.connect(bp);
    bp.connect(g1);
    g1.connect(this.sfxBus);
    src.start(t);
    src.stop(t + 0.19);

    // Punchy low body thump
    const osc = this.ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(260 * pitch, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.14);
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(onBeat ? 0.34 : 0.26, t);
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g2);
    g2.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.17);

    // Crisp rhythmic harmonic lock chime on-beat
    if (onBeat) {
      const ping = this.ctx.createOscillator();
      const gp = this.ctx.createGain();
      ping.type = "sine";
      ping.frequency.setValueAtTime(880, t);
      ping.frequency.exponentialRampToValueAtTime(1320, t + 0.06);
      gp.gain.setValueAtTime(0.11, t);
      gp.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      ping.connect(gp);
      gp.connect(this.sfxBus);
      ping.start(t);
      ping.stop(t + 0.15);
    }
  }

  playHitConfirm(combo = 1, tags = {}) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const base = 520 + Math.min(10, combo) * 44;

    // Sharp double-blip confirmation
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = tags.onBeat || tags.crit ? "triangle" : "square";
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * (tags.crit ? 1.75 : 1.48), t + 0.06);
    g.gain.setValueAtTime(tags.onBeat ? 0.16 : 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.12);

    // Harmonic sparkle on critical / on-beat / denied
    if (tags.onBeat || tags.crit || tags.flashDenied || tags.deckSaved) {
      const sparkle = this.ctx.createOscillator();
      const gs = this.ctx.createGain();
      sparkle.type = "sine";
      sparkle.frequency.setValueAtTime(base * 1.5, t + 0.03);
      sparkle.frequency.exponentialRampToValueAtTime(base * 2.0, t + 0.14);
      gs.gain.setValueAtTime(0.095, t + 0.03);
      gs.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      sparkle.connect(gs);
      gs.connect(this.sfxBus);
      sparkle.start(t + 0.03);
      sparkle.stop(t + 0.19);
    }

    // Subtle crowd cheer/gasp noise swell on streaks
    if (combo >= 3 || tags.flashDenied || tags.deckSaved) {
      this._playCrowdSwell(Math.min(0.11, 0.04 + combo * 0.008), 0.24);
    }
  }

  _playCrowdSwell(gainVal = 0.08, dur = 0.32) {
    if (!this.ctx || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(920, t);
    bp.frequency.exponentialRampToValueAtTime(1650, t + dur * 0.55);
    bp.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(gainVal, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  playRingBreak(size = 2) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = size >= 4 ? [330, 440, 554.37, 659.25] : size === 3 ? [330, 440, 554.37] : [330, 440];
    notes.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      const s = t + i * 0.04;
      osc.frequency.setValueAtTime(f, s);
      g.gain.setValueAtTime(0.11, s);
      g.gain.exponentialRampToValueAtTime(0.001, s + 0.24);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(s);
      osc.stop(s + 0.26);
    });
    this._playCrowdSwell(Math.min(0.14, 0.07 + size * 0.018), 0.36);
  }

  playPhoneCharge() {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1400, t);
    osc.frequency.exponentialRampToValueAtTime(2900, t + 0.32);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.048, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.35);
  }

  playBouncerWhistle() {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime;
    [2480, 2660].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.032 - i * 0.008, t + 0.018);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  playDropSting() {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.42);
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 340;
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.46);
    this._playCrowdSwell(0.09, 0.48);
  }

  playFriendlyFire() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.linearRampToValueAtTime(86, t + 0.24);
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.28);
  }

  playDryClick() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(920, t);
    osc.frequency.exponentialRampToValueAtTime(280, t + 0.03);
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.05);
  }

  playReload() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [240, 420, 690].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sawtooth";
      const s = t + i * 0.14;
      osc.frequency.setValueAtTime(f, s);
      osc.frequency.exponentialRampToValueAtTime(f * 1.25, s + 0.08);
      g.gain.setValueAtTime(0.08, s);
      g.gain.exponentialRampToValueAtTime(0.001, s + 0.1);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(s);
      osc.stop(s + 0.11);
    });
  }

  playYapBurst() {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const s = t + i * 0.12 + Math.random() * 0.03;
      const osc = this.ctx.createOscillator();
      const bp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = "sawtooth";
      const baseF = 165 + Math.random() * 145;
      osc.frequency.setValueAtTime(baseF, s);
      osc.frequency.linearRampToValueAtTime(baseF * (0.85 + Math.random() * 0.35), s + 0.09);
      bp.type = "bandpass";
      bp.Q.value = 4.2;
      bp.frequency.setValueAtTime(620 + Math.random() * 480, s);
      bp.frequency.exponentialRampToValueAtTime(420 + Math.random() * 680, s + 0.09);
      g.gain.setValueAtTime(0.001, s);
      g.gain.linearRampToValueAtTime(0.078, s + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, s + 0.105);
      osc.connect(bp);
      bp.connect(g);
      g.connect(this.sfxBus);
      osc.start(s);
      osc.stop(s + 0.115);
    }
  }

  playShutter() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 4200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.sfxBus);
    src.start(t);
    src.stop(t + 0.05);
  }

  playDeckAlert() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this.muffledUntil = t + 0.9;
    this.duckUntil = t + 0.9;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(95, t + 0.42);
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.46);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.48);
  }

  playArmorCrack() {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime;
    // Crisp sunglasses / armor shatter crack + metallic dink
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 3200;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.24, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      src.connect(hp);
      hp.connect(g);
      g.connect(this.sfxBus);
      src.start(t);
      src.stop(t + 0.10);
    }
    const osc = this.ctx.createOscillator();
    const g2 = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(1180, t);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.08);
    g2.gain.setValueAtTime(0.16, t);
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(g2);
    g2.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.10);
  }

  playFanClack() {
    if (!this.ctx || this.muted || this.ctx.state !== "running" || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    // Unmistakable sharp wooden folding-fan double CLACK cutting straight over the techno!
    [0, 0.11].forEach((off, i) => {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = i === 0 ? 2400 : 2850;
      bp.Q.value = 4.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22, t + off);
      g.gain.exponentialRampToValueAtTime(0.001, t + off + 0.032);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxBus);
      src.start(t + off);
      src.stop(t + off + 0.038);
    });
  }

  playTrackClear() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [220, 277.18, 329.63, 440].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      const s = t + i * 0.09;
      osc.frequency.setValueAtTime(freq, s);
      g.gain.setValueAtTime(0.14, s);
      g.gain.exponentialRampToValueAtTime(0.001, s + 0.45);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(s);
      osc.stop(s + 0.48);
    });
  }
}
