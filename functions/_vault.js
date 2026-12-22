/**
 * Shared signed-token & R2 vault registry for /club-defense unreleased previews.
 * Lives outside /api so Cloudflare Pages routes only /api/* through Functions.
 *
 * Required Cloudflare Pages configuration:
 *   - R2 Bucket binding: VAULT_BUCKET
 *   - Secret env var:    VAULT_SECRET (32+ random bytes, hex/base64)
 *
 * Optional env vars:
 *   - VAULT_ALLOWED_ORIGINS  Comma-separated extra origins (e.g. preview domains)
 *   - VAULT_RELEASE_OVERRIDES JSON map of {"tank":"2026-12-25T08:00:00Z"}
 *   - VAULT_STRICT_TIMING    "0" disables min elapsed run check during QA
 *   - VAULT_MIN_RUN_MS_TANK / VAULT_MIN_RUN_MS_CORRODED
 */

export const VAULT_TRACKS = {
  tank: {
    id: "tank",
    title: "TANK",
    r2Key: "vault/tank-preview.mp3",
    releaseAt: "2026-12-25T08:00:00Z", // Scheduled release (Dec 25, 2026)
    minVibe: 1,
    minScore: 1200,
    minRunMs: 150_000, // ~2.5 min min elapsed in run (prevents trivial instant curl)
  },
  corroded: {
    id: "corroded",
    title: "CORRODED",
    r2Key: "vault/corroded-preview.mp3",
    releaseAt: "2027-01-29T08:00:00Z", // Scheduled release (Jan 29, 2027)
    minVibe: 1,
    minScore: 2200,
    minRunMs: 180_000, // ~3 min min run (clearing a 4-track finale set)
    requireAllVenues: true,
  },
};

export const RUN_TOKEN_TTL_MS = 45 * 60 * 1000;
export const AUDIO_TOKEN_TTL_MS = 15 * 60 * 1000;

export const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};

export function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...JSON_HEADERS, ...extraHeaders },
  });
}

function parseCsvList(value) {
  if (!value || typeof value !== "string") return [];
  return value.split(",").map((s) => s.trim()).filter(Boolean);
}

export function isAllowedOrigin(request, env = {}) {
  const reqUrl = new URL(request.url);
  const extraHosts = new Set(
    parseCsvList(env.VAULT_ALLOWED_ORIGINS).map((entry) => {
      try {
        return new URL(entry).host.toLowerCase();
      } catch {
        return entry.toLowerCase();
      }
    })
  );
  const check = (val) => {
    try {
      const host = new URL(val).host.toLowerCase();
      return host === reqUrl.host.toLowerCase() || extraHosts.has(host);
    } catch {
      return false;
    }
  };
  const origin = request.headers.get("Origin");
  if (origin) return check(origin);
  const referer = request.headers.get("Referer");
  if (referer) return check(referer);
  return false;
}

export function getEffectiveReleaseAt(trackId, env = {}) {
  const meta = VAULT_TRACKS[trackId];
  if (!meta) return null;
  if (typeof env.VAULT_RELEASE_OVERRIDES === "string" && env.VAULT_RELEASE_OVERRIDES.trim()) {
    try {
      const parsed = JSON.parse(env.VAULT_RELEASE_OVERRIDES);
      if (parsed && typeof parsed === "object" && typeof parsed[trackId] === "string") {
        return parsed[trackId];
      }
    } catch (_) {
      // Ignore malformed override JSON
    }
  }
  return meta.releaseAt;
}

export function isTrackReleased(trackId, env = {}, nowMs = Date.now()) {
  const rel = getEffectiveReleaseAt(trackId, env);
  if (!rel) return false;
  const ts = Date.parse(rel);
  return Number.isFinite(ts) && nowMs >= ts;
}

function toBase64Url(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(str) {
  const padLen = (4 - (str.length % 4)) % 4;
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat(padLen);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function importHmacKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
}

export async function signToken(payload, secret) {
  const data = new TextEncoder().encode(JSON.stringify(payload));
  const payloadB64 = toBase64Url(data);
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payloadB64));
  return `${payloadB64}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifyToken(token, secret, nowMs = Date.now()) {
  if (!token || typeof token !== "string" || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  try {
    const key = await importHmacKey(secret);
    const expected = new Uint8Array(
      await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payloadB64))
    );
    const received = fromBase64Url(sigB64);
    if (!timingSafeEqual(expected, received)) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64)));
    if (!payload || typeof payload !== "object") return null;
    if (typeof payload.exp !== "number" || nowMs > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function hasVaultObject(env, trackId) {
  const meta = VAULT_TRACKS[trackId];
  if (!meta || !env?.VAULT_BUCKET || typeof env.VAULT_BUCKET.head !== "function") {
    return false;
  }
  try {
    const head = await env.VAULT_BUCKET.head(meta.r2Key);
    return Boolean(head);
  } catch {
    return false;
  }
}
