/**
 * Client helper for /api/vault-unlock (Cloudflare Pages Functions + R2).
 * Degrades cleanly on pure static local servers (where /api/* returns 404/405).
 */

const STORAGE_KEY = "util_cd_vault_unlocked";

let runToken = null;
let serverTracks = {};
let vaultOnline = false;

export function loadLocalUnlocks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLocalUnlock(trackId) {
  try {
    const cur = loadLocalUnlocks();
    cur[trackId] = Date.now();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cur));
  } catch (_) {}
}

export async function startVaultRun() {
  runToken = null;
  try {
    const res = await fetch("/api/vault-unlock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "start_run" }),
    });
    if (!res.ok) {
      vaultOnline = false;
      return { online: false, configured: false, tracks: {} };
    }
    const data = await res.json();
    vaultOnline = Boolean(data && data.ok);
    runToken = data.runToken || null;
    serverTracks = data.tracks || {};
    return {
      online: vaultOnline,
      configured: Boolean(data.configured),
      tracks: serverTracks,
    };
  } catch {
    vaultOnline = false;
    return { online: false, configured: false, tracks: {} };
  }
}

export async function requestVaultUnlock({ trackId, vibe, score, allVenuesCleared = false }) {
  try {
    const res = await fetch("/api/vault-unlock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "unlock",
        trackId,
        runToken,
        vibe: Math.round(vibe),
        score: Math.round(score),
        allVenuesCleared: Boolean(allVenuesCleared),
      }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.ok && data.url) {
      saveLocalUnlock(trackId);
      return {
        ok: true,
        url: data.url,
        token: data.token,
        released: Boolean(data.released),
        previewAvailable: Boolean(data.previewAvailable),
      };
    }
    const isOfflineStatus = res.status === 404 || res.status === 405 || res.status === 501;
    return {
      ok: false,
      reason: data?.reason || data?.error || (isOfflineStatus ? "offline_local" : "locked"),
      released: Boolean(data?.released),
      previewAvailable: Boolean(data?.previewAvailable),
      minVibe: data?.minVibe,
      minScore: data?.minScore,
    };
  } catch {
    return { ok: false, reason: "offline_local", released: false, previewAvailable: false };
  }
}

export function getVaultTrackInfo(trackId) {
  return serverTracks[trackId] || null;
}

export function isVaultOnline() {
  return vaultOnline;
}
