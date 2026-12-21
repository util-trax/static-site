import {
  VAULT_TRACKS,
  isAllowedOrigin,
  isTrackReleased,
  jsonResponse,
  verifyToken,
} from "../_vault.js";

/**
 * GET /api/vault-audio?track=<id>&token=<audioToken>
 * Streams the preview MP3 from R2 (VAULT_BUCKET) only when the track's rolling
 * release date has passed OR a valid short-lived HMAC token is provided.
 */

export async function onRequestGet(context) {
  const { request, env = {} } = context;

  if (!isAllowedOrigin(request, env)) {
    return jsonResponse({ ok: false, error: "forbidden_origin" }, 403);
  }

  const reqUrl = new URL(request.url);
  const trackId = (reqUrl.searchParams.get("track") || "").trim().toLowerCase();
  const token = (reqUrl.searchParams.get("token") || "").trim();
  const meta = VAULT_TRACKS[trackId];

  if (!meta) {
    return jsonResponse({ ok: false, error: "unknown_track" }, 404);
  }

  const released = isTrackReleased(trackId, env);
  if (!released) {
    const secret = typeof env.VAULT_SECRET === "string" ? env.VAULT_SECRET.trim() : "";
    if (!secret) {
      return jsonResponse({ ok: false, error: "vault_unconfigured" }, 503);
    }
    const payload = await verifyToken(token, secret);
    if (!payload || payload.kind !== "audio" || payload.trackId !== trackId) {
      return jsonResponse({ ok: false, error: "unauthorized" }, 403);
    }
  }

  if (!env.VAULT_BUCKET || typeof env.VAULT_BUCKET.get !== "function") {
    return jsonResponse({ ok: false, error: "vault_bucket_missing" }, 503);
  }

  const obj = await env.VAULT_BUCKET.get(meta.r2Key);
  if (!obj) {
    return jsonResponse({ ok: false, error: "preview_not_uploaded" }, 404);
  }

  const headers = new Headers();
  headers.set("Content-Type", obj.httpMetadata?.contentType || "audio/mpeg");
  headers.set("Cache-Control", released ? "public, max-age=300" : "private, no-store");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Disposition", "inline");
  headers.set("Accept-Ranges", "none");
  if (typeof obj.size === "number") {
    headers.set("Content-Length", String(obj.size));
  }

  return new Response(obj.body, { status: 200, headers });
}

export function onRequest() {
  return jsonResponse({ ok: false, error: "method_not_allowed" }, 405, { Allow: "GET" });
}
